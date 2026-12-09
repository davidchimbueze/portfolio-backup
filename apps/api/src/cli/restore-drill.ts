/**
 * Restore drill: proves that stored backup bundles can be read back.
 *
 *   npm run restore:drill --workspace=apps/api
 *   ... -- --latest 2                 # two newest snapshots per project
 *   ... -- --project <uuid>
 *   ... -- --snapshot <uuid>
 *   ... -- --all                      # every completed snapshot
 *   ... -- --keep                     # keep extracted bundles for inspection
 *
 * Default: the newest completed snapshot of every project. Exit code is 1 when
 * any bundle fails verification or does not match its stored branch heads.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import { loadEnvFile } from '../lib/load-env.js';

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { backupSnapshots } = await import('../db/schema.js');
const { StorageClient } = await import('../lib/s3.js');
const { verifySnapshotBundle } = await import('../lib/restore.js');

const args = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const projectId = valueOf('--project');
const snapshotId = valueOf('--snapshot');
const all = args.includes('--all');
const keep = args.includes('--keep');
const latest = Number(valueOf('--latest') ?? '1');
const perProject = all ? Number.POSITIVE_INFINITY : Number.isFinite(latest) && latest > 0 ? latest : 1;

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

let selected = rows;
if (snapshotId) {
  selected = rows.filter((row) => row.id === snapshotId);
} else if (!all) {
  const seen = new Map<string, number>();
  selected = rows.filter((row) => {
    const count = seen.get(row.projectId) ?? 0;
    if (count >= perProject) return false;
    seen.set(row.projectId, count + 1);
    return true;
  });
}

if (selected.length === 0) {
  console.log('No completed snapshots match the selection. Nothing to drill.');
  await sqlClient.end();
  process.exit(0);
}

const storage = new StorageClient();
const workRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-drill-'));
const results: Array<Record<string, unknown>> = [];
let failures = 0;

for (const row of selected) {
  if (!row.bundleObjectKey) {
    failures += 1;
    results.push({ snapshotId: row.id, projectId: row.projectId, ok: false, error: 'no bundle key' });
    continue;
  }

  const bundlePath = path.join(workRoot, `${row.id}.bundle`);
  try {
    await storage.downloadToFile(row.bundleObjectKey, bundlePath);
    const result = await verifySnapshotBundle(bundlePath, row.branchRefs);
    if (!result.ok) failures += 1;
    results.push({
      snapshotId: row.id,
      projectId: row.projectId,
      ok: result.ok,
      verified: result.verified,
      expected: result.expected,
      actual: result.actual,
      missingBranches: result.missingBranches,
      mismatchedBranches: result.mismatchedBranches,
      error: result.error,
    });
  } catch (err) {
    failures += 1;
    results.push({
      snapshotId: row.id,
      projectId: row.projectId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

if (!keep) {
  await fs.rm(workRoot, { recursive: true, force: true });
}

console.log(
  JSON.stringify(
    {
      checked: results.length,
      failures,
      workRoot: keep ? workRoot : undefined,
      results,
    },
    null,
    2
  )
);

if (failures > 0) process.exitCode = 1;
await sqlClient.end();
