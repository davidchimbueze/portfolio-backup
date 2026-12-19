'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminMediaRowDTO,
  MediaFitMode,
  MediaFrameBg,
  MediaRole,
} from '@portfolio/shared';
import { SiteMediaPanel } from '@/components/admin/SiteMediaPanel';
import { apiProxyFetch } from '@/lib/api';

type Row = AdminMediaRowDTO;

const PAGE_SIZE = 12;

export default function MediaPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState<'all' | MediaRole>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [editAlt, setEditAlt] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editRole, setEditRole] = useState<MediaRole>('gallery');
  const [editFit, setEditFit] = useState<MediaFitMode>('auto');
  const [editBg, setEditBg] = useState<MediaFrameBg>('auto');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiProxyFetch<Row[]>('admin/media');
      setRows(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load media');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing]);

  const totals = useMemo(() => {
    const bytes = rows.reduce((a, r) => a + (r.sizeBytes ?? 0), 0);
    const publicCount = rows.filter((r) => r.publicUrl).length;
    const covers = rows.filter((r) => r.isPublicCover).length;
    return { bytes, publicCount, covers };
  }, [rows]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (!map.has(r.projectId)) map.set(r.projectId, r.projectTitle);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (projectFilter !== 'all' && r.projectId !== projectFilter) return false;
      if (roleFilter !== 'all' && r.role !== roleFilter) return false;
      if (!q) return true;
      return (
        r.filename.toLowerCase().includes(q) ||
        r.projectTitle.toLowerCase().includes(q) ||
        r.caption.toLowerCase().includes(q) ||
        r.altText.toLowerCase().includes(q)
      );
    });
  }, [rows, query, projectFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const openEdit = (asset: Row) => {
    setEditing(asset);
    setEditAlt(asset.altText);
    setEditCaption(asset.caption);
    setEditRole(asset.role);
    setEditFit(asset.fitMode);
    setEditBg(asset.frameBg);
  };

  const handleSetCover = async (asset: Row) => {
    setBusyId(asset.id);
    setError(null);
    setMessage(null);
    try {
      await apiProxyFetch(`admin/projects/${asset.projectId}/media/${asset.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublicCover: true }),
      });
      setMessage(`Set "${asset.filename}" as cover for ${asset.projectTitle}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update cover');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    setError(null);
    setMessage(null);
    try {
      await apiProxyFetch(`admin/projects/${editing.projectId}/media/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          altText: editAlt,
          caption: editCaption,
          role: editRole,
          fitMode: editFit,
          frameBg: editBg,
        }),
      });
      setMessage(`Updated "${editing.filename}".`);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update media');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (asset: Row) => {
    if (!confirm(`Delete "${asset.filename}" from ${asset.projectTitle}?`)) return;
    setBusyId(asset.id);
    setError(null);
    setMessage(null);
    try {
      await apiProxyFetch(`admin/media/${asset.id}`, { method: 'DELETE' });
      setMessage(`Deleted "${asset.filename}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete media');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">Media library.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {rows.length} assets · {totals.publicCount} public · {totals.covers} covers · {formatBytes(totals.bytes)}
          </p>
        </div>
        <Link
          href="/admin/repositories"
          className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
        >
          Upload in a repository →
        </Link>
      </header>

      <SiteMediaPanel />

      {error && (
        <p role="alert" className="mt-5 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-5 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
          {message}
        </p>
      )}

      {loading ? (
        <p className="mt-8 border border-console-line bg-console px-5 py-12 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
          Loading assets…
        </p>
      ) : rows.length === 0 ? (
        <section className="mt-8 border border-console-line bg-console">
          <div className="border-b border-console-line px-5 py-4">
            <h2 className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">Project media</h2>
          </div>
          <div className="px-5 py-16 text-center">
            <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">0 assets</p>
            <p className="mt-3 font-display text-2xl italic text-console-muted">No media yet.</p>
            <p className="mx-auto mt-3 max-w-md text-[13px] leading-relaxed text-console-muted">
              Covers and gallery images are attached per project. Open a repository, upload an image, and
              mark it as the public cover.
            </p>
            <Link
              href="/admin/repositories"
              className="mt-6 inline-flex min-h-[38px] items-center rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg"
            >
              Open repositories
            </Link>
          </div>
        </section>
      ) : (
        <section className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search filename, project, caption…"
                aria-label="Search media assets"
                className="w-60 rounded-[2px] border border-console-line bg-console px-3 py-1.5 font-mono text-[10px] text-console-text placeholder:text-console-dim focus:border-console-focus focus:outline-none"
              />
              <select
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setPage(1);
                }}
                className="max-w-[200px] rounded-[2px] border border-console-line bg-console px-2.5 py-1.5 font-mono text-[10px] text-console-text"
              >
                <option value="all">All projects</option>
                {projectOptions.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as 'all' | MediaRole);
                  setPage(1);
                }}
                className="rounded-[2px] border border-console-line bg-console px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-console-text"
              >
                <option value="all">All roles</option>
                <option value="cover">Cover</option>
                <option value="gallery">Gallery</option>
                <option value="architecture">Architecture</option>
              </select>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                {filtered.length === 0
                  ? '0 matching'
                  : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                      currentPage * PAGE_SIZE,
                      filtered.length
                    )} of ${filtered.length}`}
              </span>
              <div className="flex border border-console-line bg-console">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${
                    viewMode === 'grid' ? 'bg-emerald text-console-bg font-semibold' : 'text-console-muted'
                  }`}
                >
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`border-l border-console-line px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${
                    viewMode === 'table' ? 'bg-emerald text-console-bg font-semibold' : 'text-console-muted'
                  }`}
                >
                  Table
                </button>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="border border-dashed border-console-line bg-console px-5 py-12 text-center font-mono text-[10px] text-console-dim">
              No media assets match your filter.
            </p>
          ) : viewMode === 'grid' ? (
            <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {pagedRows.map((asset) => {
                const isBusy = busyId === asset.id;
                return (
                  <li key={asset.id} className="flex flex-col border border-console-line bg-console">
                    <div className="relative h-36 border-b border-console-line bg-console-elevated">
                      {asset.publicUrl && asset.mimeType.startsWith('image/') ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={asset.publicUrl}
                          alt={asset.altText || asset.filename}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-1 px-3 text-center">
                          <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-console-dim">
                            {asset.mimeType}
                          </span>
                          <span className="font-mono text-[9px] text-console-muted">
                            {asset.publicUrl ? 'Preview unavailable' : 'Private'}
                          </span>
                        </div>
                      )}
                      {asset.isPublicCover && (
                        <span className="absolute left-2 top-2 bg-emerald px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.1em] text-console-bg">
                          Cover
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="truncate text-xs font-medium text-console-text" title={asset.filename}>
                          {asset.filename}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[8.5px] uppercase tracking-[0.1em] text-console-dim">
                          <Link href={`/admin/projects/${asset.projectId}`} className="hover:text-emerald">
                            {asset.projectTitle}
                          </Link>{' '}
                          · {asset.role} · {formatBytes(asset.sizeBytes)}
                        </p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-console-line/70 pt-2.5 font-mono text-[9px] uppercase tracking-[0.08em]">
                        {!asset.isPublicCover && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetCover(asset)}
                            className="text-emerald hover:underline disabled:opacity-40"
                          >
                            Set cover
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEdit(asset)}
                          className="text-console-muted hover:text-console-text disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(asset)}
                          className="ml-auto text-danger hover:underline disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="overflow-x-auto border border-console-line bg-console">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-console-line">
                    {['Asset', 'Project', 'Role', 'Size', 'Status', 'Actions'].map((h, i) => (
                      <th
                        key={h}
                        scope="col"
                        className={`px-4 py-2.5 font-mono text-[8px] font-medium uppercase tracking-[0.15em] text-console-dim ${
                          i === 5 ? 'text-right' : ''
                        }`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((asset) => {
                    const isBusy = busyId === asset.id;
                    return (
                      <tr key={asset.id} className="border-b border-console-line/70 hover:bg-console-elevated/50">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            {asset.publicUrl && asset.mimeType.startsWith('image/') ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={asset.publicUrl}
                                alt={asset.altText || asset.filename}
                                className="h-9 w-12 shrink-0 border border-console-line object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-12 shrink-0 items-center justify-center border border-console-line bg-console-elevated font-mono text-[8px] text-console-dim">
                                FILE
                              </div>
                            )}
                            <span className="max-w-[200px] truncate text-xs text-console-text">
                              {asset.filename}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <Link href={`/admin/projects/${asset.projectId}`} className="text-console-muted hover:text-emerald">
                            {asset.projectTitle}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[9px] uppercase text-console-dim">
                          {asset.role}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[10px] text-console-muted">
                          {formatBytes(asset.sizeBytes)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[9px] uppercase">
                          {asset.isPublicCover ? (
                            <span className="text-emerald">Cover</span>
                          ) : asset.publicUrl ? (
                            <span className="text-console-muted">Public</span>
                          ) : (
                            <span className="text-console-dim">Private</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2 font-mono text-[9px] uppercase">
                            {!asset.isPublicCover && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSetCover(asset)}
                                className="text-emerald hover:underline disabled:opacity-40"
                              >
                                Set cover
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEdit(asset)}
                              className="text-console-muted hover:text-console-text disabled:opacity-40"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(asset)}
                              className="text-danger hover:underline disabled:opacity-40"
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
          )}

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-console-line px-3 py-1 font-mono text-[10px] text-console-muted hover:border-emerald/50 hover:text-emerald disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-console-line px-3 py-1 font-mono text-[10px] text-console-muted hover:border-emerald/50 hover:text-emerald disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Edit Media Metadata Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-media-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-4 rounded-lg border border-console-line bg-console p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-console-line pb-3">
              <div>
                <h2 id="edit-media-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
                  Edit Media Asset
                </h2>
                <p className="mt-1 truncate font-mono text-[10px] text-console-dim">
                  {editing.projectTitle} · {editing.filename}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded border border-console-line px-2.5 py-1 font-mono text-xs text-console-muted hover:text-console-text"
              >
                Close
              </button>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase text-console-dim">Alt Text</label>
              <input
                value={editAlt}
                onChange={(e) => setEditAlt(e.target.value)}
                className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-1.5 text-xs text-console-text"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase text-console-dim">Caption</label>
              <input
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-1.5 text-xs text-console-text"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-mono text-[10px] uppercase text-console-dim">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as MediaRole)}
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                >
                  <option value="cover">cover</option>
                  <option value="gallery">gallery</option>
                  <option value="architecture">architecture</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-console-dim">Fit Mode</label>
                <select
                  value={editFit}
                  onChange={(e) => setEditFit(e.target.value as MediaFitMode)}
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                >
                  <option value="auto">auto</option>
                  <option value="cover">cover</option>
                  <option value="contain">contain</option>
                  <option value="natural">natural</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-console-dim">Frame Bg</label>
                <select
                  value={editBg}
                  onChange={(e) => setEditBg(e.target.value as MediaFrameBg)}
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-2.5 py-1.5 text-xs text-console-text"
                >
                  <option value="auto">auto</option>
                  <option value="paper">paper</option>
                  <option value="white">white</option>
                  <option value="dark">dark</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-console-line pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded border border-console-line px-3.5 py-1.5 font-mono text-xs text-console-muted hover:text-console-text"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editing.id}
                className="rounded bg-emerald px-4 py-1.5 font-mono text-xs font-semibold text-console-bg hover:bg-emerald/90 disabled:opacity-50"
              >
                {busyId === editing.id ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / 1_000_000;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
}
