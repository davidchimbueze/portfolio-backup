import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { describe, expect, it, vi } from 'vitest';
import { buildPublicManifest } from '../src/lib/manifest.js';
import { registerAdminRoutes } from '../src/routes/admin.js';
import type { StorageClient } from '../src/lib/s3.js';
import type { GitHubAppClient } from '../src/lib/github.js';
import type { SyncWorker } from '../src/worker/sync.js';

describe('visibility & admin auth isolation', () => {
  it('excludes private projects and visibility labels from public manifest', async () => {
    const mockSettings = {
      id: 1,
      ownerName: 'David',
      headline: 'Engineer',
      bioMd: 'Hello',
      skills: ['TypeScript'],
      contactLinks: [{ label: 'GitHub', url: 'https://github.com/david' }],
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    };
    const publicProj = {
      id: 'proj-pub',
      slug: 'public-app',
      title: 'Public App',
      summary: 'Visible',
      contentMd: '# Details',
      techStack: ['Next.js'],
      visibility: 'public',
      githubRepoId: 101,
      githubFullName: 'octocat/public-app',
      trackedBranches: ['main'],
      retentionLimit: 10,
      createdAt: new Date(),
      updatedAt: new Date('2026-12-02T00:00:00Z'),
    };
    const mockAssets = [
      {
        id: 'asset-1',
        projectId: 'proj-pub',
        filename: 'cover.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        altText: 'Cover screenshot',
        privateObjectKey: 'private-media/proj-pub/asset-1',
        publicObjectKey: 'public-media/proj-pub/asset-1',
        isPublicCover: true,
        createdAt: new Date(),
      },
    ];

    let callIndex = 0;
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => {
            callIndex++;
            if (callIndex === 1) return [mockSettings];
            if (callIndex === 2) return [publicProj];
            return mockAssets;
          },
        }),
      }),
    } as never;

    const mockStorage = {
      getPublicUrl: (key: string) => `https://cdn.example.com/${key}`,
    } as unknown as StorageClient;

    const manifest = await buildPublicManifest(mockDb, mockStorage);
    expect(manifest.projects).toHaveLength(1);
    expect(manifest.projects[0]?.slug).toBe('public-app');
    expect('visibility' in (manifest.projects[0] as unknown as Record<string, unknown>)).toBe(false);
    expect(manifest.projects[0]?.coverMedia?.altText).toBe('Cover screenshot');
  });

  it('rejects unauthenticated requests to /api/admin/*', async () => {
    const app = Fastify();
    await app.register(cookie);
    await app.register(rateLimit, { global: false });

    await registerAdminRoutes(
      app,
      {} as never,
      {} as StorageClient,
      {} as GitHubAppClient,
      {} as SyncWorker
    );

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/projects',
    });
    expect(res.statusCode).toBe(401);
  });
});
