# Media and manifest

The public site is a static-ish render of one JSON document. Media is stored in object storage and referenced by URL. This page explains both pipelines.

## Two buckets

| Bucket | Contents | Access |
| --- | --- | --- |
| Public (`S3_PUBLIC_BUCKET`) | `public-media/public-projects.json`, portraits, résumés, Open Graph image, media used by published projects | Public read, CDN |
| Private (`S3_PRIVATE_BUCKET`) | Original uploads (`private-media/...`), repository bundles (`private-backups/...`) | No public read |

`PUBLIC_MEDIA_BASE_URL` is the public base URL (for example a CDN domain) and must not include a trailing slash. `StorageClient.getPublicUrl()` joins it with the object key.

## Upload flow

1. The browser asks the API for a presigned PUT URL.
2. The browser uploads directly to storage. This keeps large files off the API process.
3. The browser confirms the upload with the object key and metadata.
4. The API validates the key, records a `media_assets` row, and optionally normalises the image.
5. When a project is published, the used media is copied or referenced in the public bucket.

Limits:

| Kind | Limit |
| --- | --- |
| Project media | 50 MB per file |
| Site image (portrait, OG) | 8 MB |
| Résumé | 10 MB |
| Allowed image types | JPEG, PNG, WebP, AVIF, GIF, SVG |

## Image normalisation

Two layers keep the site fast:

**Browser compression** (`apps/web/src/lib/image-compression.ts`)

- Skips files at or below 400 KB.
- Resizes the long edge to 2400 px.
- Encodes WebP at quality 0.9.
- Falls back gracefully if the browser cannot encode.

**Server normalisation** (`apps/api/src/lib/image-normalize.ts`)

- Skips files at or below 400 KB.
- Resizes the long edge to 1600 px.
- Encodes WebP at quality 82.
- Never fails the upload; if normalisation fails, the original stays usable.
- Leaves SVG and other vector formats untouched.
- Records post-resize `outputWidth` and `outputHeight` alongside browser-measured dimensions.

Existing images can be normalised in place:

```bash
npm run media:normalize --workspace=apps/api            # dry run
npm run media:normalize --workspace=apps/api -- --apply  # write
npm run media:normalize --workspace=apps/api -- --apply --kind avatar
```

## Slot framing (`<MediaFrame />`)

`media_assets` stores optional `width`, `height`, `fit_mode` (`auto` | `cover` | `contain` | `natural`), and `frame_bg` (`auto` | `surface` | `white` | `dark` | `#hex`). When `fit_mode` is `auto`, `<MediaFrame />` adapts to the layout slot using stored or browser-measured image dimensions:

- **`featured` (home):** Hugs SVGs, `architecture` diagrams, and extreme-aspect assets (`natural`) so no dead letterbox space appears; fills standard covers with `cover`.
- **`grid` (3-column cards):** Enforces a uniform `aspect-[3/2]` frame; switches SVGs, `architecture` diagrams, and wide banners (`ratio > 1.85` or `< 0.8`) to `contain` so nothing is cropped.
- **`hero` / `gallery` (case studies):** Defaults to `natural` uncropped rendering unless overridden in Admin.

## The public manifest

Location: `public-media/public-projects.json` in the public bucket.

The web app fetches it from `NEXT_PUBLIC_MANIFEST_URL` and caches it under the `public-manifest` tag. The object itself is served with `Cache-Control: public, max-age=60, s-maxage=300`.

Shape (simplified):

```json
{
  "version": 1,
  "generatedAt": "2026-06-01T12:00:00.000Z",
  "site": {
    "ownerName": "Jordan Lee",
    "headline": "Software Engineer",
    "tagline": "...",
    "bioMd": "...",
    "location": "Remote",
    "avatarUrl": "https://cdn.example.com/public-media/...",
    "resumeUrl": "https://cdn.example.com/public-media/...",
    "contactLinks": [{ "label": "GitHub", "url": "https://github.com/example" }],
    "skills": ["TypeScript"],
    "themeAccent": "#C13822"
  },
  "projects": [
    {
      "slug": "forecasting-pipeline",
      "title": "Forecasting pipeline",
      "summary": "...",
      "sections": [],
      "metrics": [],
      "media": [],
      "repo": { "languageMix": {}, "stars": 0 }
    }
  ],
  "posts": [
    {
      "slug": "designing-for-out-of-sample",
      "kind": "note",
      "noticeEnabled": false,
      "publishedAt": "2026-05-12T09:00:00.000Z"
    }
  ]
}
```

Only projects with `visibility = public` and `publish_state = published` are included. Each project entry is the stored `published_snapshot` when present, so editing a draft does not change the live page until you publish again.

## Revalidation

After writing the manifest, the API calls:

```http
POST {WEB_BASE_URL}/api/revalidate
x-revalidate-secret: <REVALIDATE_SECRET>
content-type: application/json

{ "slugs": ["forecasting-pipeline"], "paths": ["/"], "tags": [] }
```

The web route compares the secret in constant time and calls `revalidateTag('public-manifest')` plus the listed paths. If revalidation fails, the manifest is still current; the site catches up after its cache window.

## Public media keys

```
public-media/
  public-projects.json
  site/<kind>/<name>
  <projectId>/<assetId>
```

Private originals:

```
private-media/<projectId>/<assetId>
```

The API resolves a key to the public or private bucket by its `public-media/` prefix.

## Image delivery

- Public images are served from the CDN domain, not through the API.
- Next.js may optimise images depending on the component and configuration. Large legacy images can still be slow on first request; normalise them with the CLI.
- SVG project charts are intentionally served unoptimised so text stays crisp.

## Adding a new media role

1. Add the role to the shared schema or constants.
2. Accept it in the upload validation.
3. Include it in the manifest builder if it is public.
4. Render it in the relevant component.
5. Update this page and the data model if a new column is needed.
