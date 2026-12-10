import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { describe, expect, it } from 'vitest';
import { buildPublicProjectFromRows } from '../src/lib/manifest.js';
import { registerAdminRoutes } from '../src/routes/admin.js';
import type { StorageClient } from '../src/lib/s3.js';
import type { GitHubAppClient } from '../src/lib/github.js';
import type { SyncWorker } from '../src/worker/sync.js';

describe('visibility & admin auth isolation', () => {
  it('omits repoUrl when showRepoLink is false and exposes it when true', () => {
    const baseProj = {
      id: 'proj-pub',
      slug: 'public-app',
      title: 'Public App',
      tagline: 'Fast app',
      summary: 'Visible',
      contentMd: '# Details',
      category: 'Full-Stack / Desktop Apps',
      status: 'shipped',
      role: 'Lead',
      teamSize: '1',
      startedOn: '2026-01',
      endedOn: '2026-06',
      featured: true,
      sortOrder: 0,
      techStack: ['Next.js'],
      liveUrl: '',
      demoVideoUrl: '',
      docsUrl: '',
      showRepoLink: false,
      seoTitle: '',
      seoDescription: '',
      publishState: 'draft',
      publishedSnapshot: null,
      lockedFields: [],
      visibility: 'public' as const,
      githubRepoId: 101,
      githubFullName: 'octocat/secret-repo',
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
        caption: '',
        role: 'cover',
        sortOrder: 0,
        privateObjectKey: 'private-media/proj-pub/asset-1',
        publicObjectKey: 'public-media/proj-pub/asset-1',
        isPublicCover: true,
        createdAt: new Date(),
      },
    ];
    const mockStorage = {
      getPublicUrl: (key: string) => `https://cdn.example.com/${key}`,
    } as unknown as StorageClient;

    const privateRepoDto = buildPublicProjectFromRows(baseProj, mockAssets, [], [], undefined, mockStorage);
    expect(privateRepoDto.repoUrl).toBeNull();
    expect('visibility' in (privateRepoDto as unknown as Record<string, unknown>)).toBe(false);
    expect(privateRepoDto.coverMedia?.altText).toBe('Cover screenshot');

    const publicRepoDto = buildPublicProjectFromRows(
      { ...baseProj, showRepoLink: true },
      mockAssets,
      [],
      [],
      undefined,
      mockStorage
    );
    expect(publicRepoDto.repoUrl).toBe('https://github.com/octocat/secret-repo');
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
