-- The original default was the old green accent. Align new rows with the
-- editorial palette and migrate any row still carrying the old value.
ALTER TABLE "site_settings" ALTER COLUMN "theme_accent" SET DEFAULT '#C13822';
UPDATE "site_settings" SET "theme_accent" = '#C13822' WHERE "theme_accent" = '#10b981';
