# Deployment overview

There is no single required hosting provider. The only hard requirements are:

- A **PostgreSQL** database reachable by the API.
- An **S3-compatible** object store with one public and one private bucket.
- A **long-running API process** with `git` available. Serverless functions are not suitable for the worker.
- An **HTTPS origin** for the web app. WebAuthn requires a secure context outside `localhost`.

## Recommended topology

```mermaid
flowchart LR
  U[Visitors + owner] --> V[Vercel / Next.js]
  V -->|BFF proxy| A[API container]
  A --> D[(PostgreSQL)]
  A --> S[(Public + private buckets)]
  A --> G[GitHub]
  A --> B[(Backblaze B2)]
```

| Component | Host options |
| --- | --- |
| Web | Vercel, Netlify, Cloudflare Pages (Node adapter), any Node server |
| API + worker | Fly.io, Render, Koyeb, Railway, a VPS with Docker |
| Database | Neon, Supabase, RDS, Cloud SQL, a managed Postgres |
| Storage | Cloudflare R2, Backblaze B2, Neon Object Storage, MinIO, S3 |
| Offsite export | Backblaze B2 |

## Minimum viable deployment

1. Create the database and run migrations.
2. Create both buckets and configure CORS.
3. Create the GitHub App.
4. Deploy the API container with all environment variables.
5. Deploy the web app with `API_BASE_URL`, `NEXT_PUBLIC_MANIFEST_URL`, and `REVALIDATE_SECRET`.
6. Set `RP_ORIGIN` to the public web URL and `RP_ID` to its hostname.
7. Register the passkey.
8. Import, publish, and sync one repository.
9. Run a restore drill.
10. Enable the offsite export.

## Environment split

| App | Needs |
| --- | --- |
| API | Database, storage credentials, GitHub App, WebAuthn, revalidation, optional B2/Resend |
| Web | `API_BASE_URL`, `NEXT_PUBLIC_MANIFEST_URL`, `REVALIDATE_SECRET`, optional media origin |

`API_BASE_URL` is server-side only. The browser talks to `/api/proxy/*` on the web origin, which forwards cookies and bodies to the API.

## Order of operations for a first deploy

```text
Database → Storage → API → Web → GitHub App → Passkey → Content → Backup → Export
```

Deploying the web app before the API only produces a 502 from the proxy. Deploying the API before migrations makes it crash on startup.

## Production checklist

- [ ] `NODE_ENV=production`
- [ ] HTTPS on both web and API
- [ ] `RP_ID` and `RP_ORIGIN` match the real origin exactly
- [ ] `SESSION_SECRET`, `BOOTSTRAP_SETUP_TOKEN`, `REVALIDATE_SECRET`, and `GITHUB_WEBHOOK_SECRET` are random and unique
- [ ] Public bucket allows public reads; private bucket does not
- [ ] CORS on the public/private buckets allows the web origin for `PUT`
- [ ] GitHub App has only `Contents: Read` and `Metadata: Read`
- [ ] Webhook points at `https://<api-host>/api/webhooks/github`
- [ ] Database has automated backups enabled
- [ ] `AGE_RECIPIENT` is set and the identity is stored offline
- [ ] B2 application key is limited to the export bucket
- [ ] Resend alerts configured (optional but recommended)
- [ ] A restore drill has passed

## Scaling notes

This is a single-owner system. It does not need horizontal scaling. If traffic grows:

- The public site is served from the CDN and cached manifest; it scales independently.
- The API handles one owner and a handful of repositories; a small instance is enough.
- Keep the worker at **one replica**. Multiple workers would duplicate syncs and races.
- The sync queue is in memory; a restart recovers by comparing branch heads.

## Cost profile

A typical small deployment costs:

- Database: free tier to a few dollars.
- Object storage: pennies for a portfolio, more for repository bundles.
- API host: free tier with sleep, or a few dollars for always-on.
- Web: free on Vercel hobby.
- B2: cents for monthly exports.

The main variable cost is repository bundle storage. Five snapshots per repository is deliberately conservative.

## Next steps

- [GitHub App](github-app.md)
- [Object storage](object-storage.md)
- [API host](api-host.md)
- [Web on Vercel](web-on-vercel.md)
