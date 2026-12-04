import { describe, expect, it, vi } from 'vitest';
import { SyncWorker, redactToken } from '../src/worker/sync.js';
import type { StorageClient } from '../src/lib/s3.js';
import type { GitHubAppClient } from '../src/lib/github.js';

describe('SyncWorker', () => {
  it('redacts installation tokens from error messages', () => {
    const token = 'ghs_superSecretToken123';
    const msg = `fatal: unable to access 'https://x-access-token:${token}@github.com/user/repo.git/'`;
    expect(redactToken(msg, token)).toBe(
      "fatal: unable to access 'https://x-access-token:[REDACTED]@github.com/user/repo.git/'"
    );
  });

  it('rejects repositories exceeding MAX_REPO_SIZE_BYTES and records failed snapshot', async () => {
    const updates: Array<Record<string, unknown>> = [];
    let selectCount = 0;

    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => {
            selectCount++;
            if (selectCount === 1) {
              return [
                {
                  id: 'proj-1',
                  githubFullName: 'octocat/huge-repo',
                  trackedBranches: ['main'],
                  retentionLimit: 10,
                },
              ];
            }
            return [{ id: 1, githubInstallationId: 999 }];
          },
        }),
      }),
      insert: () => ({
        values: () => ({
          returning: async () => [{ id: 'snap-1' }],
        }),
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => {
          updates.push(vals);
          return { where: async () => undefined };
        },
      }),
    } as never;

    const mockGithub = {
      getRepoSizeKb: vi.fn().mockResolvedValue(600_000), // ~600 MB > 500 MB
    } as unknown as GitHubAppClient;

    const mockStorage = {} as StorageClient;

    const worker = new SyncWorker(mockDb, mockStorage, mockGithub, 524_288_000);
    await worker.processJob('proj-1', 'manual');

    expect(updates).toHaveLength(1);
    expect(updates[0]?.status).toBe('failed');
    expect(String(updates[0]?.errorMessage)).toContain('exceeds MAX_REPO_SIZE_BYTES');
  });
});
