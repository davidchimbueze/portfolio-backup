'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_SITE_IMAGE_SIZE_BYTES,
  MAX_SITE_RESUME_SIZE_BYTES,
  type SiteMediaKind,
  type SiteSettingsDTO,
} from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';
import { compressImage } from '@/lib/image-compression';

const PRIMARY_BUTTON =
  'inline-flex min-h-[36px] items-center gap-2 rounded border border-emerald/40 bg-emerald/15 px-3 py-1.5 font-mono text-[11px] text-emerald transition-colors hover:bg-emerald/25 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex min-h-[36px] items-center gap-2 rounded border border-console-line bg-console-elevated px-3 py-1.5 font-mono text-[11px] text-console-text transition-colors hover:border-emerald/50 hover:text-emerald disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'inline-flex min-h-[36px] items-center gap-2 rounded border border-console-line px-3 py-1.5 font-mono text-[11px] text-console-muted transition-colors hover:border-danger/50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-50';

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SiteMediaPanel() {
  const [avatarUrl, setAvatarUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [busy, setBusy] = useState<SiteMediaKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const ogInputRef = useRef<HTMLInputElement>(null);

  const loadSettings = useCallback(async () => {
    try {
      const data = await apiProxyFetch<SiteSettingsDTO>('admin/settings');
      setAvatarUrl(data.avatarUrl);
      setResumeUrl(data.resumeUrl);
      setOgImageUrl(data.ogImageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load site media');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const uploadSiteMedia = async (kind: SiteMediaKind, file: File) => {
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      if (kind === 'resume' && file.type !== 'application/pdf') {
        throw new Error('Choose a PDF file for the résumé.');
      }

      const prepared = kind === 'resume' ? file : await compressImage(file);
      const limit = kind === 'resume' ? MAX_SITE_RESUME_SIZE_BYTES : MAX_SITE_IMAGE_SIZE_BYTES;
      if (prepared.size > limit) {
        throw new Error(
          `That file is ${formatMegabytes(prepared.size)}. The ${
            kind === 'resume' ? 'résumé' : 'image'
          } limit is ${formatMegabytes(limit)}.`
        );
      }

      const presign = await apiProxyFetch<{ uploadUrl: string; objectKey: string }>(
        'admin/site-media/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            filename: prepared.name,
            mimeType: prepared.type,
            sizeBytes: prepared.size,
          }),
        }
      );

      const putResponse = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': prepared.type },
        body: prepared,
      });
      if (!putResponse.ok) throw new Error('Direct storage upload failed');

      const confirmed = await apiProxyFetch<{ url: string }>('admin/site-media', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          objectKey: presign.objectKey,
          filename: prepared.name,
          mimeType: prepared.type,
          sizeBytes: prepared.size,
        }),
      });

      if (kind === 'avatar') setAvatarUrl(confirmed.url);
      else if (kind === 'resume') setResumeUrl(confirmed.url);
      else setOgImageUrl(confirmed.url);
      setMessage('Site media updated and public manifest refreshed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(null);
    }
  };

  const removeSiteMedia = async (kind: SiteMediaKind) => {
    const noun = kind === 'avatar' ? 'portrait' : kind === 'resume' ? 'résumé' : 'social preview';
    if (!confirm(`Remove the ${noun} from the public site?`)) return;
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      await apiProxyFetch(`admin/site-media/${kind}`, { method: 'DELETE' });
      if (kind === 'avatar') setAvatarUrl('');
      else if (kind === 'resume') setResumeUrl('');
      else setOgImageUrl('');
      setMessage('Site media removed and public manifest refreshed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mt-8 border border-console-line bg-console p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Site media
          </h2>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-console-muted">
            These assets belong to the site, not to one project. The portrait appears in the hero.
            The résumé and social preview appear in the contact panel and link previews.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-3 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
          {message}
        </p>
      )}

      <div className="mt-4 grid gap-5 md:grid-cols-3">
        <div className="flex flex-col border border-console-line bg-console-bg/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-muted">Portrait</p>
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt="Current portrait"
              className="mt-3 aspect-[4/5] w-full rounded-sm border border-console-line object-cover"
            />
          ) : (
            <div className="mt-3 flex aspect-[4/5] w-full items-center justify-center rounded-sm border border-dashed border-console-line px-4 text-center font-mono text-[10px] leading-relaxed text-console-dim">
              No portrait uploaded
            </div>
          )}
          <p className="mt-2 font-mono text-[10px] text-console-dim">
            4:5 portrait. JPG, PNG, WebP, or AVIF. Resized to 1600px. Max 8 MB.
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => avatarInputRef.current?.click()}
              className={PRIMARY_BUTTON}
            >
              {busy === 'avatar' ? 'Uploading…' : avatarUrl ? 'Replace' : 'Upload'}
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void removeSiteMedia('avatar')}
                className={DANGER_BUTTON}
              >
                Remove
              </button>
            )}
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept={IMAGE_ACCEPT}
            disabled={busy !== null}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadSiteMedia('avatar', file);
              event.target.value = '';
            }}
            className="hidden"
          />
        </div>

        <div className="flex flex-col border border-console-line bg-console-bg/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-muted">Résumé</p>
          <div className="mt-3 flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-sm border border-console-line bg-console-input px-4 text-center">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-console-dim">PDF</span>
            <span className="font-mono text-[11px] text-console-muted">
              {resumeUrl ? 'Résumé uploaded' : 'No résumé uploaded'}
            </span>
          </div>
          <p className="mt-2 font-mono text-[10px] text-console-dim">
            {resumeUrl ? 'Linked from the contact panel. PDF. Max 10 MB.' : 'Upload a PDF to enable the public link. Max 10 MB.'}
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => resumeInputRef.current?.click()}
              className={PRIMARY_BUTTON}
            >
              {busy === 'resume' ? 'Uploading…' : resumeUrl ? 'Replace' : 'Upload'}
            </button>
            {resumeUrl && (
              <>
                <a href={resumeUrl} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
                  View
                </a>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void removeSiteMedia('resume')}
                  className={DANGER_BUTTON}
                >
                  Remove
                </button>
              </>
            )}
          </div>
          <input
            ref={resumeInputRef}
            type="file"
            accept="application/pdf"
            disabled={busy !== null}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadSiteMedia('resume', file);
              event.target.value = '';
            }}
            className="hidden"
          />
        </div>

        <div className="flex flex-col border border-console-line bg-console-bg/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-muted">
            Social preview
          </p>
          {ogImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={ogImageUrl}
              alt="Current social preview"
              className="mt-3 aspect-[1200/630] w-full rounded-sm border border-console-line object-cover"
            />
          ) : (
            <div className="mt-3 flex aspect-[1200/630] w-full items-center justify-center rounded-sm border border-dashed border-console-line px-4 text-center font-mono text-[10px] leading-relaxed text-console-dim">
              No social preview uploaded
            </div>
          )}
          <p className="mt-2 font-mono text-[10px] text-console-dim">
            1200 by 630 recommended. JPG, PNG, WebP, or AVIF. Max 8 MB.
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => ogInputRef.current?.click()}
              className={PRIMARY_BUTTON}
            >
              {busy === 'og' ? 'Uploading…' : ogImageUrl ? 'Replace' : 'Upload'}
            </button>
            {ogImageUrl && (
              <>
                <a href={ogImageUrl} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
                  View
                </a>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void removeSiteMedia('og')}
                  className={DANGER_BUTTON}
                >
                  Remove
                </button>
              </>
            )}
          </div>
          <input
            ref={ogInputRef}
            type="file"
            accept={IMAGE_ACCEPT}
            disabled={busy !== null}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadSiteMedia('og', file);
              event.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>
    </section>
  );
}
