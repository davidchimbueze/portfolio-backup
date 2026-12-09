/**
 * Reports (and optionally removes) completed snapshots that contain the same
 * tracked branch heads. The newest row in each group is always kept.
 *
 * Run: npm run dedupe:snapshots --workspace=apps/api
 * Apply: npm run dedupe:snapshots --workspace=apps/api -- --apply
 */
import { loadEnvFile } from '../lib/load-env.js';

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
