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
  onDeleteProject: (project: AdminProjectDTO) => void;
}

function computeCompleteness(p: AdminProjectDTO): number {
  let score = 0;
  if (p.tagline || p.summary) score += 25;
  if (p.techStack.length > 0) score += 25;
  if (p.contentMd.length > 50) score += 25;
  if (p.role || p.liveUrl) score += 25;
  return score;
}

export function AdminRepoTable({
  projects,
  busyId,
  onToggleVisibility,
  onSyncNow,
  onDownloadLatest,
  onDeleteProject,
}: AdminRepoTableProps) {
  if (projects.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-[#232834] p-8 text-center font-mono text-xs text-gray-500">
        No repositories connected yet. Load your GitHub App repos above to import.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[#232834] bg-[#11141a]">
      <table className="min-w-full divide-y divide-[#232834] text-left text-sm">
        <thead className="bg-[#171b23] font-mono text-[11px] uppercase tracking-wider text-gray-400">
          <tr>
            <th className="px-4 py-3">Project</th>
            <th className="px-4 py-3">Visibility</th>
            <th className="px-4 py-3">Completeness</th>
            <th className="px-4 py-3">Branches</th>
            <th className="px-4 py-3">Last Backup</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#232834]">
          {projects.map((project) => {
            const snap = project.latestSnapshot;
            const isBusy = busyId === project.id;
            const pct = computeCompleteness(project);
            return (
              <tr key={project.id} className="hover:bg-[#171b23]/60">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="font-medium text-gray-100 hover:text-emerald-400"
                  >
                    {project.title}
                  </Link>
                  <div className="font-mono text-[11px] text-gray-500">{project.githubFullName}</div>
                </td>
                <td className="px-4 py-3">
                  <VisibilityToggle
                    value={project.visibility}
                    disabled={isBusy}
                    onChange={(next) => onToggleVisibility(project, next)}
                  />
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  <span className={pct === 100 ? 'text-emerald-400' : 'text-amber-300'}>{pct}%</span>
                  <span className="ml-2 text-gray-500">{project.publishState}</span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-gray-300">
                  {project.trackedBranches.join(', ')}
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {snap ? (
                    <div>
                      <span
                        className={
                          snap.status === 'completed'
                            ? 'text-emerald-400'
                            : snap.status === 'failed'
                              ? 'text-red-400'
                              : 'text-amber-300'
                        }
                      >
                        {snap.status}
                      </span>
                      <span className="ml-2 text-gray-500">
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ) : (
                    <span className="text-gray-500">none</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-2 font-mono text-xs">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSyncNow(project.id)}
                      className="min-h-[38px] rounded border border-[#232834] px-2.5 py-1 text-gray-200 hover:border-emerald-500/50 disabled:opacity-50"
                    >
                      Sync
                    </button>
                    {snap?.status === 'completed' && snap.bundleObjectKey && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDownloadLatest(snap.id)}
                        className="min-h-[38px] rounded bg-emerald-500 px-2.5 py-1 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                      >
                        Bundle
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteProject(project)}
                      className="min-h-[38px] rounded border border-red-500/30 px-2.5 py-1 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      Delete
                    </button>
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
