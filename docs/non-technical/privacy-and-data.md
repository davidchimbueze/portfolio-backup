# Privacy and data

The system stores personal identity as data. The repository can be public while your name, projects, files, and secrets stay private.

## Where each kind of data lives

| Data | Location | Visibility |
| --- | --- | --- |
| Name, headline, bio, contact details | PostgreSQL `site_settings` | Published only through the public manifest |
| Public projects and published posts | PostgreSQL and public manifest | Public |
| Unpublished projects and drafts | PostgreSQL | Private |
| Portrait, résumé, project images | Object storage | Public for site assets; project images only if the project is published |
| Repository bundles | Private object storage | Private |
| Monthly encrypted exports | Backblaze B2 | Private, encrypted with `age` |
| GitHub App private key | API environment | Secret |
| Passkey credential | PostgreSQL `owner_auth` | Private; no password or login email |
| Session cookie | Browser | HttpOnly, signed |
| Owner API token | Only its SHA-256 hash in the API environment | Secret |

## What the public can see

The public site renders from `public-media/public-projects.json` in the public bucket. That manifest contains only:

- Site settings (the fields you filled in).
- Projects with `visibility = public` and publish state `published`.
- Published writing posts.
- Public media URLs and repository facts for those projects.

It does not include unpublished rows, private object keys, GitHub tokens, installation IDs, or internal error messages.

## What the public cannot see

- Private media objects under `private-media/`.
- Repository bundles under `private-backups/`.
- Draft projects and unpublished posts.
- The admin console, which requires a passkey session.
- Any environment variable.

## Cookies and storage

The app uses these functional browser storage keys:

| Key | Purpose |
| --- | --- |
| Session cookie | Authenticates the owner after passkey login |
| `admin-theme` | Remembers Light, Dark, or System in the admin console |
| `admin-sidebar-collapsed` | Remembers sidebar state |
| `site-notice-dismissed` | Remembers which notice version you dismissed |

There is no analytics, tracking pixel, or third-party script in the app itself.

## Email

The system can use two email addresses:

- Public contact email: editable in Admin > Site settings > Profile. It appears in the contact panel and the manifest. It is never used for login.
- Alert email: configured with `ALERT_EMAIL_TO` and `RESEND_API_KEY` on the API. It receives backup and export failure notices and is never published.

The system has no owner login email because authentication uses passkeys only.

## Data ownership and deletion

- Deleting a project removes its database rows and its stored objects. This includes private bundles, private media, and public media copies.
- Deleting a published post removes it from the manifest. The API then asks the web host to refresh its cache.
- Removing a media asset deletes its database record and its stored objects.
- To start over, drop the database, recreate the buckets, and rerun migrations.

## Offsite copies

The monthly export is the copy you keep when the database or object storage is gone. Store the age identity offline, separately from the B2 credentials. Losing both the database and the identity means the exports cannot be read.

See [Disaster recovery](../operations/disaster-recovery.md) for the full procedure.
