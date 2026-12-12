import { NORMALIZE_SKIP_BYTES, normalizeImageBuffer } from './image-normalize.js';
import type { StorageClient } from './s3.js';

interface NormalizedObject {
  bytesBefore: number;
  bytes: number;
  contentType: string;
  width: number;
  height: number;
}

/**
 * Best-effort server-side normalization for an already uploaded image.
 *
 * Files at or below the skip threshold are not downloaded at all, so the
 * normal path (browser-compressed uploads) costs nothing. Larger files are
 * resized to a display size and re-encoded as WebP in place. A failure here
 * never rejects the upload; the original object stays usable.
 */
export async function normalizeStoredImage(
  storage: StorageClient,
  objectKey: string,
  contentLength: number | undefined,
  maxBytes: number
): Promise<NormalizedObject | null> {
  if (contentLength !== undefined && contentLength <= NORMALIZE_SKIP_BYTES) {
    return null;
  }

  let input: Buffer;
  try {
    input = await storage.downloadBuffer(objectKey, maxBytes + 1);
  } catch (err) {
    console.error(`[media] could not download ${objectKey} for normalization`, err);
    return null;
  }

  let result;
  try {
    result = await normalizeImageBuffer(input);
  } catch (err) {
    // Corrupt or unsupported image: keep the original bytes.
    console.error(`[media] could not normalize ${objectKey}`, err);
    return null;
  }

  if (!result.changed) return null;

  try {
    await storage.uploadBuffer(
      objectKey,
      result.buffer,
      result.contentType,
      'public, max-age=31536000, immutable'
    );
  } catch (err) {
    console.error(`[media] could not store normalized ${objectKey}`, err);
    return null;
  }

  return {
    bytesBefore: result.bytesBefore,
    bytes: result.bytesAfter,
    contentType: result.contentType,
    width: result.outputWidth,
    height: result.outputHeight,
  };
}
