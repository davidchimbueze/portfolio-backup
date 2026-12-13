# System overview

The system is two deployable apps, one shared package, a PostgreSQL database, and two storage tiers.

```mermaid
flowchart TB
  subgraph Client
    V[Visitor browser]
    O[Owner browser]
  end

  subgraph Web["apps/web (Next.js)"]
    Public[Public routes]
    Console[/admin console/]
    BFF[Unified BFF proxy]
    Revalidate[/api/revalidate/]
  end

  subgraph Api["apps/api (Fastify)"]
    Auth[WebAuthn auth]
    Admin[Admin API]
    Hook[/api/webhooks/github/]
    Worker[Sequential sync worker]
    Poller[Poller + webhook replay]
    Exporter[Monthly export scheduler]
  end

  DB[(PostgreSQL)]
  Pub[(Public bucket)]
  Priv[(Private bucket)]
  GH[GitHub API]
  B2[(Backblaze B2)]

  V --> Public
  O --> Console
  O --> BFF
  Console --> BFF
  BFF --> Auth
  BFF --> Admin
  Public -->|fetch manifest| Pub
  Admin --> DB
  Admin --> Pub
  Auth --> DB
  Hook --> Worker
  Poller --> GH
  Poller --> Worker
  Worker --> GH
  Worker --> Priv
  Worker --> DB
  Exporter --> Priv
  Exporter --> B2
  Admin -->|POST| Revalidate
  Revalidate --> Public
```

## `apps/web`

- Next.js App Router. Server components are the default.
- Public pages read the manifest from `NEXT_PUBLIC_MANIFEST_URL` and cache it under a tag.
- The admin console is client-side. It calls the API through same-origin `/api/proxy/*` routes. This keeps cookies first-party and avoids CORS.
- `/api/revalidate` accepts a request with a shared secret. It invalidates the manifest tag and the affected paths.

Key routes:

| Path | Purpose |
| --- | --- |
| `/` | Home, featured and selected projects |
| `/projects/[slug]` | Case study |
| `/writing`, `/writing/[slug]` | Notes and articles |
| `/writing/rss.xml` | RSS feed |
| `/sitemap.xml` | Sitemap |
| `/admin/*` | Console |
| `/api/proxy/[...path]` | BFF to the API |
| `/api/revalidate` | Cache invalidation from the API |

## `apps/api`

- Fastify HTTP server and a long-running worker in the same process.
- WebAuthn passkey registration and login. The session cookie is HMAC-signed.
- Project, post, media, snapshot, and settings CRUD.
- Sequential sync queue. The worker processes one repository bundle at a time. Memory and disk use stay bounded.
- Poller every six hours. A startup pass catches missed work.
- Monthly offsite export scheduler.

The API is the only component that holds storage credentials and the GitHub App private key.

## `packages/shared`

Pure TypeScript shared by both apps:

- Zod input schemas.
- DTO and manifest types.
- Manifest builders and selectors.
- Notice selection and dismissal keys.
- GitHub repository filtering helpers.

It has no runtime dependency on Next.js, Fastify, or the database.

## Data flow: publishing

1. The owner saves a project in the admin console.
2. The API validates the input with a shared Zod schema. It writes the row to PostgreSQL.
3. On publish, the API builds the project snapshot. It rewrites `public-media/public-projects.json` in the public bucket.
4. The API calls the web app route `/api/revalidate` with `REVALIDATE_SECRET`.
5. Next.js invalidates the manifest tag and the project path.
6. The next visitor request fetches the new manifest.

## Data flow: backup

1. GitHub sends a push webhook. The poller also detects a changed branch head.
2. The worker fetches the tracked branches with a short-lived installation token.
3. `git bundle` captures the branches and tags.
4. The worker verifies the bundle and records its size.
5. The worker uploads the bundle to `private-backups/<projectId>/<snapshotId>/<bundle-name>`.
6. A `backup_snapshots` row records refs, hash, size, trigger, and status.
7. Retention keeps the newest five completed snapshots per project.

## Trust boundaries

| Boundary | Control |
| --- | --- |
| Browser to web | First-party cookies, HttpOnly session |
| Web to API | Server-side proxy; no API token in the browser |
| API to database | Private network or TLS connection string |
| API to GitHub | GitHub App installation token, read-only contents |
| API to storage | Scoped access keys, separate public and private buckets |
| API to B2 | Application key limited to one private bucket |
| Public to manifest | Public bucket only; no private data in the manifest |

## Failure behaviour

- A failed sync records a `failed` snapshot with an error message. It sends an alert when Resend is configured.
- The queue is in memory. After a restart, the poller checks branch heads and enqueues only changed projects.
- If the API is asleep on a free hosting tier, webhooks may be missed. The startup pass, the hourly replay, and the six-hour poll recover them.
- If revalidation fails, the manifest is still updated. Pages refresh on the next cache window.

Next: [Data model](data-model.md), [Backup lifecycle](backup-lifecycle.md), and [Media and manifest](media-and-manifest.md).
