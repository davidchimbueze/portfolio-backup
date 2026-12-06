/**
 * Reports (and optionally removes) completed snapshots that contain the same
 * tracked branch heads. The newest row in each group is always kept.
 *
 * Run: npm run dedupe:snapshots --workspace=apps/api
 * Apply: npm run dedupe:snapshots --workspace=apps/api -- --apply
 */
import fs from 'node:fs';
import path from 'node:path';

function findEnvFile(start: string): string | null {
  let dir = start;
  for (;;) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function loadEnvFile(): void {
  const envFile = findEnvFile(process.cwd());
  if (!envFile) return;
  for (const rawLine of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = rawLine.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1]!;
    let value = (match[2] ?? '').trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { StorageClient } = await import('../lib/s3.js');
const { pruneDuplicateSnapshots, pruneStaleFailures } = await import(
  '../lib/snapshot-maintenance.js'
);

const apply = process.argv.includes('--apply');

const duplicates = await pruneDuplicateSnapshots(db, new StorageClient(), undefined, {
  dryRun: !apply,
});
const failuresRemoved = apply ? await pruneStaleFailures(db) : 0;

console.log(
  JSON.stringify(
    {
      mode: apply ? 'apply' : 'dry-run (pass --apply to delete)',
      duplicatesRemoved: duplicates.duplicatesRemoved,
      hashesFilled: duplicates.hashesFilled,
      bytesReclaimed: duplicates.bytesReclaimed,
      failuresRemoved,
    },
    null,
    2
  )
);

await sqlClient.end();
