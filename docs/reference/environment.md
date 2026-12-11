# Environment variables

This is the compact reference. The grouped explanations live in [Configuration](../getting-started/configuration.md).

## API

| Variable | Default | Required | Notes |
| --- | --- | --- | --- |
| `PORT` | `4000` | No | HTTP port |
| `DATABASE_URL` | — | Yes | PostgreSQL connection string |
| `DISABLE_BACKGROUND_JOBS` | `false` | No | Disable recovery, poller, export scheduler |
| `MAX_REPO_SIZE_BYTES` | `524288000` | No | 500 MB |
| `BOOTSTRAP_SETUP_TOKEN` | — | Yes | First passkey registration |
| `RP_ID` | — | Yes | WebAuthn hostname |
| `RP_ORIGIN` | — | Yes | WebAuthn origin |
| `SESSION_SECRET` | — | Yes | 64 random bytes |
| `ADMIN_API_TOKEN_HASH` | — | No | SHA-256 of owner token |
| `GITHUB_APP_ID` | — | Yes | Numeric App ID |
| `GITHUB_APP_PRIVATE_KEY` | — | Yes | PEM with `\n` escapes |
| `GITHUB_WEBHOOK_SECRET` | — | Yes | HMAC secret |
| `S3_PUBLIC_BUCKET` | — | Yes | Public bucket |
| `S3_PRIVATE_BUCKET` | — | Yes | Private bucket |
| `PUBLIC_MEDIA_BASE_URL` | — | Yes | Public base URL |
| `S3_ENDPOINT` | — | Yes* | S3 endpoint |
| `S3_REGION` | — | Yes* | Region |
| `S3_ACCESS_KEY_ID` | — | Yes* | Access key |
| `S3_SECRET_ACCESS_KEY` | — | Yes* | Secret key |
| `WEB_BASE_URL` | — | Yes | Web origin |
| `REVALIDATE_SECRET` | — | Yes | Shared with web |
| `AGE_RECIPIENT` | — | Export | `age1...` |
| `EXPORT_ENABLED` | `false` | No | Monthly export |
| `EXPORT_CRON` | `0 3 1 * *` | No | Schedule |
| `EXPORT_KEEP_MONTHS` | `6` | No | Retention |
| `EXPORT_LATEST` | `1` | No | Snapshots per repo |
| `EXPORT_TIMEZONE` | — | No | Cron timezone |
| `B2_ENDPOINT` | — | Export | B2 endpoint |
| `B2_REGION` | — | Export | B2 region |
| `B2_BUCKET` | — | Export | B2 bucket |
| `B2_KEY_ID` | — | Export | B2 key ID |
| `B2_APP_KEY` | — | Export | B2 app key |
| `RESEND_API_KEY` | — | No | Alerts |
| `ALERT_EMAIL_TO` | — | No | Alert recipient |
| `ALERT_EMAIL_FROM` | Resend default | No | Alert sender |

\* Or use `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` when Neon injects them.

## Web

| Variable | Required | Notes |
| --- | --- | --- |
| `API_BASE_URL` | Yes | Server-side API origin |
| `NEXT_PUBLIC_MANIFEST_URL` | Yes | Full manifest URL |
| `REVALIDATE_SECRET` | Yes | Must match the API |
| `PUBLIC_MEDIA_BASE_URL` | No | Remote image allowlist |

## Rules

- Never commit `.env` or `.neon`.
- Only `NEXT_PUBLIC_*` values reach the browser.
- `SESSION_SECRET`, `BOOTSTRAP_SETUP_TOKEN`, `REVALIDATE_SECRET`, and `GITHUB_WEBHOOK_SECRET` must be random and unique.
- Rotate with the procedures in [Key rotation](../operations/key-rotation.md).
