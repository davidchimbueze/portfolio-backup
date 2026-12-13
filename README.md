# Portfolio & Project Backup

A single-owner portfolio website with an automated GitHub backup system. Publish case studies, notes, and project media from one admin console. Keep a restorable copy of each repository you track.

The application is self-hosted and can be reused or extended. Your identity, projects, and posts live in the database. Media lives in object storage. Secrets live in the environment. The application code stays generic.

[Apache-2.0](LICENSE), [Documentation](docs/README.md), [Contributing](CONTRIBUTING.md), and [Security](SECURITY.md)

![Portfolio home page with demo content](docs/assets/home.png)

> Demo data from `seed:demo`. Replace the profile, portrait, and projects in the admin console.

## What it does

- Public portfolio: a home page, project case studies, a writing index, RSS, a sitemap, and a contact overlay. The public pages render from a JSON manifest that a CDN can cache.
- Admin console: passkey login, project import from GitHub, a case-study editor, a media library, snapshot history, and site settings.
- GitHub backup engine: tracks selected repositories and branches. It creates deduplicated `git bundle` snapshots, verifies them, and stores them in private object storage.
- Disaster recovery: restore a snapshot directly, run a restore drill, or open the encrypted monthly export from Backblaze B2.
- Site notices: publish a dismissible notice from the Writing screen.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Public[Public site]
    Admin[Admin console]
  end

  subgraph Web["apps/web, Next.js"]
    RSC[Server components]
    Proxy["/api/proxy/* BFF"]
    Rev["/api/revalidate"]
  end

  subgraph API["apps/api, Fastify and worker"]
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
| `apps/web` | Next.js App Router public site and admin console, same-origin BFF proxy, and cache revalidation |
| `apps/api` | Fastify API, WebAuthn authentication, sync worker, scheduler, and restore and export CLIs |
| `packages/shared` | Zod schemas, DTOs, manifest types, and pure helpers used by both apps |
| PostgreSQL | Owner credential, site settings, projects, posts, media metadata, and snapshots |
| Object storage | Public media and manifest, private media, and private repository bundles |
| Backblaze B2 | Encrypted monthly offsite export (optional, recommended) |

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

Requirements: Node.js 20 or later, npm 10 or later, PostgreSQL 15 or later, and an S3-compatible bucket. The API container needs Git to create snapshots.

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

To load demo content, import one of your public repositories in the admin console. Then run:

```bash
npm run seed:demo --workspace=apps/api
```

The seed also writes demo site settings and posts. For projects, it changes only entries that are already public. It fills them with placeholder copy and never makes a private repository public.

See [docs/getting-started/quickstart.md](docs/getting-started/quickstart.md) for the full walkthrough, including the GitHub App and object-storage setup.

## Where to start

| Goal | Start here |
| --- | --- |
| Understand the product | [What it does](docs/non-technical/what-it-does.md) |
| Run it locally | [Quickstart](docs/getting-started/quickstart.md) |
| Deploy it | [Deployment overview](docs/deployment/overview.md) |
| Operate and recover a live site | [Runbook](docs/operations/runbook.md) and [Disaster recovery](docs/operations/disaster-recovery.md) |
| Reuse it for your portfolio | [Make it yours](docs/reuse/make-it-yours.md) |
| Extend or contribute | [Extending](docs/reuse/extending.md) and [Contributing](CONTRIBUTING.md) |
| Look up an endpoint, command, or variable | [Reference](docs/reference/api.md) |

## Deployment steps

1. **Database**: create a managed PostgreSQL instance and run migrations.
2. **Storage**: create one public bucket and one private bucket on an S3-compatible provider.
3. **API**: build `apps/api/Dockerfile` and deploy it to Fly.io, Render, Koyeb, or a VPS.
4. **Web**: deploy `apps/web` to Vercel or any Node host.
5. **GitHub App**: install it with read-only `Contents` and `Metadata` permissions. Point its webhook at the API.
6. **Offsite export**: create an age key pair and a private B2 bucket. Then enable the scheduler.

Details: [deployment/overview.md](docs/deployment/overview.md).

## Security model

- Authentication uses passkeys (WebAuthn) only. The system stores no password and no owner email for login.
- The API stores the owner API token as a SHA-256 hash. The plaintext appears once.
- Private media and repository bundles never enter the public bucket.
- The API encrypts monthly exports with `age` before they leave the container.
- The system verifies each backup before upload. You can test it with a restore drill.

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
