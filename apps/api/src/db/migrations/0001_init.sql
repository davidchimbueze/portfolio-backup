CREATE TYPE "public"."project_visibility" AS ENUM('private', 'public');
CREATE TYPE "public"."snapshot_status" AS ENUM('pending', 'completed', 'failed');
CREATE TYPE "public"."trigger_source" AS ENUM('webhook', 'poll', 'manual');

CREATE TABLE IF NOT EXISTS "owner_auth" (
  "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
  "passkey_credential_id" text,
  "passkey_public_key" text,
  "passkey_counter" bigint,
  "transports" text[],
  "github_installation_id" bigint,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "owner_auth_single_row" CHECK ("id" = 1)
);

CREATE TABLE IF NOT EXISTS "site_settings" (
  "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
  "owner_name" text DEFAULT 'Portfolio Owner' NOT NULL,
  "headline" text DEFAULT 'Software Engineer' NOT NULL,
  "bio_md" text DEFAULT '' NOT NULL,
  "skills" text[] DEFAULT '{}'::text[] NOT NULL,
  "contact_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "site_settings_single_row" CHECK ("id" = 1)
);

CREATE TABLE IF NOT EXISTS "projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "summary" text DEFAULT '' NOT NULL,
  "content_md" text DEFAULT '' NOT NULL,
  "tech_stack" text[] DEFAULT '{}'::text[] NOT NULL,
  "visibility" "project_visibility" DEFAULT 'private' NOT NULL,
  "github_repo_id" bigint NOT NULL UNIQUE,
  "github_full_name" text NOT NULL,
  "tracked_branches" text[] DEFAULT '{}'::text[] NOT NULL,
  "retention_limit" integer DEFAULT 10 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "projects_visibility_idx" ON "projects" ("visibility");

CREATE TABLE IF NOT EXISTS "backup_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "branch_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "bundle_object_key" text,
  "size_bytes" bigint,
  "trigger_source" "trigger_source" NOT NULL,
  "status" "snapshot_status" DEFAULT 'pending' NOT NULL,
  "error_message" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "backup_snapshots_project_created_idx" ON "backup_snapshots" ("project_id", "created_at");

CREATE TABLE IF NOT EXISTS "media_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "filename" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" bigint NOT NULL,
  "alt_text" text DEFAULT '' NOT NULL,
  "private_object_key" text NOT NULL,
  "public_object_key" text,
  "is_public_cover" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "media_assets_project_idx" ON "media_assets" ("project_id");

INSERT INTO "owner_auth" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
INSERT INTO "site_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
