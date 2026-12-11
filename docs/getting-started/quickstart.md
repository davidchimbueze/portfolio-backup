# Quickstart

This guide takes a clean machine to a running local instance. Budget about 30–45 minutes, most of it spent creating a GitHub App and object-storage buckets.

## Prerequisites

| Requirement | Notes |
| --- | --- |
| Node.js 20+ | The API builds and runs on Node 22 in Docker |
| npm 10+ | npm workspaces are used |
| PostgreSQL 15+ | Local Docker container or a managed Neon database |
| Git | Required by the API to create bundles; `apps/api/Dockerfile` installs it |
| An S3-compatible bucket pair | One public bucket, one private bucket (R2, B2, MinIO, Neon Object Storage) |
| A GitHub account | You will create a read-only GitHub App |

Optional for later: a Backblaze B2 bucket and an `age` key pair for monthly exports.

## 1. Install

```bash
git clone https://github.com/davidchimbueze/portfolio-backup.git
cd portfolio-backup
npm install
```

On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd`.

## 2. Create the database

With Docker:

```bash
docker run --name portfolio-db -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=portfolio_backup -p 5432:5432 -d postgres:16
```

Or create a database on any managed PostgreSQL provider and copy its connection string.

## 3. Create the storage buckets

Create two buckets:

- `portfolio-public` — public reads. Holds the manifest, portraits, résumés, and media used by published projects.
- `portfolio-private` — no public reads. Holds original uploads and repository bundles.

You need an endpoint, region, key ID, and secret. The exact steps depend on the provider; see [Object storage](../deployment/object-storage.md).

## 4. Configure the environment

```bash
cp .env.example .env
```

At minimum, fill in:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/portfolio_backup

S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_PUBLIC_BUCKET=portfolio-public
S3_PRIVATE_BUCKET=portfolio-private
PUBLIC_MEDIA_BASE_URL=https://<public-bucket-domain>

BOOTSTRAP_SETUP_TOKEN=<32-byte random hex>
SESSION_SECRET=<64-byte random hex>
REVALIDATE_SECRET=<32-byte random hex>
RP_ID=localhost
RP_ORIGIN=http://localhost:3000

WEB_BASE_URL=http://localhost:3000
API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_MANIFEST_URL=<public-bucket-url>/public-media/public-projects.json
```

Generate secrets with Node:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Every variable is documented in [Configuration](configuration.md).

## 5. Run migrations

```bash
npm run db:migrate --workspace=apps/api
```

The runner applies SQL files in order and records them in `_schema_migrations`. It is safe to rerun.

## 6. Start the apps

Open two terminals:

```bash
# Terminal 1 — API on :4000
npm run dev:env --workspace=apps/api

# Terminal 2 — web on :3000
npm run dev --workspace=apps/web
```

`dev:env` loads the repository-root `.env`. The plain `dev` script expects the variables to come from your shell.

## 7. Register the owner passkey

1. Open <http://localhost:3000/admin/login>.
2. Enter `BOOTSTRAP_SETUP_TOKEN` when asked.
3. Follow the browser prompt to create a passkey.
4. You are redirected to the console.

The passkey is now the only way in. Keep a synced passkey provider (iCloud Keychain, Google Password Manager, 1Password, Windows Hello) or be prepared to use the reset CLI.

## 8. Create a GitHub App

The API needs read-only access to repository contents. Follow [GitHub App](../deployment/github-app.md), then set:

```dotenv
GITHUB_APP_ID=...
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=...
```

For local development the webhook cannot reach your machine unless you use a tunnel. You can rely on the six-hour poller or press **Sync** on a project instead.

## 9. Import a project

1. Open **Admin → Overview**.
2. Pick a repository from the list and import it.
3. Choose visibility, tracked branches, and whether to import the README.
4. Save. The project stays unpublished until you publish it.

Continue with [Your first project](your-first-project.md).

## 10. Optional demo content

```bash
npm run seed:demo --workspace=apps/api
```

This fills site settings, published projects, and writing with fictional placeholder content. It never changes a project's visibility.

## Verify the setup

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Then check:

- <http://localhost:3000> renders the public site.
- <http://localhost:3000/admin> loads after login.
- <http://localhost:4000/api/health> responds (see the API routes for the exact health path).
- A manual sync creates a snapshot in **Admin → Snapshots**.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Passkey prompt fails | `RP_ID` / `RP_ORIGIN` do not match the URL you opened |
| Manifest 404 | `NEXT_PUBLIC_MANIFEST_URL` is wrong, or nothing has been published yet |
| Images 404 | `PUBLIC_MEDIA_BASE_URL` does not point at the public bucket |
| Webhook never arrives | Local machine is not reachable; use polling or a tunnel |
| Sync fails with auth error | GitHub App is not installed on the repository, or the key is malformed |
