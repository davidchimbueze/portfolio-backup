import { describe, expect, it, vi } from 'vitest';
import type { Database } from '../src/db/index.js';
import {
  FAILED_SNAPSHOT_RETENTION_DAYS,
  pruneDuplicateSnapshots,
  pruneStaleFailures,
} from '../src/lib/snapshot-maintenance.js';
import type { StorageClient } from '../src/lib/s3.js';
import { computeContentHash } from '../src/lib/snapshot-hash.js';

interface Row {
  id: string;
  projectId: string;
  contentHash: string | null;
  branchRefs: Record<string, string>;
  bundleObjectKey: string | null;
  sizeBytes: number | null;
  status: string;
  createdAt: Date;
}

function row(overrides: Partial<Row> & { id: string }): Row {
  const branchRefs = overrides.branchRefs ?? { main: 'a'.repeat(40) };
  return {
    projectId: 'p1',
    contentHash: computeContentHash(branchRefs),
    branchRefs,
    bundleObjectKey: `bundles/${overrides.id}.bundle`,
    sizeBytes: 100,
    status: 'completed',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function idsFromCondition(condition: unknown): string[] {
  const found: string[] = [];
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    // Drizzle wraps bound values in Param nodes; StringChunk also has `value`.
    if (typeof record.value === 'string' && 'encoder' in record) found.push(record.value);
    if (Array.isArray(record.queryChunks)) record.queryChunks.forEach(walk);
    if (Array.isArray(value)) value.forEach(walk);
  };
  walk(condition);
  return found;
}

/** Minimal Drizzle-shaped double: select→from→where→orderBy and update/delete. */
function fakeDb(rows: Row[], deleted: string[][]) {
  const updated: Array<{ id: string; hash: string }> = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ orderBy: async () => rows }) }) }),
    update: () => ({
      set: (values: { contentHash: string }) => ({
        where: async (condition: unknown) => {
          for (const id of idsFromCondition(condition)) {
            updated.push({ id, hash: values.contentHash });
          }
        },
      }),
    }),
    delete: () => ({
      where: (condition: unknown) => {
        const ids = idsFromCondition(condition);
        deleted.push(ids);
        const result = Promise.resolve([]) as Promise<unknown[]> & {
          returning: () => Promise<Array<{ id: string }>>;
        };
        result.returning = async () => rows.map((r) => ({ id: r.id }));
        return result;
      },
    }),
  };
  return { db: db as unknown as Database, updated };
}

function fakeStorage(failing: string[] = []) {
  const deleteObjects = vi.fn(async (keys: string[]) =>
    keys.filter((key) => failing.includes(key))
  );
  return { storage: { deleteObjects } as unknown as StorageClient, deleteObjects };
}

describe('duplicate snapshot pruning', () => {
  it('keeps the newest row in each hash group and deletes older bundles in a batch', async () => {
    const rows = [
      row({ id: 'new', createdAt: new Date('2026-02-02T00:00:00Z') }),
      row({ id: 'old', createdAt: new Date('2026-02-01T00:00:00Z') }),
      row({ id: 'other', branchRefs: { dev: 'b'.repeat(40) } }),
    ];
    const deleted: string[][] = [];
    const { db } = fakeDb(rows, deleted);
    const { storage, deleteObjects } = fakeStorage();

    const result = await pruneDuplicateSnapshots(db, storage);

    expect(result.duplicatesRemoved).toBe(1);
    expect(result.bytesReclaimed).toBe(100);
    expect(deleteObjects).toHaveBeenCalledWith(['bundles/old.bundle']);
    expect(deleted[0]).toEqual(['old']);
  });

  it('reports savings without deleting in dry-run mode', async () => {
    const rows = [row({ id: 'a' }), row({ id: 'b' })];
    const deleted: string[][] = [];
    const { db } = fakeDb(rows, deleted);
    const { storage, deleteObjects } = fakeStorage();

    const result = await pruneDuplicateSnapshots(db, storage, undefined, { dryRun: true });

    expect(result.duplicatesRemoved).toBe(1);
    expect(deleteObjects).not.toHaveBeenCalled();
    expect(deleted).toEqual([]);
  });

  it('keeps the row when its object cannot be deleted', async () => {
    const rows = [row({ id: 'a' }), row({ id: 'b' })];
    const deleted: string[][] = [];
    const { db } = fakeDb(rows, deleted);
    const { storage } = fakeStorage(['bundles/b.bundle']);

    const result = await pruneDuplicateSnapshots(db, storage);

    expect(result.duplicatesRemoved).toBe(0);
    expect(result.bytesReclaimed).toBe(0);
    expect(deleted).toEqual([]);
  });

  it('backfills a missing content hash on the row it keeps', async () => {
    const branchRefs = { main: 'c'.repeat(40) };
    const rows = [row({ id: 'keep', branchRefs, contentHash: null })];
    const deleted: string[][] = [];
    const { db, updated } = fakeDb(rows, deleted);
    const { storage } = fakeStorage();

    const result = await pruneDuplicateSnapshots(db, storage);

    expect(result.hashesFilled).toBe(1);
    expect(updated).toEqual([{ id: 'keep', hash: computeContentHash(branchRefs) }]);
  });
});

describe('stale failure pruning', () => {
  it('uses a seven-day cutoff', () => {
    expect(FAILED_SNAPSHOT_RETENTION_DAYS).toBe(7);
  });

  it('returns the number of removed failed rows', async () => {
    const deleted: string[][] = [];
    const { db } = fakeDb([row({ id: 'f1' }), row({ id: 'f2' })], deleted);

    await expect(pruneStaleFailures(db)).resolves.toBe(2);
  });
});
