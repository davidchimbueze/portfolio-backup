# Portfolio & Project Backup

A single-owner portfolio website paired with an automated GitHub backup system. Publish case studies, notes, and project media from one admin console — and keep a restorable copy of every repository you care about.

Built to be **self-hosted, reused, and extended**. Your identity and content live in the database, secrets live in the environment, and the application code stays generic.

[Apache-2.0](LICENSE) · [Documentation](docs/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

![Portfolio home page with demo content](docs/assets/home.png)

> Demo data from `seed:demo`. Replace the persona, portrait, and projects in the admin console.

## What it does

- **Public portfolio** — home page, project case studies, writing/notes index, RSS, sitemap, and a contact overlay, all rendered from a CDN-cached JSON manifest.
- **Admin console** — passkey login, project import from GitHub, rich case-study editor, media library, snapshot history, and site settings.
- **GitHub backup engine** — tracks selected repositories and branches, creates deduplicated `git bundle` snapshots, verifies them, and stores them in private object storage.
- **Disaster recovery** — restore a snapshot directly, run a restore drill, or open an encrypted monthly offsite export from Backblaze B2.
- **Optional site notices** — publish a dismissible announcement popup from the Writing screen.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Public[Public site]
    Admin[Admin console]
  end

  subgraph Web["apps/web · Next.js"]
    RSC[Server components]
    Proxy["/api/proxy/* BFF"]
    Rev["/api/revalidate"]
  end

  subgraph API["apps/api · Fastify + worker"]
    Routes[HTTP API]
    Sync[git sync worker]
    Poller[repo poller]
    Export[offsite export scheduler]
  end

  DB[(PostgreSQL)]
  S3[(S3-compatible storage)]
  GH[GitHub App]
  B2[(Backblaze B2)]

  Public --> RSC
  Admin --> Proxy --> Routes
  RSC -->|manifest| S3
  Routes --> DB
  Sync --> DB
  Sync --> S3
  Sync --> GH
  Poller --> GH
  Export --> S3
  Export --> B2
  Rev --> Web
```

| Layer | Responsibility |
| --- | --- |
| `apps/web` | Next.js App Router public site + admin UI, same-origin BFF proxy, cache revalidation |
| `apps/api` | Fastify API, WebAuthn auth, sync worker, scheduler, restore and export CLIs |
| `packages/shared` | Zod schemas, DTOs, manifest types, pure helpers used by both apps |
| PostgreSQL | Owner credential, site settings, projects, posts, media metadata, snapshots |
| Object storage | Public media + manifest, private media, and private repository bundles |
| Backblaze B2 | Encrypted monthly offsite export (optional but recommended) |

## Repository layout

```
apps/
  web/        Next.js public site and admin console
  api/        Fastify API, worker, migrations and CLIs
packages/
  shared/     Shared types, schemas and pure helpers
docs/         Documentation (start at docs/README.md)
spec/         TLA+ models and the model-checking runner
```

## Quickstart

Requirements: Node.js 20+, npm 10+, PostgreSQL 15+, and an S3-compatible bucket. Git is required by the API container for snapshots.

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env        # fill in database, storage, GitHub App and secrets

# 3. Migrate
npm run db:migrate --workspace=apps/api

# 4. Run (two terminals)
npm run dev:env --workspace=apps/api   # http://localhost:4000
npm run dev --workspace=apps/web       # http://localhost:3000

# 5. Create the owner passkey
#    Open http://localhost:3000/admin/login and use BOOTSTRAP_SETUP_TOKEN
```

Want demo content? Import one of your public repositories in the console, then run:

```bash
npm run seed:demo --workspace=apps/api
```

The seed only touches projects that are already public and fills them with placeholder copy. It never makes a private repository public.

See [docs/getting-started/quickstart.md](docs/getting-started/quickstart.md) for the full walkthrough, including the GitHub App and object-storage setup.

## Choose your path

| You want to… | Start here |
| --- | --- |
| Understand the product in plain English | [What it does](docs/non-technical/what-it-does.md) |
| Run it locally | [Quickstart](docs/getting-started/quickstart.md) |
| Deploy it | [Deployment overview](docs/deployment/overview.md) |
| Operate and recover a live instance | [Runbook](docs/operations/runbook.md) · [Disaster recovery](docs/operations/disaster-recovery.md) |
| Reuse it for your own portfolio | [Make it yours](docs/reuse/make-it-yours.md) |
| Extend or contribute | [Extending](docs/reuse/extending.md) · [Contributing](CONTRIBUTING.md) |
| Look up an endpoint, command or variable | [Reference](docs/reference/api.md) |

## Deploy in broad strokes

1. **Database** — create a managed PostgreSQL instance and run migrations.
2. **Storage** — create one public bucket and one private bucket on an S3-compatible provider.
3. **API** — build `apps/api/Dockerfile` and deploy it to Fly.io, Render, Koyeb, or a VPS.
4. **Web** — deploy `apps/web` to Vercel or any Node host.
5. **GitHub App** — install it with read-only `Contents` and `Metadata` permissions and point its webhook at the API.
6. **Offsite export** — create an age key pair and a private B2 bucket, then enable the scheduler.

Details: [deployment/overview.md](docs/deployment/overview.md).

## Security model

- Authentication is **passkey-only** (WebAuthn). There is no password and no owner email stored for login.
- The owner API token is stored as a SHA-256 hash; the plaintext is shown once.
- Private media and repository bundles never enter the public bucket.
- Monthly exports are encrypted with `age` before they leave the API container.
- Backups are verified before upload and can be tested with a restore drill.

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
