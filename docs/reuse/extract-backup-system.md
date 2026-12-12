# Extracting the GitHub Backup System

If you only want the automated GitHub repository backup and `age`-encrypted offsite disaster-recovery engine—without the public portfolio, Next.js frontend, or media pipeline—you can extract it from `apps/api` into a standalone service in a few steps.

## 1. Keep Only the Backup Modules

From `apps/api/src/`, copy:

- **Workers:** `worker/sync.ts`, `worker/poller.ts`, `worker/export-scheduler.ts`
- **Core Libraries:**
  - `lib/github.ts` (drop `fetchRepoDetailsAndFiles`, `listRepoImages`, `downloadRepoFile`)
  - `lib/s3.ts` (keep only `S3_PRIVATE_BUCKET`; remove `publicBucket`, `getPublicUrl`, `publishPublicManifest`, and `copyObject`)
  - `lib/crypto.ts` (keep `verifyGitHubWebhookSignature`, `hashApiToken`, `verifyApiTokenHash`; drop WebAuthn session/challenge helpers unless you want browser passkeys)
  - `lib/b2.ts`, `lib/export-crypto.ts`, `lib/offsite-export.ts`, `lib/restore.ts`, `lib/snapshot-hash.ts`, `lib/snapshot-filename.ts`, `lib/snapshot-maintenance.ts`, `lib/alerts.ts`, `lib/load-env.ts`
- **Middleware & Routes:** `middleware/auth.ts`, `routes/webhooks.ts`, and the repo/snapshot/queue endpoints from `routes/admin.ts`
- **CLIs:** `cli/apply-migrations.ts`, `cli/create-api-token.ts`, `cli/dedupe-snapshots.ts`, `cli/restore-drill.ts`, `cli/restore-apply.ts`, `cli/restore-keygen.ts`, `cli/restore-export.ts`, `cli/restore-open.ts`
- **Formal Spec (optional):** `spec/BackupRetention.tla` and `spec/BackupRetention.cfg`

## 2. Drop Portfolio & Media Code

You do **not** need:

- `apps/web` (unless you want a UI; otherwise serve a minimal token-authenticated console or use the REST API + CLIs)
- `lib/manifest.ts`, `lib/revalidate.ts`, `lib/importer.ts`, `lib/image-normalize.ts`, `lib/media-store.ts`
- `routes/auth.ts` (if using `ADMIN_API_TOKEN_HASH` Bearer auth only)

## 3. Slim Down the Database Schema

Replace `apps/api/src/db/schema.ts` with four tables:

1. `owner_config` (`id = 1`, `github_installation_id`)
2. `repos` (`id`, `github_repo_id`, `github_full_name`, `name`, `tracked_branches`, `retention_limit`)
3. `backup_snapshots` (`id`, `repo_id`, `content_hash`, `branch_refs`, `bundle_object_key`, `size_bytes`, `trigger_source`, `status`, `error_message`, `created_at` + partial unique index on `(repo_id, content_hash)` where `status = 'completed'`)
4. `snapshot_refs` (`id`, `snapshot_id`, `ref_name`, `ref_type`, `commit_sha`, `status`)

## 4. Simplify Environment Variables

You only need:

- `DATABASE_URL`
- `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`
- `ADMIN_API_TOKEN_HASH` (generated via `create-api-token.ts`)
- `S3_PRIVATE_BUCKET` (+ `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`)
- Optional: `AGE_RECIPIENT`, `EXPORT_ENABLED`, `B2_*` for monthly offsite exports, and `RESEND_API_KEY` / `ALERT_EMAIL_*` for failure alerts.

You can omit `S3_PUBLIC_BUCKET`, `PUBLIC_MEDIA_BASE_URL`, `WEB_BASE_URL`, `REVALIDATE_SECRET`, `RP_ID`, `RP_ORIGIN`, `SESSION_SECRET`, and `BOOTSTRAP_SETUP_TOKEN`.
