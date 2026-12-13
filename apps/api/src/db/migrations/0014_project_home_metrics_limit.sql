ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS home_metrics_limit integer NOT NULL DEFAULT 3;
