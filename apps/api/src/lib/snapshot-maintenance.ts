import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { backupSnapshots } from '../db/schema.js';
import type { StorageClient } from './s3.js';
import { computeContentHash } from './snapshot-hash.js';

export const FAILED_SNAPSHOT_RETENTION_DAYS = 7;
const DELETE_BATCH_SIZE = 500;

export interface DuplicatePruneResult {
  duplicatesRemoved: number;
  hashesFilled: number;
  bytesReclaimed: number;
}

type SnapshotRow = Pick<
  typeof backupSnapshots.$inferSelect,
  'id' | 'projectId' | 'contentHash' | 'branchRefs' | 'bundleObjectKey' | 'sizeBytes'
>;

/**
 * Collapses completed snapshots that contain the same tracked branch heads.
 * The newest row in each group is kept (and given its content hash if the
 * migration could not backfill a duplicate), older rows and their bundles are
 * removed. Pass `dryRun` to report savings without deleting anything.
 *
 * Objects are deleted in batches before their rows, so a storage failure never
 * leaves a paid object behind with no reference pointing at it.
 */
export async function pruneDuplicateSnapshots(
  db: Database,
  storage: StorageClient,
  projectId?: string,
  { dryRun = false }: { dryRun?: boolean } = {}
): Promise<DuplicatePruneResult> {
  const rows = await db
    .select({
      id: backupSnapshots.id,
      projectId: backupSnapshots.projectId,
      contentHash: backupSnapshots.contentHash,
      branchRefs: backupSnapshots.branchRefs,
      bundleObjectKey: backupSnapshots.bundleObjectKey,
      sizeBytes: backupSnapshots.sizeBytes,
    })
    .from(backupSnapshots)
    .where(
      and(
        eq(backupSnapshots.status, 'completed'),
        projectId ? eq(backupSnapshots.projectId, projectId) : undefined
      )
    )
    .orderBy(desc(backupSnapshots.createdAt));

  const seen = new Set<string>();
  const duplicates: SnapshotRow[] = [];
  let hashesFilled = 0;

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

    duplicates.push(snap);
  }

  if (dryRun) {
    return {
      duplicatesRemoved: duplicates.length,
      hashesFilled,
      bytesReclaimed: duplicates.reduce((sum, snap) => sum + (snap.sizeBytes ?? 0), 0),
    };
  }

  const keys = duplicates
    .map((snap) => snap.bundleObjectKey)
    .filter((key): key is string => Boolean(key));

  let failedKeys = new Set<string>();
  if (keys.length > 0) {
    try {
      failedKeys = new Set(await storage.deleteObjects(keys));
    } catch (err) {
      console.error('[maintenance] batch object delete failed; keeping every duplicate row', err);
      return { duplicatesRemoved: 0, hashesFilled, bytesReclaimed: 0 };
    }
    for (const key of failedKeys) {
      console.error(`[maintenance] could not delete ${key}; keeping its snapshot row`);
    }
  }

  const removable = duplicates.filter(
    (snap) => !snap.bundleObjectKey || !failedKeys.has(snap.bundleObjectKey)
  );
  const bytesReclaimed = removable.reduce((sum, snap) => sum + (snap.sizeBytes ?? 0), 0);

  for (let i = 0; i < removable.length; i += DELETE_BATCH_SIZE) {
    const ids = removable.slice(i, i + DELETE_BATCH_SIZE).map((snap) => snap.id);
    await db.delete(backupSnapshots).where(inArray(backupSnapshots.id, ids));
  }

  return { duplicatesRemoved: removable.length, hashesFilled, bytesReclaimed };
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
