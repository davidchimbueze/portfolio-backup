'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminMediaRowDTO } from '@portfolio/shared';
import { SiteMediaPanel } from '@/components/admin/SiteMediaPanel';
import { apiProxyFetch } from '@/lib/api';

type Row = AdminMediaRowDTO;

export default function MediaPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiProxyFetch<Row[]>('admin/media');
      setRows(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load media');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    const bytes = rows.reduce((a, r) => a + (r.sizeBytes ?? 0), 0);
    const publicCount = rows.filter((r) => r.publicUrl).length;
    const covers = rows.filter((r) => r.isPublicCover).length;
    return { bytes, publicCount, covers };
  }, [rows]);

  return (
    <main id="main-content" className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">Media library.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {rows.length} assets · {totals.publicCount} public · {totals.covers} covers · {formatBytes(totals.bytes)}
          </p>
        </div>
        <Link
          href="/admin/repositories"
          className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
        >
          Add from a repository →
        </Link>
      </header>

      <SiteMediaPanel />

      {error && (
        <p role="alert" className="mt-5 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-8 border border-console-line bg-console px-5 py-12 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
          Loading assets…
        </p>
      ) : rows.length === 0 ? (
        <section className="mt-8 border border-console-line bg-console">
          <div className="border-b border-console-line px-5 py-4">
            <h2 className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">Project media</h2>
          </div>
          <div className="px-5 py-16 text-center">
            <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">0 assets</p>
            <p className="mt-3 font-display text-2xl italic text-console-muted">No media yet.</p>
            <p className="mx-auto mt-3 max-w-md text-[13px] leading-relaxed text-console-muted">
              Covers and gallery images are attached per project. Open a repository, upload an image, and
              mark it as the public cover.
            </p>
            <Link
              href="/admin/repositories"
              className="mt-6 inline-flex min-h-[38px] items-center rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg"
            >
              Open repositories
            </Link>
          </div>
        </section>
      ) : (
        <section className="mt-8">
          <div className="flex items-baseline justify-between pb-3">
            <h2 className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">Project media</h2>
            <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
              {rows.length} assets
            </span>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((asset) => (
              <li key={asset.id} className="border border-console-line bg-console">
                <div className="relative aspect-[3/2] border-b border-console-line bg-console-elevated">
                  {asset.publicUrl && asset.mimeType.startsWith('image/') ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.publicUrl}
                      alt={asset.altText || asset.filename}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
                      <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-console-dim">
                        {asset.mimeType}
                      </span>
                      <span className="font-mono text-[9px] text-console-muted">
                        {asset.publicUrl ? 'Preview unavailable' : 'Private — no public copy'}
                      </span>
                    </div>
                  )}
                  {asset.isPublicCover && (
                    <span className="absolute left-2 top-2 bg-emerald px-2 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.1em] text-console-bg">
                      Cover
                    </span>
                  )}
                </div>
                <div className="px-4 py-3">
                  <p className="truncate text-[12px] text-console-text">{asset.filename}</p>
                  <p className="mt-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-console-dim">
                    {asset.projectTitle} · {asset.role} · {formatBytes(asset.sizeBytes)}
                  </p>
                  {asset.caption && <p className="mt-1 line-clamp-2 text-[11px] text-console-muted">{asset.caption}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / 1_000_000;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
}
