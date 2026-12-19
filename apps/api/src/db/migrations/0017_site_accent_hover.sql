ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS theme_accent_hover text NOT NULL DEFAULT '#C9351F';
