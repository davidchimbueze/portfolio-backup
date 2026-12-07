-- Manual case studies are authored without connecting a GitHub repository.
-- GitHub-backed projects keep their unique repo id; manual rows leave it NULL
-- (Postgres unique indexes allow multiple NULLs) and use github_full_name = ''.
ALTER TABLE "projects" ALTER COLUMN "github_repo_id" DROP NOT NULL;
ALTER TABLE "projects" ALTER COLUMN "github_full_name" SET DEFAULT '';

ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'github';

-- Existing rows are all GitHub-backed at this point, so the default backfill is
-- correct. Guard against future invalid values at the database boundary.
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "projects_source_check";
ALTER TABLE "projects" ADD CONSTRAINT "projects_source_check"
  CHECK ("source" IN ('github', 'manual'));
