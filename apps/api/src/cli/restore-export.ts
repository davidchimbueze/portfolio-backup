/**
 * Encrypted offsite export: newest snapshot per repository, one folder per month.
 *
 *   npm run restore:export --workspace=apps/api
 *   ... -- --to "D:\\Backups\\Portfolio"     # also keep a local copy
 *   ... -- --no-upload                      # no B2 upload, only --to
 *   ... -- --latest 2 --project <uuid|slug>
 *   ... -- --keep-months 6
 *
 * Requires AGE_RECIPIENT and the five B2_* variables (see
 * docs/backblaze-b2-setup.md). Each bundle is verified, encrypted with age and
 * checksummed. The plaintext bundle never leaves the temporary folder.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadEnvFile } from '../lib/load-env.js';

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { StorageClient } = await import('../lib/s3.js');
const { runOffsiteExport, foldersToPrune } = await import('../lib/offsite-export.js');
const {
  createB2Client,
  deletePrefix,
  listMonthPrefixes,
  missingB2Keys,
  readB2Config,
  uploadExportFolder,
} = await import('../lib/b2.js');

const args = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const recipient = valueOf('--recipient') ?? process.env.AGE_RECIPIENT;
const to = valueOf('--to');
const keepMonths = Number(valueOf('--keep-months') ?? '6');
const latest = Number(valueOf('--latest') ?? '1');
const projectRef = valueOf('--project');
const keepLocal = args.includes('--keep-local');
const noUpload = args.includes('--no-upload');
const b2 = readB2Config();

if (!recipient) {
  console.error('AGE_RECIPIENT is not set. Run `npm run restore:keygen --workspace=apps/api` first.');
  await sqlClient.end();
  process.exit(1);
}

if (!Number.isFinite(keepMonths) || keepMonths < 1) {
  console.error('--keep-months must be a positive number.');
  await sqlClient.end();
  process.exit(1);
}

if (!to && (noUpload || !b2)) {
  console.error(
    missingB2Keys().length > 0
      ? `Backblaze B2 is not configured (missing ${missingB2Keys().join(', ')}). Add --to for a local copy.`
      : 'Nothing to do: --no-upload is set and --to is missing.'
  );
  await sqlClient.end();
  process.exit(1);
}

const storage = new StorageClient();
const result = await runOffsiteExport(db, storage, recipient, {
  latestPerRepo: Number.isFinite(latest) && latest > 0 ? latest : 1,
  projectRef,
});

console.log(`Exported ${result.exported.length} snapshot(s) into ${result.outputDir}`);
for (const item of result.exported) {
  console.log(`  ${item.file}  ${item.fullName}  ${item.bytes} bytes`);
}
for (const failure of result.failures) {
  console.error(`  FAILED ${failure.projectId}/${failure.snapshotId}: ${failure.error}`);
}

let exitCode = result.ok ? 0 : 1;
let uploaded = false;

if (!noUpload && b2) {
  try {
    const client = createB2Client(b2);
    const files = await uploadExportFolder(client, b2.bucket, result.folderName, result.outputDir);
    uploaded = true;
    console.log(`Uploaded ${files.length} file(s) to b2:${b2.bucket}/${result.folderName}`);

    const prune = foldersToPrune(
      await listMonthPrefixes(client, b2.bucket),
      keepMonths,
      result.folderName
    );
    for (const name of prune) {
      await deletePrefix(client, b2.bucket, `${name}/`);
    }
    if (prune.length > 0) {
      console.log(`Pruned old monthly folders: ${prune.join(', ')}`);
    }
  } catch (err) {
    console.error(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
    exitCode = 1;
  }
} else if (!noUpload && to) {
  console.warn('Backblaze B2 is not configured; wrote only the local copy.');
}

if (to) {
  const destination = path.join(path.resolve(to), result.folderName);
  await fs.mkdir(destination, { recursive: true });
  await fs.cp(result.outputDir, destination, { recursive: true });
  console.log(`Local copy: ${destination}`);
}

if (!uploaded && !to) {
  exitCode = 1;
}

if (keepLocal) {
  console.log(`Temporary copy kept: ${result.outputDir}`);
} else {
  await fs.rm(result.workRoot, { recursive: true, force: true });
}

await sqlClient.end();
process.exit(exitCode);
