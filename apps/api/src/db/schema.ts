import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  DEFAULT_PROJECT_CATEGORY,
  type ContactLinkDTO,
  type PublicLayoutConfig,
  type PublicProjectDTO,
} from '@portfolio/shared';

export const projectVisibilityEnum = pgEnum('project_visibility', ['private', 'public']);
export const snapshotStatusEnum = pgEnum('snapshot_status', ['pending', 'completed', 'failed']);
export const triggerSourceEnum = pgEnum('trigger_source', ['webhook', 'poll', 'manual']);

export const ownerAuth = pgTable(
  'owner_auth',
  {
    id: integer('id').primaryKey().default(1),
    passkeyCredentialId: text('passkey_credential_id'),
    passkeyPublicKey: text('passkey_public_key'),
    passkeyCounter: bigint('passkey_counter', { mode: 'number' }),
    transports: text('transports').array(),
    githubInstallationId: bigint('github_installation_id', { mode: 'number' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('owner_auth_single_row', sql`${table.id} = 1`)]
);

export const siteSettings = pgTable(
  'site_settings',
  {
    id: integer('id').primaryKey().default(1),
    ownerName: text('owner_name').notNull().default('Portfolio Owner'),
    headline: text('headline').notNull().default('Software Engineer'),
    heroTitle: text('hero_title').notNull().default('Intelligence, built for the real world.'),
    tagline: text('tagline').notNull().default(''),
    bioMd: text('bio_md').notNull().default(''),
    showBio: boolean('show_bio').notNull().default(true),
    location: text('location').notNull().default(''),
    timezone: text('timezone').notNull().default(''),
    availabilityStatus: text('availability_status').notNull().default('open'),
    availabilityNote: text('availability_note').notNull().default(''),
    emailPublic: text('email_public').notNull().default(''),
    bookingUrl: text('booking_url').notNull().default(''),
    skills: text('skills').array().notNull().default(sql`'{}'::text[]`),
    contactLinks: jsonb('contact_links').$type<ContactLinkDTO[]>().notNull().default(sql`'[]'::jsonb`),
    seoTitle: text('seo_title').notNull().default(''),
    seoDescription: text('seo_description').notNull().default(''),
    themeAccent: text('theme_accent').notNull().default('#C13822'),
    themeAccentHover: text('theme_accent_hover').notNull().default('#C9351F'),
    // Site-level identity assets live in the public bucket under public-media/site/*.
    avatarObjectKey: text('avatar_object_key').notNull().default(''),
    resumeObjectKey: text('resume_object_key').notNull().default(''),
    ogImageObjectKey: text('og_image_object_key').notNull().default(''),
    publicLayout: jsonb('public_layout').$type<PublicLayoutConfig | null>(),
    exportDayOfMonth: integer('export_day_of_month').notNull().default(1),
    lastExportAt: timestamp('last_export_at', { withTimezone: true }),
    lastExportStatus: text('last_export_status').notNull().default(''),
    lastExportFolder: text('last_export_folder').notNull().default(''),
    lastExportError: text('last_export_error').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('site_settings_single_row', sql`${table.id} = 1`)]
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    tagline: text('tagline').notNull().default(''),
    summary: text('summary').notNull().default(''),
    contentMd: text('content_md').notNull().default(''),
    category: text('category').notNull().default(DEFAULT_PROJECT_CATEGORY),
    status: text('status').notNull().default('shipped'),
    role: text('role').notNull().default(''),
    teamSize: text('team_size').notNull().default(''),
    startedOn: text('started_on').notNull().default(''),
    endedOn: text('ended_on').notNull().default(''),
    featured: boolean('featured').notNull().default(false),
    homeMetricsLimit: integer('home_metrics_limit').notNull().default(3),
    sortOrder: integer('sort_order').notNull().default(0),
    techStack: text('tech_stack').array().notNull().default(sql`'{}'::text[]`),
    liveUrl: text('live_url').notNull().default(''),
    demoVideoUrl: text('demo_video_url').notNull().default(''),
    docsUrl: text('docs_url').notNull().default(''),
    showRepoLink: boolean('show_repo_link').notNull().default(false),
    seoTitle: text('seo_title').notNull().default(''),
    seoDescription: text('seo_description').notNull().default(''),
    publishState: text('publish_state').notNull().default('draft'),
    publishedSnapshot: jsonb('published_snapshot').$type<PublicProjectDTO | null>(),
    lockedFields: text('locked_fields').array().notNull().default(sql`'{}'::text[]`),
    visibility: projectVisibilityEnum('visibility').notNull().default('private'),
    /** Null for manual case studies that are not backed by a GitHub repository. */
    githubRepoId: bigint('github_repo_id', { mode: 'number' }).unique(),
    githubFullName: text('github_full_name').notNull().default(''),
    /** 'github' for connected repositories, 'manual' for authored case studies. */
    source: text('source').notNull().default('github'),
    trackedBranches: text('tracked_branches').array().notNull().default(sql`'{}'::text[]`),
    retentionLimit: integer('retention_limit').notNull().default(5),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('projects_visibility_idx').on(table.visibility)]
);

export const projectSections = pgTable(
  'project_sections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('custom'),
    title: text('title').notNull(),
    bodyMd: text('body_md').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('project_sections_project_idx').on(table.projectId, table.sortOrder)]
);

export const projectMetrics = pgTable(
  'project_metrics',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    value: text('value').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('project_metrics_project_idx').on(table.projectId, table.sortOrder)]
);

export const repoMetadata = pgTable('repo_metadata', {
  projectId: uuid('project_id')
    .primaryKey()
    .references(() => projects.id, { onDelete: 'cascade' }),
  description: text('description').notNull().default(''),
  homepage: text('homepage').notNull().default(''),
  topics: text('topics').array().notNull().default(sql`'{}'::text[]`),
  languages: jsonb('languages').$type<Record<string, number>>().notNull().default(sql`'{}'::jsonb`),
  stars: integer('stars').notNull().default(0),
  forks: integer('forks').notNull().default(0),
  license: text('license').notNull().default(''),
  isPrivate: boolean('is_private').notNull().default(true),
  repoCreatedAt: text('repo_created_at').notNull().default(''),
  pushedAt: text('pushed_at').notNull().default(''),
  readmeMd: text('readme_md').notNull().default(''),
  detectedStack: text('detected_stack').array().notNull().default(sql`'{}'::text[]`),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
});

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    contentMd: text('content_md').notNull().default(''),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    /** 'note' for regular writing, 'notice' for site announcements. */
    kind: text('kind').notNull().default('note'),
    /** Only enabled notices surface as the public site popup. */
    noticeEnabled: boolean('notice_enabled').notNull().default(false),
    published: boolean('published').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('posts_published_idx').on(table.published, table.publishedAt)]
);

export const backupSnapshots = pgTable(
  'backup_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** sha256 of the sorted tracked branch:sha pairs, for deduplication. */
    contentHash: text('content_hash'),
    branchRefs: jsonb('branch_refs').$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
    bundleObjectKey: text('bundle_object_key'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    triggerSource: triggerSourceEnum('trigger_source').notNull(),
    status: snapshotStatusEnum('status').notNull().default('pending'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('backup_snapshots_project_created_idx').on(table.projectId, table.createdAt),
    uniqueIndex('backup_snapshots_project_content_hash_idx')
      .on(table.projectId, table.contentHash)
      .where(sql`${table.status} = 'completed' AND ${table.contentHash} IS NOT NULL`),
  ]
);

export const snapshotRefs = pgTable(
  'snapshot_refs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    snapshotId: uuid('snapshot_id')
      .notNull()
      .references(() => backupSnapshots.id, { onDelete: 'cascade' }),
    refName: text('ref_name').notNull(),
    refType: text('ref_type').notNull().default('branch'),
    commitSha: text('commit_sha').notNull(),
    status: text('status').notNull().default('ok'),
  },
  (table) => [index('snapshot_refs_snapshot_idx').on(table.snapshotId)]
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    altText: text('alt_text').notNull().default(''),
    caption: text('caption').notNull().default(''),
    role: text('role').notNull().default('gallery'),
    sortOrder: integer('sort_order').notNull().default(0),
    privateObjectKey: text('private_object_key').notNull(),
    publicObjectKey: text('public_object_key'),
    isPublicCover: boolean('is_public_cover').notNull().default(false),
    width: integer('width'),
    height: integer('height'),
    fitMode: text('fit_mode').notNull().default('auto'),
    frameBg: text('frame_bg').notNull().default('auto'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('media_assets_project_idx').on(table.projectId)]
);
