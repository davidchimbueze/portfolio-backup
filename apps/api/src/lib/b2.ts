import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';

/**
 * Backblaze B2 over its S3-compatible API.
 *
 * The offsite copy sits in a separate B2 account, so a Neon or object-store
 * failure cannot remove both copies. Credentials are application keys limited
 * to one bucket; they do not expire and need no interactive login.
 */

export interface B2Config {
  endpoint: string;
  region: string;
  bucket: string;
  keyId: string;
  appKey: string;
}

const B2_ENV_KEYS = ['B2_ENDPOINT', 'B2_REGION', 'B2_BUCKET', 'B2_KEY_ID', 'B2_APP_KEY'] as const;

function value(env: NodeJS.ProcessEnv, key: string): string {
  return (env[key] ?? '').trim();
}

/** Names of the B2 variables that are missing or empty. */
export function missingB2Keys(env = process.env): string[] {
  return B2_ENV_KEYS.filter((key) => value(env, key) === '');
}

/** Returns null unless all five B2 variables are present. */
export function readB2Config(env = process.env): B2Config | null {
  if (missingB2Keys(env).length > 0) return null;
  return {
    endpoint: value(env, 'B2_ENDPOINT').replace(/\/+$/, ''),
    region: value(env, 'B2_REGION').replace(/^s3\./i, ''),
    bucket: value(env, 'B2_BUCKET'),
    keyId: value(env, 'B2_KEY_ID'),
    appKey: value(env, 'B2_APP_KEY'),
  };
}

export function createB2Client(config: B2Config): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.keyId,
      secretAccessKey: config.appKey,
    },
    // B2 implements the S3 API, not every AWS checksum extension. Ask the SDK
    // to add checksum headers only when an operation requires them.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

const CONTENT_TYPES: Record<string, string> = {
  'catalog.json.age': 'application/octet-stream',
  'SHA256SUMS': 'text/plain; charset=utf-8',
  'RESTORE.txt': 'text/plain; charset=utf-8',
};

function contentTypeFor(name: string): string {
  return CONTENT_TYPES[name] ?? 'application/octet-stream';
}

/**
 * Uploads every file in an export folder under `<folderName>/`.
 *
 * `Upload` switches to multipart for large bundles, so the 500 MB repository
 * cap never becomes a single fragile request.
 */
export async function uploadExportFolder(
  client: S3Client,
  bucket: string,
  folderName: string,
  localDir: string
): Promise<string[]> {
  const names = (await fsp.readdir(localDir)).sort();
  const uploaded: string[] = [];

  for (const name of names) {
    const filePath = path.join(localDir, name);
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) continue;

    try {
      const upload = new Upload({
        client,
        params: {
          Bucket: bucket,
          Key: `${folderName}/${name}`,
          Body: fs.createReadStream(filePath),
          ContentLength: stat.size,
          ContentType: contentTypeFor(name),
        },
      });
      await upload.done();
      uploaded.push(name);
    } catch (err) {
      console.error(`[b2] failed uploading ${folderName}/${name}:`, err);
    }
  }

  return uploaded;
}

/** Lists `YYYY-MM/` prefixes one level below the bucket root. */
export async function listMonthPrefixes(client: S3Client, bucket: string): Promise<string[]> {
  const found = new Set<string>();
  let continuationToken: string | undefined;

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Delimiter: '/',
        ContinuationToken: continuationToken,
      })
    );
    for (const common of res.CommonPrefixes ?? []) {
      const name = (common.Prefix ?? '').replace(/\/+$/, '');
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(name)) found.add(name);
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return [...found];
}

/** Deletes every object below a prefix, in batches of 1000. */
export async function deletePrefix(client: S3Client, bucket: string, prefix: string): Promise<void> {
  let continuationToken: string | undefined;

  do {
    const list = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );
    const objects = (list.Contents ?? [])
      .map((item) => item.Key)
      .filter((key): key is string => Boolean(key))
      .map((Key) => ({ Key }));

    if (objects.length > 0) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: objects, Quiet: true },
        })
      );
    }
    continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (continuationToken);
}
