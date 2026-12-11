# Extending

The code is intentionally small and layered. This page maps the extension points so you can add a feature without fighting the architecture.

## Where to put code

| Change | Location |
| --- | --- |
| Shared type or validation | `packages/shared/src/` |
| HTTP route | `apps/api/src/routes/` |
| Background job | `apps/api/src/worker/` |
| CLI command | `apps/api/src/cli/` |
| Database change | new `apps/api/src/db/migrations/NNNN_*.sql` |
| Public page | `apps/web/src/app/` |
| Admin screen | `apps/web/src/app/admin/` |
| Reusable UI | `apps/web/src/components/` |

## Adding a field to a project

Example: a `demoUrl`.

1. **Migration** — add a nullable column with a default:

   ```sql
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS demo_url text NOT NULL DEFAULT '';
   ```

2. **Schema** — add it to `projects` in `apps/api/src/db/schema.ts`.
3. **Shared input** — add it to `projectInputSchema` / `updateProjectSchema` in `packages/shared/src/schemas.ts`.
4. **API** — include it in create/update selects and in the snapshot builder (`apps/api/src/lib/manifest.ts`).
5. **Manifest type** — add it to `PublicProjectDTO` in `packages/shared/src/types.ts`.
6. **Admin UI** — add an input and include it in the save payload.
7. **Public UI** — render it on the project page.
8. **Docs and tests** — update this page and add a test if the logic is nontrivial.

Because published projects store a JSON snapshot, changing the manifest shape requires republishing each project (or a small backfill).

## Adding an API route

Routes are registered in `apps/api/src/routes/admin.ts` (or a new file registered from `server.ts`).

```ts
app.get('/api/admin/example', async () => {
  return { ok: true };
});
```

Protected admin routes are registered inside the authenticated scope. Follow the existing pattern:

- Validate input with a shared Zod schema.
- Return small DTOs, not raw rows.
- Use `reply.code(...).send({ error })` for failures.
- Trigger `publishAndRevalidate` only when public output changes.
- Add the endpoint to [API reference](../reference/api.md).

## Adding a background job

Workers live in `apps/api/src/worker/`.

- Use `node-cron` for schedules.
- Guard with `DISABLE_BACKGROUND_JOBS` so local read-only runs stay quiet.
- Log with a stable prefix (`[myjob]`) so operators can filter.
- Make jobs idempotent; the process can restart at any time.
- Keep the sync queue sequential unless you have a strong reason not to.

## Adding a shared helper

`packages/shared` must stay framework-free.

- Pure functions only.
- Export through `packages/shared/src/index.ts`.
- Add a Vitest test in `packages/shared/tests/`.
- Remember both apps consume the built `dist`, so run the shared build during typecheck (the root `pretypecheck` script does this).

## Adding a page

Public pages live under `apps/web/src/app/`. They are server components by default and should read from the manifest, not the database.

```tsx
import { fetchPublicManifest } from '@/lib/api';

export default async function Page() {
  const { site, projects } = await fetchPublicManifest();
  // ...
}
```

If the page depends on a new manifest field, add it to the shared type and the builder first.

## Adding a notice type

Site notices are posts with `kind = 'notice'` and `noticeEnabled = true`. The popup is rendered from the root layout and suppressed on `/admin` and the notice's own page. Dismissal is stored per notice version (`id` + `updatedAt`).

To add a new announcement style:

1. Extend the post schema.
2. Include the field in the manifest post DTO.
3. Update `findLatestNotice` and the popup component.
4. Update the dismissal key if the versioning changes.

## Theming

- Public tokens: `apps/web/src/app/globals.css` `:root`.
- Admin tokens: the `[data-admin-theme]` blocks in the same file.
- Tailwind v4 is configured through `@theme` / CSS variables; there is no `tailwind.config`.
- Keep contrast accessible in both themes.

## Testing

| Layer | Command | Location |
| --- | --- | --- |
| Shared units | `npm test --workspace=packages/shared` | `packages/shared/tests` |
| API units | `npm test --workspace=apps/api` | `apps/api/tests` |
| Web end-to-end | `npm run test:e2e --workspace=apps/web` | `apps/web/tests` |
| Types | `npm run typecheck` | all |
| Lint | `npm run lint` | all |
| Build | `npm run build` | all |

For UI changes, add or update a Playwright test when the behaviour is user-visible.

## Dependency policy

- Keep runtime dependencies small.
- Prefer the platform (Node APIs, `fetch`, `Intl`) over a package.
- Put framework-specific packages in the app that needs them.
- Shared code must not import Node-only modules if the web app uses it.

## Database changes

- One migration per logical change.
- Never edit an applied migration.
- Use `IF NOT EXISTS` and guarded blocks.
- Test against a copy of production data when possible.
- Back up before destructive changes.

## Contribution checklist

1. The change is scoped and explained.
2. Types, lint, tests, and build pass.
3. Docs are updated.
4. No secrets, personal data, or generated artifacts are committed.
5. Public-facing changes have a screenshot or a short description.

See [CONTRIBUTING.md](../../CONTRIBUTING.md).
