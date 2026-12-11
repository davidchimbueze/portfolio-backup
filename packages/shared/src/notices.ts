import type { PublicPostDTO } from './types.js';

/**
 * Dismissal is remembered per notice version, so replacing or editing a notice
 * shows the popup again.
 */
export function noticeDismissKey(notice: Pick<PublicPostDTO, 'id' | 'updatedAt'>): string {
  return `${notice.id}:${notice.updatedAt}`;
}

/** The newest published notice with its site popup enabled. */
export function findLatestNotice(posts: PublicPostDTO[]): PublicPostDTO | null {
  let latest: PublicPostDTO | null = null;
  for (const post of posts) {
    if (post.kind !== 'notice' || !post.noticeEnabled) continue;
    if (!latest || new Date(post.publishedAt).getTime() > new Date(latest.publishedAt).getTime()) {
      latest = post;
    }
  }
  return latest;
}
