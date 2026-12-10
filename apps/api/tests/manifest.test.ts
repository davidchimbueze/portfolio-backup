import { describe, expect, it } from 'vitest';
import type { Database } from '../src/db/index.js';
import {
  backupSnapshots,
  mediaAssets,
  posts,
  projectMetrics,
  projectSections,
  projects,
  repoMetadata,
  siteSettings,
} from '../src/db/schema.js';
import { buildPublicManifest } from '../src/lib/manifest.js';
import type { StorageClient } from '../src/lib/s3.js';

type Row = Record<string, unknown>;

/**
 * Chainable fake for the drizzle query builder. It resolves to the rows keyed by
 * the table passed to `.from()`, which is all `buildPublicManifest` needs.
 */
function fakeDb(rowsByTable: Map<unknown, Row[]>): Database {
  let current: unknown;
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
      return builder;
    },
    then(resolve: (rows: Row[]) => unknown, reject?: (err: unknown) => unknown) {
      return Promise.resolve(rowsByTable.get(current) ?? []).then(resolve, reject);
    },
  };
  return { select: () => builder } as unknown as Database;
}

const storage = {
  getPublicUrl: (key: string) => `https://cdn.example.com/${key}`,
} as unknown as StorageClient;

function projectRow(overrides: Row): Row {
  return {
    id: 'proj',
    slug: 'proj',
    title: 'Project',
    tagline: '',
    summary: 'Summary',
    contentMd: '',
    category: 'Full-Stack / Desktop Apps',
    status: 'shipped',
    role: '',
    teamSize: '',
    startedOn: '',
    endedOn: '',
    featured: false,
    sortOrder: 0,
    techStack: [],
    liveUrl: '',
    demoVideoUrl: '',
    docsUrl: '',
    showRepoLink: false,
    seoTitle: '',
    seoDescription: '',
    publishState: 'draft',
    publishedSnapshot: null,
    lockedFields: [],
    visibility: 'public',
    githubRepoId: 1,
    githubFullName: 'owner/proj',
    trackedBranches: ['main'],
    retentionLimit: 10,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...overrides,
  };
}

function manifestDb(projectRows: Row[]): Database {
  return fakeDb(
    new Map<unknown, Row[]>([
      [siteSettings, []],
      [projects, projectRows],
      [mediaAssets, []],
      [projectSections, []],
      [projectMetrics, []],
      [repoMetadata, []],
      [backupSnapshots, []],
      [posts, []],
    ])
  );
}

describe('public manifest publish gate', () => {
  it('includes published public projects', async () => {
    const manifest = await buildPublicManifest(
      manifestDb([projectRow({ id: 'published', slug: 'published', publishState: 'published' })]),
      storage
    );

    expect(manifest.projects.map((p) => p.slug)).toEqual(['published']);
  });

  it('never exposes draft projects, even when marked public with a frozen snapshot', async () => {
    const draftWithSnapshot = projectRow({
      id: 'draft',
      slug: 'draft',
      publishState: 'draft',
      publishedSnapshot: { slug: 'draft', title: 'Leaked' },
    });

    const manifest = await buildPublicManifest(manifestDb([draftWithSnapshot]), storage);

    expect(manifest.projects).toEqual([]);
    expect(manifest.recentActivity).toEqual([]);
  });

  it('excludes private projects even when published', async () => {
    const manifest = await buildPublicManifest(
      manifestDb([
        projectRow({
          id: 'private',
          slug: 'private',
          visibility: 'private',
          publishState: 'published',
        }),
      ]),
      storage
    );

    expect(manifest.projects).toEqual([]);
  });
});
