# Contributing

Thanks for improving the project. It is a single-owner portfolio and backup system, so changes should protect two things: **the public site stays fast**, and **backups stay restorable**.

## Before you start

- Read [docs/README.md](docs/README.md) for the map.
- For a large change, open an issue first so the direction is agreed.
- For security issues, do **not** open a public issue. See [SECURITY.md](SECURITY.md).

## Development setup

```bash
npm install
cp .env.example .env
npm run db:migrate --workspace=apps/api
npm run dev:env --workspace=apps/api
npm run dev --workspace=apps/web
```

You need PostgreSQL and an S3-compatible bucket for the full flow. Some unit tests do not.

## Checks

Run all of these before opening a pull request:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

For UI changes, add or update a Playwright test and include a screenshot or a short description in the pull request.

## Conventions

### TypeScript

- Strict mode is on. Avoid `any`.
- Shared types and schemas belong in `packages/shared`.
- Validate input at the API boundary with Zod.
- Prefer small pure functions in `packages/shared`; test them there.

### API

- Keep route handlers thin; put reusable logic in `apps/api/src/lib`.
- Return DTOs, never raw database rows.
- Every `/api/admin/*` route is protected. Do not add unauthenticated admin routes.
- Public output changes must go through the manifest and revalidation.
- Log with a stable prefix.

### Web

- Server components by default; add `'use client'` only when needed.
- Read public data from the manifest, not the database.
- Keep the admin proxy same-origin.
- Test Light, Dark, and System themes for console changes.
- Preserve keyboard access and visible focus.

### Database

- Add a new numbered migration; never edit an applied one.
- Use `IF NOT EXISTS` and guarded blocks.
- Consider existing rows and defaults.
- Update the data model and schema reference docs.

### Backups

Changes to the worker, bundle handling, verification, retention, or export need extra care:

- Never weaken verification.
- Never make a private object public.
- Keep the sync queue sequential unless there is a strong reason.
- Add or update a test.
- Run a restore drill against a real bundle if possible.

## Commit messages

Use a short imperative subject, optionally with a scope:

```
feat(web): add notice dismissal memory
fix(api): verify bundle refs before upload
docs: document offsite export recovery
```

Keep one logical change per commit. Explain **why** in the body when it is not obvious.

## Pull requests

Include:

1. What changed and why.
2. How you tested it.
3. Screenshots for UI changes.
4. Migration or environment notes.
5. Anything intentionally left out.

Keep the diff focused. Do not mix formatting-only changes with behaviour changes.

## Licensing

By contributing, you agree that your contribution is licensed under the Apache License 2.0, the same license as the project. See [LICENSE](LICENSE).

## Personal data

Do not commit:

- Real names, emails, phone numbers, or addresses in code or fixtures.
- `.env`, `.neon`, or credentials.
- Uploaded media or repository bundles.
- Screenshots containing private repositories or personal data.

Use `example.com`, `octocat`, and fictional personas in tests and docs.

## Documentation

If you change behaviour, update the relevant page under `docs/`. Broken or stale docs are bugs.

## Code of conduct

Participation is covered by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
