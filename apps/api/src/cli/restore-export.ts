/**
 * Encrypted offsite export: newest snapshot per repository, one folder per month.
 *
 *   npm run restore:export --workspace=apps/api
 *   ... -- --to "G:\\My Drive\\Portfolio Backups"
 *   ... -- --rclone-remote gdrive:PortfolioBackups --keep-months 6
 *   ... -- --latest 2 --project <uuid|slug>
 *
 * Requires AGE_RECIPIENT (create a key pair with `npm run restore:keygen`).
 * Each bundle is verified, encrypted with age, and checksummed. The plaintext
 * bundle never leaves the temporary folder. Google Drive upload uses rclone so
 * no Google credentials live in the application.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadEnvFile } from '../lib/load-env.js';
import { uploadExport } from '../lib/drive-export.js';

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { StorageClient } = await import('../lib/s3.js');
const { runDriveExport } = await import('../lib/drive-export.js');

const args = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const recipient = valueOf('--recipient') ?? process.env.AGE_RECIPIENT;
const remote = valueOf('--rclone-remote') ?? process.env.RCLONE_REMOTE;
const to = valueOf('--to');
const keepMonths = Number(valueOf('--keep-months') ?? '6');
const latest = Number(valueOf('--latest') ?? '1');
const projectRef = valueOf('--project');
const keepLocal = args.includes('--keep-local');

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

const storage = new StorageClient();
const result = await runDriveExport(db, storage, recipient, {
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

if (remote) {
  try {
    const upload = await uploadExport(remote, result.outputDir, result.folderName, keepMonths);
    console.log(`Uploaded ${result.folderName} to ${remote}`);
    if (upload.pruned.length > 0) {
      console.log(`Pruned old monthly folders: ${upload.pruned.join(', ')}`);
    }
  } catch (err) {
    console.error(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
    exitCode = 1;
  }
}

const localTarget = to ?? (remote ? undefined : path.resolve('./exports'));
if (localTarget) {
  const destination = path.join(path.resolve(localTarget), result.folderName);
  await fs.mkdir(destination, { recursive: true });
  await fs.cp(result.outputDir, destination, { recursive: true });
  console.log(`Local copy: ${destination}`);
}

if (keepLocal) {
  console.log(`Temporary copy kept: ${result.outputDir}`);
} else {
  await fs.rm(result.workRoot, { recursive: true, force: true });
}

await sqlClient.end();
process.exit(exitCode);
