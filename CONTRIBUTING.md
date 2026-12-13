# Contributing

Thank you for improving the project. The project is a single-owner portfolio and backup system. Each change must keep two properties:

1. The public site stays fast.
2. Backups stay restorable.

## Before you start

- Read [docs/README.md](docs/README.md) for the documentation map.
- Open an issue before a large change. Agree on the direction first.
- Do not open a public issue for a security problem. See [SECURITY.md](SECURITY.md).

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

- The project uses strict mode. Do not use `any`.
- Put shared types and schemas in `packages/shared`.
- Validate input at the API boundary with Zod.
- Prefer small pure functions in `packages/shared`. Test them there.

### API

- Keep route handlers small. Put reusable logic in `apps/api/src/lib`.
- Return DTOs. Do not return raw database rows.
- Every `/api/admin/*` route requires authentication. Do not add unauthenticated admin routes.
- Send public output changes through the manifest and revalidation.
- Use a stable prefix for each log message.

### Web

- Use server components by default. Add `'use client'` only when the component needs browser APIs.
- Read public data from the manifest. Do not read the database from the web app.
- Keep the admin proxy on the same origin.
- Test the Light, Dark, and System themes for admin console changes.
- Keep keyboard access and visible focus.

### Database

- Add a new numbered migration. Do not edit an applied migration.
- Use `IF NOT EXISTS` and guarded blocks.
- Check existing rows and defaults.
- Update the data model and schema reference documents.

### Backups

Changes to the worker, bundle handling, verification, retention, or export require these checks:

- Do not weaken verification.
- Do not make a private object public.
- Keep the sync queue sequential unless you have a strong reason to change it.
- Add or update a test.
- Run a restore drill against a real bundle when you can.

## Commit messages

Use a short imperative subject. Add a scope when it helps:

```
feat(web): add notice dismissal memory
fix(api): verify bundle refs before upload
docs: document offsite export recovery
```

Keep one logical change per commit. Explain why in the body when the reason is not clear.

## Pull requests

Include:

1. What changed and why.
2. How you tested it.
3. Screenshots for UI changes.
4. Migration or environment notes.
5. Anything intentionally left out.

Keep the diff focused. Do not mix formatting-only changes with behaviour changes.

## Licensing

By contributing, you agree that your contribution is licensed under the Apache License 2.0. This is the same license as the project. See [LICENSE](LICENSE).

## Personal data

Do not commit:

- Real names, emails, phone numbers, or addresses in code or fixtures.
- `.env`, `.neon`, or credentials.
- Uploaded media or repository bundles.
- Screenshots containing private repositories or personal data.

Use `example.com`, `octocat`, and fictional personas in tests and docs.

## Documentation

If you change behaviour, update the related page in `docs/`. A broken or stale document is a defect.

## Code of conduct

Participation is covered by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
