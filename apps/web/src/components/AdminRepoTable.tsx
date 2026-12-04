'use client';

import Link from 'next/link';
import type { AdminProjectDTO, ProjectVisibility } from '@portfolio/shared';
import { VisibilityToggle } from './VisibilityToggle';

interface AdminRepoTableProps {
  projects: AdminProjectDTO[];
  busyId: string | null;
  onToggleVisibility: (project: AdminProjectDTO, next: ProjectVisibility) => void;
  onSyncNow: (projectId: string) => void;
  onDownloadLatest: (snapshotId: string) => void;
}

export function AdminRepoTable({
  projects,
  busyId,
  onToggleVisibility,
  onSyncNow,
  onDownloadLatest,
}: AdminRepoTableProps) {
  if (projects.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-600">
        No repositories connected yet. Connect a repository from your GitHub App installation above.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-600">
          <tr>
            <th className="px-4 py-3">Project</th>
            <th className="px-4 py-3">Visibility</th>
            <th className="px-4 py-3">Tracked Branches</th>
            <th className="px-4 py-3">Last Backup</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {projects.map((project) => {
            const snap = project.latestSnapshot;
            const isBusy = busyId === project.id;
            return (
              <tr key={project.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="font-medium text-gray-900 hover:underline"
                  >
                    {project.title}
                  </Link>
                  <div className="text-xs text-gray-500">{project.githubFullName}</div>
                </td>
                <td className="px-4 py-3">
                  <VisibilityToggle
                    value={project.visibility}
                    disabled={isBusy}
                    onChange={(next) => onToggleVisibility(project, next)}
                  />
                </td>
                <td className="px-4 py-3 text-xs text-gray-700">
                  {project.trackedBranches.join(', ')}
                </td>
                <td className="px-4 py-3 text-xs text-gray-700">
                  {snap ? (
                    <div>
                      <span className="font-medium">{snap.status}</span>
                      <span className="ml-2 text-gray-500">
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ) : (
                    <span className="text-gray-400">No snapshots</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSyncNow(project.id)}
                      className="min-h-[44px] rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100 disabled:opacity-50"
                    >
                      Sync Now
                    </button>
                    {snap?.status === 'completed' && snap.bundleObjectKey && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDownloadLatest(snap.id)}
                        className="min-h-[44px] rounded bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                      >
                        Download Bundle
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
