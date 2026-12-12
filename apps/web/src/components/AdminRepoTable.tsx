'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { AdminProjectDTO, ProjectVisibility } from '@portfolio/shared';
import { projectCompleteness } from '@/lib/completeness';
import { VisibilityToggle } from './VisibilityToggle';

const PAGE_SIZE = 8;

interface AdminRepoTableProps {
  projects: AdminProjectDTO[];
  busyId: string | null;
  onToggleVisibility: (project: AdminProjectDTO, next: ProjectVisibility) => void;
  onSyncNow: (projectId: string) => void;
  onDownloadLatest: (snapshotId: string) => void;
  onDeleteProject: (project: AdminProjectDTO) => void;
}

export function AdminRepoTable({
  projects,
  busyId,
  onToggleVisibility,
  onSyncNow,
  onDownloadLatest,
  onDeleteProject,
}: AdminRepoTableProps) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(needle) ||
        (p.githubFullName ?? '').toLowerCase().includes(needle) ||
        p.category.toLowerCase().includes(needle)
    );
  }, [projects, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  if (projects.length === 0) {
    return (
      <p className="border border-dashed border-console-line px-6 py-10 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-console-dim">
        No repositories connected. Load your GitHub App repos to import.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Filter repositories by title, repo, or category…"
          aria-label="Filter repositories"
          className="w-full max-w-sm rounded border border-console-line bg-console-input px-3 py-1.5 font-mono text-xs text-console-text placeholder:text-console-dim"
        />
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
          {filtered.length === 0
            ? '0 matches'
            : `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filtered.length)} of ${filtered.length}`}
        </p>
      </div>

      <div className="overflow-x-auto border border-console-line bg-console">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-console-line">
              {['Project', 'Visibility', 'Completeness', 'Branches', 'Last backup', 'Actions'].map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={`px-4 py-3 font-mono text-[8.5px] font-medium uppercase tracking-[0.16em] text-console-dim ${
                    i === 5 ? 'text-right' : ''
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-console-dim">
                  No repositories match &ldquo;{query.trim()}&rdquo;.
                </td>
              </tr>
            ) : (
              pageItems.map((project) => {
            const snap = project.latestSnapshot;
            const isBusy = busyId === project.id;
            const { score } = projectCompleteness(project);
            return (
              <tr key={project.id} className="group border-b border-console-line/70 transition-colors hover:bg-console-elevated/60">
                <td className="px-4 py-3.5">
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="font-display text-[1.15rem] leading-tight text-console-text transition-colors group-hover:text-emerald"
                  >
                    {project.title}
                  </Link>
                  <p className="mt-0.5 font-mono text-[9px] tracking-[0.04em] text-console-dim">{project.githubFullName}</p>
                </td>
                <td className="px-4 py-3.5">
                  <VisibilityToggle
                    value={project.visibility}
                    disabled={isBusy}
                    onChange={(next) => onToggleVisibility(project, next)}
                  />
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="h-[3px] w-[52px] bg-console-line" aria-hidden="true">
                      <span
                        className={`block h-[3px] ${score >= 100 ? 'bg-emerald' : 'bg-amber'}`}
                        style={{ width: `${score}%` }}
                      />
                    </span>
                    <span className="font-mono text-[10px] text-console-muted">{score}%</span>
                    <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
                      {project.publishState}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5 font-mono text-[10px] text-console-muted">
                  {project.trackedBranches.join(', ') || '—'}
                </td>
                <td className="px-4 py-3.5 font-mono text-[10px]">
                  {snap ? (
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          snap.status === 'completed' ? 'bg-emerald' : snap.status === 'failed' ? 'bg-danger' : 'bg-amber'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          snap.status === 'completed'
                            ? 'text-emerald'
                            : snap.status === 'failed'
                              ? 'text-danger'
                              : 'text-amber'
                        }
                      >
                        {snap.status}
                      </span>
                      <span className="text-console-dim">{relativeTime(snap.createdAt)}</span>
                    </span>
                  ) : (
                    <span className="text-console-dim">none</span>
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center justify-end gap-2 font-mono text-[9px] uppercase tracking-[0.1em]">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSyncNow(project.id)}
                      className="border border-console-line px-2.5 py-1.5 text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald disabled:opacity-50"
                    >
                      Sync
                    </button>
                    {snap?.status === 'completed' && snap.bundleObjectKey && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDownloadLatest(snap.id)}
                        className="border border-emerald/40 px-2.5 py-1.5 text-emerald transition-colors hover:bg-emerald/10 disabled:opacity-50"
                        aria-label={`Download latest bundle for ${project.title}`}
                      >
                        ↓
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteProject(project)}
                      className="px-1.5 py-1.5 text-console-dim transition-colors hover:text-danger disabled:opacity-50"
                      aria-label={`Delete ${project.title}`}
                    >
                      ×
                    </button>
                  </div>
                </td>
              </tr>
            );
          })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="Repositories pagination" className="flex flex-wrap items-center justify-between gap-3 pt-1 font-mono text-[11px]">
          <span className="text-console-dim">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-console-line px-2.5 py-1 text-console-muted transition-colors hover:border-emerald/50 hover:text-console-text disabled:opacity-40"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-current={n === currentPage ? 'page' : undefined}
                onClick={() => setPage(n)}
                className={`rounded border px-2.5 py-1 transition-colors ${
                  n === currentPage
                    ? 'border-emerald bg-emerald/15 text-emerald'
                    : 'border-console-line text-console-muted hover:border-emerald/50 hover:text-console-text'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-console-line px-2.5 py-1 text-console-muted transition-colors hover:border-emerald/50 hover:text-console-text disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

function relativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
