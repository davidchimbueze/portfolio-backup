import sharp from 'sharp';

/** Long edge of a normalized display image. */
export const NORMALIZE_MAX_EDGE = 1600;
/** Files at or below this size are left untouched when they are already in bounds. */
export const NORMALIZE_SKIP_BYTES = 400 * 1024;
/** WebP quality for normalized images. */
const NORMALIZE_QUALITY = 82;

interface NormalizeResult {
  buffer: Buffer;
  contentType: string;
  changed: boolean;
  width: number;
  height: number;
  outputWidth: number;
  outputHeight: number;
  bytesBefore: number;
  bytesAfter: number;
}

const MIME_BY_FORMAT: Record<string, string> = {
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  tiff: 'image/tiff',
  heif: 'image/heif',
};

/**
 * Produces a display-sized WebP for large raster images.
 *
 * The rule matches the browser compressor: skip when the image is already
 * within `maxEdge` and under `skipBytes`. Vectors are never rasterized.
 */
export async function normalizeImageBuffer(
  input: Buffer,
  {
    maxEdge = NORMALIZE_MAX_EDGE,
    quality = NORMALIZE_QUALITY,
    skipBytes = NORMALIZE_SKIP_BYTES,
  }: { maxEdge?: number; quality?: number; skipBytes?: number } = {}
): Promise<NormalizeResult> {
  const meta = await sharp(input).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const format = (meta.format ?? '').toLowerCase();
  const contentType = MIME_BY_FORMAT[format] ?? 'application/octet-stream';

  if (format === 'svg') {
    return {
      buffer: input,
      contentType,
      changed: false,
      width,
      height,
      outputWidth: width,
      outputHeight: height,
      bytesBefore: input.length,
      bytesAfter: input.length,
    };
  }

  const withinBounds = width > 0 && height > 0 && width <= maxEdge && height <= maxEdge;
  if (withinBounds && input.length <= skipBytes) {
    return {
      buffer: input,
      contentType,
      changed: false,
      width,
      height,
      outputWidth: width,
      outputHeight: height,
      bytesBefore: input.length,
      bytesAfter: input.length,
    };
  }

  const { data: output, info } = await sharp(input)
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

  // A re-encode that grows a file already inside the pixel bounds is not worth it.
  if (withinBounds && output.length >= input.length) {
    return {
      buffer: input,
      contentType,
      changed: false,
      width,
      height,
      outputWidth: width,
      outputHeight: height,
      bytesBefore: input.length,
      bytesAfter: input.length,
    };
  }

  return {
    buffer: output,
    contentType: 'image/webp',
    changed: true,
    width,
    height,
    outputWidth: info.width,
    outputHeight: info.height,
    bytesBefore: input.length,
    bytesAfter: output.length,
  };
}
