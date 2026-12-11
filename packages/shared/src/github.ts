import type { GitHubRepoDTO } from './types.js';

/**
 * The importer only offers repositories that are not already connected to a
 * project. Keeping this in shared code lets the API and any client-side
 * filtering use the same rule.
 */
export function filterUnimportedRepos(
  repos: GitHubRepoDTO[],
  connectedRepoIds: Iterable<number | null | undefined>
): GitHubRepoDTO[] {
  const connected = new Set<number>();
  for (const id of connectedRepoIds) {
    if (typeof id === 'number') connected.add(id);
  }
  return repos.filter((repo) => !connected.has(repo.id));
}
