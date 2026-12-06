-- Site-level identity assets (portrait, résumé, social preview).
-- Object keys point into the public bucket under public-media/site/*.
ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "avatar_object_key" text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "resume_object_key" text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "og_image_object_key" text NOT NULL DEFAULT '';
