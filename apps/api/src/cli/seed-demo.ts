/**
 * Idempotent demo seed.
 *
 * Fills the site settings, public projects, and writing with placeholder
 * content so a fresh install renders at full depth. The persona below is
 * fictional; replace it in Admin → Settings after running this.
 *
 * Only projects that are already public are touched, so a private repository
 * can never be published by accident.
 *
 * Run: npm run seed:demo --workspace=apps/api
 */
import { DEFAULT_PROJECT_CATEGORY } from '@portfolio/shared';
import { loadEnvFile } from '../lib/load-env.js';

loadEnvFile();

const { db, sqlClient } = await import('../db/index.js');
const { mediaAssets, posts, projectMetrics, projectSections, projects, repoMetadata, siteSettings } =
  await import('../db/schema.js');
const { eq } = await import('drizzle-orm');
const { buildPublicProjectFromRows, publishAndRevalidate } = await import('../lib/manifest.js');
const { StorageClient } = await import('../lib/s3.js');

const storage = new StorageClient();

/** Fictional demo persona. Replace these values in Admin → Settings. */
const SITE = {
  ownerName: 'Jordan Lee',
  headline: 'Software Engineer',
  tagline:
    'I build software that has to work outside the demo: clear interfaces, honest data, and backups that restore.',
  bioMd: [
    'I am a software engineer working on systems where the interesting part is everything around the model: the interfaces, the failure modes, and the backups nobody notices until they matter.',
    '',
    'This demo profile is seeded with placeholder copy. Replace it in the admin console.',
  ].join('\n'),
  location: 'Remote',
  timezone: 'UTC (UTC+0)',
  availabilityStatus: 'open' as const,
  availabilityNote: 'Open to roles',
  emailPublic: 'hello@example.com',
  bookingUrl: '',
  skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Next.js', 'Docker'],
  contactLinks: [{ label: 'GitHub', url: 'https://github.com/example' }],
  seoTitle: 'Jordan Lee — Software Engineer',
  seoDescription:
    'A portfolio and project backup system. Replace this demo persona in Admin → Settings.',
  themeAccent: '#C13822',
};

const DEMO_POSTS = [
  {
    slug: 'designing-for-out-of-sample',
    title: 'Designing for out-of-sample',
    summary: 'A model that only works in the notebook is not a model yet.',
    tags: ['Forecasting', 'Evaluation'],
    publishedAt: new Date('2026-05-12T09:00:00Z'),
    contentMd: [
      'The interesting part of forecasting is not the fit. It is the moment the data stops cooperating.',
      '',
      'A walk-forward split is a small piece of discipline: train on what you would have known, predict the next window, then move forward without looking back. It is slower than a random split and far more honest.',
      '',
      'Placeholder post. Replace it in Admin → Writing.',
    ].join('\n'),
  },
  {
    slug: 'backups-are-a-product-surface',
    title: 'Backups are a product surface',
    summary: 'If restore is untested, the backup is a rumour.',
    tags: ['Infrastructure', 'Reliability'],
    publishedAt: new Date('2026-06-03T09:00:00Z'),
    contentMd: [
      'A backup is not a file. It is a promise that a future version of you can get back to work.',
      '',
      'That promise needs a visible surface: what was captured, when, from which ref, and whether the last restore actually worked. The console exists because a cron job with no feedback is not operations.',
      '',
      'Placeholder post. Replace it in Admin → Writing.',
    ].join('\n'),
  },
];

async function seedSite(): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: 1, ...SITE })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: { ...SITE, updatedAt: new Date() },
    });
  console.log('seeded site settings');
}

async function seedProject(
  row: typeof projects.$inferSelect,
  index: number
): Promise<void> {
  const techStack = row.techStack.length > 0 ? row.techStack : ['TypeScript'];
  const role = row.role || 'Solo build';

  await db
    .update(projects)
    .set({
      tagline: row.tagline || `A placeholder case study for ${row.title}.`,
      summary:
        row.summary ||
        'A short summary of the problem, the approach, and what shipped. Replace this copy in the admin console.',
      category: row.category || DEFAULT_PROJECT_CATEGORY,
      status: 'shipped',
      role,
      teamSize: row.teamSize || '1',
      featured: index === 0,
      sortOrder: index,
      techStack,
      showRepoLink: true,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, row.id));

  await db.delete(projectSections).where(eq(projectSections.projectId, row.id));
  await db.insert(projectSections).values([
    {
      projectId: row.id,
      kind: 'problem',
      title: 'The problem',
      bodyMd: `Placeholder copy for ${row.title}. Describe the situation that made this project necessary, who felt the pain, and what the current workaround cost.`,
      sortOrder: 0,
    },
    {
      projectId: row.id,
      kind: 'approach',
      title: 'The approach',
      bodyMd:
        'Explain the shape of the solution: the main constraints, the trade-offs you accepted, and the one decision that mattered most.',
      sortOrder: 1,
    },
    {
      projectId: row.id,
      kind: 'outcome',
      title: 'The outcome',
      bodyMd:
        'Describe what shipped and how you knew it worked. Prefer evidence over adjectives. Replace this copy in the admin console.',
      sortOrder: 2,
    },
  ]);

  await db.delete(projectMetrics).where(eq(projectMetrics.projectId, row.id));
  await db.insert(projectMetrics).values([
    { projectId: row.id, label: 'Role', value: role, sortOrder: 0 },
    { projectId: row.id, label: 'Status', value: 'Shipped', sortOrder: 1 },
  ]);

  const [updated] = await db.select().from(projects).where(eq(projects.id, row.id));
  const [assets, sectionRows, metricRows, metaRows] = await Promise.all([
    db.select().from(mediaAssets).where(eq(mediaAssets.projectId, row.id)),
    db.select().from(projectSections).where(eq(projectSections.projectId, row.id)),
    db.select().from(projectMetrics).where(eq(projectMetrics.projectId, row.id)),
    db.select().from(repoMetadata).where(eq(repoMetadata.projectId, row.id)),
  ]);

  const snapshot = buildPublicProjectFromRows(
    updated!,
    assets,
    sectionRows,
    metricRows,
    metaRows[0],
    storage
  );

  await db
    .update(projects)
    .set({ publishState: 'published', publishedSnapshot: snapshot, updatedAt: new Date() })
    .where(eq(projects.id, row.id));

  console.log(`seeded + published ${row.slug}`);
}

async function seedPosts(): Promise<void> {
  for (const post of DEMO_POSTS) {
    await db
      .insert(posts)
      .values({ ...post, published: true, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: posts.slug,
        set: {
          title: post.title,
          summary: post.summary,
          contentMd: post.contentMd,
          tags: post.tags,
          published: true,
          publishedAt: post.publishedAt,
          updatedAt: new Date(),
        },
      });
  }
  console.log(`seeded ${DEMO_POSTS.length} posts`);
}

async function main(): Promise<void> {
  await seedSite();

  const publicProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.visibility, 'public'));

  if (publicProjects.length === 0) {
    console.warn('No public projects found. Import a repository and set it to public first.');
  }

  for (const [index, project] of publicProjects.entries()) {
    await seedProject(project, index);
  }

  await seedPosts();

  try {
    await publishAndRevalidate(
      db,
      storage,
      publicProjects.map((project) => project.slug)
    );
    console.log('public manifest republished');
  } catch (err) {
    console.warn(
      'seeded the database, but could not republish the manifest:',
      err instanceof Error ? err.message : err
    );
  }

  console.log('\nDemo data is live in the database. Replace it in the console before launch.');
  console.log('Portrait and résumé are intentionally left empty. Upload them in Settings.');
}

try {
  await main();
} finally {
  await sqlClient.end();
}
