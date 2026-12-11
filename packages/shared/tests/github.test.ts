import { describe, expect, it } from 'vitest';
import { filterUnimportedRepos } from '../src/github.js';
import type { GitHubRepoDTO } from '../src/types.js';

function repo(id: number, fullName: string): GitHubRepoDTO {
  return {
    id,
    fullName,
    name: fullName.split('/')[1] ?? fullName,
    private: false,
    defaultBranch: 'main',
    sizeKb: 1,
  };
}

describe('filterUnimportedRepos', () => {
  it('removes repositories that already have a project', () => {
    const result = filterUnimportedRepos(
      [repo(1, 'owner/one'), repo(2, 'owner/two'), repo(3, 'owner/three')],
      [2, null, undefined]
    );
    expect(result.map((item) => item.id)).toEqual([1, 3]);
  });

  it('keeps the original order and handles no connected repositories', () => {
    const repos = [repo(9, 'owner/nine'), repo(4, 'owner/four')];
    expect(filterUnimportedRepos(repos, []).map((item) => item.id)).toEqual([9, 4]);
  });
});
