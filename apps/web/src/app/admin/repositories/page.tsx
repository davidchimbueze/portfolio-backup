'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminProjectDTO,
  GitHubRepoDTO,
  ProjectVisibility,
  SiteSettingsDTO,
} from '@portfolio/shared';
import { AdminRepoTable } from '@/components/AdminRepoTable';
import { apiProxyFetch } from '@/lib/api';

export default function AdminRepositoriesPage() {
  const [projects, setProjects] = useState<AdminProjectDTO[]>([]);
  const [repos, setRepos] = useState<GitHubRepoDTO[]>([]);
  const [repoCounts, setRepoCounts] = useState({ available: 0, connected: 0, total: 0 });
  const [repoLoading, setRepoLoading] = useState(true);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoQuery, setRepoQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<number, 'showcase' | 'backup_only'>>({});
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [installationId, setInstallationId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const list = await apiProxyFetch<AdminProjectDTO[]>('admin/projects');
      setProjects(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repositories');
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

  useEffect(() => {
    apiProxyFetch<SiteSettingsDTO & { githubInstallationId: number | null }>('admin/settings')
      .then((data) =>
        setInstallationId(data.githubInstallationId ? String(data.githubInstallationId) : '')
      )
      .catch(() => setInstallationId(''));
  }, []);

  useEffect(() => {
    if (!importModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImportModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importModalOpen]);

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

  const allVisibleSelected =
    filteredRepos.length > 0 && filteredRepos.every((repo) => Boolean(selectedIds[repo.id]));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const repo of filteredRepos) delete next[repo.id];
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const repo of filteredRepos) {
          if (!next[repo.id]) next[repo.id] = 'showcase';
        }
        return next;
      });
    }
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
      setRepoQuery('');
      setImportModalOpen(false);
      setMessage(`Imported ${payload.length} ${payload.length === 1 ? 'repository' : 'repositories'} and queued initial backups.`);
      await Promise.all([loadData(), loadRepos()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleSyncAll = async () => {
    setError(null);
    setMessage(null);
    const results = await Promise.allSettled(
      projects.map((p) => apiProxyFetch(`admin/projects/${p.id}/sync`, { method: 'POST' }))
    );
    const succeeded = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - succeeded;
    if (failed > 0) {
      setError(`Queued sync for ${succeeded} repositories; ${failed} failed.`);
    } else {
      setMessage(`Queued manual backup sync for ${succeeded} repositories.`);
    }
    await loadData();
  };

  const handleSyncNow = async (projectId: string) => {
    setBusyId(projectId);
    setError(null);
    try {
      await apiProxyFetch(`admin/projects/${projectId}/sync`, { method: 'POST' });
      setMessage('Backup job queued.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setBusyId(null);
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
      setMessage(`${project.title} marked ${next}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visibility update failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadLatest = async (snapshotId: string) => {
    setError(null);
    try {
      const data = await apiProxyFetch<{ downloadUrl: string }>(`admin/snapshots/${snapshotId}/download`);
      window.open(data.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleDeleteProject = async (project: AdminProjectDTO) => {
    if (!confirm(`Delete "${project.title}" from the portfolio and purge all stored backup bundles?`)) {
      return;
    }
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

  const selectedCount = Object.keys(selectedIds).length;

  return (
    <main id="main-content" className="mx-auto max-w-[1200px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[2.4rem] leading-none text-console-text">Repositories.</h1>
            {installationId && (
              <Link
                href="/admin/site/integrations"
                className="inline-flex items-center gap-1.5 rounded border border-console-line bg-console px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden="true" />
                GitHub App #{installationId} · Settings →
              </Link>
            )}
          </div>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {projects.length} total · {projects.filter((p) => p.visibility === 'public').length} public ·{' '}
            {projects.filter((p) => p.publishState === 'published').length} published
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="min-h-[38px] rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg transition-colors hover:bg-emerald/90"
          >
            + Import Repositories{!repoLoading && repoCounts.available > 0 ? ` (${repoCounts.available})` : ''}
          </button>
          <button
            type="button"
            onClick={handleSyncAll}
            className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
          >
            Sync all
          </button>
          <Link
            href="/admin"
            className="min-h-[38px] inline-flex items-center rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
          >
            ← Overview
          </Link>
        </div>
      </header>

      {(error || message) && (
        <div className="space-y-2">
          {error && (
            <p role="alert" className="border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
              {error}
            </p>
          )}
          {message && (
            <p className="border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
              {message}
            </p>
          )}
        </div>
      )}

      {installationId === '' && (
        <section aria-labelledby="setup-connection-heading" className="flex flex-wrap items-center justify-between gap-4 border border-amber/40 bg-amber/10 p-4">
          <div>
            <h2 id="setup-connection-heading" className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-amber">
              GitHub App not linked
            </h2>
            <p className="mt-1 text-xs text-console-muted">
              Set your GitHub App Installation ID in Site Settings to pull and back up repositories.
            </p>
          </div>
          <Link
            href="/admin/site/integrations"
            className="rounded border border-amber/50 bg-console px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-amber hover:bg-amber/10"
          >
            Configure Integration →
          </Link>
        </section>
      )}

      {/* Repositories Table */}
      <section aria-labelledby="repos-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3">
          <h2 id="repos-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Connected repositories
          </h2>
          <Link href="/admin/snapshots" className="font-mono text-[8px] uppercase tracking-[0.12em] text-emerald transition-colors hover:text-console-text">
            Backup ledger →
          </Link>
        </div>
        <AdminRepoTable
          projects={projects}
          busyId={busyId}
          onToggleVisibility={handleToggleVisibility}
          onSyncNow={handleSyncNow}
          onDownloadLatest={handleDownloadLatest}
          onDeleteProject={handleDeleteProject}
        />
      </section>

      {/* Import Repositories Modal */}
      {importModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="importer-modal-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportModalOpen(false);
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-console-line bg-console shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-console-line px-6 py-4">
              <div>
                <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-emerald">
                  Smart importer
                </p>
                <h2 id="importer-modal-heading" className="mt-1 font-display text-2xl leading-tight text-console-text">
                  Pull Repositories
                </h2>
                <p className="mt-1 text-xs text-console-muted">
                  Reads README, stack, languages, and images on import, then backs up the default branch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded border border-console-line px-2.5 py-1 font-mono text-xs text-console-muted hover:text-console-text"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line bg-console-bg/40 px-6 py-3">
              <input
                type="search"
                value={repoQuery}
                onChange={(e) => setRepoQuery(e.target.value)}
                placeholder="Filter available repositories…"
                aria-label="Filter available repositories"
                className="min-w-[220px] flex-1 rounded border border-console-line bg-console-input px-3 py-1.5 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-focus focus:outline-none"
              />
              <div className="flex items-center gap-3 font-mono text-[10px] text-console-dim">
                <span>
                  {repoLoading
                    ? 'Loading…'
                    : `${repoCounts.available} available · ${repoCounts.connected} connected`}
                </span>
                {filteredRepos.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="rounded border border-console-line px-2.5 py-1 text-console-muted hover:border-emerald/50 hover:text-emerald"
                  >
                    {allVisibleSelected ? 'Clear' : 'Select all'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {repoError && (
                <p role="alert" className="mb-3 rounded border border-danger/40 bg-danger/10 p-3 font-mono text-xs text-danger">
                  {repoError}
                </p>
              )}

              {repoLoading ? (
                <p className="py-10 text-center font-mono text-xs text-console-dim">
                  Fetching repositories from GitHub…
                </p>
              ) : repoCounts.available === 0 && !repoError ? (
                <p className="rounded border border-dashed border-console-line px-4 py-10 text-center font-mono text-xs text-console-dim">
                  {repoCounts.total === 0
                    ? 'No repositories found in this installation.'
                    : 'Every repository in this installation is already imported.'}
                </p>
              ) : filteredRepos.length === 0 ? (
                <p className="rounded border border-dashed border-console-line px-4 py-10 text-center font-mono text-xs text-console-dim">
                  No repositories match “{repoQuery}”.
                </p>
              ) : (
                <ul className="divide-y divide-console-line rounded border border-console-line">
                  {filteredRepos.map((repo) => {
                    const mode = selectedIds[repo.id];
                    return (
                      <li
                        key={repo.id}
                        className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                          mode ? 'bg-emerald/5' : 'hover:bg-console-elevated/40'
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={Boolean(mode)}
                            onChange={() => toggleRepoSelect(repo.id)}
                            className="h-4 w-4 accent-emerald"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs text-console-text">
                              {repo.fullName}
                            </p>
                            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">
                              Branch: {repo.defaultBranch}
                            </p>
                          </div>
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
                            aria-label={`Import mode for ${repo.fullName}`}
                            className="shrink-0 rounded border border-console-line bg-console-input px-2 py-1 font-mono text-[10px] text-console-text"
                          >
                            <option value="showcase">Showcase</option>
                            <option value="backup_only">Backup only</option>
                          </select>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-console-line bg-console-bg/40 px-6 py-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
                {selectedCount} {selectedCount === 1 ? 'repository' : 'repositories'} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="rounded border border-console-line px-3.5 py-2 font-mono text-xs text-console-muted hover:text-console-text"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing || selectedCount === 0}
                  onClick={handleBulkImport}
                  className="rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg transition-colors hover:bg-emerald/90 disabled:opacity-40"
                >
                  {importing ? 'Importing…' : `Import ${selectedCount > 0 ? selectedCount : ''} Selected`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
