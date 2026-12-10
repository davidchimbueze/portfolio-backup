-- The original category used a middle dot, not an en dash. Normalise both
-- spellings for databases that were seeded before the shared category set.
WITH target AS (
  SELECT id, published_snapshot
  FROM "projects"
  WHERE "category" IN ('AI / Mobile Experiment · Failed', 'AI / Mobile Experiment – Failed')
)
UPDATE "projects" AS p
SET
  "category" = 'Experiments',
  "published_snapshot" = CASE
    WHEN t.published_snapshot IS NULL THEN NULL
    ELSE jsonb_set(t.published_snapshot, '{category}', to_jsonb('Experiments'::text), true)
  END
FROM target AS t
WHERE p.id = t.id;
