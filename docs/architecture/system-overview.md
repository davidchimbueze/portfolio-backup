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

- Next.js App Router, server components by default.
- Public pages read the manifest from `NEXT_PUBLIC_MANIFEST_URL` and cache it under a tag.
- The admin console is client-side and talks to the API through same-origin `/api/proxy/*` routes. This keeps cookies first-party and avoids CORS.
- `/api/revalidate` accepts a signed payload from the API and invalidates the manifest tag and affected paths.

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
- WebAuthn passkey registration and login, signed session cookie.
- Project, post, media, snapshot, and settings CRUD.
- Sequential sync queue: one repository bundle at a time, so memory and disk use stay bounded.
- Poller every six hours, plus a startup pass to catch missed work.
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

1. Owner saves a project in the console.
2. API validates with a shared Zod schema and writes PostgreSQL.
3. On publish, the API builds the project snapshot and rewrites `public-media/public-projects.json` in the public bucket.
4. The API calls the web app's `/api/revalidate` with `REVALIDATE_SECRET`.
5. Next.js invalidates the manifest tag and the project path.
6. The next visitor request fetches the fresh manifest.

## Data flow: backup

1. GitHub sends a push webhook, or the poller detects a changed branch head.
2. The worker clones the tracked branches with a short-lived installation token.
3. `git bundle` captures the branches and tags.
4. The bundle is verified and hashed.
5. The bundle is uploaded to `private-backups/<projectId>/<snapshotId>/...`.
6. A `backup_snapshots` row records refs, hash, size, trigger, and status.
7. Retention keeps the newest five completed snapshots per project.

## Trust boundaries

| Boundary | Control |
| --- | --- |
| Browser → web | First-party cookies, HttpOnly session |
| Web → API | Server-side proxy; no API token in the browser |
| API → database | Private network / TLS connection string |
| API → GitHub | GitHub App installation token, read-only contents |
| API → storage | Scoped access keys, separate public/private buckets |
| API → B2 | Application key limited to one private bucket |
| Public → manifest | Public bucket only; no private data in the manifest |

## Failure behaviour

- A failed sync records a `failed` snapshot with an error message and sends an alert if Resend is configured.
- The queue is in memory; a restart re-checks branch heads and enqueues only what changed.
- If the API is asleep (free hosting tier), webhooks may be missed. The startup pass and six-hour poll recover them.
- If revalidation fails, the manifest is still updated; pages refresh on the next cache window.

Next: [Data model](data-model.md) · [Backup lifecycle](backup-lifecycle.md) · [Media and manifest](media-and-manifest.md).
