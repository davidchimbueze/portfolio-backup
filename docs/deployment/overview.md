# Deployment overview

No single hosting provider is required. The deployment needs:

- A PostgreSQL database that the API can reach.
- An S3-compatible object store with one public bucket and one private bucket.
- A long-running API process with `git` available. Serverless functions cannot run the worker.
- An HTTPS origin for the web app. WebAuthn requires a secure context outside `localhost`.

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
| API | Database, storage credentials, GitHub App, WebAuthn, revalidation, optional B2 and Resend |
| Web | `API_BASE_URL`, `NEXT_PUBLIC_MANIFEST_URL`, `REVALIDATE_SECRET`, `RP_ORIGIN`, optional media origin |

`API_BASE_URL` is server-side only. The browser calls `/api/proxy/*` on the web origin. The proxy forwards cookies and bodies to the API.

## Order of operations for a first deploy

```text
Database -> storage -> API -> web -> GitHub App -> passkey -> content -> backup -> export
```

Deploying the web app before the API returns a 502 from the proxy. Deploying the API before migrations makes it crash on startup.

## Production checklist

- [ ] `NODE_ENV=production`
- [ ] HTTPS on both web and API
- [ ] `RP_ID` and `RP_ORIGIN` match the real origin exactly
- [ ] `SESSION_SECRET`, `BOOTSTRAP_SETUP_TOKEN`, `REVALIDATE_SECRET`, and `GITHUB_WEBHOOK_SECRET` are random and unique
- [ ] Public bucket allows public reads; private bucket does not
- [ ] CORS on the public and private buckets allows the web origin for `PUT`
- [ ] GitHub App has only `Contents: Read` and `Metadata: Read`
- [ ] Webhook points at `https://<api-host>/api/webhooks/github`
- [ ] Database has automated backups enabled
- [ ] `AGE_RECIPIENT` is set and the identity is stored offline
- [ ] B2 application key is limited to the export bucket
- [ ] Resend alerts configured (optional)
- [ ] A restore drill has passed

## Scaling notes

This is a single-owner system. It does not need horizontal scaling. If traffic grows:

- The CDN and the cached manifest serve the public site. They scale independently.
- The API handles one owner and a small number of repositories. A small instance is sufficient.
- Keep the worker at **one replica**. Multiple workers duplicate syncs and cause races.
- The sync queue is in memory. A restart recovers by comparing branch heads.

## Cost profile

A small deployment typically costs:

- Database: free tier to a few dollars.
- Object storage: a small amount for a portfolio, more for repository bundles.
- API host: free tier with sleep, or a few dollars for an always-on instance.
- Web: free on Vercel Hobby.
- B2: cents for monthly exports.

The main variable cost is repository bundle storage. The default retention is five snapshots per repository.

## Next steps

- [GitHub App](github-app.md)
- [Object storage](object-storage.md)
- [API host](api-host.md)
- [Web on Vercel](web-on-vercel.md)
