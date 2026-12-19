'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminProjectDTO, AdminSnapshotRowDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';
import { projectCompleteness } from '@/lib/completeness';

export default function AdminDashboardPage() {
  const [projects, setProjects] = useState<AdminProjectDTO[]>([]);
  const [snapshots, setSnapshots] = useState<AdminSnapshotRowDTO[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [list, snapList] = await Promise.all([
        apiProxyFetch<AdminProjectDTO[]>('admin/projects'),
        apiProxyFetch<AdminSnapshotRowDTO[]>('admin/snapshots'),
      ]);
      setProjects(list);
      setSnapshots(snapList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const published = projects.filter((p) => p.publishState === 'published').length;
    const healthy = projects.filter((p) => p.latestSnapshot?.status === 'completed').length;
    const failed = projects.filter((p) => p.latestSnapshot?.status === 'failed').length;
    const withSnap = projects
      .map((p) => ({ title: p.title, bytes: p.latestSnapshot?.sizeBytes ?? 0 }))
      .filter((p) => p.bytes > 0)
      .sort((a, b) => b.bytes - a.bytes);
    const latestTotalBytes = withSnap.reduce((a, b) => a + b.bytes, 0);
    const totalStoredBytes = snapshots.reduce((a, s) => a + (s.sizeBytes ?? 0), 0);
    const snapshotCount = snapshots.length || projects.reduce((a, p) => a + (p.snapshotCount ?? 0), 0);
    const avgComplete = projects.length
      ? Math.round(projects.reduce((a, p) => a + projectCompleteness(p).score, 0) / projects.length)
      : 0;
    return {
      published,
      healthy,
      failed,
      withSnap,
      total: latestTotalBytes,
      totalStoredBytes,
      snapshotCount,
      avgComplete,
    };
  }, [projects, snapshots]);

  return (
    <main id="main-content" className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">System overview.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {projects.length} repositories · {stats.published} published · {stats.snapshotCount} snapshots · {stats.failed} failures
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/repositories"
            className="min-h-[38px] inline-flex items-center rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg transition-colors hover:bg-emerald/90"
          >
            Open repositories →
          </Link>
        </div>
      </header>

      {error && (
        <div className="mt-5">
          <p role="alert" className="border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
            {error}
          </p>
        </div>
      )}

      {/* Stats */}
      <dl className="mt-8 grid gap-px overflow-hidden border border-console-line bg-console-line sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Connected repos" value={projects.length} note="all tracked" />
        <Stat label="Published projects" value={stats.published} note={`${projects.length - stats.published} still drafts`} tone={stats.published === 0 ? 'amber' : 'emerald'} />
        <Stat label="Healthy backups" value={stats.healthy} note={`${stats.avgComplete}% avg. complete`} tone="emerald" />
        <Stat label="Failed backups" value={stats.failed} note={stats.failed === 0 ? 'none in 30 days' : 'needs attention'} tone={stats.failed > 0 ? 'danger' : 'dim'} />
      </dl>

      {/* Volume */}
      <section aria-labelledby="volume-heading" className="mt-8 border border-console-line bg-console p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="volume-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Backup volume / stored &amp; latest by repository
          </h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-emerald">
            {stats.total > 0 && stats.withSnap[0] ? pct(stats.withSnap[0].bytes, stats.total) : 0}% of latest in{' '}
            {stats.withSnap[0]?.title ?? '—'}
          </span>
        </div>

        <p className="mt-4 font-display text-[2.6rem] leading-none text-console-text">
          {formatBytes(stats.totalStoredBytes)}
        </p>
        <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.14em] text-console-dim">
          Across {stats.snapshotCount} stored snapshots · {formatBytes(stats.total)} latest across {stats.withSnap.length} repositories
        </p>

        <div className="mt-6">
          {stats.withSnap.length === 0 ? (
            <p className="border border-dashed border-console-line px-4 py-6 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
              No stored bundles yet
            </p>
          ) : (
            <>
              <div className="flex h-[22px] w-full overflow-hidden" role="img" aria-label="Storage volume by repository">
                {stats.withSnap.map((repo, i) => (
                  <span
                    key={repo.title}
                    className={i === 0 ? 'bg-accent' : i === 1 ? 'bg-emerald' : i === 2 ? 'bg-amber' : i === 3 ? 'bg-console-muted' : 'bg-console-line'}
                    style={{ width: `${(repo.bytes / stats.total) * 100}%` }}
                    title={`${repo.title} — ${formatBytes(repo.bytes)}`}
                  />
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
                <span>{stats.withSnap[0]?.title} {pct(stats.withSnap[0]?.bytes ?? 0, stats.total)}%</span>
                <span>
                  {stats.withSnap.length - 1} other {stats.withSnap.length - 1 === 1 ? 'repository' : 'repositories'} ·{' '}
                  {formatBytes(stats.total - (stats.withSnap[0]?.bytes ?? 0))}
                </span>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function Stat({
  label,
  value,
  note,
  tone = 'text',
}: {
  label: string;
  value: number;
  note: string;
  tone?: 'text' | 'emerald' | 'amber' | 'danger' | 'dim';
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald'
      : tone === 'amber'
        ? 'text-amber'
        : tone === 'danger'
          ? 'text-danger'
          : tone === 'dim'
            ? 'text-console-muted'
            : 'text-console-text';
  return (
    <div className="bg-console p-4">
      <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-console-dim">{label}</dt>
      <dd className={`mt-2 font-display text-[2.1rem] leading-none ${toneClass}`}>{value}</dd>
      <dd className="mt-2 font-mono text-[8.5px] uppercase tracking-[0.12em] text-console-dim">{note}</dd>
    </div>
  );
}

function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / 1_000_000;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}
