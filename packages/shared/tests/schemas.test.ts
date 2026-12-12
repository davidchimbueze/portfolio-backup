import { describe, expect, it } from 'vitest';
import {
  MAX_MEDIA_SIZE_BYTES,
  branchRefsSchema,
  confirmMediaSchema,
  createProjectSchema,
  gitShaSchema,
  importGitHubMediaSchema,
  presignMediaSchema,
  pruneSnapshotsSchema,
  reorderMediaSchema,
  revalidatePayloadSchema,
  slugSchema,
  updateMediaSchema,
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

  it('defaults manual projects to private drafts with empty collections', () => {
    const parsed = createProjectSchema.parse({ slug: 'client-work', title: 'Client Work' });
    expect(parsed.visibility).toBe('private');
    expect(parsed.sections).toEqual([]);
    expect(parsed.metrics).toEqual([]);
    expect(parsed.status).toBe('shipped');
    expect(() => createProjectSchema.parse({ slug: 'Bad Slug', title: 'x' })).toThrow();
  });

  it('only allows project media roles in media updates', () => {
    expect(updateMediaSchema.parse({ role: 'cover' }).role).toBe('cover');
    expect(() => updateMediaSchema.parse({ role: 'avatar' })).toThrow();
    expect(
      reorderMediaSchema.parse({ assetIds: ['11111111-1111-4111-8111-111111111111'] }).assetIds
    ).toHaveLength(1);
  });

  it('defaults snapshot pruning to a failed-only dry run', () => {
    const parsed = pruneSnapshotsSchema.parse({});
    expect(parsed.status).toBe('failed');
    expect(parsed.dryRun).toBe(true);
    expect(parsed.keepLatest).toBe(0);
  });

  it('accepts selective revalidation targets but rejects protocol-relative paths', () => {
    const parsed = revalidatePayloadSchema.parse({
      slugs: ['my-portfolio'],
      paths: ['/projects/my-portfolio'],
      tags: ['public-manifest'],
    });
    expect(parsed.paths).toEqual(['/projects/my-portfolio']);
    expect(() => revalidatePayloadSchema.parse({ paths: ['//evil.example'] })).toThrow();
    expect(() => revalidatePayloadSchema.parse({ paths: ['no-slash'] })).toThrow();
  });

  it('defaults and validates media display framing metadata', () => {
    const presigned = presignMediaSchema.parse({
      filename: 'diagram.svg',
      mimeType: 'image/svg+xml',
      sizeBytes: 2048,
    });
    expect(presigned.fitMode).toBe('auto');
    expect(presigned.frameBg).toBe('auto');

    const updated = updateMediaSchema.parse({
      width: 1200,
      height: 600,
      fitMode: 'contain',
      frameBg: '#0B1528',
    });
    expect(updated.fitMode).toBe('contain');
    expect(updated.frameBg).toBe('#0B1528');
    expect(() => updateMediaSchema.parse({ fitMode: 'stretch' })).toThrow();
    expect(() => updateMediaSchema.parse({ frameBg: 'red' })).toThrow();
  });

  it('validates GitHub repo media import paths and rejects traversal', () => {
    const valid = importGitHubMediaSchema.parse({
      path: 'assets/icons/logo.svg',
      role: 'cover',
      isPublicCover: true,
    });
    expect(valid.fitMode).toBe('auto');
    expect(() => importGitHubMediaSchema.parse({ path: '../secret.png' })).toThrow();
    expect(() => importGitHubMediaSchema.parse({ path: '/etc/passwd.png' })).toThrow();
    expect(() => importGitHubMediaSchema.parse({ path: 'assets\\logo.png' })).toThrow();
  });
});
