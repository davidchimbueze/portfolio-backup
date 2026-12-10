-- Consolidate the old per-repository category strings into the shared set.
-- Admins can still enter a custom name; this migration only touches known
-- legacy labels and leaves any already-custom value alone.
ALTER TABLE "projects" ALTER COLUMN "category" SET DEFAULT 'Full-Stack / Desktop Apps';

WITH mapping(old_category, new_category) AS (
  VALUES
    ('Engineering', 'Full-Stack / Desktop Apps'),
    ('AI / Forecasting', 'AI & Data'),
    ('AI / Design Tooling', 'AI Tooling'),
    ('AI / MCP Tooling', 'AI Tooling'),
    ('AI / Developer Tooling', 'AI Tooling'),
    ('Tooling / Automation', 'AI Tooling'),
    ('Desktop / Media Tooling', 'Full-Stack / Desktop Apps'),
    ('Full-Stack / Infrastructure', 'Full-Stack / Desktop Apps'),
    ('Infrastructure / Networking Experiments', 'Infrastructure'),
    ('Infrastructure / Privacy', 'Infrastructure'),
    ('AI / Mobile Experiment – Failed', 'Experiments')
)
UPDATE "projects" AS p
SET
  "category" = m.new_category,
  "published_snapshot" = CASE
    WHEN p."published_snapshot" IS NULL THEN NULL
    ELSE jsonb_set(p."published_snapshot", '{category}', to_jsonb(m.new_category), true)
  END
FROM mapping AS m
WHERE p."category" = m.old_category;
