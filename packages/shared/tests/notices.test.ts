import { describe, expect, it } from 'vitest';
import { findLatestNotice, noticeDismissKey } from '../src/notices.js';
import type { PublicPostDTO } from '../src/types.js';

function post(overrides: Partial<PublicPostDTO>): PublicPostDTO {
  return {
    id: 'post-1',
    slug: 'post',
    title: 'Post',
    summary: '',
    contentMd: '',
    tags: [],
    kind: 'note',
    noticeEnabled: false,
    publishedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('findLatestNotice', () => {
  it('returns null when no notice has the popup enabled', () => {
    expect(
      findLatestNotice([
        post({ kind: 'note' }),
        post({ id: 'post-2', kind: 'notice', noticeEnabled: false }),
      ])
    ).toBeNull();
  });

  it('returns the newest enabled notice, ignoring newer disabled ones', () => {
    const older = post({
      id: 'older',
      kind: 'notice',
      noticeEnabled: true,
      publishedAt: '2026-02-01T00:00:00.000Z',
    });
    const newer = post({
      id: 'newer',
      kind: 'notice',
      noticeEnabled: false,
      publishedAt: '2026-03-01T00:00:00.000Z',
    });
    expect(findLatestNotice([older, newer])?.id).toBe('older');
  });
});

describe('noticeDismissKey', () => {
  it('changes when a notice is edited', () => {
    expect(noticeDismissKey({ id: 'n1', updatedAt: '2026-01-01T00:00:00.000Z' })).toBe(
      'n1:2026-01-01T00:00:00.000Z'
    );
    expect(noticeDismissKey({ id: 'n1', updatedAt: '2026-01-02T00:00:00.000Z' })).not.toBe(
      noticeDismissKey({ id: 'n1', updatedAt: '2026-01-01T00:00:00.000Z' })
    );
  });
});
