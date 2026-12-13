'use client';

import { useEffect, useMemo, useState } from 'react';
import type { GitHubContentEntryDTO, GitHubImageEntryDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

interface GitHubMediaPickerModalProps {
  open: boolean;
  projectId: string;
  repoFullName: string;
  trackedBranches: string[];
  importingPath: string | null;
  onClose: () => void;
  onImport: (entry: GitHubImageEntryDTO, branch: string) => Promise<void>;
}

export function GitHubMediaPickerModal({
  open,
  projectId,
  repoFullName,
  trackedBranches,
  importingPath,
  onClose,
  onImport,
}: GitHubMediaPickerModalProps) {
  const [branch, setBranch] = useState<string>('');
  const [currentFolder, setCurrentFolder] = useState<string>('');
  const [entries, setEntries] = useState<GitHubContentEntryDTO[]>([]);
  const [filter, setFilter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFolder = async (dirPath = '', targetBranch?: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (dirPath) params.set('path', dirPath);
      if (targetBranch) params.set('branch', targetBranch);
      const qs = params.toString();
      const res = await apiProxyFetch<{ branch: string; path: string; entries: GitHubContentEntryDTO[] }>(
        `admin/projects/${projectId}/github-media${qs ? `?${qs}` : ''}`
      );
      setBranch(res.branch);
      setCurrentFolder(res.path);
      setEntries(res.entries);
      setFilter('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repository contents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadFolder('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const visibleEntries = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.name.toLowerCase().includes(q));
  }, [entries, filter]);

  if (!open) return null;

  const breadcrumbs = currentFolder ? currentFolder.split('/') : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gh-media-picker-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-console-line bg-console text-console-text shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line px-5 py-4">
          <div>
            <h3 id="gh-media-picker-title" className="text-base font-semibold">
              Browse {repoFullName}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-console-muted">
              Branch: {branch || 'default'} · {entries.length} item(s) in {currentFolder || 'root'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {trackedBranches.length > 0 && (
              <select
                value={branch}
                aria-label="Repository branch"
                onChange={(e) => void loadFolder(currentFolder, e.target.value)}
                className="rounded border border-console-line bg-console-input px-2.5 py-1.5 font-mono text-xs text-console-text"
              >
                {Array.from(new Set([branch, ...trackedBranches].filter(Boolean))).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-console-line px-3 py-1.5 font-mono text-xs text-console-muted hover:text-console-text"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line bg-console-elevated px-5 py-2.5">
          <nav aria-label="Folder breadcrumbs" className="flex flex-wrap items-center gap-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => void loadFolder('', branch || undefined)}
              className={`hover:text-emerald ${!currentFolder ? 'font-semibold text-emerald' : 'text-console-muted'}`}
            >
              root
            </button>
            {breadcrumbs.map((seg, idx) => {
              const target = breadcrumbs.slice(0, idx + 1).join('/');
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={target} className="flex items-center gap-1">
                  <span className="text-console-dim">/</span>
                  <button
                    type="button"
                    onClick={() => void loadFolder(target, branch || undefined)}
                    className={`hover:text-emerald ${isLast ? 'font-semibold text-emerald' : 'text-console-muted'}`}
                  >
                    {seg}
                  </button>
                </span>
              );
            })}
          </nav>

          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter current folder…"
            className="w-48 rounded border border-console-line bg-console-input px-2.5 py-1 font-mono text-xs text-console-text"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div role="alert" className="mb-4 rounded border border-danger/40 bg-danger/10 p-3 font-mono text-xs text-danger">
              {error}
            </div>
          )}

          {loading ? (
            <p className="py-10 text-center font-mono text-xs text-console-muted">Loading repository folder…</p>
          ) : visibleEntries.length === 0 ? (
            <p className="py-10 text-center font-mono text-xs text-console-dim">
              {filter ? `No files or folders match "${filter}".` : 'This folder is empty.'}
            </p>
          ) : (
            <ul className="divide-y divide-console-line">
              {currentFolder && !filter && (
                <li className="py-2">
                  <button
                    type="button"
                    onClick={() => {
                      const parts = currentFolder.split('/');
                      parts.pop();
                      void loadFolder(parts.join('/'), branch || undefined);
                    }}
                    className="flex w-full items-center gap-2 text-left font-mono text-xs text-console-muted hover:text-emerald"
                  >
                    <span>..</span>
                    <span className="text-console-dim">(parent folder)</span>
                  </button>
                </li>
              )}
              {visibleEntries.map((entry) =>
                entry.type === 'dir' ? (
                  <li key={entry.path} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => void loadFolder(entry.path, branch || undefined)}
                      className="flex w-full items-center justify-between text-left font-mono text-xs text-console-text hover:text-emerald"
                    >
                      <span>📁 {entry.name}/</span>
                      <span className="text-[11px] text-console-dim">Open →</span>
                    </button>
                  </li>
                ) : (
                  <li key={entry.path} className="flex items-center justify-between gap-3 py-2.5 font-mono text-xs">
                    <div className="min-w-0">
                      <p className={`truncate ${entry.mimeType ? 'text-console-text' : 'text-console-muted'}`} title={entry.path}>
                        {entry.mimeType ? '🖼' : '📄'} {entry.name}
                      </p>
                      <p className="text-[11px] text-console-dim">
                        {entry.mimeType ?? 'non-image / unsupported format'} · {Math.max(1, Math.round(entry.sizeBytes / 1024))} KB
                      </p>
                    </div>
                    {entry.mimeType ? (
                      <button
                        type="button"
                        onClick={() =>
                          void onImport(
                            {
                              path: entry.path,
                              filename: entry.name,
                              mimeType: entry.mimeType!,
                              sizeBytes: entry.sizeBytes,
                            },
                            branch
                          )
                        }
                        disabled={importingPath === entry.path}
                        className="shrink-0 rounded border border-emerald/40 bg-emerald/15 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald hover:bg-emerald/25 disabled:opacity-50"
                      >
                        {importingPath === entry.path ? 'Importing…' : 'Import'}
                      </button>
                    ) : (
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.06em] text-console-dim">
                        View only
                      </span>
                    )}
                  </li>
                )
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
