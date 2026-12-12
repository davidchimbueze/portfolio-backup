ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS show_bio boolean NOT NULL DEFAULT true;
