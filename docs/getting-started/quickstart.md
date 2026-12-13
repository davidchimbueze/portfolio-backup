# Quickstart

This guide takes a clean machine to a running local instance. Allow 30 to 45 minutes. Most of the time goes to creating a GitHub App and the object-storage buckets.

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

On Windows PowerShell, if the execution policy blocks `npm`, use `npm.cmd`.

## 2. Create the database

With Docker:

```bash
docker run --name portfolio-db -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=portfolio_backup -p 5432:5432 -d postgres:16
```

Or create a database on a managed PostgreSQL provider and copy its connection string.

## 3. Create the storage buckets

Create two buckets:

- `portfolio-public`: public reads. Holds the manifest, portraits, résumés, and media used by published projects.
- `portfolio-private`: no public reads. Holds original uploads and repository bundles.

You need an endpoint, region, key ID, and secret. The steps depend on the provider. See [Object storage](../deployment/object-storage.md).

## 4. Configure the environment

```bash
cp .env.example .env
```

At minimum, set these values:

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

The runner applies SQL files in order and records them in `_schema_migrations`. You can run it more than once.

## 6. Start the apps

Open two terminals:

```bash
# Terminal 1: API on :4000
npm run dev:env --workspace=apps/api

# Terminal 2: web on :3000
npm run dev --workspace=apps/web
```

`dev:env` loads the `.env` file at the repository root. The web app loads the same file through `next.config.ts`.

## 7. Register the owner passkey

1. Open <http://localhost:3000/admin/login>.
2. Enter `BOOTSTRAP_SETUP_TOKEN` when the page asks for it.
3. Follow the browser prompt to create a passkey.
4. The browser redirects you to the admin console.

The passkey is now the only way to log in to the admin console. Keep a synced passkey provider, for example iCloud Keychain, Google Password Manager, 1Password, or Windows Hello. If you lose the passkey, use the reset CLI.

## 8. Create a GitHub App

The API needs read-only access to repository contents. Follow [GitHub App](../deployment/github-app.md), then set:

```dotenv
GITHUB_APP_ID=...
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=...
```

For local development, the webhook cannot reach your machine unless you use a tunnel. Rely on the six-hour poller or press **Sync** on a project instead.

## 9. Import a project

1. Open **Admin > Repositories**.
2. Find the repository in the import list.
3. Choose **Showcase** or **Backup only**, then select **Import**.
4. The project stays private and unpublished.

A Showcase import reads the README, stack, languages, and images. A Backup only import records the repository and backs up the default branch. Set visibility and tracked branches in the project editor.

Continue with [Your first project](your-first-project.md).

## 10. Optional demo content

```bash
npm run seed:demo --workspace=apps/api
```

This command fills site settings, writing, and projects that are already public with fictional placeholder content. It does not change a project's visibility.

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
- <http://localhost:4000/health> responds with `{ "ok": true }`.
- A manual sync creates a snapshot in **Admin > Backups**.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Passkey prompt fails | `RP_ID` and `RP_ORIGIN` do not match the URL you opened |
| Manifest 404 | `NEXT_PUBLIC_MANIFEST_URL` is wrong, or nothing has been published yet |
| Images 404 | `PUBLIC_MEDIA_BASE_URL` does not point at the public bucket |
| Webhook never arrives | The local machine is not reachable. Use polling or a tunnel. |
| Sync fails with an auth error | The GitHub App is not installed on the repository, or the key is malformed |
