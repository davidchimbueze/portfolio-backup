'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminSnapshotRowDTO } from '@portfolio/shared';
import { SnapshotRestoreDialog, type SnapshotDownloadInfo } from '@/components/SnapshotRestoreDialog';
import { apiProxyFetch } from '@/lib/api';

type Row = AdminSnapshotRowDTO;

export default function SnapshotsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadInfo, setDownloadInfo] = useState<SnapshotDownloadInfo | null>(null);
  const [downloadRepo, setDownloadRepo] = useState('repository');
  const [pruneKeepLatest, setPruneKeepLatest] = useState(0);
  const [pruneDays, setPruneDays] = useState('');
  const [pruneBusy, setPruneBusy] = useState(false);
  const [prunePreview, setPrunePreview] = useState<{
    matched: number;
    deletedCount: number;
    bytesReclaimed: number;
  } | null>(null);
  const [pruneMessage, setPruneMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiProxyFetch<Row[]>('admin/snapshots');
      setRows(rows);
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

  const totals = useMemo(() => {
    const stored = rows.reduce((a, r) => a + (r.sizeBytes ?? 0), 0);
    const failed = rows.filter((r) => r.status === 'failed').length;
    const refs = rows.filter((r) => Object.values(r.branchRefs).some(Boolean)).length;
    return { stored, failed, refs };
  }, [rows]);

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

  return (
    <main id="main-content" className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-none text-console-text">Backup ledger.</h1>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
            {rows.length} snapshots · {formatBytes(totals.stored)} stored · {totals.failed} failed · {totals.refs} with refs
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[38px] rounded-[2px] border border-console-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted transition-colors hover:border-emerald/50 hover:text-emerald"
        >
          Refresh
        </button>
      </header>

      {error && (
        <p role="alert" className="mt-5 border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger">
          {error}
        </p>
      )}

      <section className="mt-8 border border-console-line bg-console">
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
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">No snapshots</p>
            <p className="mt-3 font-display text-xl italic text-console-muted">Nothing has been backed up yet.</p>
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
                {rows.map((row) => {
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

      <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim">
        Retention is per repository. Pruning runs after each successful snapshot.
      </p>

      <section aria-labelledby="prune-heading" className="mt-8 border border-console-line bg-console p-5">
        <div>
          <h2 id="prune-heading" className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Prune failed snapshots
          </h2>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-console-muted">
            Failed snapshots have no usable bundle. Retention handles completed snapshots. This
            cleanup removes failed rows only, after a preview.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-4">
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
              className="mt-1 min-h-[38px] rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text"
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
              className="mt-1 w-36 rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={pruneBusy}
            onClick={() => void runPrune(true)}
            className="min-h-[38px] rounded border border-console-line bg-console-elevated px-3.5 py-1.5 font-mono text-xs text-console-text transition-colors hover:border-emerald/50 hover:text-emerald disabled:opacity-50"
          >
            {pruneBusy ? 'Checking…' : 'Preview cleanup'}
          </button>
        </div>

        {prunePreview && (
          <div className="mt-4 border border-console-line bg-console-bg/40 p-3 font-mono text-[10px] text-console-muted">
            <p>
              {prunePreview.matched} failed {prunePreview.matched === 1 ? 'snapshot matches' : 'snapshots match'}.
              Cleanup will delete {prunePreview.deletedCount} and reclaim {formatBytes(prunePreview.bytesReclaimed)}.
            </p>
            <button
              type="button"
              disabled={pruneBusy || prunePreview.deletedCount === 0}
              onClick={() => {
                if (
                  confirm(
                    `Delete ${prunePreview.deletedCount} failed snapshot records and their stored bundles? This cannot be undone.`
                  )
                ) {
                  void runPrune(false);
                }
              }}
              className="mt-3 min-h-[36px] rounded border border-danger/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
            >
              Delete {prunePreview.deletedCount}
            </button>
          </div>
        )}

        {pruneMessage && (
          <p className="mt-3 border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[10px] text-emerald">
            {pruneMessage}
          </p>
        )}
      </section>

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
