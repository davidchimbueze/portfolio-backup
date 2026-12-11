import { describe, expect, it } from 'vitest';
import { bundleFilename, repoFileSlug } from '../src/lib/snapshot-filename.js';

describe('bundle filenames', () => {
  it('turns owner/repo into a readable file name with a UTC timestamp', () => {
    const name = bundleFilename('octocat/Personal-Portfolio', new Date('2026-12-09T03:45:12Z'));
    expect(name).toBe('octocat-Personal-Portfolio-20261209-0345.bundle');
  });

  it('removes spaces and characters that are awkward on disk', () => {
    expect(repoFileSlug('acme / my repo (v2)')).toBe('acme-my-repo-v2');
  });

  it('falls back when the full name is empty', () => {
    expect(repoFileSlug('   ')).toBe('repository');
  });
});
