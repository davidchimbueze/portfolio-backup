import { describe, expect, it } from 'vitest';
import {
  MAX_SITE_IMAGE_SIZE_BYTES,
  MAX_SITE_RESUME_SIZE_BYTES,
  presignSiteMediaSchema,
} from '@portfolio/shared';
import { computeContentHash, trackedBranchRefs } from '../src/lib/snapshot-hash.js';

describe('snapshot content hash', () => {
  it('is stable regardless of branch key order', () => {
    expect(computeContentHash({ main: 'a', dev: 'b' })).toBe(
      computeContentHash({ dev: 'b', main: 'a' })
    );
  });

  it('changes when a branch head moves', () => {
    const before = computeContentHash({ main: 'a', dev: 'b' });
    const after = computeContentHash({ main: 'c', dev: 'b' });
    expect(after).not.toBe(before);
  });

  it('changes when a tracked branch appears or disappears', () => {
    expect(computeContentHash({ main: 'a' })).not.toBe(
      computeContentHash({ main: 'a', dev: 'b' })
    );
  });

  it('only includes branches the project tracks', () => {
    const heads = { main: 'a', dev: 'b', experimental: 'c' };
    expect(trackedBranchRefs(heads, ['main'])).toEqual({ main: 'a' });
    expect(trackedBranchRefs(heads, ['main', 'dev'])).toEqual({ main: 'a', dev: 'b' });
  });
});

describe('site media hard limits', () => {
  const base = {
    kind: 'avatar' as const,
    filename: 'portrait.jpg',
    mimeType: 'image/jpeg' as const,
    sizeBytes: 1024,
  };

  it('accepts an image below the cap', () => {
    expect(presignSiteMediaSchema.safeParse(base).success).toBe(true);
  });

  it('rejects an image above the cap', () => {
    const result = presignSiteMediaSchema.safeParse({
      ...base,
      sizeBytes: MAX_SITE_IMAGE_SIZE_BYTES + 1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an oversize résumé', () => {
    const result = presignSiteMediaSchema.safeParse({
      kind: 'resume',
      filename: 'resume.pdf',
      mimeType: 'application/pdf',
      sizeBytes: MAX_SITE_RESUME_SIZE_BYTES + 1,
    });
    expect(result.success).toBe(false);
  });
});
