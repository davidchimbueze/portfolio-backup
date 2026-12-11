# Make it yours

The codebase is a template for one owner. Reusing it means replacing data, not forking logic. Work in this order.

## 1. Run it locally first

Follow [Quickstart](../getting-started/quickstart.md) and register a passkey. Confirm the public site and console work before changing anything.

## 2. Replace the demo persona

The seed is deliberately fictional. Replace it in **Admin → Settings**:

| Field | Notes |
| --- | --- |
| Owner name | Used in the sidebar, metadata fallback, and manifest |
| Headline | Short role line |
| Tagline | One or two sentences |
| Bio | Markdown |
| Location, timezone | Free text |
| Availability | Open / limited / unavailable, plus a note |
| Public email | Validated; leave blank to hide the email action |
| Booking URL | Optional |
| Skills | Used in the contact panel |
| Contact links | Label + URL pairs |
| SEO title and description | Fallbacks exist if blank |
| Accent colour | Hex value |
| Portrait, résumé, OG image | Uploaded in Settings |

Then open the public home page and check the metadata title, contact panel, and mobile layout.

## 3. Replace the demo content

If you ran `seed:demo`, every project and post contains placeholder copy.

- **Projects** — edit each one or delete it and import your own.
- **Writing** — replace or delete the demo notes.
- **Site notice** — disable the demo notice if one is published.

The seed only touches projects that are already public. It never changes visibility.

## 4. Import your work

1. Install the GitHub App ([guide](../deployment/github-app.md)).
2. Import repositories from **Admin → Overview**.
3. Set visibility, branches, and content import.
4. Edit and publish.

Keep **private** projects private unless you intend to show the repository link.

## 5. Make the design yours

The public site is Tailwind CSS v4 with tokens in `apps/web/src/app/globals.css`:

```css
:root {
  --color-paper: #f5f1e8;
  --color-ink: #12100e;
  --color-accent: #c13822;
  /* ... */
}
```

Safe changes:

- Colour tokens.
- Fonts in `apps/web/src/app/layout.tsx` (`next/font`).
- Logo, favicons, and `site.webmanifest` in `apps/web/public/`.
- Copy in public components.

Avoid changing:

- The admin theme token block unless you also test Light/Dark/System.
- Project category presets unless you are prepared to migrate existing rows. This project intentionally keeps the current category model; custom category names are still allowed per project.

## 6. Change identity in metadata

Root metadata is generated from the manifest in `apps/web/src/app/layout.tsx`. If the manifest is unavailable, it falls back to generic values:

- `ownerName` → "Portfolio Owner"
- `headline` → "Software Engineer"
- description → a generic sentence

No personal name is hardcoded in the app. If you find one, it is a bug.

## 7. Set your domain and secrets

- `RP_ID` / `RP_ORIGIN` for your web domain.
- `PUBLIC_MEDIA_BASE_URL` for your CDN.
- `WEB_BASE_URL` and `API_BASE_URL`.
- `NEXT_PUBLIC_MANIFEST_URL`.
- A new `SESSION_SECRET`, `BOOTSTRAP_SETUP_TOKEN`, and `REVALIDATE_SECRET`.

Never reuse the example values.

## 8. Remove what you do not need

Optional features can be left off:

| Feature | How to disable |
| --- | --- |
| Offsite export | `EXPORT_ENABLED=false` |
| Email alerts | Omit `RESEND_API_KEY` or `ALERT_EMAIL_TO` |
| Working contact email | Leave `emailPublic` blank |
| Booking link | Leave `bookingUrl` blank |
| Site notice | No notice post, or `noticeEnabled=false` |
| GitHub import | Use manual projects only |

## 9. Publish as a template

If you want others to reuse your fork:

- Keep the Apache-2.0 license and NOTICE.
- Keep a generic demo seed.
- Do not commit `.env`, `.neon`, media, or personal content.
- Mark the repository as a **Template** on GitHub.
- Keep the docs in sync with code changes.

## 10. Keep your own deployment private

Recommended split:

- **Public repo** — the canonical app, generic seed, docs.
- **Your deployment** — the same code at a pinned tag, with your own env and data.
- **Optional private ops repo** — deployment values, content exports, restore notes. No application code.

Do not maintain a full private fork of the app. It drifts, and the public version stops being the code you actually run.

## Pre-publish check

```bash
# Personal information sweep (adjust the patterns)
rg -n "your-name|your-handle|your-domain|@gmail|@outlook" \
  --glob '!node_modules' --glob '!.next' --glob '!package-lock.json'

npm run typecheck
npm run lint
npm test
npm run build
```

Also review:

- `apps/api/src/cli/seed-demo.ts`
- test fixtures for `owner/repo` strings
- `README.md` and `docs/`
- `package.json` metadata
- git history, if you plan to rewrite it once before publishing

See [Contributing](../../CONTRIBUTING.md) for the project conventions.
