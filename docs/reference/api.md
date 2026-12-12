# API reference

Base path: `/api`. The API is not a public integration surface; it is used by the web app through the BFF proxy and by owner automation.

## Authentication

| Method | Header | Used by |
| --- | --- | --- |
| Session cookie | `Cookie: <session>` | Browser after passkey login |
| Owner token | `Authorization: Bearer <token>` | Scripts and CI |
| GitHub signature | `X-Hub-Signature-256` | Webhook only |

All `/api/admin/*` routes require a session or owner token. `/api/webhooks/github` uses the GitHub HMAC instead.

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | No | `{ ok: true }` |

Note: health is outside `/api`.

## Auth

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/auth/status` | Whether a passkey is registered |
| POST | `/api/auth/passkey/register/options` | WebAuthn registration challenge (bootstrap token) |
| POST | `/api/auth/passkey/register/verify` | Complete registration |
| POST | `/api/auth/passkey/login/options` | Login challenge |
| POST | `/api/auth/passkey/login/verify` | Complete login, sets session cookie |
| POST | `/api/auth/logout` | Clear session |
| GET | `/api/auth/me` | Current owner and installation ID |

Registration and login are rate-limited to 5 attempts per 15 minutes per client.

## GitHub

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/github/repos` | Installation repositories, with import status |
| GET | `/api/admin/github/branches?repoFullName=<owner/name>` | Branches for a repository |

The installation ID is discovered automatically and stored in `owner_auth`.

## Settings

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/settings` | Site settings + installation ID |
| PUT | `/api/admin/settings` | Update settings; republishes the manifest |
| POST | `/api/admin/site-media/presign` | Presigned upload for portrait/résumé/OG |
| POST | `/api/admin/site-media` | Confirm site media upload |
| DELETE | `/api/admin/site-media/:kind` | Remove `avatar`, `resume`, or `og` |

## Projects

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/projects` | List projects |
| POST | `/api/admin/projects` | Connect a GitHub repository |
| POST | `/api/admin/projects/bulk` | Connect several repositories |
| POST | `/api/admin/projects/manual` | Create a project without GitHub |
| GET | `/api/admin/projects/:id` | Project detail |
| PATCH | `/api/admin/projects/:id` | Update project |
| POST | `/api/admin/projects/:id/refresh` | Re-import repository facts |
| POST | `/api/admin/projects/:id/sync` | Enqueue a backup |
| POST | `/api/admin/projects/:id/publish` | Publish and update manifest |
| POST | `/api/admin/projects/:id/unpublish` | Remove from manifest |
| DELETE | `/api/admin/projects/:id` | Delete project and related rows |

## Sections and metrics

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/admin/projects/:id/sections` | Add a section |
| PATCH | `/api/admin/sections/:sectionId` | Update a section |
| DELETE | `/api/admin/sections/:sectionId` | Delete a section |
| POST | `/api/admin/projects/:id/metrics` | Add a metric |
| PATCH | `/api/admin/metrics/:metricId` | Update a metric |
| DELETE | `/api/admin/metrics/:metricId` | Delete a metric |

## Media

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/admin/projects/:id/media/presign` | Presigned upload |
| POST | `/api/admin/projects/:id/media` | Confirm upload |
| PATCH | `/api/admin/projects/:id/media/:assetId` | Alt text, caption, role, cover flag, `fitMode`, `frameBg`, `width`, `height` |
| PUT | `/api/admin/projects/:id/media/order` | Reorder assets |
| DELETE | `/api/admin/media/:assetId` | Delete an asset |
| GET | `/api/admin/media` | Media library |

## Snapshots

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/snapshots` | Snapshot history |
| GET | `/api/admin/snapshots/:snapshotId/download` | Download a bundle |
| DELETE | `/api/admin/snapshots/:snapshotId` | Delete a snapshot and object |
| POST | `/api/admin/snapshots/prune` | Apply retention |
| GET | `/api/admin/sync/queue` | In-memory queue state |
| DELETE | `/api/admin/sync/queue/:projectId` | Remove a queued project |

## Posts

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/posts` | List posts |
| POST | `/api/admin/posts` | Create a note or notice |
| PATCH | `/api/admin/posts/:id` | Update/publish a post |
| DELETE | `/api/admin/posts/:id` | Delete a post |

## Revalidation

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/admin/revalidate` | Ask the web app to refresh cached paths |

## Webhooks

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/webhooks/github` | HMAC | Handle `push` events |

## Error shape

```json
{ "error": "Human-readable message" }
```

Validation failures return `400`; missing/invalid auth returns `401` or `403`; unknown rows return `404`; conflicts return `409` or `400` depending on the route.

## Versioning

There is no public versioning contract. Treat this reference as the contract for this repository's web app. If you build an external client, pin a commit and watch the routes.

See the implementation in `apps/api/src/routes/` for exact request and response shapes.
