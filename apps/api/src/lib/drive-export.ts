import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { and, desc, eq, or } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { backupSnapshots, projects } from '../db/schema.js';
import { encryptContents, encryptFileToFile, sha256File } from './export-crypto.js';
import { listBundleTags, verifySnapshotBundle } from './restore.js';
import type { StorageClient } from './s3.js';

const execFileAsync = promisify(execFile);
const RCLONE_TIMEOUT_MS = 60 * 60 * 1000;

export interface ExportRow {
  projectId: string;
  createdAt: Date;
}

/**
 * Keeps the newest `limit` rows per project. Input must be ordered newest
 * first, which is how the export query reads the ledger.
 */
export function pickLatestPerRepo<T extends ExportRow>(rows: T[], limit: number): T[] {
  const seen = new Map<string, number>();
  const picked: T[] = [];
  for (const row of rows) {
    const count = seen.get(row.projectId) ?? 0;
    if (count >= limit) continue;
    seen.set(row.projectId, count + 1);
    picked.push(row);
  }
  return picked;
}

/** `2026-12` in UTC. One folder per month. */
export function exportFolderName(date: Date): string {
  return date.toISOString().slice(0, 7);
}

const MONTH_FOLDER = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Neutral file names keep private repository names out of the Drive listing.
 * The mapping from `01` to a repository lives inside the encrypted catalog.
 */
export function opaqueBundleName(index: number): string {
  return `${String(index + 1).padStart(2, '0')}.bundle.age`;
}

/** Turns `rclone lsf --dirs-only` output into plain folder names. */
export function parseRemoteFolders(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\/+$/, ''))
    .filter((name) => MONTH_FOLDER.test(name));
}

/**
 * Returns old month folders to purge. Never returns the current folder, never
 * touches a name that is not a `YYYY-MM` folder, and keeps the newest `keep`.
 */
export function foldersToPrune(
  folders: string[],
  keep: number,
  current: string
): string[] {
  const sorted = [...new Set(folders.filter((name) => MONTH_FOLDER.test(name)))].sort().reverse();
  const keepSet = new Set(sorted.slice(0, Math.max(keep, 1)));
  keepSet.add(current);
  return sorted.filter((name) => !keepSet.has(name));
}

export interface ExportedSnapshot {
  projectId: string;
  slug: string;
  fullName: string;
  snapshotId: string;
  createdAt: string;
  branchRefs: Record<string, string>;
  tags: string[];
  file: string;
  sha256: string;
  bytes: number;
}

export interface ExportFailure {
  projectId: string;
  snapshotId: string;
  error: string;
}

/** Decrypted shape of `catalog.json.age`. */
export interface ExportCatalog {
  exportedAt: string;
  folder: string;
  encryption: 'age';
  recipient: string;
  count: number;
  snapshots: ExportedSnapshot[];
  failures: ExportFailure[];
}

export interface ExportResult {
  folderName: string;
  workRoot: string;
  outputDir: string;
  exported: ExportedSnapshot[];
  failures: ExportFailure[];
  ok: boolean;
}

export interface RunExportOptions {
  latestPerRepo?: number;
  projectRef?: string;
  now?: Date;
  /** Folder month. A run on the 1st uses the previous day to close last month. */
  folderDate?: Date;
}

/**
 * Downloads, verifies and encrypts the newest completed snapshots. The caller
 * decides where the finished folder goes (local copy or rclone upload).
 *
 * Layout:
 *   <YYYY-MM>/01.bundle.age    encrypted bundle
 *   <YYYY-MM>/catalog.json.age encrypted index: repository, refs, tags, hash
 *   <YYYY-MM>/SHA256SUMS       checksums of the ciphertexts
 *   <YYYY-MM>/RESTORE.txt      instructions, no repository names
 */
export async function runDriveExport(
  db: Database,
  storage: StorageClient,
  ageRecipient: string,
  { latestPerRepo = 1, projectRef, now = new Date(), folderDate }: RunExportOptions = {}
): Promise<ExportResult> {
  const rows = await db
    .select({
      id: backupSnapshots.id,
      projectId: backupSnapshots.projectId,
      branchRefs: backupSnapshots.branchRefs,
      bundleObjectKey: backupSnapshots.bundleObjectKey,
      sizeBytes: backupSnapshots.sizeBytes,
      createdAt: backupSnapshots.createdAt,
      slug: projects.slug,
      fullName: projects.githubFullName,
    })
    .from(backupSnapshots)
    .innerJoin(projects, eq(projects.id, backupSnapshots.projectId))
    .where(
      and(
        eq(backupSnapshots.status, 'completed'),
        projectRef
          ? or(eq(projects.id, projectRef), eq(projects.slug, projectRef))
          : undefined
      )
    )
    .orderBy(desc(backupSnapshots.createdAt));

  const selected = pickLatestPerRepo(rows, Math.max(latestPerRepo, 1));
  const folderName = exportFolderName(folderDate ?? now);
  const workRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-export-'));
  const outputDir = path.join(workRoot, folderName);
  await fs.mkdir(outputDir, { recursive: true });

  const exported: ExportedSnapshot[] = [];
  const failures: ExportFailure[] = [];

  for (const [index, row] of selected.entries()) {
    if (!row.bundleObjectKey) {
      failures.push({
        projectId: row.projectId,
        snapshotId: row.id,
        error: 'Snapshot has no bundle object',
      });
      continue;
    }

    const bundlePath = path.join(workRoot, `${row.projectId}-${row.id}.bundle`);
    try {
      await storage.downloadToFile(row.bundleObjectKey, bundlePath);
      const verification = await verifySnapshotBundle(bundlePath, row.branchRefs);
      if (!verification.ok) {
        failures.push({
          projectId: row.projectId,
          snapshotId: row.id,
          error: verification.error ?? 'Branch heads do not match the stored refs',
        });
        continue;
      }

      // Tags are informational in the catalog. A listing failure must not
      // discard a bundle whose branches already verified.
      const tags = await listBundleTags(bundlePath).catch(() => []);

      const encryptedName = opaqueBundleName(index);
      const encryptedPath = path.join(outputDir, encryptedName);
      await encryptFileToFile(bundlePath, encryptedPath, ageRecipient);
      const [sha256, stat] = await Promise.all([sha256File(encryptedPath), fs.stat(encryptedPath)]);

      exported.push({
        projectId: row.projectId,
        slug: row.slug,
        fullName: row.fullName,
        snapshotId: row.id,
        createdAt: row.createdAt.toISOString(),
        branchRefs: row.branchRefs,
        tags,
        file: encryptedName,
        sha256,
        bytes: stat.size,
      });
    } catch (err) {
      failures.push({
        projectId: row.projectId,
        snapshotId: row.id,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      // The plaintext bundle never stays in the export folder.
      await fs.rm(bundlePath, { force: true });
    }
  }

  const catalog: ExportCatalog = {
    exportedAt: now.toISOString(),
    folder: folderName,
    encryption: 'age',
    recipient: ageRecipient,
    count: exported.length,
    snapshots: exported,
    failures,
  };
  const catalogBytes = Buffer.from(`${JSON.stringify(catalog, null, 2)}\n`);
  await fs.writeFile(
    path.join(outputDir, 'catalog.json.age'),
    await encryptContents(catalogBytes, ageRecipient)
  );
  await fs.writeFile(
    path.join(outputDir, 'SHA256SUMS'),
    exported.map((item) => `${item.sha256}  ${item.file}`).join('\n') + (exported.length ? '\n' : '')
  );
  await fs.writeFile(path.join(outputDir, 'RESTORE.txt'), restoreInstructions());

  return {
    folderName,
    workRoot,
    outputDir,
    exported,
    failures,
    ok: failures.length === 0,
  };
}

/** Plaintext instructions. Repository names stay inside the encrypted catalog. */
function restoreInstructions(): string {
  return `${[
    'Encrypted portfolio backups (age). One bundle per repository.',
    '',
    'The private age identity is not stored on the server. Keep it offline.',
    '',
    'List the snapshots in this folder (decrypts the catalog):',
    '  npm run restore:open --workspace=apps/api -- \\',
    '    --catalog catalog.json.age --identity <identity-file>',
    '',
    'Restore one bundle:',
    '  npm run restore:open --workspace=apps/api -- \\',
    '    --catalog catalog.json.age --identity <identity-file> \\',
    '    --file 01.bundle.age --to <new-folder>',
    '',
    'Without this tool:',
    '  age --decrypt -i <identity-file> -o catalog.json catalog.json.age',
    '  age --decrypt -i <identity-file> -o 01.bundle 01.bundle.age',
    '  git bundle verify 01.bundle',
    '  git clone 01.bundle <new-folder>',
    '  git remote add origin <new-repository-url>',
    '  git push origin --all --tags',
    '',
    'The old GitHub account is not needed. Issues, pull requests, releases and',
    'repository settings are not part of a Git bundle.',
    '',
    'Each .age file is encrypted to the recipient recorded in the catalog.',
    'Check integrity with: sha256sum -c SHA256SUMS',
    '',
  ].join('\n')}`;
}

/** Uploads a finished export folder and prunes old month folders. */
export async function uploadExport(
  remote: string,
  localDir: string,
  folderName: string,
  keepMonths: number
): Promise<{ uploaded: boolean; pruned: string[] }> {
  const base = remote.replace(/\/+$/, '');
  await execFileAsync('rclone', ['copy', localDir, `${base}/${folderName}`], {
    timeout: RCLONE_TIMEOUT_MS,
    maxBuffer: 10 * 1024 * 1024,
  });

  const { stdout } = await execFileAsync('rclone', ['lsf', '--dirs-only', base], {
    timeout: 120_000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const prune = foldersToPrune(parseRemoteFolders(stdout), keepMonths, folderName);
  for (const name of prune) {
    await execFileAsync('rclone', ['purge', `${base}/${name}`], {
      timeout: RCLONE_TIMEOUT_MS,
      maxBuffer: 10 * 1024 * 1024,
    });
  }
  return { uploaded: true, pruned: prune };
}
