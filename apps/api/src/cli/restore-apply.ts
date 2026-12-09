/**
 * Restores a snapshot bundle into a working Git repository.
 *
 *   npm run restore:apply --workspace=apps/api
 *   ... -- --latest                       # newest snapshot of any repository
 *   ... -- --project <uuid|slug>          # newest snapshot of one repository
 *   ... -- --snapshot <uuid>              # a specific snapshot
 *   ... -- --to <dir>                     # where the working copy goes
 *   ... -- --keep-bundle                  # keep the downloaded .bundle file
 *
 * The bundle is verified before it is cloned. The clone has no `origin`, so
 * it cannot push back to the old GitHub repository by accident. The command
 * prints the next steps for a new remote.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { and, desc, eq, or } from 'drizzle-orm';
import { loadEnvFile } from '../lib/load-env.js';
import { bundleFilename } from '../lib/snapshot-filename.js';

loadEnvFile();

const execFileAsync = promisify(execFile);
const { db, sqlClient } = await import('../db/index.js');
const { backupSnapshots, projects } = await import('../db/schema.js');
const { StorageClient } = await import('../lib/s3.js');
const { verifySnapshotBundle } = await import('../lib/restore.js');

const args = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const snapshotId = valueOf('--snapshot');
const projectRef = valueOf('--project');
const to = valueOf('--to');
const keepBundle = args.includes('--keep-bundle');
const latest = args.includes('--latest');

if (!snapshotId && !projectRef && !latest) {
  console.error(
    'Choose a snapshot: --latest, --project <uuid|slug>, or --snapshot <uuid>.'
  );
  await sqlClient.end();
  process.exit(1);
}

const [row] = await db
  .select({
    id: backupSnapshots.id,
    projectId: backupSnapshots.projectId,
    branchRefs: backupSnapshots.branchRefs,
    bundleObjectKey: backupSnapshots.bundleObjectKey,
    createdAt: backupSnapshots.createdAt,
    slug: projects.slug,
    fullName: projects.githubFullName,
  })
  .from(backupSnapshots)
  .innerJoin(projects, eq(projects.id, backupSnapshots.projectId))
  .where(
    and(
      eq(backupSnapshots.status, 'completed'),
      snapshotId
        ? eq(backupSnapshots.id, snapshotId)
        : projectRef
          ? or(eq(projects.id, projectRef), eq(projects.slug, projectRef))
          : undefined
    )
  )
  .orderBy(desc(backupSnapshots.createdAt))
  .limit(1);

if (!row) {
  console.error('No completed snapshot matches the selection.');
  await sqlClient.end();
  process.exit(1);
}

if (!row.bundleObjectKey) {
  console.error(`Snapshot ${row.id} has no bundle object.`);
  await sqlClient.end();
  process.exit(1);
}

const filename = bundleFilename(row.fullName, row.createdAt);
const targetDir = path.resolve(to ?? `./restored/${row.slug}`);
const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-restore-apply-'));
const bundlePath = path.join(workDir, filename);
const storage = new StorageClient();

async function fail(message: string): Promise<never> {
  console.error(message);
  await fs.rm(workDir, { recursive: true, force: true });
  await sqlClient.end();
  process.exit(1);
}

const existing = await fs.readdir(targetDir).catch(() => null);
if (existing && existing.length > 0) {
  await fail(`Target ${targetDir} already exists and is not empty. Choose another --to path.`);
}

console.log(`Snapshot ${row.id} (${new Date(row.createdAt).toISOString()})`);
console.log(`Repository ${row.fullName}`);
console.log(`Downloading ${filename} …`);

try {
  await storage.downloadToFile(row.bundleObjectKey, bundlePath);
} catch (err) {
  await fail(`Download failed: ${err instanceof Error ? err.message : String(err)}`);
}

const verification = await verifySnapshotBundle(bundlePath, row.branchRefs);
if (!verification.ok) {
  await fail(
    `Bundle verification failed: ${verification.error ?? 'branch heads do not match'}`
  );
}

console.log(`Verified ${Object.keys(row.branchRefs).length} tracked branch head(s).`);

try {
  await fs.mkdir(path.dirname(targetDir), { recursive: true });
  await execFileAsync('git', ['clone', '--quiet', bundlePath, targetDir], {
    timeout: 10 * 60 * 1000,
  });
  // The clone's origin points at a temporary bundle file. Remove it so a push
  // must go to a deliberate new remote.
  await execFileAsync('git', ['-C', targetDir, 'remote', 'remove', 'origin'], {
    timeout: 30_000,
  }).catch(() => undefined);

  const { stdout: branches } = await execFileAsync(
    'git',
    ['-C', targetDir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads'],
    { timeout: 30_000 }
  );
  const { stdout: tags } = await execFileAsync(
    'git',
    ['-C', targetDir, 'tag', '--list'],
    { timeout: 30_000 }
  );

  console.log('');
  console.log(`Restored into ${targetDir}`);
  console.log(`Branches: ${branches.trim().split(/\r?\n/).filter(Boolean).join(', ') || 'none'}`);
  console.log(`Tags: ${tags.trim().split(/\r?\n/).filter(Boolean).join(', ') || 'none'}`);
  console.log('');
  console.log('Next steps:');
  console.log('  1. Create an empty repository on any host (GitHub, GitLab, Codeberg, self-hosted).');
  console.log('  2. git remote add origin <new-repository-url>');
  console.log('  3. git push origin --all --tags');
  console.log('');
  console.log('The old GitHub account is not needed for any of these steps.');
} catch (err) {
  await fail(`Restore failed: ${err instanceof Error ? err.message : String(err)}`);
}

if (!keepBundle) {
  await fs.rm(workDir, { recursive: true, force: true });
} else {
  console.log(`Bundle kept at ${bundlePath}`);
}

await sqlClient.end();
