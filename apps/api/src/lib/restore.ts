import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 5 * 60 * 1000;

export interface RestoreResult {
  ok: boolean;
  verified: boolean;
  expected: Record<string, string>;
  actual: Record<string, string>;
  missingBranches: string[];
  mismatchedBranches: string[];
  error?: string;
}

async function git(args: string[], cwd?: string): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

/** Reads the refs a bundle advertises, without extracting any objects. */
export async function listBundleHeads(bundlePath: string): Promise<Record<string, string>> {
  const stdout = await git(['bundle', 'list-heads', bundlePath]);
  const heads: Record<string, string> = {};
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.trim().match(/^([0-9a-f]{40,64})\s+(refs\/\S+|\S+)$/);
    if (match) heads[match[2]!] = match[1]!;
  }
  return heads;
}

/** Tag names a bundle advertises, without the `refs/tags/` prefix. */
export async function listBundleTags(bundlePath: string): Promise<string[]> {
  const heads = await listBundleHeads(bundlePath);
  return Object.keys(heads)
    .filter((ref) => ref.startsWith('refs/tags/'))
    .map((ref) => ref.slice('refs/tags/'.length))
    .sort();
}

export function branchHeads(refs: Record<string, string>): Record<string, string> {
  const heads: Record<string, string> = {};
  for (const [ref, sha] of Object.entries(refs)) {
    const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref;
    heads[branch] = sha;
  }
  return heads;
}

/**
 * Proves a snapshot bundle is restorable.
 *
 * 1. `git bundle verify` checks prerequisites and object integrity.
 * 2. The bundle is fetched into a fresh bare repository. A bundle whose
 *    payload is truncated can pass step 1, so `verified` is only set once the
 *    fetch succeeds.
 * 3. Every tracked branch head is compared with the stored `branch_refs`.
 *
 * The temporary repository is always removed by the caller or by this helper.
 */
export async function verifySnapshotBundle(
  bundlePath: string,
  expected: Record<string, string>
): Promise<RestoreResult> {
  const actual: Record<string, string> = {};
  const result: RestoreResult = {
    ok: false,
    verified: false,
    expected,
    actual,
    missingBranches: [],
    mismatchedBranches: [],
  };

  try {
    // `bundle verify` only proves the header and prerequisites are readable.
    // A truncated bundle can pass it, so "verified" is claimed only after the
    // objects are actually fetched into a scratch repository.
    await git(['bundle', 'verify', bundlePath]);

    const restoreDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-restore-'));
    try {
      await git(['init', '--quiet', '--bare', restoreDir]);
      await git(['fetch', '--quiet', bundlePath, '+refs/heads/*:refs/heads/*'], restoreDir);
      const stdout = await git(
        ['for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads'],
        restoreDir
      );
      for (const line of stdout.split(/\r?\n/)) {
        const match = line.trim().match(/^([0-9a-f]{40,64})\s+(refs\/heads\/\S+)$/);
        if (match) actual[match[2]!.slice('refs/heads/'.length)] = match[1]!;
      }
      result.verified = true;
    } finally {
      await fs.rm(restoreDir, { recursive: true, force: true });
    }
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    return result;
  }

  for (const [branch, sha] of Object.entries(expected)) {
    if (!(branch in actual)) {
      result.missingBranches.push(branch);
    } else if (actual[branch] !== sha) {
      result.mismatchedBranches.push(branch);
    }
  }

  result.ok = result.missingBranches.length === 0 && result.mismatchedBranches.length === 0;
  return result;
}

export interface RestoredClone {
  directory: string;
  branches: string[];
  tags: string[];
}

/**
 * Clones a bundle into a working directory and detaches it from the bundle.
 *
 * The clone's `origin` points at a local file, so it is removed. A push must
 * therefore go to an explicit new remote that the owner chooses.
 */
export async function cloneBundleToDirectory(
  bundlePath: string,
  targetDir: string
): Promise<RestoredClone> {
  await git(['clone', '--quiet', bundlePath, targetDir]);
  await git(['-C', targetDir, 'remote', 'remove', 'origin']).catch(() => undefined);

  const branchOutput = await git([
    '-C',
    targetDir,
    'for-each-ref',
    '--format=%(refname:short)',
    'refs/heads',
  ]);
  const tagOutput = await git(['-C', targetDir, 'tag', '--list']);

  return {
    directory: targetDir,
    branches: branchOutput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    tags: tagOutput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
  };
}

/** Checks a bundle's header and object integrity without restoring it. */
export async function verifyBundleFile(bundlePath: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await git(['bundle', 'verify', bundlePath]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
