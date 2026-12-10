import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  decryptContents,
  decryptFileToFile,
  encryptContents,
  encryptFileToFile,
  generateAgeKeyPair,
  sha256File,
} from '../src/lib/export-crypto.js';

describe('age export encryption', () => {
  it('round-trips a bundle with the matching identity', async () => {
    const { identity, recipient } = await generateAgeKeyPair();
    expect(recipient.startsWith('age1')).toBe(true);
    expect(identity.startsWith('AGE-SECRET-KEY-')).toBe(true);

    const plaintext = Buffer.from('git bundle bytes');
    const ciphertext = await encryptContents(plaintext, recipient);
    expect(ciphertext.equals(plaintext)).toBe(false);

    const decrypted = await decryptContents(ciphertext, identity);
    expect(decrypted.equals(plaintext)).toBe(true);
  });

  it('does not decrypt with a different identity', async () => {
    const first = await generateAgeKeyPair();
    const second = await generateAgeKeyPair();
    const ciphertext = await encryptContents(Buffer.from('secret'), first.recipient);

    await expect(decryptContents(ciphertext, second.identity)).rejects.toThrow();
  });

  it('streams files and produces a matching checksum', async () => {
    const { identity, recipient } = await generateAgeKeyPair();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'age-stream-'));
    const plainPath = path.join(dir, 'bundle.bin');
    const encryptedPath = path.join(dir, 'bundle.bin.age');
    const restoredPath = path.join(dir, 'bundle.bin.out');
    const bytes = Buffer.from('streamed bundle payload'.repeat(1000));

    try {
      await fs.writeFile(plainPath, bytes);
      await encryptFileToFile(plainPath, encryptedPath, recipient);
      await decryptFileToFile(encryptedPath, restoredPath, identity);

      expect((await fs.readFile(restoredPath)).equals(bytes)).toBe(true);
      const hash = await sha256File(encryptedPath);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
