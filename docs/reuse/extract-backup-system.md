# Extract the GitHub backup system

You may want only the GitHub backup and `age` offsite export engine. You do not need the portfolio, the Next.js frontend, or the media pipeline. You can extract the engine from `apps/api` into a standalone service.

## 1. Keep only the backup modules

From `apps/api/src/`, copy:

- Workers: `worker/sync.ts`, `worker/poller.ts`, `worker/export-scheduler.ts`
- Core libraries:
  - `lib/github.ts` (drop `fetchRepoDetailsAndFiles`, `listRepoImages`, `downloadRepoFile`)
  - `lib/s3.ts` (keep only `S3_PRIVATE_BUCKET`; remove `publicBucket`, `getPublicUrl`, `publishPublicManifest`, and `copyObject`)
  - `lib/crypto.ts` (keep `verifyGitHubWebhookSignature`, `hashApiToken`, `verifyApiTokenHash`; drop WebAuthn session and challenge helpers unless you want browser passkeys)
  - `lib/b2.ts`, `lib/export-crypto.ts`, `lib/offsite-export.ts`, `lib/restore.ts`, `lib/snapshot-hash.ts`, `lib/snapshot-filename.ts`, `lib/snapshot-maintenance.ts`, `lib/alerts.ts`, `lib/load-env.ts`
- Middleware and routes: `middleware/auth.ts`, `routes/webhooks.ts`, and the repo, snapshot, and queue endpoints from `routes/admin.ts`
- CLIs: `cli/apply-migrations.ts`, `cli/create-api-token.ts`, `cli/dedupe-snapshots.ts`, `cli/restore-drill.ts`, `cli/restore-apply.ts`, `cli/restore-keygen.ts`, `cli/restore-export.ts`, `cli/restore-open.ts`
- Formal spec (optional): `spec/BackupRetention.tla` and `spec/BackupRetention.cfg`

## 2. Drop portfolio and media code

You do not need:

- `apps/web`, unless you want a UI. Without it, serve a minimal token-authenticated console or use the REST API and CLIs.
- `lib/manifest.ts`, `lib/revalidate.ts`, `lib/importer.ts`, `lib/image-normalize.ts`, `lib/media-store.ts`
- `routes/auth.ts`, if you use `ADMIN_API_TOKEN_HASH` Bearer authentication only.

## 3. Slim down the database schema

Replace `apps/api/src/db/schema.ts` with four tables. The current schema calls the first two `owner_auth` and `projects`. The names below suit a standalone service:

1. `owner_config` (`id = 1`, `github_installation_id`)
2. `repos` (`id`, `github_repo_id`, `github_full_name`, `name`, `tracked_branches`, `retention_limit`)
3. `backup_snapshots` (`id`, `repo_id`, `content_hash`, `branch_refs`, `bundle_object_key`, `size_bytes`, `trigger_source`, `status`, `error_message`, `created_at` plus a partial unique index on `(repo_id, content_hash)` where `status = 'completed'`)
4. `snapshot_refs` (`id`, `snapshot_id`, `ref_name`, `ref_type`, `commit_sha`, `status`)

## 4. Reduce environment variables

You only need:

- `DATABASE_URL`
- `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`
- `ADMIN_API_TOKEN_HASH` (generated with `create-api-token.ts`)
- `S3_PRIVATE_BUCKET`, plus `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`
- Optional: `AGE_RECIPIENT`, `EXPORT_ENABLED`, and `B2_*` for monthly offsite exports, and `RESEND_API_KEY` and `ALERT_EMAIL_*` for failure alerts.

You can omit `S3_PUBLIC_BUCKET`, `PUBLIC_MEDIA_BASE_URL`, `WEB_BASE_URL`, `REVALIDATE_SECRET`, `RP_ID`, `RP_ORIGIN`, `SESSION_SECRET`, and `BOOTSTRAP_SETUP_TOKEN`.
