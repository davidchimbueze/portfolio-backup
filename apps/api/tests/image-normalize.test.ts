import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  NORMALIZE_MAX_EDGE,
  NORMALIZE_SKIP_BYTES,
  normalizeImageBuffer,
} from '../src/lib/image-normalize.js';

async function image(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: '#c13822' },
  })
    .jpeg({ quality: 100 })
    .toBuffer();
}

/** Noise compresses poorly, which is what a real photo behaves like. */
async function noisyImage(width: number, height: number): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < pixels.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    pixels[i] = seed & 0xff;
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 100 })
    .toBuffer();
}

describe('server-side image normalization', () => {
  it('resizes a large image to the display edge and returns WebP', async () => {
    const input = await image(3200, 2400);
    const result = await normalizeImageBuffer(input);

    expect(result.changed).toBe(true);
    expect(result.contentType).toBe('image/webp');
    expect(result.width).toBe(3200);
    expect(result.height).toBe(2400);
    expect(result.bytesAfter).toBeLessThan(result.bytesBefore);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(NORMALIZE_MAX_EDGE);
  });

  it('leaves an already small image untouched', async () => {
    const input = await image(800, 1000);
    expect(input.length).toBeLessThanOrEqual(NORMALIZE_SKIP_BYTES);

    const result = await normalizeImageBuffer(input);
    expect(result.changed).toBe(false);
    expect(result.buffer.equals(input)).toBe(true);
  });

  it('re-encodes an in-bounds image that is over the byte threshold', async () => {
    const input = await noisyImage(1600, 1600);
    expect(input.length).toBeGreaterThan(NORMALIZE_SKIP_BYTES);

    const result = await normalizeImageBuffer(input);
    expect(result.changed).toBe(true);
    expect(result.contentType).toBe('image/webp');
    expect(result.bytesAfter).toBeLessThan(result.bytesBefore);
  });
});
