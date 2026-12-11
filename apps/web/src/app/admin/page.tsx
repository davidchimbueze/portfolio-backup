'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminProjectDTO, GitHubRepoDTO, ProjectVisibility } from '@portfolio/shared';
import { AdminRepoTable } from '@/components/AdminRepoTable';
import { apiProxyFetch } from '@/lib/api';
import { projectCompleteness } from '@/lib/completeness';

export default function AdminDashboardPage() {
  const [projects, setProjects] = useState<AdminProjectDTO[]>([]);
  const [repos, setRepos] = useState<GitHubRepoDTO[]>([]);
  const [repoCounts, setRepoCounts] = useState({ available: 0, connected: 0, total: 0 });
  const [repoLoading, setRepoLoading] = useState(true);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoQuery, setRepoQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<number, 'showcase' | 'backup_only'>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const list = await apiProxyFetch<AdminProjectDTO[]>('admin/projects');
      setProjects(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    }
  }, []);

  const loadRepos = useCallback(async () => {
    setRepoLoading(true);
    try {
      const data = await apiProxyFetch<{
        repos: GitHubRepoDTO[];
        availableCount?: number;
        connectedCount?: number;
        totalCount?: number;
      }>('admin/github/repos');
      setRepos(data.repos);
      setRepoCounts({
        available: data.availableCount ?? data.repos.length,
        connected: data.connectedCount ?? 0,
        total: data.totalCount ?? data.repos.length,
      });
      setRepoError(null);
    } catch (err) {
      setRepoError(
        err instanceof Error ? err.message : 'Failed to fetch GitHub App repositories'
      );
    } finally {
      setRepoLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadRepos();
  }, [loadData, loadRepos]);

  const filteredRepos = useMemo(() => {
    const needle = repoQuery.trim().toLowerCase();
    if (!needle) return repos;
    return repos.filter((repo) => repo.fullName.toLowerCase().includes(needle));
  }, [repos, repoQuery]);

  const toggleRepoSelect = (repoId: number) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (next[repoId]) delete next[repoId];
      else next[repoId] = 'showcase';
      return next;
    });
  };

  const handleBulkImport = async () => {
    const entries = Object.entries(selectedIds);
    if (entries.length === 0) return;
    setImporting(true);
    setError(null);
    setMessage(null);
    try {
      const payload = entries
        .map(([idStr, mode]) => {
          const repo = repos.find((r) => r.id === Number(idStr));
          if (!repo) return null;
          return {
            githubRepoId: repo.id,
            githubFullName: repo.fullName,
            defaultBranch: repo.defaultBranch,
            mode,
          };
        })
        .filter(Boolean);

      await apiProxyFetch('admin/projects/bulk', {
        method: 'POST',
        body: JSON.stringify({ repos: payload }),
      });
      setSelectedIds({});
      setMessage(`Imported ${payload.length} repository(ies) and queued initial backups.`);
      await Promise.all([loadData(), loadRepos()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleToggleVisibility = async (project: AdminProjectDTO, next: ProjectVisibility) => {
    setBusyId(project.id);
    setError(null);
    try {
      await apiProxyFetch(`admin/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ visibility: next }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visibility update failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncNow = async (projectId: string) => {
    setBusyId(projectId);
    setError(null);
    try {
      await apiProxyFetch(`admin/projects/${projectId}/sync`, { method: 'POST' });
      setMessage('Backup job queued.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync trigger failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setError(null);
    setMessage(null);
    try {
      await Promise.all(
        projects.map((p) => apiProxyFetch(`admin/projects/${p.id}/sync`, { method: 'POST' }).catch(() => undefined))
      );
      setMessage('Backup jobs queued for all connected repositories.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const handleDownloadLatest = async (snapshotId: string) => {
    setError(null);
    try {
      const { downloadUrl } = await apiProxyFetch<{ downloadUrl: string }>(
        `admin/snapshots/${snapshotId}/download`
      );
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleDeleteProject = async (project: AdminProjectDTO) => {
    if (!confirm(`Remove "${project.title}" and delete all stored backups & media from this platform?`)) return;
    setBusyId(project.id);
    setError(null);
    try {
      await apiProxyFetch(`admin/projects/${project.id}`, { method: 'DELETE' });
      setMessage(`Removed ${project.title} and deleted its backups.`);
      await Promise.all([loadData(), loadRepos()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const published = projects.filter((p) => p.publishState === 'published').length;
    const healthy = projects.filter((p) => p.latestSnapshot?.status === 'completed').length;
    const failed = projects.filter((p) => p.latestSnapshot?.status === 'failed').length;
    const withSnap = projects
      .map((p) => ({ title: p.title, bytes: p.latestSnapshot?.sizeBytes ?? 0 }))
      .filter((p) => p.bytes > 0)
      .sort((a, b) => b.bytes - a.bytes);
    const total = withSnap.reduce((a, b) => a + b.bytes, 0);
    const snapshotCount = projects.reduce((a, p) => a + (p.snapshotCount ?? 0), 0);
    const avgComplete = projects.length
      ? Math.round(projects.reduce((a, p) => a + projectCompleteness(p).score, 0) / projects.length)
      : 0;
    return { published, healthy, failed, withSnap, total, snapshotCount, avgComplete };
  }, [projects]);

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
          <button
            type="button"
            onClick={handleSyncAll}
            className="min-h-[38px] rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg transition-colors hover:bg-emerald/90"
          >
            Sync all
          </button>
          <a
            href="#importer"
            className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
          >
            + Import repos
          </a>
        </div>
      </header>

      {(error || message) && (
        <div className="mt-5 space-y-2">
          {error && (
            <p role="alert" className="border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
              {error}
            </p>
          )}
          {message && (
            <p className="border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">{message}</p>
          )}
        </div>
      )}

      {/* Stats */}
      <dl className="mt-8 grid gap-px overflow-hidden border border-console-line bg-console-line sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Connected repos" value={projects.length} note="all tracked" />
        <Stat label="Published projects" value={stats.published} note={`${projects.length - stats.published} still drafts`} tone={stats.published === 0 ? 'amber' : 'emerald'} />
        <Stat label="Healthy backups" value={stats.healthy} note={`${stats.avgComplete}% avg. complete`} tone="emerald" />
        <Stat label="Failed backups" value={stats.failed} note={stats.failed === 0 ? 'none in 30 days' : 'needs attention'} tone={stats.failed > 0 ? 'danger' : 'dim'} />
      </dl>

      {/* Volume + importer */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="volume-heading" className="border border-console-line bg-console p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="volume-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
              Latest backup volume / by repository
            </h2>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-emerald">
              {stats.total > 0 && stats.withSnap[0] ? pct(stats.withSnap[0].bytes, stats.total) : 0}% in{' '}
              {stats.withSnap[0]?.title ?? '—'}
            </span>
          </div>

          <p className="mt-4 font-display text-[2.6rem] leading-none text-console-text">
            {formatBytes(stats.total)}
          </p>
          <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.14em] text-console-dim">
            Across {stats.withSnap.length} repositories with a stored bundle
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

        <section id="importer" aria-labelledby="importer-heading" className="border border-console-line bg-console p-5">
          <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-emerald">Smart importer</p>
          <h2 id="importer-heading" className="mt-3 font-display text-[1.9rem] leading-tight text-console-text">
            Pull repos, not forms.
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-console-muted">
            Reads README, stack, languages and images on import, then backs up the default branch. Only repositories
            that are not yet connected are listed.
          </p>

          <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.14em] text-console-dim">
            {repoLoading
              ? 'Loading available repositories…'
              : `${repoCounts.available} available · ${repoCounts.connected} connected`}
          </p>

          {repoError && (
            <p role="alert" className="mt-3 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[9px] text-danger">
              {repoError}
            </p>
          )}

          {repoCounts.available > 0 && (
            <input
              type="search"
              value={repoQuery}
              onChange={(event) => setRepoQuery(event.target.value)}
              placeholder="Filter repositories"
              aria-label="Filter available repositories"
              className="mt-3 w-full rounded-[2px] border border-console-line bg-console-input px-2.5 py-2 font-mono text-[10px] text-console-text placeholder:text-console-dim focus:border-console-focus focus:outline-none"
            />
          )}

          {!repoLoading && repoCounts.available === 0 && !repoError ? (
            <p className="mt-4 border border-dashed border-console-line px-4 py-6 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
              {repoCounts.total === 0
                ? 'No repositories found in this installation.'
                : 'Every repository in this installation is already imported.'}
            </p>
          ) : filteredRepos.length > 0 ? (
            <div className="mt-3">
              <ul className="max-h-56 divide-y divide-console-line overflow-y-auto border border-console-line">
                {filteredRepos.map((repo) => {
                  const mode = selectedIds[repo.id];
                  return (
                    <li key={repo.id} className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <label className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(mode)}
                          onChange={() => toggleRepoSelect(repo.id)}
                          className="h-3.5 w-3.5 accent-emerald"
                        />
                        <span className="truncate font-mono text-[9.5px] text-console-muted">
                          {repo.fullName}
                        </span>
                      </label>
                      {mode && (
                        <select
                          value={mode}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({
                              ...prev,
                              [repo.id]: e.target.value as 'showcase' | 'backup_only',
                            }))
                          }
                          className="shrink-0 border border-console-line bg-console px-1 py-0.5 font-mono text-[8px] text-console-muted"
                          aria-label={`Import mode for ${repo.fullName}`}
                        >
                          <option value="showcase">Showcase</option>
                          <option value="backup_only">Backup only</option>
                        </select>
                      )}
                    </li>
                  );
                })}
              </ul>

              {Object.keys(selectedIds).length > 0 && (
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleBulkImport}
                  className="mt-3 min-h-[36px] w-full rounded-[2px] bg-emerald px-3 py-2 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-console-bg disabled:opacity-50"
                >
                  {importing ? 'Importing…' : `Import ${Object.keys(selectedIds).length} selected`}
                </button>
              )}
            </div>
          ) : (
            repos.length > 0 && (
              <p className="mt-3 border border-dashed border-console-line px-4 py-4 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                No repositories match “{repoQuery}”.
              </p>
            )
          )}
        </section>
      </div>

      {/* Repositories */}
      <section id="repositories" aria-labelledby="repos-heading" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3">
          <h2 id="repos-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Repositories
          </h2>
          <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
            {projects.length} total ·{' '}
            {projects.filter((p) => p.visibility === 'public').length} public ·{' '}
            {projects.filter((p) => p.publishState === 'published').length} published
          </p>
        </div>
        <AdminRepoTable
          projects={projects}
          busyId={busyId}
          onToggleVisibility={handleToggleVisibility}
          onSyncNow={handleSyncNow}
          onDownloadLatest={handleDownloadLatest}
          onDeleteProject={handleDeleteProject}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
          <span>
            Showing {projects.length} of {projects.length} repositories
          </span>
          <Link href="/admin/snapshots" className="text-emerald transition-colors hover:text-console-text">
            Snapshot ledger →
          </Link>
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
