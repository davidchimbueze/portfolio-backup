ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS export_day_of_month integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_export_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS last_export_status text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_export_folder text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_export_error text NOT NULL DEFAULT '';
