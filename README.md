# Personal Portfolio & Project Backup System

Single-user personal portfolio website paired with an automated GitHub repository and media backup system.

## Architecture
- **`apps/web`**: Next.js App Router (Vercel) serving the public portfolio from a CDN-cached `public-projects.json` manifest and a `/admin` dashboard via a same-origin BFF proxy (`/api/proxy/*`).
- **`apps/api`**: Dockerized Fastify + TypeScript API & sequential `git` sync worker (Fly.io, Koyeb, Render, or VPS).
- **PostgreSQL**: Stores WebAuthn passkey credentials, `site_settings`, project metadata, `backup_snapshots`, and `media_assets`.
- **S3-Compatible Object Storage (Cloudflare R2 / Backblaze B2)**: Stores `public-media/`, `private-media/`, and `private-backups/*/repo.bundle`.

## Setup
1. Copy `.env.example` and configure environment variables for `apps/api` and `apps/web`.
2. Run database migrations:
   ```bash
   npm run db:migrate --workspace=apps/api
   ```
3. Install your private **GitHub App** (read-only `Contents` and `Metadata` permissions) on your GitHub account, pointing its webhook URL to `https://<api-host>/api/webhooks/github`.
4. Navigate to `/admin/login` on `apps/web` and register your **Device Passkey** using `BOOTSTRAP_SETUP_TOKEN`.

## Passkey Reset (Last-Resort CLI)
If you lose your registered passkey device or synced vault, run on the backend host:
```bash
npm run auth:reset-passkey --workspace=apps/api
```
Then re-register a new passkey at `/admin/login` using `BOOTSTRAP_SETUP_TOKEN`.
