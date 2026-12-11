-- Notice support for Writing. A "notice" is a published post that can also be
-- promoted as the dismissible site popup. Existing writing entries stay notes.
ALTER TABLE "posts"
  ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'note';

ALTER TABLE "posts"
  ADD COLUMN IF NOT EXISTS "notice_enabled" boolean NOT NULL DEFAULT false;

-- Only publishable notices should be able to raise the popup.
UPDATE "posts" SET "notice_enabled" = false WHERE "kind" <> 'notice';
