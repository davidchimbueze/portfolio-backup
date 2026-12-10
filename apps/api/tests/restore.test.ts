import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listBundleTags, verifySnapshotBundle } from '../src/lib/restore.js';

let workDir: string;
let bundlePath: string;
let heads: Record<string, string>;

beforeAll(async () => {
  workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-bundle-test-'));
  const repo = path.join(workDir, 'repo');
  await fs.mkdir(repo);
  const git = (args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });

  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.email', 'test@example.com']);
  git(['config', 'user.name', 'Restore Test']);
  await fs.writeFile(path.join(repo, 'README.md'), 'one\n');
  git(['add', '.']);
  git(['commit', '-q', '-m', 'one']);
  const main = git(['rev-parse', 'HEAD']).trim();

  git(['checkout', '-q', '-b', 'dev']);
  await fs.writeFile(path.join(repo, 'README.md'), 'two\n');
  git(['commit', '-q', '-am', 'two']);
  const dev = git(['rev-parse', 'HEAD']).trim();

  bundlePath = path.join(workDir, 'repo.bundle');
  git(['tag', 'v1.0.0']);
  git(['bundle', 'create', bundlePath, '--all']);
  heads = { main, dev };
}, 60_000);

afterAll(async () => {
  await fs.rm(workDir, { recursive: true, force: true });
});

describe('snapshot restore drill', () => {
  it('verifies a bundle and matches the stored branch heads', async () => {
    const result = await verifySnapshotBundle(bundlePath, heads);
    expect(result.error).toBeUndefined();
    expect(result.verified).toBe(true);
    expect(result.ok).toBe(true);
    expect(result.actual).toEqual(heads);
    expect(result.missingBranches).toEqual([]);
    expect(result.mismatchedBranches).toEqual([]);
  });

  it('reports a branch head mismatch', async () => {
    const result = await verifySnapshotBundle(bundlePath, {
      ...heads,
      main: '0'.repeat(40),
    });
    expect(result.verified).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.mismatchedBranches).toEqual(['main']);
  });

  it('rejects a truncated bundle', async () => {
    const tampered = path.join(workDir, 'tampered.bundle');
    const bytes = await fs.readFile(bundlePath);
    await fs.writeFile(tampered, bytes.subarray(0, Math.floor(bytes.length / 2)));

    const result = await verifySnapshotBundle(tampered, heads);
    expect(result.ok).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('lists the tags carried by the bundle', async () => {
    await expect(listBundleTags(bundlePath)).resolves.toContain('v1.0.0');
  });
});
