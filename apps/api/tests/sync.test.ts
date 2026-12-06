import { describe, expect, it, vi } from 'vitest';
import { computeContentHash } from '../src/lib/snapshot-hash.js';
import {
  backupSnapshots,
  ownerAuth,
  projects,
} from '../src/db/schema.js';
import { SyncWorker, redactToken } from '../src/worker/sync.js';
import type { StorageClient } from '../src/lib/s3.js';
import type { GitHubAppClient } from '../src/lib/github.js';

function mockDb(options: {
  projectRows: Array<Record<string, unknown>>;
  snapshotRows?: Array<Record<string, unknown>>;
  ownerRows?: Array<Record<string, unknown>>;
  updates?: Array<Record<string, unknown>>;
  onInsert?: () => void;
}) {
  const rows = new Map<unknown, Array<Record<string, unknown>>>([
    [projects, options.projectRows],
    [backupSnapshots, options.snapshotRows ?? []],
    [ownerAuth, options.ownerRows ?? [{ id: 1, githubInstallationId: 999 }]],
  ]);

  const builder = {
    from(table: unknown) {
      current = table;
      return builder;
    },
    where() {
      return builder;
    },
    orderBy() {
      return builder;
    },
    limit() {
      return Promise.resolve(rows.get(current) ?? []);
    },
    then(
      resolve: (rows: Array<Record<string, unknown>>) => unknown,
      reject?: (err: unknown) => unknown
    ) {
      return Promise.resolve(rows.get(current) ?? []).then(resolve, reject);
    },
  };
  let current: unknown;

  return {
    select: () => {
      current = undefined;
      return builder;
    },
    insert: () => {
      options.onInsert?.();
      return {
        values: () => ({
          returning: async () => [{ id: 'snap-new' }],
        }),
      };
    },
    update: () => ({
      set: (vals: Record<string, unknown>) => {
        options.updates?.push(vals);
        return { where: async () => undefined };
      },
    }),
    delete: () => ({ where: async () => undefined }),
  } as never;
}

describe('SyncWorker', () => {
  it('redacts installation tokens from error messages', () => {
    const token = 'ghs_superSecretToken123';
    const msg = `fatal: unable to access 'https://x-access-token:${token}@github.com/user/repo.git/'`;
    expect(redactToken(msg, token)).toBe(
      "fatal: unable to access 'https://x-access-token:[REDACTED]@github.com/user/repo.git/'"
    );
  });

  it('skips a sync when the tracked branch heads match the latest completed snapshot', async () => {
    const insert = vi.fn();
    const updates: Array<Record<string, unknown>> = [];
    const hash = computeContentHash({ main: 'abc123' });

    const db = mockDb({
      projectRows: [
        {
          id: 'proj-1',
          githubFullName: 'octocat/unchanged-repo',
          trackedBranches: ['main'],
          retentionLimit: 10,
        },
      ],
      snapshotRows: [
        {
          id: 'snap-old',
          projectId: 'proj-1',
          status: 'completed',
          contentHash: hash,
          branchRefs: { main: 'abc123' },
          createdAt: new Date(),
        },
      ],
      updates,
      onInsert: insert,
    });

    const github = {
      listRepoBranches: vi.fn().mockResolvedValue({
        heads: { main: 'abc123' },
        rateLimitRemaining: null,
        retryAfterSeconds: null,
      }),
    } as unknown as GitHubAppClient;

    const worker = new SyncWorker(db, {} as StorageClient, github, 524_288_000);
    await worker.processJob('proj-1', 'webhook');

    expect(insert).not.toHaveBeenCalled();
    expect(updates).toHaveLength(0);
  });

  it('rejects repositories exceeding MAX_REPO_SIZE_BYTES and records failed snapshot', async () => {
    const updates: Array<Record<string, unknown>> = [];

    const db = mockDb({
      projectRows: [
        {
          id: 'proj-1',
          githubFullName: 'octocat/huge-repo',
          trackedBranches: ['main'],
          retentionLimit: 10,
        },
      ],
      updates,
    });

    const github = {
      listRepoBranches: vi.fn().mockRejectedValue(new Error('not needed for this test')),
      getRepoSizeKb: vi.fn().mockResolvedValue(600_000), // ~600 MB > 500 MB
    } as unknown as GitHubAppClient;

    const worker = new SyncWorker(db, {} as StorageClient, github, 524_288_000);
    await worker.processJob('proj-1', 'manual');

    expect(updates).toHaveLength(1);
    expect(updates[0]?.status).toBe('failed');
    expect(String(updates[0]?.errorMessage)).toContain('exceeds MAX_REPO_SIZE_BYTES');
  });
});
