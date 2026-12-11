# Data model

PostgreSQL is the source of truth for identity, content, and backup metadata. Object storage holds files; the database holds references and descriptions.

Migrations live in `apps/api/src/db/migrations/` and are applied in filename order by `npm run db:migrate --workspace=apps/api`.

## Tables

### `owner_auth`

Single-row table for the owner's passkey and GitHub installation.

| Column | Purpose |
| --- | --- |
| `id` | Always `1` (enforced by a check constraint) |
| `passkey_credential_id` | WebAuthn credential ID |
| `passkey_public_key` | COSE public key |
| `passkey_counter` | Signature counter |
| `github_installation_id` | Installed GitHub App installation |

No email, password, or username is stored.

### `site_settings`

Single row of public identity.

| Group | Columns |
| --- | --- |
| Identity | `owner_name`, `headline`, `tagline`, `bio_md`, `location`, `timezone` |
| Availability | `availability_status`, `availability_note` |
| Contact | `email_public`, `booking_url`, `skills`, `contact_links` (JSONB) |
| SEO | `seo_title`, `seo_description`, `og_image_object_key` |
| Theme | `theme_accent` |
| Media | `avatar_object_key`, `resume_object_key` |

`avatar_object_key`, `resume_object_key`, and `og_image_object_key` point at objects in the public bucket.

### `projects`

One row per repository or manual project.

| Group | Columns |
| --- | --- |
| Identity | `id`, `slug` (unique), `title`, `tagline`, `summary`, `content_md` |
| Classification | `category`, `status`, `featured`, `sort_order` |
| Case study | `role`, `team_size`, `started_on`, `ended_on`, `tech_stack` |
| GitHub | `github_repo_id`, `github_full_name`, `tracked_branches`, `visibility` |
| Publishing | `publish_state`, `published_snapshot` (JSONB), `show_repo_link` |
| Timestamps | `created_at`, `updated_at` |

`published_snapshot` is the exact JSON placed in the manifest, so the public site does not depend on live joins.

### `project_sections`

Ordered Markdown blocks for a project.

| Column | Purpose |
| --- | --- |
| `project_id` | FK, cascade delete |
| `kind` | `problem`, `approach`, `architecture`, `outcome`, `custom` |
| `title`, `body_md` | Content |
| `sort_order` | Display order |

### `project_metrics`

Short KPI pairs shown as cards.

| Column | Purpose |
| --- | --- |
| `project_id` | FK, cascade delete |
| `label`, `value` | e.g. "Latency", "180 ms" |
| `sort_order` | Display order |

### `repo_metadata`

Cached GitHub facts for a project: description, stars, forks, language mix, topics, license, default branch, last push.

Caching avoids GitHub API calls on every public page render and keeps the case study readable if GitHub is unavailable.

### `posts`

Writing and notices.

| Column | Purpose |
| --- | --- |
| `slug` | Unique URL segment |
| `title`, `summary`, `content_md`, `tags` | Content |
| `kind` | `note` or `notice` |
| `notice_enabled` | Only enabled notices show the popup |
| `published`, `published_at` | Visibility |
| `created_at`, `updated_at` | Timestamps |

### `backup_snapshots`

One row per sync attempt that produced or attempted a bundle.

| Column | Purpose |
| --- | --- |
| `project_id` | FK, cascade delete |
| `content_hash` | SHA-256 of sorted tracked `branch:sha` pairs |
| `branch_refs` | JSONB map of branch → commit |
| `bundle_object_key` | Private object key |
| `size_bytes` | Bundle size |
| `trigger_source` | `webhook`, `poll`, or `manual` |
| `status` | `pending`, `completed`, or `failed` |
| `error_message` | Failure detail |
| `created_at` | Snapshot time |

A unique index on `(project_id, content_hash)` prevents duplicate completed snapshots.

### `snapshot_refs`

Individual refs captured by a snapshot (branches and tags), used for verification and restore output.

### `media_assets`

Uploaded images.

| Column | Purpose |
| --- | --- |
| `project_id` | FK, cascade delete |
| `filename`, `mime_type`, `size_bytes` | File facts |
| `alt_text`, `caption`, `role`, `sort_order` | Presentation |
| `private_object_key` | Original upload |
| `public_object_key` | Published copy (nullable) |
| `is_public_cover` | Cover flag |

## Relationships

```mermaid
erDiagram
  OWNER_AUTH ||--o{ PROJECTS : "installation backs up"
  PROJECTS ||--o{ PROJECT_SECTIONS : has
  PROJECTS ||--o{ PROJECT_METRICS : has
  PROJECTS ||--|| REPO_METADATA : caches
  PROJECTS ||--o{ MEDIA_ASSETS : has
  PROJECTS ||--o{ BACKUP_SNAPSHOTS : produces
  BACKUP_SNAPSHOTS ||--o{ SNAPSHOT_REFS : captures
  SITE_SETTINGS ||--o{ PROJECTS : describes
  POSTS }o--|| SITE_SETTINGS : "published alongside"
```

## Conventions

- IDs are UUIDv4 except `owner_auth.id` and `site_settings.id`, which are fixed at `1`.
- Timestamps are `timestamptz`.
- JSONB is used where the shape is presentation data (`contact_links`, `branch_refs`, `published_snapshot`).
- Deletes cascade from `projects` to sections, metrics, media, and snapshots.
- Public reads never query these tables directly; they read the generated manifest.

## Migration policy

- Add a new numbered SQL file; never edit an applied migration.
- Make migrations idempotent where practical (`IF NOT EXISTS`, guarded `DO` blocks).
- Run migrations before deploying code that expects new columns.
- Back up the database before destructive changes.

See [Database schema reference](../reference/database-schema.md) for a compact column list.
