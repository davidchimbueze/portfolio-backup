'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { AdminProjectDTO, GitHubRepoDTO, ProjectVisibility } from '@portfolio/shared';
import { AdminRepoTable } from '@/components/AdminRepoTable';
import { apiProxyFetch } from '@/lib/api';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<AdminProjectDTO[]>([]);
  const [repos, setRepos] = useState<GitHubRepoDTO[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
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

  const handleLoadRepos = async () => {
    setError(null);
    try {
      const data = await apiProxyFetch<{ repos: GitHubRepoDTO[] }>('admin/github/repos');
      setRepos(data.repos);
      if (data.repos[0]) setSelectedRepo(String(data.repos[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch GitHub App repositories');
    }
  };

  const handleConnectRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const repo = repos.find((r) => String(r.id) === selectedRepo);
    if (!repo) return;
    setError(null);
    try {
      const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await apiProxyFetch('admin/projects', {
        method: 'POST',
        body: JSON.stringify({
          githubRepoId: repo.id,
          githubFullName: repo.fullName,
          title: repo.name,
          slug: slug || `project-${repo.id}`,
          trackedBranches: [repo.defaultBranch],
        }),
      });
      setMessage(`Connected ${repo.fullName} as Private and queued initial backup.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect repository');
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

  const handleLogout = async () => {
    await apiProxyFetch('auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/admin/login');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Portfolio & Backup Management</h1>
          <p className="text-sm text-gray-600">Private owner console</p>
        </div>
        <nav className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/" className="min-h-[44px] inline-flex items-center px-2 text-blue-700 hover:underline">
            Public View
          </Link>
          <Link href="/admin/settings" className="min-h-[44px] inline-flex items-center px-2 text-blue-700 hover:underline">
            Site Settings
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] rounded border border-gray-300 px-3 py-1.5 text-gray-800 hover:bg-gray-100"
          >
            Logout
          </button>
        </nav>
      </header>

      <main id="main-content" className="mt-6 space-y-6">
        {error && (
          <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            {message}
          </div>
        )}

        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-gray-900">Connect GitHub Repository</h2>
            <button
              type="button"
              onClick={handleLoadRepos}
              className="min-h-[44px] rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-100"
            >
              Load GitHub App Repos
            </button>
          </div>
          {repos.length > 0 && (
            <form onSubmit={handleConnectRepo} className="mt-4 flex flex-wrap gap-3">
              <select
                value={selectedRepo}
                onChange={(e) => setSelectedRepo(e.target.value)}
                aria-label="Select GitHub repository"
                className="min-h-[44px] flex-1 rounded border border-gray-300 px-3 py-2 text-sm"
              >
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName} ({r.private ? 'Private' : 'Public'})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="min-h-[44px] rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
              >
                Connect & Backup
              </button>
            </form>
          )}
        </section>

        <AdminRepoTable
          projects={projects}
          busyId={busyId}
          onToggleVisibility={handleToggleVisibility}
          onSyncNow={handleSyncNow}
          onDownloadLatest={handleDownloadLatest}
        />
      </main>
    </div>
  );
}
