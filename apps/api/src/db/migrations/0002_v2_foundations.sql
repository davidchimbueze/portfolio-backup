-- v2 Foundations: expanded portfolio content model, Writing/Blog posts, repo metadata, and per-ref snapshot tracking

ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "tagline" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "location" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "timezone" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "availability_status" text DEFAULT 'open' NOT NULL,
  ADD COLUMN IF NOT EXISTS "availability_note" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "email_public" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "booking_url" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "seo_title" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "seo_description" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "theme_accent" text DEFAULT '#10b981' NOT NULL;

ALTER TABLE "projects"
  ADD COLUMN IF NOT EXISTS "tagline" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "category" text DEFAULT 'Engineering' NOT NULL,
  ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'shipped' NOT NULL,
  ADD COLUMN IF NOT EXISTS "role" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "team_size" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "started_on" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "ended_on" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "featured" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "live_url" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "demo_video_url" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "docs_url" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "show_repo_link" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "seo_title" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "seo_description" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "publish_state" text DEFAULT 'draft' NOT NULL,
  ADD COLUMN IF NOT EXISTS "published_snapshot" jsonb,
  ADD COLUMN IF NOT EXISTS "locked_fields" text[] DEFAULT '{}'::text[] NOT NULL;

ALTER TABLE "media_assets"
  ADD COLUMN IF NOT EXISTS "caption" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'gallery' NOT NULL,
  ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0 NOT NULL;

CREATE TABLE IF NOT EXISTS "project_sections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "kind" text DEFAULT 'custom' NOT NULL,
  "title" text NOT NULL,
  "body_md" text DEFAULT '' NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL
);
CREATE INDEX IF NOT EXISTS "project_sections_project_idx" ON "project_sections" ("project_id", "sort_order");

CREATE TABLE IF NOT EXISTS "project_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "label" text NOT NULL,
  "value" text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL
);
CREATE INDEX IF NOT EXISTS "project_metrics_project_idx" ON "project_metrics" ("project_id", "sort_order");

CREATE TABLE IF NOT EXISTS "repo_metadata" (
  "project_id" uuid PRIMARY KEY REFERENCES "projects"("id") ON DELETE CASCADE,
  "description" text DEFAULT '' NOT NULL,
  "homepage" text DEFAULT '' NOT NULL,
  "topics" text[] DEFAULT '{}'::text[] NOT NULL,
  "languages" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "stars" integer DEFAULT 0 NOT NULL,
  "forks" integer DEFAULT 0 NOT NULL,
  "license" text DEFAULT '' NOT NULL,
  "is_private" boolean DEFAULT true NOT NULL,
  "repo_created_at" text DEFAULT '' NOT NULL,
  "pushed_at" text DEFAULT '' NOT NULL,
  "readme_md" text DEFAULT '' NOT NULL,
  "detected_stack" text[] DEFAULT '{}'::text[] NOT NULL,
  "fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "posts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "summary" text DEFAULT '' NOT NULL,
  "content_md" text DEFAULT '' NOT NULL,
  "tags" text[] DEFAULT '{}'::text[] NOT NULL,
  "published" boolean DEFAULT false NOT NULL,
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "posts_published_idx" ON "posts" ("published", "published_at");

CREATE TABLE IF NOT EXISTS "snapshot_refs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "snapshot_id" uuid NOT NULL REFERENCES "backup_snapshots"("id") ON DELETE CASCADE,
  "ref_name" text NOT NULL,
  "ref_type" text DEFAULT 'branch' NOT NULL,
  "commit_sha" text NOT NULL,
  "status" text DEFAULT 'ok' NOT NULL
);
CREATE INDEX IF NOT EXISTS "snapshot_refs_snapshot_idx" ON "snapshot_refs" ("snapshot_id");
