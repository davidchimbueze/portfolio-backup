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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [installationId, setInstallationId] = useState('');
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);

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
      .catch(() => undefined);
  }, []);

  const saveConnection = async (event: React.FormEvent) => {
    event.preventDefault();
    setConnectionMessage(null);
    setError(null);
    const trimmed = installationId.trim();
    const parsed = trimmed ? Number(trimmed) : null;
    if (parsed !== null && (!Number.isInteger(parsed) || parsed <= 0)) {
      setError('Enter a positive whole number for the installation ID, or leave it blank.');
      return;
    }
    setConnectionBusy(true);
    try {
      await apiProxyFetch('admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ githubInstallationId: parsed }),
      });
      setConnectionMessage('GitHub connection saved. Repository lists will use the new installation.');
      await loadRepos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the GitHub connection');
    } finally {
      setConnectionBusy(false);
    }
  };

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
      setMessage(`Imported ${payload.length} repositories and queued initial backups.`);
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
    try {
      await Promise.all(
        projects.map((p) => apiProxyFetch(`admin/projects/${p.id}/sync`, { method: 'POST' }))
      );
      setMessage(`Queued manual backup sync for ${projects.length} repositories.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync all failed');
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

  return (
    <main id="main-content" className="mx-auto max-w-[1200px] space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">Repositories.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {projects.length} total · {projects.filter((p) => p.visibility === 'public').length} public ·{' '}
            {projects.filter((p) => p.publishState === 'published').length} published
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
            <p className="border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">{message}</p>
          )}
        </div>
      )}

      <section aria-labelledby="connection-heading" className="border border-console-line bg-console p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="connection-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
              GitHub connection
            </h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-console-muted">
              The installation ID links this console to your GitHub App. The API normally discovers it
              during setup. Set it here when you move to a new installation.
            </p>
          </div>
          <form onSubmit={saveConnection} className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="installationId" className="block font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
                Installation ID
              </label>
              <input
                id="installationId"
                value={installationId}
                onChange={(event) => setInstallationId(event.target.value)}
                placeholder="12345678"
                inputMode="numeric"
                className="mt-1 w-48 rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={connectionBusy}
              className="min-h-[38px] rounded border border-console-line bg-console-elevated px-3.5 py-1.5 font-mono text-xs text-console-text transition-colors hover:border-emerald/50 hover:text-emerald disabled:opacity-50"
            >
              {connectionBusy ? 'Saving…' : 'Save connection'}
            </button>
          </form>
        </div>
        {connectionMessage && (
          <p className="mt-3 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
            {connectionMessage}
          </p>
        )}
      </section>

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

      {/* GitHub Smart Importer */}
      <section id="importer" aria-labelledby="importer-heading" className="border border-console-line bg-console p-5">
        <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-emerald">Smart importer</p>
        <h2 id="importer-heading" className="mt-3 font-display text-[1.9rem] leading-tight text-console-text">
          Pull repos, not forms.
        </h2>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-console-muted">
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
            className="mt-3 w-full max-w-md rounded-[2px] border border-console-line bg-console-input px-2.5 py-2 font-mono text-[10px] text-console-text placeholder:text-console-dim focus:border-console-focus focus:outline-none"
          />
        )}

        {!repoLoading && repoCounts.available === 0 && !repoError ? (
          <p className="mt-4 border border-dashed border-console-line px-4 py-6 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
            {repoCounts.total === 0
              ? 'No repositories found in this installation.'
              : 'Every repository in this installation is already imported.'}
          </p>
        ) : filteredRepos.length > 0 ? (
          <div className="mt-3 max-w-2xl">
            <ul className="max-h-64 divide-y divide-console-line overflow-y-auto border border-console-line">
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
    </main>
  );
}
