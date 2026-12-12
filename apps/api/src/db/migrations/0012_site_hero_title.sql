ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS hero_title text NOT NULL DEFAULT 'Intelligence, built for the real world.';
