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

## Monthly Encrypted Offsite Export (Google Drive)

Neon hosts the database only; it cannot run jobs. The export therefore runs
inside the API container (Fly.io, Render, Koyeb or a VPS) on a cron schedule,
reads snapshots from object storage, encrypts them in that container's temporary
space, and uploads directly to Google Drive with `rclone`. No laptop and no
persistent disk are involved.

Layout of each monthly folder (`2026-12/`):

| File | Contents |
| --- | --- |
| `01.bundle.age` | Newest completed snapshot of one repository, encrypted |
| `catalog.json.age` | Encrypted index: repository, branch heads, tags, checksum, size |
| `SHA256SUMS` | Checksums of the encrypted files |
| `RESTORE.txt` | Restore steps, with no repository names in plain text |

Bundle file names are intentionally neutral so a Drive listing does not reveal
private repository names. The last six monthly folders are kept; older ones are
purged after a successful upload.

### One-time setup

1. Create the age key pair and **store the identity offline**:
   ```bash
   npm run restore:keygen --workspace=apps/api
   ```
2. Configure a Google Drive remote with rclone on a trusted machine. The full
   walkthrough, including the token extraction and the server variables, is in
   [`docs/google-drive-setup.md`](docs/google-drive-setup.md). Short version:
   ```bash
   rclone config    # new remote -> drive -> name it gdrive, scope drive.file
   rclone mkdir gdrive:PortfolioBackups
   rclone config show gdrive   # copy the token JSON
   ```
3. Give the server the remote **through environment variables**, so no config
   file is needed on an ephemeral container:
   ```
   RCLONE_CONFIG_GDRIVE_TYPE=drive
   RCLONE_CONFIG_GDRIVE_SCOPE=drive.file
   RCLONE_CONFIG_GDRIVE_TOKEN=<the JSON token printed by rclone config>
   ```
4. Set the export variables:
   ```
   AGE_RECIPIENT=age1...
   RCLONE_REMOTE=gdrive:PortfolioBackups
   EXPORT_ENABLED=true
   EXPORT_CRON=0 3 1 * *        # 03:00 on the 1st; folder = previous month
   EXPORT_KEEP_MONTHS=6
   EXPORT_LATEST=1              # newest snapshot per repository
   # EXPORT_TIMEZONE=Europe/Berlin
   ```
5. Rebuild the API image so `rclone` is installed (already in the Dockerfile).

Run it once by hand to prove the credentials work:

```bash
npm run restore:export --workspace=apps/api -- \
  --rclone-remote gdrive:PortfolioBackups
```

### Restore from an encrypted export

```bash
# List the snapshots (decrypts the catalog)
npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file>

# Restore one bundle; output defaults to ./restored/<slug>
npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file> \
  --file 01.bundle.age --to ./restored/portfolio
```

The command verifies the bundle, clones all branches and tags, removes
`origin`, and prints the three push commands for a new Git host.
