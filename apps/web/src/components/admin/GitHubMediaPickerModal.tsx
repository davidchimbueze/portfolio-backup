'use client';

import { useEffect, useMemo, useState } from 'react';
import type { GitHubImageEntryDTO } from '@portfolio/shared';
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
  const [images, setImages] = useState<GitHubImageEntryDTO[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string>('');
  const [filter, setFilter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadImages = async (targetBranch?: string) => {
    setLoading(true);
    setError(null);
    try {
      const query = targetBranch ? `?branch=${encodeURIComponent(targetBranch)}` : '';
      const res = await apiProxyFetch<{ branch: string; images: GitHubImageEntryDTO[] }>(
        `admin/projects/${projectId}/github-media${query}`
      );
      setBranch(res.branch);
      setImages(res.images);
      setCurrentFolder('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repository images');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadImages();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const { folders, filesInFolder, searchMatches } = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (q) {
      return {
        folders: [] as string[],
        filesInFolder: [] as GitHubImageEntryDTO[],
        searchMatches: images.filter((img) => img.path.toLowerCase().includes(q)),
      };
    }

    const prefix = currentFolder ? `${currentFolder}/` : '';
    const folderSet = new Set<string>();
    const files: GitHubImageEntryDTO[] = [];

    for (const img of images) {
      if (!img.path.startsWith(prefix)) continue;
      const rest = img.path.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash === -1) {
        files.push(img);
      } else {
        folderSet.add(rest.slice(0, slash));
      }
    }

    return {
      folders: Array.from(folderSet).sort((a, b) => a.localeCompare(b)),
      filesInFolder: files,
      searchMatches: null as GitHubImageEntryDTO[] | null,
    };
  }, [images, currentFolder, filter]);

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
              Import Image from {repoFullName}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-console-muted">
              Branch: {branch || 'default'} · {images.length} image(s) found
            </p>
          </div>
          <div className="flex items-center gap-2">
            {trackedBranches.length > 0 && (
              <select
                value={branch}
                aria-label="Repository branch"
                onChange={(e) => void loadImages(e.target.value)}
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
              onClick={() => {
                setFilter('');
                setCurrentFolder('');
              }}
              className={`hover:text-emerald ${!currentFolder && !filter ? 'font-semibold text-emerald' : 'text-console-muted'}`}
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
                    onClick={() => {
                      setFilter('');
                      setCurrentFolder(target);
                    }}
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
            placeholder="Search all images…"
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
            <p className="py-10 text-center font-mono text-xs text-console-muted">Scanning repository tree…</p>
          ) : searchMatches ? (
            searchMatches.length === 0 ? (
              <p className="py-10 text-center font-mono text-xs text-console-dim">No images match &ldquo;{filter}&rdquo;.</p>
            ) : (
              <ul className="divide-y divide-console-line">
                {searchMatches.map((img) => (
                  <li key={img.path} className="flex items-center justify-between gap-3 py-2.5 font-mono text-xs">
                    <div className="min-w-0">
                      <p className="truncate text-console-text" title={img.path}>{img.path}</p>
                      <p className="text-[11px] text-console-dim">
                        {img.mimeType} · {Math.max(1, Math.round(img.sizeBytes / 1024))} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onImport(img, branch)}
                      disabled={importingPath === img.path}
                      className="shrink-0 rounded border border-emerald/40 bg-emerald/15 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald hover:bg-emerald/25 disabled:opacity-50"
                    >
                      {importingPath === img.path ? 'Importing…' : 'Import'}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : folders.length === 0 && filesInFolder.length === 0 ? (
            <p className="py-10 text-center font-mono text-xs text-console-dim">
              No supported images (.png, .jpg, .webp, .avif, .svg) found in this folder.
            </p>
          ) : (
            <ul className="divide-y divide-console-line">
              {currentFolder && (
                <li className="py-2">
                  <button
                    type="button"
                    onClick={() => {
                      const parts = currentFolder.split('/');
                      parts.pop();
                      setCurrentFolder(parts.join('/'));
                    }}
                    className="flex w-full items-center gap-2 text-left font-mono text-xs text-console-muted hover:text-emerald"
                  >
                    <span>..</span>
                    <span className="text-console-dim">(parent folder)</span>
                  </button>
                </li>
              )}
              {folders.map((folder) => (
                <li key={folder} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => setCurrentFolder(currentFolder ? `${currentFolder}/${folder}` : folder)}
                    className="flex w-full items-center justify-between text-left font-mono text-xs text-console-text hover:text-emerald"
                  >
                    <span>📁 {folder}/</span>
                    <span className="text-[11px] text-console-dim">Open →</span>
                  </button>
                </li>
              ))}
              {filesInFolder.map((img) => (
                <li key={img.path} className="flex items-center justify-between gap-3 py-2.5 font-mono text-xs">
                  <div className="min-w-0">
                    <p className="truncate text-console-text" title={img.path}>🖼 {img.filename}</p>
                    <p className="text-[11px] text-console-dim">
                      {img.mimeType} · {Math.max(1, Math.round(img.sizeBytes / 1024))} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onImport(img, branch)}
                    disabled={importingPath === img.path}
                    className="shrink-0 rounded border border-emerald/40 bg-emerald/15 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald hover:bg-emerald/25 disabled:opacity-50"
                  >
                    {importingPath === img.path ? 'Importing…' : 'Import'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
