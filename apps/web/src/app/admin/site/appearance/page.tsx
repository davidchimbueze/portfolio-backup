'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

const INPUT_CLASS =
  'mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text outline-none transition-colors focus:border-emerald/60';

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;
const HOVER_PATTERN = /^(transparent|#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?)$/;

export default function SiteAppearancePage() {
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [themeAccent, setThemeAccent] = useState('#C13822');
  const [themeAccentHover, setThemeAccentHover] = useState('#C9351F');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const data = await apiProxyFetch<SiteSettingsDTO>('admin/settings');
      setSeoTitle(data.seoTitle);
      setSeoDescription(data.seoDescription);
      setThemeAccent(data.themeAccent || '#C13822');
      setThemeAccentHover(data.themeAccentHover || '#C9351F');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load appearance settings');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaved(false);
    setError(null);
    if (!HEX_PATTERN.test(themeAccent) || !HOVER_PATTERN.test(themeAccentHover)) {
      setError(
        'Accent must be a 6-digit hex (#C13822). Hover must be "transparent" or a 6/8-digit hex (#C9351F).'
      );
      return;
    }
    try {
      await apiProxyFetch('admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ seoTitle, seoDescription, themeAccent, themeAccentHover }),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save appearance settings');
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}
      {saved && (
        <div className="rounded border border-emerald/40 bg-emerald/10 p-3 text-sm text-emerald">
          Appearance saved and public manifest updated.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5 rounded-lg border border-console-line bg-console p-6">
        <div>
          <h2 className="text-base font-semibold text-console-text">Search metadata</h2>
          <p className="mt-1 font-mono text-xs text-console-dim">
            Blank values fall back to the owner name, headline, and tagline. The social preview image
            is on the Media screen.
          </p>
        </div>

        <div>
          <label htmlFor="seoTitle" className="block font-mono text-xs text-console-muted">
            SEO Title
          </label>
          <input
            id="seoTitle"
            value={seoTitle}
            maxLength={160}
            onChange={(event) => setSeoTitle(event.target.value)}
            placeholder="Owner Name - Role"
            className={INPUT_CLASS}
          />
          <p className="mt-1 text-right font-mono text-[10px] text-console-dim">{seoTitle.length}/160</p>
        </div>

        <div>
          <label htmlFor="seoDescription" className="block font-mono text-xs text-console-muted">
            SEO Description
          </label>
          <textarea
            id="seoDescription"
            rows={3}
            value={seoDescription}
            maxLength={300}
            onChange={(event) => setSeoDescription(event.target.value)}
            placeholder="One or two sentences for search results and link previews."
            className={INPUT_CLASS}
          />
          <p className="mt-1 text-right font-mono text-[10px] text-console-dim">{seoDescription.length}/300</p>
        </div>

        <div className="border-t border-console-line pt-4">
          <h2 className="text-base font-semibold text-console-text">Accent colour</h2>
          <p className="mt-1 font-mono text-xs text-console-dim">
            The public site uses this colour for links, buttons, and small marks.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="accentPicker" className="block font-mono text-xs text-console-muted">
                Pick a colour
              </label>
              <input
                id="accentPicker"
                type="color"
                value={HEX_PATTERN.test(themeAccent) ? themeAccent : '#C13822'}
                onChange={(event) => setThemeAccent(event.target.value.toUpperCase())}
                className="mt-1 h-[42px] w-20 cursor-pointer rounded border border-console-line bg-console-input p-1"
              />
            </div>
            <div className="min-w-[180px] flex-1">
              <label htmlFor="accentHex" className="block font-mono text-xs text-console-muted">
                Hex value
              </label>
              <input
                id="accentHex"
                value={themeAccent}
                onChange={(event) => setThemeAccent(event.target.value)}
                placeholder="#C13822"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>
            <span
              className="flex h-[42px] items-center gap-2 rounded border border-console-line bg-console-input px-4 font-mono text-xs text-console-muted"
              aria-live="polite"
            >
              <span
                className="h-4 w-4 rounded-full border border-console-line"
                style={{ backgroundColor: HEX_PATTERN.test(themeAccent) ? themeAccent : 'transparent' }}
                aria-hidden="true"
              />
              Preview
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase text-console-dim">Hover presets:</span>
              {[
                { label: 'Default (#C9351F)', value: '#C9351F' },
                { label: 'Transparent', value: 'transparent' },
                {
                  label: 'Soft 80%',
                  value: `${HEX_PATTERN.test(themeAccent) ? themeAccent : '#C13822'}CC`,
                },
                { label: 'Dark (#12100E)', value: '#12100E' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setThemeAccentHover(preset.value)}
                  className={`rounded border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                    themeAccentHover.toLowerCase() === preset.value.toLowerCase()
                      ? 'border-emerald bg-emerald/15 text-emerald'
                      : 'border-console-line text-console-muted hover:border-console-text hover:text-console-text'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label htmlFor="accentHoverPicker" className="block font-mono text-xs text-console-muted">
                  Hover colour
                </label>
                <input
                  id="accentHoverPicker"
                  type="color"
                  value={HEX_PATTERN.test(themeAccentHover) ? themeAccentHover : '#C9351F'}
                  onChange={(event) => setThemeAccentHover(event.target.value.toUpperCase())}
                  className="mt-1 h-[42px] w-20 cursor-pointer rounded border border-console-line bg-console-input p-1"
                />
              </div>
              <div className="min-w-[180px] flex-1">
                <label htmlFor="accentHoverHex" className="block font-mono text-xs text-console-muted">
                  Hover hex or &ldquo;transparent&rdquo;
                </label>
                <input
                  id="accentHoverHex"
                  value={themeAccentHover}
                  onChange={(event) => setThemeAccentHover(event.target.value)}
                  placeholder="#C9351F or transparent"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <span
                className="flex h-[42px] items-center gap-2 rounded border border-console-line bg-console-input px-4 font-mono text-xs text-console-muted"
                aria-live="polite"
              >
                <span
                  className="h-4 w-4 rounded-full border border-console-line"
                  style={{
                    backgroundColor: HOVER_PATTERN.test(themeAccentHover) ? themeAccentHover : 'transparent',
                  }}
                  aria-hidden="true"
                />
                Hover preview
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-console-line pt-4">
          <button type="submit" className="min-h-[42px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg hover:bg-emerald">
            Save appearance
          </button>
        </div>
      </form>
    </div>
  );
}
