ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS public_layout jsonb;
