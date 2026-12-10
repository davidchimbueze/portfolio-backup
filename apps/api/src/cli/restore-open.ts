/**
 * Opens an encrypted export and restores it into a working repository.
 *
 *   npm run restore:open --workspace=apps/api -- \
 *     --catalog catalog.json.age --identity ~/keys/portfolio-age.txt
 *
 *   npm run restore:open --workspace=apps/api -- \
 *     --catalog catalog.json.age --identity ~/keys/portfolio-age.txt \
 *     --file 01.bundle.age --to ./restored/portfolio
 *
 * The identity stays on your machine. The command decrypts into a temporary
 * folder, verifies the bundle, clones branches and tags, and prints push steps.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ExportCatalog } from '../lib/offsite-export.js';
import { decryptContents, decryptFileToFile } from '../lib/export-crypto.js';
import { cloneBundleToDirectory, verifyBundleFile } from '../lib/restore.js';

const args = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

const file = valueOf('--file');
const catalogPath = valueOf('--catalog');
const identity = valueOf('--identity');

if (!identity || (!file && !catalogPath)) {
  console.error(
    'Usage: restore:open -- --identity <identity-file> [--catalog catalog.json.age] [--file 01.bundle.age] [--to <dir>]'
  );
  process.exit(1);
}

const identityText = (await fs.readFile(path.resolve(identity), 'utf8')).trim();

let catalog: ExportCatalog | null = null;
if (catalogPath) {
  try {
    const decrypted = await decryptContents(
      await fs.readFile(path.resolve(catalogPath)),
      identityText
    );
    catalog = JSON.parse(decrypted.toString('utf8')) as ExportCatalog;
  } catch (err) {
    console.error(`Could not read the catalog: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

// No --file means "show me what is inside".
if (!file) {
  if (!catalog || catalog.snapshots.length === 0) {
    console.log('The catalog contains no snapshots.');
    process.exit(0);
  }
  console.log(`Export ${catalog.folder} — ${catalog.count} snapshot(s)`);
  for (const item of catalog.snapshots) {
    const tags = item.tags.length > 0 ? ` tags: ${item.tags.join(', ')}` : '';
    console.log(
      `  ${item.file}  ${item.fullName}  ${item.createdAt.slice(0, 10)}${tags}`
    );
  }
  console.log('');
  console.log('Restore one with --file <name> and optional --to <dir>.');
  process.exit(0);
}

const entry = catalog?.snapshots.find((item) => item.file === path.basename(file)) ?? null;
const filePath = path.resolve(file);
const folderName = entry?.slug ?? path.basename(filePath).replace(/\.bundle\.age$/, '');
const targetDir = path.resolve(valueOf('--to') ?? `./restored/${folderName}`);
const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-open-'));
const bundlePath = path.join(workDir, `${folderName}.bundle`);

const existing = await fs.readdir(targetDir).catch(() => null);
if (existing && existing.length > 0) {
  console.error(`Target ${targetDir} already exists and is not empty. Choose another --to path.`);
  await fs.rm(workDir, { recursive: true, force: true });
  process.exit(1);
}

try {
  await decryptFileToFile(filePath, bundlePath, identityText);
} catch (err) {
  console.error(`Decryption failed: ${err instanceof Error ? err.message : String(err)}`);
  await fs.rm(workDir, { recursive: true, force: true });
  process.exit(1);
}

const verification = await verifyBundleFile(bundlePath);
if (!verification.ok) {
  console.error(`Bundle verification failed: ${verification.error}`);
  await fs.rm(workDir, { recursive: true, force: true });
  process.exit(1);
}

const clone = await cloneBundleToDirectory(bundlePath, targetDir);

console.log(`Restored ${entry?.fullName ?? folderName} into ${clone.directory}`);
console.log(`Branches: ${clone.branches.join(', ') || 'none'}`);
console.log(`Tags: ${clone.tags.join(', ') || 'none'}`);
console.log('');
console.log('Next steps:');
console.log('  1. Create an empty repository on any host (GitHub, GitLab, Codeberg, self-hosted).');
console.log('  2. git remote add origin <new-repository-url>');
console.log('  3. git push origin --all --tags');
console.log('');
console.log('The old GitHub account is not needed for any of these steps.');

await fs.rm(workDir, { recursive: true, force: true });
