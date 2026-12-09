-- Five recovery points per repository is the default. Existing repositories
-- that still carry the old default of 10 are moved to 5; any project with an
-- explicit different value (for example 3 or 25) is left untouched.
ALTER TABLE "projects" ALTER COLUMN "retention_limit" SET DEFAULT 5;
UPDATE "projects" SET "retention_limit" = 5 WHERE "retention_limit" = 10;
