# Configuration

All runtime configuration comes from environment variables. `.env.example` is the canonical list. This page explains each group.

## API (`apps/api`)

### Core

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No (default `4000`) | HTTP port |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `DISABLE_BACKGROUND_JOBS` | No | `true` disables startup recovery, the poller, and the export scheduler |
| `MAX_REPO_SIZE_BYTES` | No (default 500 MB) | Upper bound for a single repository download |

### Authentication

| Variable | Required | Description |
| --- | --- | --- |
| `BOOTSTRAP_SETUP_TOKEN` | Yes | One-time token used to register the first passkey |
| `RP_ID` | Yes | WebAuthn relying-party ID, for example `localhost` or `portfolio.example.com` |
| `RP_ORIGIN` | Yes | Full origin of the web app, for example `https://portfolio.example.com`. The web app also reads it. |
| `SESSION_SECRET` | Yes | Signs the session cookie; use 64 random bytes |
| `ADMIN_API_TOKEN_HASH` | No | SHA-256 hex of an owner API token for automation |

### GitHub App

| Variable | Required | Description |
| --- | --- | --- |
| `GITHUB_APP_ID` | Yes | Numeric App ID |
| `GITHUB_APP_PRIVATE_KEY` | Yes | PEM private key; `\n` escapes are supported |
| `GITHUB_WEBHOOK_SECRET` | Yes | Shared secret for webhook signature verification |

### Object storage

| Variable | Required | Description |
| --- | --- | --- |
| `S3_PUBLIC_BUCKET` | Yes | Bucket with public reads |
| `S3_PRIVATE_BUCKET` | Yes | Bucket with no public reads |
| `PUBLIC_MEDIA_BASE_URL` | Yes | Public base URL for the public bucket, without a trailing slash |
| `S3_ENDPOINT` | Yes* | S3-compatible endpoint |
| `S3_REGION` | Yes* | Region (`auto` for R2) |
| `S3_ACCESS_KEY_ID` | Yes* | Access key |
| `S3_SECRET_ACCESS_KEY` | Yes* | Secret key |

\* With Neon Object Storage and `neon deploy` / `neon env pull`, the `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` variables are injected automatically. The code reads the `AWS_*` variables first. Use the explicit `S3_*` variables for R2, B2, MinIO, or another provider when the `AWS_*` variables are absent.

### Revalidation

| Variable | Required | Description |
| --- | --- | --- |
| `REVALIDATE_SECRET` | Yes | Shared secret sent to the web app `/api/revalidate` endpoint |
| `WEB_BASE_URL` | Yes | Origin of the web app, used for revalidation and links |

### Offsite export (optional)

| Variable | Required | Description |
| --- | --- | --- |
| `AGE_RECIPIENT` | For export | `age1...` public recipient; the private identity stays offline |
| `EXPORT_ENABLED` | No (default `false`) | Turns the monthly scheduler on |
| `EXPORT_CRON` | No (default `0 3 1 * *`) | Cron expression for the export |
| `EXPORT_KEEP_MONTHS` | No (default `6`) | Monthly folders retained after a successful upload |
| `EXPORT_LATEST` | No (default `1`) | Newest snapshots per repository to include |
| `EXPORT_TIMEZONE` | No | Timezone for the cron schedule. Defaults to the server local time. |
| `B2_ENDPOINT` | For export | B2 S3-compatible endpoint |
| `B2_REGION` | For export | B2 region, for example `us-west-004` |
| `B2_BUCKET` | For export | Private B2 bucket |
| `B2_KEY_ID` | For export | Application key ID |
| `B2_APP_KEY` | For export | Application key |

### Alerts (optional)

| Variable | Description |
| --- | --- |
| `RESEND_API_KEY` | Resend API key for failure emails |
| `ALERT_EMAIL_TO` | Recipient of backup and export failure alerts |
| `ALERT_EMAIL_FROM` | Verified sender; defaults to the Resend onboarding address |

If the Resend key or the recipient is missing, the API skips alerts without an error.

## Web (`apps/web`)

| Variable | Required | Description |
| --- | --- | --- |
| `API_BASE_URL` | Yes | API origin used by the BFF proxy and server components |
| `NEXT_PUBLIC_MANIFEST_URL` | Yes | Full URL of `public-media/public-projects.json` |
| `REVALIDATE_SECRET` | Yes | Must match the API value |
| `RP_ORIGIN` | Yes | Public origin used for sitemap and RSS links. Must match the API value. |
| `NEXT_PUBLIC_*` | No | Only variables with this prefix are exposed to the browser |

The web app talks to the API through `/api/proxy/*`, so the browser never needs `API_BASE_URL`. Keep the proxy same-origin. Do not expose an API token to the client.

## Local development tips

- Use `npm run dev:env --workspace=apps/api` to load the root `.env`.
- Set `DISABLE_BACKGROUND_JOBS=true` for a read-only API instance.
- Seed demo content with `npm run seed:demo --workspace=apps/api`.
- The root `.env` and `.neon` files are git-ignored. Never commit them.

## Changing configuration safely

1. Update the value in the hosting provider environment.
2. Redeploy or restart the API and web processes.
3. If you change `SESSION_SECRET`, all sessions are invalidated.
4. If you change `REVALIDATE_SECRET`, update both apps together.
5. If you change storage credentials, run a manual sync and a media upload to confirm.

See [Key rotation](../operations/key-rotation.md) for procedures that require coordination.
