/**
 * Normalizes existing site identity images in place.
 *
 *   npm run media:normalize --workspace=apps/api            # dry run
 *   npm run media:normalize --workspace=apps/api -- --apply  # write
 *   ... -- --kind avatar                                     # one asset
 *
 * The same rule as the upload path applies: files at or below 400 KB are left
 * untouched; larger images are resized to a 1600 px long edge and re-encoded
 * as WebP. Résumés are never touched.
 */
import { loadEnvFile } from '../lib/load-env.js';

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { siteSettings } = await import('../db/schema.js');
const { StorageClient } = await import('../lib/s3.js');
const { normalizeImageBuffer } = await import('../lib/image-normalize.js');
const { NORMALIZE_SKIP_BYTES } = await import('../lib/image-normalize.js');

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const kindArg = args.includes('--kind') ? args[args.indexOf('--kind') + 1] : 'all';
const kinds = kindArg === 'all' ? (['avatar', 'og'] as const) : ([kindArg] as const);
const storage = new StorageClient();

const [settings] = await db.select().from(siteSettings);
if (!settings) {
  console.log('No site settings row exists yet. Nothing to normalize.');
  await sqlClient.end();
  process.exit(0);
}

const columns = {
  avatar: settings.avatarObjectKey,
  og: settings.ogImageObjectKey,
} as const;

const report: Array<Record<string, unknown>> = [];

for (const kind of kinds) {
  if (kind !== 'avatar' && kind !== 'og') {
    console.error(`Unknown kind "${kind}". Use avatar, og, or all.`);
    process.exitCode = 1;
    continue;
  }

  const objectKey = columns[kind];
  if (!objectKey) {
    report.push({ kind, status: 'not set' });
    continue;
  }

  const head = await storage.headObject(objectKey);
  if (!head.exists) {
    report.push({ kind, objectKey, status: 'missing from storage' });
    continue;
  }

  if (head.contentLength !== undefined && head.contentLength <= NORMALIZE_SKIP_BYTES) {
    report.push({ kind, objectKey, status: 'already small', bytes: head.contentLength });
    continue;
  }

  const input = await storage.downloadBuffer(objectKey);
  const result = await normalizeImageBuffer(input);
  if (!result.changed) {
    report.push({ kind, objectKey, status: 'no change needed', bytes: input.length });
    continue;
  }

  if (apply) {
    await storage.uploadBuffer(
      objectKey,
      result.buffer,
      result.contentType,
      'public, max-age=31536000, immutable'
    );
  }

  report.push({
    kind,
    objectKey,
    status: apply ? 'normalized' : 'would normalize',
    beforeBytes: result.bytesBefore,
    afterBytes: result.bytesAfter,
    savedBytes: result.bytesBefore - result.bytesAfter,
    width: result.width,
    height: result.height,
    contentType: result.contentType,
  });
}

console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run (pass --apply)', report }, null, 2));

await sqlClient.end();
