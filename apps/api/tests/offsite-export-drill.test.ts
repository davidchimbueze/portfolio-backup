import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  decryptContents,
  decryptFileToFile,
  encryptContents,
  encryptFileToFile,
  generateAgeKeyPair,
  sha256File,
} from '../src/lib/export-crypto.js';
import { readableBundleName } from '../src/lib/offsite-export.js';
import { verifySnapshotBundle } from '../src/lib/restore.js';

const execFileAsync = promisify(execFile);

async function git(args: string[], cwd?: string): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd });
  return stdout.trim();
}

describe('offsite B2 restore drill (end-to-end)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('encrypts a real git bundle with age, verifies checksum, decrypts, and restores cleanly', async () => {
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-b2-drill-'));
    tempDirs.push(workDir);

    // 1. Create a real source git repository with one commit on main.
    const srcRepo = path.join(workDir, 'src-repo');
    await fs.mkdir(srcRepo);
    await git(['init', '--initial-branch=main'], srcRepo);
    await git(['config', 'user.email', 'drill@example.com'], srcRepo);
    await git(['config', 'user.name', 'Restore Drill'], srcRepo);
    await fs.writeFile(path.join(srcRepo, 'README.md'), '# Portfolio Backup Drill\n');
    await git(['add', 'README.md'], srcRepo);
    await git(['commit', '-m', 'initial commit'], srcRepo);
    const headSha = await git(['rev-parse', 'HEAD'], srcRepo);

    // 2. Create a git bundle (simulating R2 snapshot bundle).
    const bundlePath = path.join(workDir, 'source.bundle');
    await git(['bundle', 'create', bundlePath, '--all'], srcRepo);

    // 3. Encrypt bundle and catalog with age (simulating B2 upload payload).
    const { identity, recipient } = await generateAgeKeyPair();
    const exportDir = path.join(workDir, '2026-12');
    await fs.mkdir(exportDir);

    const encryptedName = readableBundleName('demo-repo', '11111111-2222-3333-4444-555555555555');
    expect(encryptedName).toBe('demo-repo.bundle.age');
    const encryptedBundlePath = path.join(exportDir, encryptedName);
    await encryptFileToFile(bundlePath, encryptedBundlePath, recipient);

    const checksum = await sha256File(encryptedBundlePath);
    const catalogEncrypted = await encryptContents(
      Buffer.from(
        JSON.stringify({
          folder: '2026-12',
          count: 1,
          snapshots: [{ file: encryptedName, slug: 'demo-repo', sha256: checksum }],
        })
      ),
      recipient
    );
    await fs.writeFile(path.join(exportDir, 'catalog.json.age'), catalogEncrypted);

    // 4. Restore drill: decrypt catalog, verify sha256, decrypt bundle, verifySnapshotBundle, and clone.
    const decryptedCatalog = JSON.parse(
      (await decryptContents(await fs.readFile(path.join(exportDir, 'catalog.json.age')), identity)).toString(
        'utf8'
      )
    ) as { snapshots: Array<{ file: string; sha256: string }> };

    expect(decryptedCatalog.snapshots[0]?.file).toBe('demo-repo.bundle.age');
    expect(await sha256File(encryptedBundlePath)).toBe(decryptedCatalog.snapshots[0]?.sha256);

    const decryptedBundlePath = path.join(workDir, 'restored.bundle');
    await decryptFileToFile(encryptedBundlePath, decryptedBundlePath, identity);

    const verification = await verifySnapshotBundle(decryptedBundlePath, { main: headSha });
    expect(verification.ok).toBe(true);
    expect(verification.verified).toBe(true);

    const restoredRepo = path.join(workDir, 'restored-repo');
    await git(['clone', decryptedBundlePath, restoredRepo]);
    expect(await git(['rev-parse', 'HEAD'], restoredRepo)).toBe(headSha);
    expect((await fs.readFile(path.join(restoredRepo, 'README.md'), 'utf8')).trim()).toBe(
      '# Portfolio Backup Drill'
    );
  });
});
