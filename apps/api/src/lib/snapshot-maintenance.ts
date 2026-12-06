import { and, desc, eq, lt } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { backupSnapshots } from '../db/schema.js';
import type { StorageClient } from './s3.js';
import { computeContentHash } from './snapshot-hash.js';

export const FAILED_SNAPSHOT_RETENTION_DAYS = 7;

export interface DuplicatePruneResult {
  duplicatesRemoved: number;
  hashesFilled: number;
  bytesReclaimed: number;
}

/**
 * Collapses completed snapshots that contain the same tracked branch heads.
 * The newest row in each group is kept (and given its content hash if the
 * migration could not backfill a duplicate), older rows and their bundles are
 * removed. Pass `dryRun` to report savings without deleting anything.
 */
export async function pruneDuplicateSnapshots(
  db: Database,
  storage: StorageClient,
  projectId?: string,
  { dryRun = false }: { dryRun?: boolean } = {}
): Promise<DuplicatePruneResult> {
  const rows = await db
    .select()
    .from(backupSnapshots)
    .where(
      and(
        eq(backupSnapshots.status, 'completed'),
        projectId ? eq(backupSnapshots.projectId, projectId) : undefined
      )
    )
    .orderBy(desc(backupSnapshots.createdAt));

  const seen = new Set<string>();
  let duplicatesRemoved = 0;
  let hashesFilled = 0;
  let bytesReclaimed = 0;

  for (const snap of rows) {
    const hash = snap.contentHash ?? computeContentHash(snap.branchRefs);
    const key = `${snap.projectId}:${hash}`;

    if (!seen.has(key)) {
      seen.add(key);
      if (!snap.contentHash && Object.keys(snap.branchRefs).length > 0) {
        if (!dryRun) {
          await db
            .update(backupSnapshots)
            .set({ contentHash: hash })
            .where(eq(backupSnapshots.id, snap.id));
        }
        hashesFilled += 1;
      }
      continue;
    }

    if (dryRun) {
      bytesReclaimed += snap.sizeBytes ?? 0;
      duplicatesRemoved += 1;
      continue;
    }

    if (snap.bundleObjectKey) {
      try {
        await storage.deleteObject(snap.bundleObjectKey);
      } catch (err) {
        // Keep the row so the next maintenance pass retries instead of
        // orphaning a paid object with no reference pointing at it.
        console.error(
          `[maintenance] could not delete ${snap.bundleObjectKey}; keeping snapshot ${snap.id}`,
          err
        );
        continue;
      }
    }

    await db.delete(backupSnapshots).where(eq(backupSnapshots.id, snap.id));
    bytesReclaimed += snap.sizeBytes ?? 0;
    duplicatesRemoved += 1;
  }

  return { duplicatesRemoved, hashesFilled, bytesReclaimed };
}

/** Failed attempts never uploaded a bundle; after a week they are audit noise. */
export async function pruneStaleFailures(
  db: Database,
  projectId?: string,
  olderThanDays = FAILED_SNAPSHOT_RETENTION_DAYS
): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(backupSnapshots)
    .where(
      and(
        eq(backupSnapshots.status, 'failed'),
        lt(backupSnapshots.createdAt, cutoff),
        projectId ? eq(backupSnapshots.projectId, projectId) : undefined
      )
    )
    .returning({ id: backupSnapshots.id });
  return deleted.length;
}
