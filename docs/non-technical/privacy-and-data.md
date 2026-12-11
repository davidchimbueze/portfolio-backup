# Privacy and data

This system is designed around one principle: **personal identity is data, not code**. The repository can be public while your name, projects, files, and secrets stay private.

## Where each kind of data lives

| Data | Location | Visibility |
| --- | --- | --- |
| Name, headline, bio, contact details | PostgreSQL `site_settings` | Published only through the public manifest |
| Published projects and posts | PostgreSQL + public manifest | Public |
| Unpublished projects and drafts | PostgreSQL | Private |
| Portrait, résumé, project images | Object storage | Public only if used by a published project |
| Repository bundles | Private object storage | Private |
| Monthly encrypted exports | Backblaze B2 | Private, encrypted with `age` |
| GitHub App private key | API environment | Secret |
| Passkey credential | PostgreSQL `owner_auth` | Private; no password or login email |
| Session cookie | Browser | HttpOnly, signed |
| Owner API token | Only its SHA-256 hash in the API environment | Secret |

## What the public can see

The public site renders from `public-projects.json` in the public bucket. That manifest contains only:

- Site settings (the fields you filled in).
- Projects with `visibility = public` **and** publish state `published`.
- Published writing posts.
- Public media URLs and repository facts for those projects.

It does not include unpublished rows, private object keys, GitHub tokens, installation IDs, or internal error messages.

## What the public cannot see

- Private media (`private-media/...`).
- Repository bundles (`private-backups/...`).
- Draft projects and unpublished posts.
- The admin console, which requires a passkey session.
- Any environment variable.

## Cookies and storage

The app uses a small number of strictly functional browser storage keys:

| Key | Purpose |
| --- | --- |
| Session cookie | Authenticates the owner after passkey login |
| `admin-theme` | Remembers Light / Dark / System in the console |
| `admin-sidebar-collapsed` | Remembers sidebar state |
| `site-notice-dismissed` | Remembers which notice version you dismissed |

There is no analytics, tracking pixel, or third-party script in the app itself.

## Email

Two different addresses can exist:

- **Public contact email** — editable in Admin → Settings. It appears in the contact panel and the manifest. It is never used for login.
- **Alert email** — configured with `ALERT_EMAIL_TO` / `RESEND_API_KEY` on the API. It receives backup and export failure notices and is never published.

There is no owner login email because authentication is passkey-only.

## Data ownership and deletion

- Deleting a project removes its database rows and its private bundle metadata. Existing snapshots can be pruned from the Snapshots screen.
- Deleting a post removes it from the manifest on the next publish.
- Removing a media asset removes its database record; objects in private storage can be removed with your provider's tools.
- To start over, drop the database, recreate the buckets, and rerun migrations.

## Backups of the backups

The monthly export is the copy you keep when the database or object storage is gone. Store the age identity offline, separately from the B2 credentials. Losing both the database and the identity means the exports cannot be read.

See [Disaster recovery](../operations/disaster-recovery.md) for the full procedure.
