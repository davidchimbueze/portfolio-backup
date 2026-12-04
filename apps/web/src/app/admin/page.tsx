'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminProjectDTO, GitHubRepoDTO, ProjectVisibility } from '@portfolio/shared';
import { AdminRepoTable } from '@/components/AdminRepoTable';
import { apiProxyFetch } from '@/lib/api';

export default function AdminDashboardPage() {
  const [projects, setProjects] = useState<AdminProjectDTO[]>([]);
  const [repos, setRepos] = useState<GitHubRepoDTO[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<number, 'showcase' | 'backup_only'>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const list = await apiProxyFetch<AdminProjectDTO[]>('admin/projects');
      setProjects(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const connectedRepoIds = new Set(projects.map((p) => p.githubRepoId));

  const handleLoadRepos = async () => {
    setError(null);
    try {
      const data = await apiProxyFetch<{ repos: GitHubRepoDTO[] }>('admin/github/repos');
      setRepos(data.repos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch GitHub App repositories');
    }
  };

  const toggleRepoSelect = (repoId: number) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (next[repoId]) {
        delete next[repoId];
      } else {
        next[repoId] = 'showcase';
      }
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
      await loadData();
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
    if (!confirm(`Remove "${project.title}" and delete all stored backups & media from this platform?`)) {
      return;
    }
    setBusyId(project.id);
    setError(null);
    try {
      await apiProxyFetch(`admin/projects/${project.id}`, { method: 'DELETE' });
      setMessage(`Removed ${project.title} and deleted its backups.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  const publicCount = projects.filter((p) => p.visibility === 'public').length;
  const failedCount = projects.filter((p) => p.latestSnapshot?.status === 'failed').length;
  const healthyCount = projects.filter((p) => p.latestSnapshot?.status === 'completed').length;

  return (
    <main id="main-content" className="mx-auto max-w-5xl space-y-6">
      <header className="border-b border-[#232834] pb-4">
        <h1 className="text-2xl font-bold text-gray-50">Dashboard</h1>
        <p className="mt-1 font-mono text-xs text-gray-400">
          Backup health, repository imports, and portfolio visibility
        </p>
      </header>

      {/* Health Summary */}
      <dl className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-[#232834] bg-[#11141a] p-4">
          <dt className="font-mono text-[11px] uppercase text-gray-400">Connected Repos</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-gray-100">{projects.length}</dd>
        </div>
        <div className="rounded-lg border border-[#232834] bg-[#11141a] p-4">
          <dt className="font-mono text-[11px] uppercase text-gray-400">Public Projects</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-emerald-400">{publicCount}</dd>
        </div>
        <div className="rounded-lg border border-[#232834] bg-[#11141a] p-4">
          <dt className="font-mono text-[11px] uppercase text-gray-400">Healthy Backups</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-emerald-400">{healthyCount}</dd>
        </div>
        <div className="rounded-lg border border-[#232834] bg-[#11141a] p-4">
          <dt className="font-mono text-[11px] uppercase text-gray-400">Failed Backups</dt>
          <dd className={`mt-1 font-mono text-2xl font-bold ${failedCount > 0 ? 'text-red-400' : 'text-gray-400'}`}>
            {failedCount}
          </dd>
        </div>
      </dl>

      {error && (
        <div role="alert" className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {/* Smart Bulk Importer */}
      <section className="rounded-lg border border-[#232834] bg-[#11141a] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-100">Smart GitHub Importer</h2>
            <p className="font-mono text-xs text-gray-400">
              Pulls README, stack, languages, and images automatically on import
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadRepos}
            className="min-h-[40px] rounded border border-[#232834] bg-[#171b23] px-3.5 py-1.5 font-mono text-xs font-medium text-gray-200 hover:border-emerald-500/50"
          >
            Load GitHub App Repos
          </button>
        </div>

        {repos.length > 0 && (
          <div className="mt-4 space-y-3">
            <ul className="max-h-64 divide-y divide-[#232834] overflow-y-auto rounded border border-[#232834] bg-[#090b0e]">
              {repos.map((r) => {
                const alreadyConnected = connectedRepoIds.has(r.id);
                const mode = selectedIds[r.id];
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <label className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        disabled={alreadyConnected}
                        checked={Boolean(mode) || alreadyConnected}
                        onChange={() => toggleRepoSelect(r.id)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      <span className={alreadyConnected ? 'text-gray-500' : 'text-gray-200'}>
                        {r.fullName}
                      </span>
                      <span className="font-mono text-[11px] text-gray-500">
                        {r.private ? 'private' : 'public'} · {r.defaultBranch}
                      </span>
                    </label>
                    {alreadyConnected ? (
                      <span className="font-mono text-[11px] text-emerald-400">connected</span>
                    ) : mode ? (
                      <select
                        value={mode}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({
                            ...prev,
                            [r.id]: e.target.value as 'showcase' | 'backup_only',
                          }))
                        }
                        className="rounded border border-[#232834] bg-[#11141a] px-2 py-1 font-mono text-xs text-gray-200"
                      >
                        <option value="showcase">Showcase + Backup</option>
                        <option value="backup_only">Backup Only</option>
                      </select>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            {Object.keys(selectedIds).length > 0 && (
              <button
                type="button"
                disabled={importing}
                onClick={handleBulkImport}
                className="min-h-[42px] rounded bg-emerald-500 px-4 py-2 font-mono text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
              >
                {importing ? 'Importing…' : `Import ${Object.keys(selectedIds).length} Selected Repo(s)`}
              </button>
            )}
          </div>
        )}
      </section>

      <AdminRepoTable
        projects={projects}
        busyId={busyId}
        onToggleVisibility={handleToggleVisibility}
        onSyncNow={handleSyncNow}
        onDownloadLatest={handleDownloadLatest}
        onDeleteProject={handleDeleteProject}
      />
    </main>
  );
}
