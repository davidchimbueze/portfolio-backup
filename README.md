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

## Owner API Token (Automation)
Browser sessions use the WebAuthn passkey cookie. Non-browser automation clients
(CI jobs, scripts, local tooling) authenticate with a dedicated Owner API Token:

1. Generate a token and its SHA-256 hash:
   ```bash
   npm run auth:create-token --workspace=apps/api
   ```
2. Set `ADMIN_API_TOKEN_HASH` in the API environment (Render dashboard or local
   `.env`) and redeploy the API. The API never stores the plaintext token.
3. Give the plaintext token printed in step 1 to the automation client and have it
   send `Authorization: Bearer <token>` on protected `/api/admin/*` requests.

Requests then use `Authorization: Bearer <token>` on any protected
`/api/admin/*` route. Rotating the token means generating a new pair and
updating both environments; the old token stops working after the API redeploy.

For local runs, `npm run dev:env --workspace=apps/api` loads the repository
root `.env` (the plain `dev` script expects variables to come from your shell).
Set `DISABLE_BACKGROUND_JOBS=true` in that `.env` when you want a read-only API
instance that does not run startup snapshot recovery or the background poller.
