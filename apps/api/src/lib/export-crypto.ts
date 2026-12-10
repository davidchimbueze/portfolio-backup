import crypto from 'node:crypto';
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable, Writable } from 'node:stream';
import { Decrypter, Encrypter, generateIdentity, identityToRecipient } from 'age-encryption';


/**
 * age encryption for offsite exports.
 *
 * Only the public recipient is stored on the server. The private identity is
 * generated once, kept offline by the owner, and never placed in the server
 * environment.
 */

export interface AgeKeyPair {
  identity: string;
  recipient: string;
}

export async function generateAgeKeyPair(): Promise<AgeKeyPair> {
  const identity = await generateIdentity();
  const recipient = await identityToRecipient(identity);
  return { identity, recipient };
}

export async function encryptContents(contents: Buffer, recipient: string): Promise<Buffer> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient.trim());
  return Buffer.from(await encrypter.encrypt(new Uint8Array(contents)));
}

export async function decryptContents(contents: Buffer, identity: string): Promise<Buffer> {
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity.trim());
  return Buffer.from(await decrypter.decrypt(new Uint8Array(contents)));
}

/** Streams a file through age so a large bundle never sits in memory. */
export async function encryptFileToFile(
  inputPath: string,
  outputPath: string,
  recipient: string
): Promise<void> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient.trim());
  // The package types use the DOM ReadableStream; @types/node has a slightly
  // different shape. The runtime objects are compatible.
  const encryptStream = encrypter.encrypt.bind(encrypter) as unknown as (
    source: unknown
  ) => Promise<unknown>;
  const encrypted = await encryptStream(Readable.toWeb(fs.createReadStream(inputPath)));
  await pipeline(Readable.fromWeb(encrypted as never), fs.createWriteStream(outputPath));
}

export async function decryptFileToFile(
  inputPath: string,
  outputPath: string,
  identity: string
): Promise<void> {
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity.trim());
  const decryptStream = decrypter.decrypt.bind(decrypter) as unknown as (
    source: unknown
  ) => Promise<unknown>;
  const decrypted = await decryptStream(Readable.toWeb(fs.createReadStream(inputPath)));
  await pipeline(Readable.fromWeb(decrypted as never), fs.createWriteStream(outputPath));
}

export async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  await pipeline(
    fs.createReadStream(filePath),
    new Writable({
      write(chunk, _encoding, done) {
        hash.update(chunk as Buffer);
        done();
      },
    })
  );
  return hash.digest('hex');
}
