-- A backup is identified by the exact set of tracked branch heads it contains.
-- Re-syncing the same heads must not upload another bundle, so record a stable
-- hash and enforce it with a partial unique index over completed snapshots.
ALTER TABLE "backup_snapshots" ADD COLUMN IF NOT EXISTS "content_hash" text;

CREATE UNIQUE INDEX IF NOT EXISTS "backup_snapshots_project_content_hash_idx"
  ON "backup_snapshots" USING btree ("project_id", "content_hash")
  WHERE "status" = 'completed' AND "content_hash" IS NOT NULL;

-- Backfill existing completed rows with the same canonical hash the worker
-- computes. Older databases may already contain duplicate completed snapshots
-- with identical branch heads; hash only the newest row in each group so the
-- partial unique index can be created without deleting history. The duplicates
-- remain counted against retention and are pruned as new snapshots arrive.
DO $$
BEGIN
  WITH hashed AS (
    SELECT
      id,
      project_id,
      created_at,
      encode(
        sha256(convert_to((
          SELECT string_agg(key || ':' || value, E'\n' ORDER BY key)
          FROM jsonb_each_text("branch_refs")
        ), 'UTF8')),
        'hex'
      ) AS encoded_hash
    FROM "backup_snapshots"
    WHERE "status" = 'completed'
      AND "content_hash" IS NULL
      AND "branch_refs" <> '{}'::jsonb
  ),
  ranked AS (
    SELECT
      id,
      encoded_hash,
      row_number() OVER (
        PARTITION BY project_id, encoded_hash
        ORDER BY created_at DESC
      ) AS rn
    FROM hashed
  )
  UPDATE "backup_snapshots" b
  SET "content_hash" = ranked.encoded_hash
  FROM ranked
  WHERE b.id = ranked.id
    AND ranked.rn = 1;
EXCEPTION WHEN undefined_function THEN
  NULL;
END $$;
