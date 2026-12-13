# Environment variables

This is the compact reference. The grouped explanations live in [Configuration](../getting-started/configuration.md).

## API

| Variable | Default | Required | Notes |
| --- | --- | --- | --- |
| `PORT` | `4000` | No | HTTP port |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/portfolio_backup` | Yes | PostgreSQL connection string |
| `DISABLE_BACKGROUND_JOBS` | `false` | No | Set `true` to skip recovery, poller, and export scheduler |
| `MAX_REPO_SIZE_BYTES` | `524288000` | No | 500 MB |
| `BOOTSTRAP_SETUP_TOKEN` | None | Yes | First passkey registration |
| `RP_ID` | `localhost` | Yes | WebAuthn hostname |
| `RP_ORIGIN` | `http://localhost:3000` | Yes | WebAuthn origin. The web app also reads it for sitemap and RSS URLs. |
| `SESSION_SECRET` | `dev-session-secret-change-me` | Yes | Use 64 random bytes in production |
| `ADMIN_API_TOKEN_HASH` | None | No | SHA-256 of the owner token |
| `GITHUB_APP_ID` | None | Yes | Numeric App ID |
| `GITHUB_APP_PRIVATE_KEY` | None | Yes | PEM with `\n` escapes |
| `GITHUB_WEBHOOK_SECRET` | None | Yes | HMAC secret |
| `S3_PUBLIC_BUCKET` | `portfolio-public` | Yes | Public bucket |
| `S3_PRIVATE_BUCKET` | `portfolio-private` | Yes | Private bucket |
| `PUBLIC_MEDIA_BASE_URL` | `<S3_ENDPOINT>/<S3_PUBLIC_BUCKET>` | Yes | Public base URL |
| `S3_ENDPOINT` | `http://localhost:9000` | Yes* | S3 endpoint |
| `S3_REGION` | `auto` | Yes* | Region |
| `S3_ACCESS_KEY_ID` | None | Yes* | Access key |
| `S3_SECRET_ACCESS_KEY` | None | Yes* | Secret key |
| `WEB_BASE_URL` | `http://localhost:3000` | Yes | Web origin |
| `REVALIDATE_SECRET` | None | Yes | Shared with the web app |
| `AGE_RECIPIENT` | None | Export | Starts with `age1` |
| `EXPORT_ENABLED` | `false` | No | Set `true` for the monthly export |
| `EXPORT_CRON` | `0 3 1 * *` | No | Schedule |
| `EXPORT_KEEP_MONTHS` | `6` | No | Retention |
| `EXPORT_LATEST` | `1` | No | Snapshots per repository |
| `EXPORT_TIMEZONE` | None | No | Cron timezone |
| `B2_ENDPOINT` | None | Export | B2 endpoint |
| `B2_REGION` | None | Export | B2 region |
| `B2_BUCKET` | None | Export | B2 bucket |
| `B2_KEY_ID` | None | Export | B2 key ID |
| `B2_APP_KEY` | None | Export | B2 app key |
| `RESEND_API_KEY` | None | No | Alerts |
| `ALERT_EMAIL_TO` | None | No | Alert recipient |
| `ALERT_EMAIL_FROM` | `Portfolio Backup <onboarding@resend.dev>` | No | Alert sender |

The code uses the defaults shown for local development. Set every variable marked Yes in production.

\* Or use `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` when Neon injects them.

## Web

| Variable | Default | Required | Notes |
| --- | --- | --- | --- |
| `API_BASE_URL` | `http://localhost:4000` | Yes | Server-side API origin |
| `NEXT_PUBLIC_MANIFEST_URL` | None | Yes | Full manifest URL |
| `REVALIDATE_SECRET` | None | Yes | Must match the API |
| `RP_ORIGIN` | `http://localhost:3000` | Yes | Public origin for the sitemap and RSS links. Must match the API value. |
| `PUBLIC_MEDIA_BASE_URL` | Manifest origin | No | Remote image allowlist |

## Rules

- Never commit `.env` or `.neon`.
- Only `NEXT_PUBLIC_*` values reach the browser.
- `SESSION_SECRET`, `BOOTSTRAP_SETUP_TOKEN`, `REVALIDATE_SECRET`, and `GITHUB_WEBHOOK_SECRET` must be random and unique.
- Rotate them with the procedures in [Key rotation](../operations/key-rotation.md).
