import { describe, expect, it } from 'vitest';
import {
  MAX_MEDIA_SIZE_BYTES,
  branchRefsSchema,
  confirmMediaSchema,
  gitShaSchema,
  presignMediaSchema,
  slugSchema,
} from '../src/schemas.js';

describe('shared schemas', () => {
  it('accepts 40-char SHA-1 and 64-char SHA-256 commit hashes', () => {
    const sha1 = 'a'.repeat(40);
    const sha256 = '0123456789abcdef'.repeat(4);
    expect(gitShaSchema.parse(sha1)).toBe(sha1);
    expect(gitShaSchema.parse(sha256)).toBe(sha256);
    expect(() => gitShaSchema.parse('a'.repeat(39))).toThrow();
    expect(() => gitShaSchema.parse('a'.repeat(50))).toThrow();
    expect(() => gitShaSchema.parse('z'.repeat(40))).toThrow();
  });

  it('validates branchRefs map', () => {
    const refs = {
      main: 'a'.repeat(40),
      release: 'b'.repeat(64),
    };
    expect(branchRefsSchema.parse(refs)).toEqual(refs);
  });

  it('enforces MIME allowlist and 50 MB size cap on media uploads', () => {
    const valid = presignMediaSchema.parse({
      filename: 'demo.png',
      mimeType: 'image/png',
      sizeBytes: MAX_MEDIA_SIZE_BYTES,
      altText: 'Screenshot',
      isPublicCover: true,
    });
    expect(valid.sizeBytes).toBe(52_428_800);

    expect(() =>
      presignMediaSchema.parse({
        filename: 'too-big.png',
        mimeType: 'image/png',
        sizeBytes: MAX_MEDIA_SIZE_BYTES + 1,
      })
    ).toThrow();

    expect(() =>
      presignMediaSchema.parse({
        filename: 'script.js',
        mimeType: 'application/javascript',
        sizeBytes: 100,
      })
    ).toThrow();

    expect(() =>
      confirmMediaSchema.parse({
        assetId: 'not-a-uuid',
        objectKey: 'private-media/1/2',
        filename: 'demo.png',
        mimeType: 'image/png',
        sizeBytes: 100,
      })
    ).toThrow();
  });

  it('validates slugs', () => {
    expect(slugSchema.parse('my-portfolio-1')).toBe('my-portfolio-1');
    expect(() => slugSchema.parse('My_Portfolio')).toThrow();
  });
});
