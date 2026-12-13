# CLI reference

All commands run from the repository root. Add `--workspace=apps/api` unless noted.

On Windows PowerShell, use `npm.cmd` if `npm.ps1` is blocked.

## Development

| Command | Description |
| --- | --- |
| `npm install` | Install all workspaces |
| `npm run dev:env --workspace=apps/api` | API with the root `.env` |
| `npm run dev --workspace=apps/web` | Next.js dev server |
| `npm run build` | Build shared, API, and web |
| `npm run typecheck` | Build shared, then typecheck all |
| `npm run lint` | Lint all workspaces |
| `npm test` | Shared and API unit tests |
| `npm run test:e2e --workspace=apps/web` | Playwright tests |
| `npm run spec` | TLA+ model checker |

## Database

### `db:migrate`

```bash
npm run db:migrate --workspace=apps/api
```

Applies every SQL file in `apps/api/src/db/migrations` in order. It records each file in `_schema_migrations`. Safe to rerun.

## Seed

### `seed:demo`

```bash
npm run seed:demo --workspace=apps/api
```

Fills site settings, public projects, and writing with fictional placeholder content. It is idempotent and republishes the manifest. It only touches projects that are already public.

## Authentication

### `auth:create-token`

```bash
npm run auth:create-token --workspace=apps/api
```

Prints a plaintext owner API token and its SHA-256 hash. Put the hash in `ADMIN_API_TOKEN_HASH` and give the plaintext to the client. Rerunning creates a new token.

### `auth:reset-passkey`

```bash
npm run auth:reset-passkey --workspace=apps/api
```

Clears the stored passkey. Register again at `/admin/login` with `BOOTSTRAP_SETUP_TOKEN`.

## Media

### `media:normalize`

```bash
npm run media:normalize --workspace=apps/api                # dry run
npm run media:normalize --workspace=apps/api -- --apply      # write
npm run media:normalize --workspace=apps/api -- --apply --kind avatar
```

Normalises existing site images to a 1600 px long edge WebP. Files at or below 400 KB are skipped. Résumés are never touched.

## Snapshots

### `dedupe:snapshots`

```bash
npm run dedupe:snapshots --workspace=apps/api
npm run dedupe:snapshots --workspace=apps/api -- --apply
```

Reports completed snapshots with identical tracked branch heads. `--apply` removes duplicates and keeps the newest row in each group.

## Restore

### `restore:apply`

```bash
npm run restore:apply --workspace=apps/api -- --latest
npm run restore:apply --workspace=apps/api -- --project <uuid|slug>
npm run restore:apply --workspace=apps/api -- --snapshot <uuid> --to ./restored/repo
npm run restore:apply --workspace=apps/api -- --latest --keep-bundle
```

Pass one of `--latest`, `--project`, or `--snapshot`. The command downloads, verifies, and clones a bundle into a working repository without an `origin` remote.

### `restore:drill`

```bash
npm run restore:drill --workspace=apps/api
npm run restore:drill --workspace=apps/api -- --latest 2
npm run restore:drill --workspace=apps/api -- --project <uuid>
npm run restore:drill --workspace=apps/api -- --snapshot <uuid>
npm run restore:drill --workspace=apps/api -- --all
npm run restore:drill --workspace=apps/api -- --keep
```

Verifies stored bundles against recorded branch heads. Exits non-zero on failure.

### `restore:keygen`

```bash
npm run restore:keygen --workspace=apps/api
```

Creates an age key pair. Store the identity offline and put only the recipient in `AGE_RECIPIENT`.

### `restore:export`

```bash
npm run restore:export --workspace=apps/api
npm run restore:export --workspace=apps/api -- --to "D:\Backups\Portfolio"
npm run restore:export --workspace=apps/api -- --no-upload --to ./tmp-export
npm run restore:export --workspace=apps/api -- --latest 2 --project <uuid|slug>
npm run restore:export --workspace=apps/api -- --keep-months 6
```

Verifies and age-encrypts the newest snapshot per repository. It writes a catalog, checksums, and a restore note. It uploads the folder to B2 unless `--no-upload` is set.

### `restore:open`

```bash
npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file>

npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file> \
  --file 01.bundle.age --to ./restored/repo
```

Decrypts an export locally. It either lists the catalog or restores one bundle.

## Environment loading

- `dev:env` loads the repository-root `.env`.
- Commands that read the database or storage load the nearest `.env` through `load-env.ts`. In production, set variables in the environment.
- `DISABLE_BACKGROUND_JOBS=true` skips startup recovery, polling, and export scheduling.

See [Configuration](../getting-started/configuration.md).
