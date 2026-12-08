const DEFAULT_MAX_EDGE = 2400;
const DEFAULT_QUALITY = 0.9;
const SKIP_BELOW_BYTES = 400 * 1024;
const SKIP_PNG_BELOW_BYTES = 2 * 1024 * 1024;

export interface CompressImageOptions {
  /** Longest edge in pixels. Aspect ratio is always preserved. */
  maxEdge?: number;
  /** WebP/JPEG quality between 0 and 1. */
  quality?: number;
}

/**
 * Resizes and re-encodes an image in the browser before it reaches storage.
 * A 4–5 MB phone photo becomes a few hundred KB, which keeps the hero fast
 * without adding a server-side image pipeline. If the browser cannot decode
 * or encode the file, the original is returned and the server byte cap still
 * applies.
 */
export async function compressImage(
  file: File,
  { maxEdge = DEFAULT_MAX_EDGE, quality = DEFAULT_QUALITY }: CompressImageOptions = {}
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return file;
  }
  if (file.type === 'image/png' && file.size <= SKIP_PNG_BELOW_BYTES) {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const longestEdge = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxEdge / longestEdge);

    // Already small and within the target dimensions: leave it alone.
    if (scale === 1 && file.size <= SKIP_BELOW_BYTES) {
      return file;
    }

    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/webp', quality);
    });
    if (!blob) return file;

    // Re-encoding can occasionally grow an already-optimised image. Keep the
    // smaller file either way.
    if (blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const mimeType = blob.type || 'image/webp';
    const extension =
      mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'webp';

    return new File([blob], `${baseName}.${extension}`, {
      type: mimeType,
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}
