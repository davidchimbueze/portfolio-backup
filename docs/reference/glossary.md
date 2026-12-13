# Glossary

| Term | Meaning |
| --- | --- |
| **Manifest** | The JSON document (`public-projects.json`) that the public site renders from. The API generates it and stores it in the public bucket. |
| **Snapshot** | A verified `git bundle` of tracked branches, plus any fetched tags and a database row that describes it. |
| **Bundle** | A single-file Git archive created with `git bundle`. Cloneable without the original remote. |
| **Tracked branch** | A branch included in every snapshot for a project, usually `main`. |
| **Content hash** | SHA-256 of the sorted tracked `branch:sha` pairs. Used to skip unchanged syncs. |
| **Restore drill** | A test that downloads and verifies a snapshot without touching production. |
| **Offsite export** | A monthly, age-encrypted copy of the newest snapshot per repository, uploaded to Backblaze B2. |
| **age** | A file-encryption tool. The server holds only the public recipient. The private identity stays offline. |
| **B2** | Backblaze B2, the offsite object store used for encrypted exports. |
| **R2** | Cloudflare R2, an S3-compatible object store. |
| **BFF** | Backend-for-frontend. The web app `/api/proxy/*` routes forward requests to the API and keep cookies first-party. |
| **Passkey** | A WebAuthn credential such as Face ID, Touch ID, Windows Hello, a security key, or a synced vault. The only login method. |
| **Owner API token** | A bearer token for scripts. The API stores only its SHA-256 hash. |
| **RP ID / RP origin** | WebAuthn relying-party hostname and origin. They must match the web app origin. |
| **Snapshot retention** | How many completed snapshots are kept per project. Default five. |
| **Dedupe** | Skipping a sync when the content hash matches the newest snapshot. |
| **Publish** | Writing a project snapshot into the manifest and revalidating the web cache. |
| **Revalidate** | Invalidating cached public pages after a publish. |
| **Notice** | A post with `kind = 'notice'`. It can appear as a dismissible site popup. |
| **Project source** | `github` for connected repositories. `manual` for authored case studies. |
| **Published snapshot** | The stored JSON for a project at its last publish. Drafts do not leak. |
| **RPO** | Recovery point objective: how much data you can lose. Sync and export frequency bound it. |
| **RTO** | Recovery time objective: how long recovery may take. |

## Acronyms

| Acronym | Expansion |
| --- | --- |
| API | Application Programming Interface |
| CDN | Content Delivery Network |
| CLI | Command-Line Interface |
| CRUD | Create, Read, Update, Delete |
| FK | Foreign Key |
| HMAC | Hash-based Message Authentication Code |
| ISR | Incremental Static Regeneration |
| JWT | JSON Web Token |
| PK | Primary Key |
| RSC | React Server Component |
| SHA | Secure Hash Algorithm |
| SPA | Single-Page Application |
| TLS | Transport Layer Security |
| UUID | Universally Unique Identifier |
| WebAuthn | Web Authentication |
