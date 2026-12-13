'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_PUBLIC_LAYOUT,
  resolvePublicLayout,
  type PublicLayoutConfig,
  type PublicNavItem,
  type PublicSectionConfig,
  type PublicSectionId,
} from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

const SECTION_META: Record<PublicSectionId, { title: string; summary: string }> = {
  hero: {
    title: 'Hero',
    summary: 'Opening banner, primary actions, availability line, and portrait frame.',
  },
  about: {
    title: 'About / Bio',
    summary: 'Editorial biography, location, and core skills badges.',
  },
  work: {
    title: 'Selected Work',
    summary: 'Featured case study spotlight and secondary project cards.',
  },
  index: {
    title: 'Project Index',
    summary: 'Searchable and filterable table of all published repositories.',
  },
  writing: {
    title: 'Writing',
    summary: 'Latest engineering notes list (shown when published notes exist).',
  },
  contact: {
    title: 'Contact',
    summary: 'Closing call-to-action, social profiles, and conversation trigger.',
  },
};

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  if (moved !== undefined) copy.splice(to, 0, moved);
  return copy;
}

export default function AdminPublicStructurePage() {
  const [layout, setLayout] = useState<PublicLayoutConfig>(() =>
    resolvePublicLayout(DEFAULT_PUBLIC_LAYOUT)
  );
  const [ownerName, setOwnerName] = useState('Portfolio Owner');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);

  useEffect(() => {
    apiProxyFetch<{ ownerName?: string; publicLayout?: PublicLayoutConfig }>('admin/settings')
      .then((res) => {
        if (res.ownerName?.trim()) setOwnerName(res.ownerName.trim());
        setLayout(resolvePublicLayout(res.publicLayout));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load public layout'))
      .finally(() => setLoading(false));
  }, []);

  const updateSection = (id: PublicSectionId, patch: Partial<PublicSectionConfig>) => {
    setLayout((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const updateNavItem = (idx: number, patch: Partial<PublicNavItem>) => {
    setLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        navItems: prev.header.navItems.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await apiProxyFetch<{ publicLayout: PublicLayoutConfig }>('admin/settings/layout', {
        method: 'PATCH',
        body: JSON.stringify(layout),
      });
      setLayout(resolvePublicLayout(res.publicLayout));
      setMessage('Public layout saved and revalidated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save public layout');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setLayout(resolvePublicLayout(DEFAULT_PUBLIC_LAYOUT));
    setMessage('Reset to default skeleton (click Save Layout to publish).');
    setError('');
  };

  if (loading) {
    return <p className="font-mono text-xs text-console-muted">Loading public layout...</p>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.2rem] leading-none text-console-text">Public layout.</h1>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-console-dim">
            Control home page sections, ordering, header navigation, and footer skeleton
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="rounded border border-console-line px-3.5 py-2 font-mono text-xs text-console-muted transition-colors hover:border-console-text hover:text-console-text"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg transition-colors hover:bg-emerald/90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Layout'}
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 font-mono text-xs text-danger">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded border border-emerald/40 bg-emerald/10 p-3 font-mono text-xs text-emerald">
          {message}
        </p>
      )}

      {/* Home Page Sections */}
      <section className="space-y-3 rounded-lg border border-console-line bg-console p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
            Home Page Sections
          </h2>
          <span className="font-mono text-[10px] text-console-dim">
            Drag handle (⋮⋮) or use ↑ / ↓ to reorder
          </span>
        </div>

        <div className="space-y-3">
          {layout.sections.map((section, idx) => {
            const meta = SECTION_META[section.id];
            return (
              <div
                key={section.id}
                draggable
                onDragStart={() => setDragSectionIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragSectionIdx !== null) {
                    setLayout((prev) => ({
                      ...prev,
                      sections: moveItem(prev.sections, dragSectionIdx, idx),
                    }));
                    setDragSectionIdx(null);
                  }
                }}
                onDragEnd={() => setDragSectionIdx(null)}
                className={`space-y-3 rounded border border-console-line bg-console-bg/40 p-4 ${
                  dragSectionIdx === idx ? 'opacity-50' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      title="Drag to reorder"
                      className="cursor-grab select-none font-mono text-xs text-console-dim hover:text-console-text"
                    >
                      ⋮⋮
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setLayout((prev) => ({
                          ...prev,
                          sections: moveItem(prev.sections, idx, idx - 1),
                        }))
                      }
                      aria-label={`Move ${meta.title} up`}
                      className="rounded border border-console-line px-1.5 py-0.5 font-mono text-[10px] text-console-muted hover:text-console-text disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === layout.sections.length - 1}
                      onClick={() =>
                        setLayout((prev) => ({
                          ...prev,
                          sections: moveItem(prev.sections, idx, idx + 1),
                        }))
                      }
                      aria-label={`Move ${meta.title} down`}
                      className="rounded border border-console-line px-1.5 py-0.5 font-mono text-[10px] text-console-muted hover:text-console-text disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <div>
                      <p className="font-mono text-xs font-semibold text-console-text">{meta.title}</p>
                      <p className="text-[11px] text-console-dim">{meta.summary}</p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 font-mono text-xs text-console-text">
                    <input
                      type="checkbox"
                      checked={section.enabled}
                      onChange={(e) => updateSection(section.id, { enabled: e.target.checked })}
                      className="accent-emerald"
                    />
                    <span>Visible</span>
                  </label>
                </div>

                {section.enabled && (
                  <div className="grid gap-3 border-t border-console-line/60 pt-3 sm:grid-cols-2">
                    {section.id !== 'hero' && (
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-console-dim">
                          Eyebrow Label
                        </label>
                        <input
                          value={section.eyebrow ?? ''}
                          onChange={(e) => updateSection(section.id, { eyebrow: e.target.value })}
                          className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                        />
                      </div>
                    )}

                    {(section.id === 'work' ||
                      section.id === 'index' ||
                      section.id === 'writing' ||
                      section.id === 'contact') && (
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-console-dim">
                          Section Heading
                        </label>
                        <input
                          value={section.heading ?? ''}
                          onChange={(e) => updateSection(section.id, { heading: e.target.value })}
                          className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                        />
                      </div>
                    )}

                    {section.id === 'hero' && (
                      <>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-console-dim">
                            Primary CTA Label
                          </label>
                          <input
                            value={section.primaryCtaLabel ?? ''}
                            onChange={(e) =>
                              updateSection('hero', { primaryCtaLabel: e.target.value })
                            }
                            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-console-dim">
                            Primary CTA Link
                          </label>
                          <input
                            value={section.primaryCtaHref ?? ''}
                            onChange={(e) =>
                              updateSection('hero', { primaryCtaHref: e.target.value })
                            }
                            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-console-dim">
                            Secondary CTA Label
                          </label>
                          <input
                            value={section.secondaryCtaLabel ?? ''}
                            onChange={(e) =>
                              updateSection('hero', { secondaryCtaLabel: e.target.value })
                            }
                            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-4 pt-4 font-mono text-xs text-console-muted">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={section.showSecondaryCta ?? true}
                              onChange={(e) =>
                                updateSection('hero', { showSecondaryCta: e.target.checked })
                              }
                              className="accent-emerald"
                            />
                            Secondary CTA
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={section.showPortrait ?? true}
                              onChange={(e) =>
                                updateSection('hero', { showPortrait: e.target.checked })
                              }
                              className="accent-emerald"
                            />
                            Portrait Frame
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={section.showAvailability ?? true}
                              onChange={(e) =>
                                updateSection('hero', { showAvailability: e.target.checked })
                              }
                              className="accent-emerald"
                            />
                            Availability
                          </label>
                        </div>
                      </>
                    )}

                    {section.id === 'about' && (
                      <div className="flex items-center pt-4">
                        <label className="flex items-center gap-2 font-mono text-xs text-console-muted">
                          <input
                            type="checkbox"
                            checked={section.showSkills ?? true}
                            onChange={(e) =>
                              updateSection('about', { showSkills: e.target.checked })
                            }
                            className="accent-emerald"
                          />
                          Show skills badges
                        </label>
                      </div>
                    )}

                    {section.id === 'work' && (
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-console-dim">
                          Secondary Project Cards
                        </label>
                        <select
                          value={section.itemLimit ?? 3}
                          onChange={(e) =>
                            updateSection('work', { itemLimit: Number(e.target.value) })
                          }
                          className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                        >
                          <option value={0}>0 (featured only)</option>
                          <option value={2}>2 cards</option>
                          <option value={3}>3 cards (default)</option>
                          <option value={4}>4 cards</option>
                          <option value={6}>6 cards</option>
                        </select>
                      </div>
                    )}

                    {section.id === 'writing' && (
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-console-dim">
                          Notes Shown on Home
                        </label>
                        <select
                          value={section.itemLimit ?? 4}
                          onChange={(e) =>
                            updateSection('writing', { itemLimit: Number(e.target.value) })
                          }
                          className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                        >
                          <option value={2}>2 notes</option>
                          <option value={4}>4 notes (default)</option>
                          <option value={6}>6 notes</option>
                          <option value={8}>8 notes</option>
                        </select>
                      </div>
                    )}

                    {section.id === 'contact' && (
                      <>
                        <div>
                          <label className="block font-mono text-[10px] uppercase text-console-dim">
                            Action Button Label
                          </label>
                          <input
                            value={section.primaryCtaLabel ?? ''}
                            onChange={(e) =>
                              updateSection('contact', { primaryCtaLabel: e.target.value })
                            }
                            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                          />
                        </div>
                        <div className="flex items-center pt-4">
                          <label className="flex items-center gap-2 font-mono text-xs text-console-muted">
                            <input
                              type="checkbox"
                              checked={section.showSocialLinks ?? true}
                              onChange={(e) =>
                                updateSection('contact', { showSocialLinks: e.target.checked })
                              }
                              className="accent-emerald"
                            />
                            Show social links
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Header & Navigation */}
      <section className="space-y-4 rounded-lg border border-console-line bg-console p-6">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
          Header &amp; Navigation
        </h2>

        <div className="flex flex-wrap gap-5 font-mono text-xs text-console-muted">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={layout.header.showHeadline}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  header: { ...prev.header, showHeadline: e.target.checked },
                }))
              }
              className="accent-emerald"
            />
            Show headline next to name
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={layout.header.showAvailability}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  header: { ...prev.header, showAvailability: e.target.checked },
                }))
              }
              className="accent-emerald"
            />
            Show availability pill
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={layout.header.showContactButton}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  header: { ...prev.header, showContactButton: e.target.checked },
                }))
              }
              className="accent-emerald"
            />
            Show Contact button
          </label>
        </div>

        <div className="max-w-xs">
          <label className="block font-mono text-[10px] uppercase text-console-dim">
            Contact Button Label
          </label>
          <input
            value={layout.header.contactButtonLabel}
            onChange={(e) =>
              setLayout((prev) => ({
                ...prev,
                header: { ...prev.header, contactButtonLabel: e.target.value },
              }))
            }
            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
          />
        </div>

        <div className="space-y-2 border-t border-console-line pt-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-console-dim">
              Navigation Links
            </span>
            <button
              type="button"
              onClick={() =>
                setLayout((prev) => ({
                  ...prev,
                  header: {
                    ...prev.header,
                    navItems: [
                      ...prev.header.navItems,
                      {
                        id: `link-${Date.now()}`,
                        label: 'New Link',
                        href: '/#work',
                        enabled: true,
                      },
                    ],
                  },
                }))
              }
              className="font-mono text-xs text-emerald hover:underline"
            >
              + Add Nav Link
            </button>
          </div>

          {layout.header.navItems.map((item, idx) => (
            <div key={item.id} className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() =>
                  setLayout((prev) => ({
                    ...prev,
                    header: {
                      ...prev.header,
                      navItems: moveItem(prev.header.navItems, idx, idx - 1),
                    },
                  }))
                }
                aria-label={`Move ${item.label} up`}
                className="rounded border border-console-line px-1.5 py-1 font-mono text-[10px] text-console-muted disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={idx === layout.header.navItems.length - 1}
                onClick={() =>
                  setLayout((prev) => ({
                    ...prev,
                    header: {
                      ...prev.header,
                      navItems: moveItem(prev.header.navItems, idx, idx + 1),
                    },
                  }))
                }
                aria-label={`Move ${item.label} down`}
                className="rounded border border-console-line px-1.5 py-1 font-mono text-[10px] text-console-muted disabled:opacity-30"
              >
                ↓
              </button>
              <input
                type="checkbox"
                checked={item.enabled}
                onChange={(e) => updateNavItem(idx, { enabled: e.target.checked })}
                aria-label={`Enable ${item.label}`}
                className="accent-emerald"
              />
              <input
                value={item.label}
                onChange={(e) => updateNavItem(idx, { label: e.target.value })}
                placeholder="Label"
                className="w-36 rounded border border-console-line bg-console-input px-2.5 py-1 text-xs text-console-text"
              />
              <input
                value={item.href}
                onChange={(e) => updateNavItem(idx, { href: e.target.value })}
                placeholder="/#work"
                className="min-w-0 flex-1 rounded border border-console-line bg-console-input px-2.5 py-1 font-mono text-xs text-console-text"
              />
              <button
                type="button"
                onClick={() =>
                  setLayout((prev) => ({
                    ...prev,
                    header: {
                      ...prev.header,
                      navItems: prev.header.navItems.filter((_, i) => i !== idx),
                    },
                  }))
                }
                className="font-mono text-xs text-danger hover:underline"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <section className="space-y-4 rounded-lg border border-console-line bg-console p-6">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
          Footer
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[10px] uppercase text-console-dim">
              Custom Footer Text (leave blank for dynamic © Year Name)
            </label>
            <input
              value={layout.footer.copyrightText}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  footer: { ...prev.footer, copyrightText: e.target.value },
                }))
              }
              placeholder={`© ${new Date().getFullYear()} ${ownerName}`}
              className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
            />
            {!layout.footer.copyrightText.trim() && (
              <p className="mt-1 font-mono text-[10px] text-console-dim">
                Public fallback: © {new Date().getFullYear()} {ownerName}
              </p>
            )}
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-console-dim">
              Back to Top Label
            </label>
            <div className="mt-1 flex items-center gap-3">
              <input
                type="checkbox"
                checked={layout.footer.showBackToTop}
                onChange={(e) =>
                  setLayout((prev) => ({
                    ...prev,
                    footer: { ...prev.footer, showBackToTop: e.target.checked },
                  }))
                }
                aria-label="Show back to top link"
                className="accent-emerald"
              />
              <input
                value={layout.footer.backToTopLabel}
                onChange={(e) =>
                  setLayout((prev) => ({
                    ...prev,
                    footer: { ...prev.footer, backToTopLabel: e.target.value },
                  }))
                }
                className="flex-1 rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-console-dim">
              Admin Console Link (/admin)
            </label>
            <div className="mt-1 flex items-center gap-3">
              <input
                type="checkbox"
                checked={layout.footer.showAdminLink ?? true}
                onChange={(e) =>
                  setLayout((prev) => ({
                    ...prev,
                    footer: { ...prev.footer, showAdminLink: e.target.checked },
                  }))
                }
                aria-label="Show admin console link in footer"
                className="accent-emerald"
              />
              <input
                value={layout.footer.adminLinkLabel ?? 'Console'}
                onChange={(e) =>
                  setLayout((prev) => ({
                    ...prev,
                    footer: { ...prev.footer, adminLinkLabel: e.target.value },
                  }))
                }
                placeholder="Console"
                className="flex-1 rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Writing Index Page */}
      <section className="space-y-4 rounded-lg border border-console-line bg-console p-6">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
          Writing Page (/writing)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[10px] uppercase text-console-dim">
              Eyebrow Label
            </label>
            <input
              value={layout.writingPage?.eyebrow ?? 'Writing'}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  writingPage: {
                    eyebrow: e.target.value,
                    heading: prev.writingPage?.heading ?? 'Notes, in public.',
                    subtitle: prev.writingPage?.subtitle ?? '',
                  },
                }))
              }
              className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-console-dim">
              Page Heading
            </label>
            <input
              value={layout.writingPage?.heading ?? 'Notes, in public.'}
              onChange={(e) =>
                setLayout((prev) => ({
                  ...prev,
                  writingPage: {
                    eyebrow: prev.writingPage?.eyebrow ?? 'Writing',
                    heading: e.target.value,
                    subtitle: prev.writingPage?.subtitle ?? '',
                  },
                }))
              }
              className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
            />
          </div>
        </div>
        <div>
          <label className="block font-mono text-[10px] uppercase text-console-dim">
            Subtitle
          </label>
          <input
            value={layout.writingPage?.subtitle ?? ''}
            onChange={(e) =>
              setLayout((prev) => ({
                ...prev,
                writingPage: {
                  eyebrow: prev.writingPage?.eyebrow ?? 'Writing',
                  heading: prev.writingPage?.heading ?? 'Notes, in public.',
                  subtitle: e.target.value,
                },
              }))
            }
            className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
          />
        </div>
      </section>
    </div>
  );
}
