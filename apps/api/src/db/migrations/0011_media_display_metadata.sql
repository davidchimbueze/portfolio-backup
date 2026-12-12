ALTER TABLE media_assets
  ADD COLUMN IF NOT EXISTS width integer,
  ADD COLUMN IF NOT EXISTS height integer,
  ADD COLUMN IF NOT EXISTS fit_mode text NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS frame_bg text NOT NULL DEFAULT 'auto';
