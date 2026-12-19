'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminSnapshotRowDTO } from '@portfolio/shared';
import { SnapshotRestoreDialog, type SnapshotDownloadInfo } from '@/components/SnapshotRestoreDialog';
import { apiProxyFetch } from '@/lib/api';

type Row = AdminSnapshotRowDTO;

interface OffsiteStatus {
  configured: boolean;
  scheduledEnabled: boolean;
  missingKeys: string[];
  bucket: string | null;
  dayOfMonth: number;
  cronExpression: string;
  timezone: string;
  keepMonths: number;
  latestPerRepo: number;
  running: boolean;
  lastExportAt: string | null;
  lastExportStatus: string | null;
  lastExportFolder: string | null;
  lastExportError: string | null;
}

const PAGE_SIZE = 15;

export default function SnapshotsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'failed' | 'pending'>('all');
  const [page, setPage] = useState(1);
  const [downloadInfo, setDownloadInfo] = useState<SnapshotDownloadInfo | null>(null);
  const [downloadRepo, setDownloadRepo] = useState('repository');
  const [pruneModalOpen, setPruneModalOpen] = useState(false);
  const [pruneKeepLatest, setPruneKeepLatest] = useState(0);
  const [pruneDays, setPruneDays] = useState('');
  const [pruneBusy, setPruneBusy] = useState(false);
  const [prunePreview, setPrunePreview] = useState<{
    matched: number;
    deletedCount: number;
    bytesReclaimed: number;
  } | null>(null);
  const [pruneMessage, setPruneMessage] = useState<string | null>(null);
  const [offsite, setOffsite] = useState<OffsiteStatus | null>(null);
  const [exportDay, setExportDay] = useState(1);
  const [offsiteBusy, setOffsiteBusy] = useState(false);
  const [offsiteSaving, setOffsiteSaving] = useState(false);
  const [offsiteMessage, setOffsiteMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, offsiteData] = await Promise.all([
        apiProxyFetch<Row[]>('admin/snapshots'),
        apiProxyFetch<OffsiteStatus>('admin/backups/offsite').catch(() => null),
      ]);
      setRows(list);
      if (offsiteData) {
        setOffsite(offsiteData);
        setExportDay(offsiteData.dayOfMonth);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load snapshots');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!pruneModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPruneModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pruneModalOpen]);

  const totals = useMemo(() => {
    const stored = rows.reduce((a, r) => a + (r.sizeBytes ?? 0), 0);
    const failed = rows.filter((r) => r.status === 'failed').length;
    const refs = rows.filter((r) => Object.values(r.branchRefs).some(Boolean)).length;
    return { stored, failed, refs };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return row.projectTitle.toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const download = async (row: Row) => {
    try {
      const info = await apiProxyFetch<SnapshotDownloadInfo>(`admin/snapshots/${row.id}/download`);
      setDownloadRepo(row.projectTitle);
      setDownloadInfo(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const runPrune = async (dryRun: boolean) => {
    const parsedDays = pruneDays.trim() ? Number(pruneDays) : undefined;
    if (
      parsedDays !== undefined &&
      (!Number.isInteger(parsedDays) || parsedDays < 0 || parsedDays > 3650)
    ) {
      setError('Enter a whole number of days between 0 and 3650, or leave the age field blank.');
      return;
    }
    setPruneBusy(true);
    setError(null);
    setPruneMessage(null);
    try {
      const result = await apiProxyFetch<{
        matched: number;
        deletedCount: number;
        bytesReclaimed: number;
      }>('admin/snapshots/prune', {
        method: 'POST',
        body: JSON.stringify({
          status: 'failed',
          keepLatest: pruneKeepLatest,
          olderThanDays: parsedDays,
          dryRun,
        }),
      });
      if (dryRun) {
        setPrunePreview(result);
      } else {
        setPrunePreview(null);
        setPruneModalOpen(false);
        setPruneMessage(
          `Deleted ${result.deletedCount} failed ${result.deletedCount === 1 ? 'snapshot' : 'snapshots'} and reclaimed ${formatBytes(result.bytesReclaimed)}.`
        );
        await load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cleanup failed');
    } finally {
      setPruneBusy(false);
    }
  };

  const handleSaveOffsiteSchedule = async () => {
    setOffsiteSaving(true);
    setError(null);
    setOffsiteMessage(null);
    try {
      const res = await apiProxyFetch<{ dayOfMonth: number; cronExpression: string }>(
        'admin/backups/offsite',
        {
          method: 'PATCH',
          body: JSON.stringify({ dayOfMonth: exportDay }),
        }
      );
      setOffsiteMessage(`Monthly secondary backup scheduled for day ${res.dayOfMonth} (${res.cronExpression}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update schedule');
    } finally {
      setOffsiteSaving(false);
    }
  };

  const handleRunOffsiteNow = async () => {
    setOffsiteBusy(true);
    setError(null);
    setOffsiteMessage(null);
    try {
      const res = await apiProxyFetch<{
        ok: boolean;
        folderName: string;
        exportedCount: number;
        uploadedCount: number;
        failures?: Array<{ projectId: string; snapshotId: string; error: string }>;
      }>('admin/backups/offsite/run', { method: 'POST' });
      if (res.exportedCount === 0) {
        const firstErr = res.failures?.[0]?.error;
        setError(
          firstErr
            ? `Secondary backup failed (${res.failures?.length ?? 0} snapshot(s)): ${firstErr}`
            : 'No completed snapshots available to export.'
        );
      } else if (!res.ok) {
        setOffsiteMessage(
          `Secondary backup partially uploaded to ${res.folderName} (${res.exportedCount} repo(s), ${res.uploadedCount} file(s); ${res.failures?.length ?? 0} failed).`
        );
      } else {
        setOffsiteMessage(
          `Secondary backup uploaded to ${res.folderName} (${res.exportedCount} repo(s), ${res.uploadedCount} file(s)).`
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Secondary backup failed');
    } finally {
      setOffsiteBusy(false);
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">Backup ledger.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {rows.length} snapshots · {formatBytes(totals.stored)} stored · {totals.failed} failed · {totals.refs} with refs
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {totals.failed > 0 && (
            <button
              type="button"
              onClick={() => {
                setPrunePreview(null);
                setPruneModalOpen(true);
              }}
              className="min-h-[38px] rounded-[2px] border border-danger/40 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-danger transition-colors hover:bg-danger/10"
            >
              Prune failed ({totals.failed})
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
          >
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-5 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
          {error}
        </p>
      )}
      {pruneMessage && (
        <p className="mt-5 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
          {pruneMessage}
        </p>
      )}
      {offsiteMessage && (
        <p className="mt-5 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
          {offsiteMessage}
        </p>
      )}

      {/* Secondary Offsite Backup (Backblaze B2) */}
      {offsite && (
        <section aria-labelledby="offsite-heading" className="mt-6 border border-console-line bg-console p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="offsite-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-emerald">
                Secondary offsite backup (Backblaze B2)
              </h2>
              <p className="mt-1.5 text-xs text-console-muted">
                {offsite.configured
                  ? `Encrypted with age · Bucket: ${offsite.bucket} · Retention: ${offsite.keepMonths} months`
                  : `Not configured. Missing env vars: ${offsite.missingKeys.join(', ')}`}
              </p>
              {offsite.lastExportAt && (
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                  Last run: {relativeTime(offsite.lastExportAt)} · Status: {offsite.lastExportStatus || 'unknown'}
                  {offsite.lastExportFolder ? ` · Folder: ${offsite.lastExportFolder}` : ''}
                </p>
              )}
              {offsite.lastExportError && (
                <p className="mt-1 font-mono text-[9px] text-danger">
                  Last error: {offsite.lastExportError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="exportDay" className="block font-mono text-[9px] uppercase tracking-[0.12em] text-console-dim">
                  Monthly day (12:00 AM {offsite.timezone === 'Africa/Lagos' ? 'WAT' : offsite.timezone})
                </label>
                <select
                  id="exportDay"
                  value={exportDay}
                  onChange={(e) => setExportDay(Number(e.target.value))}
                  className="mt-1 min-h-[36px] rounded border border-console-line bg-console-input px-2.5 py-1.5 font-mono text-xs text-console-text"
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Day {d} of month
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={offsiteSaving || exportDay === offsite.dayOfMonth}
                onClick={() => void handleSaveOffsiteSchedule()}
                className="min-h-[36px] rounded border border-console-line bg-console-elevated px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-console-text hover:border-emerald/50 hover:text-emerald disabled:opacity-40"
              >
                {offsiteSaving ? 'Saving…' : 'Save date'}
              </button>
              <button
                type="button"
                disabled={!offsite.configured || offsiteBusy || offsite.running}
                onClick={() => void handleRunOffsiteNow()}
                className="min-h-[36px] rounded bg-emerald px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg hover:bg-emerald/90 disabled:opacity-40"
              >
                {offsiteBusy || offsite.running ? 'Backing up…' : 'Backup to B2 now'}
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by repository…"
            aria-label="Filter snapshots by repository"
            className="w-64 rounded-[2px] border border-console-line bg-console px-3 py-2 font-mono text-[10px] text-console-text placeholder:text-console-dim focus:border-console-focus focus:outline-none"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'completed' | 'failed' | 'pending');
              setPage(1);
            }}
            className="rounded-[2px] border border-console-line bg-console px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-text"
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </select>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
          {filtered.length === 0
            ? '0 matching snapshots'
            : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                currentPage * PAGE_SIZE,
                filtered.length
              )} of ${filtered.length}`}
        </span>
      </div>

      <section className="mt-3 border border-console-line bg-console">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line px-5 py-4">
          <h2 className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Snapshot history — all repositories
          </h2>
          <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
            Immutable · stored as git bundles in R2
          </span>
        </div>

        {loading ? (
          <p className="px-5 py-12 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            Loading ledger…
          </p>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">No snapshots</p>
            <p className="mt-3 font-display text-xl italic text-console-muted">
              {rows.length === 0 ? 'Nothing has been backed up yet.' : 'No snapshots match your filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="border-b border-console-line">
                  {['Repository', 'Ref', 'Trigger', 'Size', 'Status', 'Stored', ''].map((h, i) => (
                    <th
                      key={h || 'actions'}
                      scope="col"
                      className={`px-5 py-2.5 font-mono text-[8px] font-medium uppercase tracking-[0.15em] text-console-dim ${i === 6 ? 'text-right' : ''}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => {
                  const ref = Object.entries(row.branchRefs)
                    .map(([branch, sha]) => `${branch}@${sha ? sha.slice(0, 7) : '—'}`)
                    .join(', ');
                  return (
                    <tr key={row.id} className="border-b border-console-line/70 hover:bg-console-elevated/50">
                      <td className="px-5 py-3">
                        <Link href={`/admin/projects/${row.projectId}`} className="text-[13px] text-console-text hover:text-emerald">
                          {row.projectTitle}
                        </Link>
                      </td>
                      <td className="px-5 py-3 font-mono text-[10px] text-console-muted">
                        {ref || '— no ref captured'}
                      </td>
                      <td className="px-5 py-3 font-mono text-[9px] uppercase tracking-[0.1em] text-console-dim">
                        {row.triggerSource}
                      </td>
                      <td className="px-5 py-3 font-mono text-[10px] text-console-muted">
                        {row.sizeBytes ? formatBytes(row.sizeBytes) : '—'}
                      </td>
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              row.status === 'completed' ? 'bg-emerald' : row.status === 'failed' ? 'bg-danger' : 'bg-amber'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              row.status === 'completed' ? 'text-emerald' : row.status === 'failed' ? 'text-danger' : 'text-amber'
                            }
                          >
                            {row.status}
                          </span>
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-[10px] text-console-dim">
                        {relativeTime(row.createdAt)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.status === 'completed' && row.bundleObjectKey ? (
                          <button
                            type="button"
                            onClick={() => void download(row)}
                            className="border border-console-line px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
                          >
                            Download
                          </button>
                        ) : (
                          <span className="font-mono text-[9px] text-console-dim">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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

      <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
        Retention is per repository. Pruning runs after each successful snapshot.
      </p>

      {/* Prune Failed Snapshots Modal */}
      {pruneModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prune-modal-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPruneModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-lg border border-console-line bg-console p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-console-line pb-4">
              <div>
                <h2 id="prune-modal-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-danger">
                  Prune failed snapshots
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-console-muted">
                  Failed snapshots have no usable bundle. Preview matching failed rows before deleting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPruneModalOpen(false)}
                className="rounded border border-console-line px-2.5 py-1 font-mono text-xs text-console-muted hover:text-console-text"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pruneKeep" className="block font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
                  Keep newest per repository
                </label>
                <select
                  id="pruneKeep"
                  value={pruneKeepLatest}
                  onChange={(event) => {
                    setPruneKeepLatest(Number(event.target.value));
                    setPrunePreview(null);
                  }}
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text"
                >
                  {[0, 1, 2, 3, 5].map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pruneDays" className="block font-mono text-[10px] uppercase tracking-[0.12em] text-console-dim">
                  Older than days (optional)
                </label>
                <input
                  id="pruneDays"
                  type="number"
                  min={0}
                  max={3650}
                  value={pruneDays}
                  placeholder="Any age"
                  onChange={(event) => {
                    setPruneDays(event.target.value);
                    setPrunePreview(null);
                  }}
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
                />
              </div>
            </div>

            {prunePreview && (
              <div className="mt-4 rounded border border-console-line bg-console-bg/50 p-3 font-mono text-xs text-console-muted">
                {prunePreview.matched} failed {prunePreview.matched === 1 ? 'snapshot matches' : 'snapshots match'}.
                Cleanup will delete {prunePreview.deletedCount} and reclaim {formatBytes(prunePreview.bytesReclaimed)}.
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-console-line pt-4">
              <button
                type="button"
                disabled={pruneBusy}
                onClick={() => void runPrune(true)}
                className="rounded border border-console-line bg-console-elevated px-3.5 py-2 font-mono text-xs text-console-text hover:border-emerald/50 hover:text-emerald disabled:opacity-50"
              >
                {pruneBusy ? 'Checking…' : 'Preview cleanup'}
              </button>
              {prunePreview && prunePreview.deletedCount > 0 && (
                <button
                  type="button"
                  disabled={pruneBusy}
                  onClick={() => {
                    if (
                      confirm(
                        `Delete ${prunePreview.deletedCount} failed snapshot records and their stored bundles? This cannot be undone.`
                      )
                    ) {
                      void runPrune(false);
                    }
                  }}
                  className="rounded border border-danger/50 bg-danger/15 px-3.5 py-2 font-mono text-xs font-semibold text-danger hover:bg-danger/25 disabled:opacity-50"
                >
                  Delete {prunePreview.deletedCount}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <SnapshotRestoreDialog
        info={downloadInfo}
        repoName={downloadRepo}
        onClose={() => setDownloadInfo(null)}
      />
    </main>
  );
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / 1_000_000;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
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
