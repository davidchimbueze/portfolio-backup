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
  uuid,
} from 'drizzle-orm/pg-core';
import type { ContactLinkDTO } from '@portfolio/shared';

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
    bioMd: text('bio_md').notNull().default(''),
    skills: text('skills').array().notNull().default(sql`'{}'::text[]`),
    contactLinks: jsonb('contact_links').$type<ContactLinkDTO[]>().notNull().default(sql`'[]'::jsonb`),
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
    summary: text('summary').notNull().default(''),
    contentMd: text('content_md').notNull().default(''),
    techStack: text('tech_stack').array().notNull().default(sql`'{}'::text[]`),
    visibility: projectVisibilityEnum('visibility').notNull().default('private'),
    githubRepoId: bigint('github_repo_id', { mode: 'number' }).notNull().unique(),
    githubFullName: text('github_full_name').notNull(),
    trackedBranches: text('tracked_branches').array().notNull().default(sql`'{}'::text[]`),
    retentionLimit: integer('retention_limit').notNull().default(10),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('projects_visibility_idx').on(table.visibility)]
);

export const backupSnapshots = pgTable(
  'backup_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    branchRefs: jsonb('branch_refs').$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
    bundleObjectKey: text('bundle_object_key'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    triggerSource: triggerSourceEnum('trigger_source').notNull(),
    status: snapshotStatusEnum('status').notNull().default('pending'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('backup_snapshots_project_created_idx').on(table.projectId, table.createdAt)]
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
    privateObjectKey: text('private_object_key').notNull(),
    publicObjectKey: text('public_object_key'),
    isPublicCover: boolean('is_public_cover').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('media_assets_project_idx').on(table.projectId)]
);
