# Database schema

Compact reference for PostgreSQL. The source of truth is `apps/api/src/db/schema.ts`. Migrations are in `apps/api/src/db/migrations/`.

Enums:

- `project_visibility`: `private`, `public`
- `snapshot_status`: `pending`, `completed`, `failed`
- `trigger_source`: `webhook`, `poll`, `manual`

## `owner_auth`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | integer | PK, always `1` |
| `passkey_credential_id` | text | WebAuthn credential |
| `passkey_public_key` | text | COSE key |
| `passkey_counter` | bigint | Signature counter |
| `transports` | text[] | WebAuthn transports |
| `github_installation_id` | bigint | GitHub App installation |
| `updated_at` | timestamptz | |

Constraint: `owner_auth_single_row` checks `id = 1`.

## `site_settings`

| Column | Type | Default |
| --- | --- | --- |
| `id` | integer | `1` |
| `owner_name` | text | `'Portfolio Owner'` |
| `headline` | text | `'Software Engineer'` |
| `hero_title` | text | `'Intelligence, built for the real world.'` |
| `tagline` | text | `''` |
| `bio_md` | text | `''` |
| `show_bio` | boolean | `true` |
| `location` | text | `''` |
| `timezone` | text | `''` |
| `availability_status` | text | `'open'` |
| `availability_note` | text | `''` |
| `email_public` | text | `''` |
| `booking_url` | text | `''` |
| `skills` | text[] | `{}` |
| `contact_links` | jsonb | `[]` |
| `seo_title` | text | `''` |
| `seo_description` | text | `''` |
| `theme_accent` | text | `'#C13822'` |
| `avatar_object_key` | text | `''` |
| `resume_object_key` | text | `''` |
| `og_image_object_key` | text | `''` |
| `updated_at` | timestamptz | now |

Constraint: `site_settings_single_row` checks `id = 1`.

## `projects`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `slug` | text | Unique |
| `title` | text | |
| `tagline`, `summary`, `content_md` | text | |
| `category` | text | Preset or custom |
| `status` | text | `shipped`, `in_progress`, `paused`, `archived` |
| `role`, `team_size`, `started_on`, `ended_on` | text | |
| `featured` | boolean | |
| `sort_order` | integer | |
| `tech_stack` | text[] | |
| `live_url`, `demo_video_url`, `docs_url` | text | |
| `show_repo_link` | boolean | |
| `seo_title`, `seo_description` | text | |
| `publish_state` | text | `draft` or `published` |
| `published_snapshot` | jsonb | `PublicProjectDTO` |
| `locked_fields` | text[] | Fields preserved on re-import |
| `visibility` | enum | `private` or `public` |
| `github_repo_id` | bigint | Unique, nullable for manual |
| `github_full_name` | text | |
| `source` | text | `github` or `manual` |
| `tracked_branches` | text[] | |
| `retention_limit` | integer | Default `5` |
| `created_at`, `updated_at` | timestamptz | |

Index: `projects_visibility_idx`.

## `project_sections`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `project_id` | uuid | FK to projects, cascade |
| `kind` | text | `problem`, `approach`, `architecture`, `outcome`, `custom` |
| `title` | text | |
| `body_md` | text | |
| `sort_order` | integer | |

Index: `project_sections_project_idx (project_id, sort_order)`.

## `project_metrics`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `project_id` | uuid | FK, cascade |
| `label`, `value` | text | |
| `sort_order` | integer | |

Index: `project_metrics_project_idx`.

## `repo_metadata`

| Column | Type | Default |
| --- | --- | --- |
| `project_id` | uuid | PK, FK, cascade |
| `description` | text | `''` |
| `homepage` | text | `''` |
| `topics` | text[] | `{}` |
| `languages` | jsonb | `{}` |
| `stars`, `forks` | integer | `0` |
| `license` | text | `''` |
| `is_private` | boolean | `true` |
| `repo_created_at`, `pushed_at` | text | `''` |
| `readme_md` | text | `''` |
| `detected_stack` | text[] | `{}` |
| `fetched_at` | timestamptz | now |

## `posts`

| Column | Type | Default |
| --- | --- | --- |
| `id` | uuid | PK |
| `slug` | text | unique |
| `title`, `summary`, `content_md` | text | |
| `tags` | text[] | `{}` |
| `kind` | text | `note` |
| `notice_enabled` | boolean | `false` |
| `published` | boolean | `false` |
| `published_at` | timestamptz | null |
| `created_at`, `updated_at` | timestamptz | now |

Index: `posts_published_idx (published, published_at)`.

## `backup_snapshots`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `project_id` | uuid | FK, cascade |
| `content_hash` | text | SHA-256 of sorted branch refs |
| `branch_refs` | jsonb | Branch to SHA |
| `bundle_object_key` | text | Private key |
| `size_bytes` | bigint | |
| `trigger_source` | enum | `webhook`, `poll`, or `manual` |
| `status` | enum | `pending`, `completed`, or `failed` |
| `error_message` | text | |
| `created_at` | timestamptz | |

Indexes:

- `backup_snapshots_project_created_idx (project_id, created_at)`
- unique `backup_snapshots_project_content_hash_idx (project_id, content_hash)` where `status = 'completed'` and the hash is not null

## `snapshot_refs`

| Column | Type | Default |
| --- | --- | --- |
| `id` | uuid | PK |
| `snapshot_id` | uuid | FK, cascade |
| `ref_name` | text | |
| `ref_type` | text | `branch` |
| `commit_sha` | text | |
| `status` | text | `ok` |

Index: `snapshot_refs_snapshot_idx`.

## `media_assets`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `project_id` | uuid | FK, cascade |
| `filename`, `mime_type` | text | |
| `size_bytes` | bigint | |
| `alt_text`, `caption` | text | |
| `role` | text | `gallery` by default |
| `sort_order` | integer | |
| `private_object_key` | text | Original |
| `public_object_key` | text | Published copy |
| `is_public_cover` | boolean | |
| `width`, `height` | integer | Intrinsic pixel dimensions (nullable) |
| `fit_mode` | text | `auto`, `cover`, `contain`, or `natural` (default `auto`) |
| `frame_bg` | text | `auto`, `surface`, `white`, `dark`, or `#hex` (default `auto`) |
| `created_at` | timestamptz | |

Index: `media_assets_project_idx`.

## Migrations

| File | Purpose |
| --- | --- |
| `0001_init.sql` | Core tables |
| `0002_v2_foundations.sql` | V2 fields |
| `0003_site_identity.sql` | Site media keys and identity |
| `0004_accent_default.sql` | Accent default |
| `0005_snapshot_content_hash.sql` | Dedupe hash |
| `0006_manual_projects.sql` | Manual projects |
| `0007_retention_default_5.sql` | Retention default |
| `0008_project_categories.sql` | Category field |
| `0009_normalize_experiment_category.sql` | Category normalisation |
| `0010_post_notices.sql` | `kind` and `notice_enabled` |
| `0011_media_display_metadata.sql` | `width`, `height`, `fit_mode`, and `frame_bg` on `media_assets` |
| `0012_site_hero_title.sql` | `hero_title` on `site_settings` |
| `0013_site_show_bio.sql` | `show_bio` on `site_settings` |

Run with:

```bash
npm run db:migrate --workspace=apps/api
```
