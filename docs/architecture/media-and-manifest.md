# Media and manifest

The public site renders from one JSON document. Media is stored in object storage and referenced by URL. This page explains both pipelines.

## Two buckets

| Bucket | Contents | Access |
| --- | --- | --- |
| Public (`S3_PUBLIC_BUCKET`) | `public-media/public-projects.json`, portrait, résumé, Open Graph image, media for published projects | Public read, CDN |
| Private (`S3_PRIVATE_BUCKET`) | Original uploads (`private-media/<projectId>/<assetId>`), repository bundles (`private-backups/<projectId>/<snapshotId>/<bundle-name>`) | No public read |

`PUBLIC_MEDIA_BASE_URL` is the public base URL, for example a CDN domain. The S3 config removes a trailing slash. `StorageClient.getPublicUrl()` joins the base URL with the object key.

## Upload flow

1. The browser asks the API for a presigned PUT URL.
2. The browser uploads the file directly to storage. Large files stay off the API process.
3. The browser confirms the upload with the object key and metadata.
4. The API validates the key. It records a `media_assets` row and may normalise the image.
5. When a project is published, the API copies each asset to the public bucket.

Limits:

| Kind | Limit |
| --- | --- |
| Project media | 50 MB per file |
| Site image (portrait, OG) | 8 MB |
| Résumé | 10 MB |
| Allowed project media | JPEG, PNG, WebP, AVIF, SVG, MP4, PDF |
| Allowed site media | Image for portrait and OG, PDF for résumé |

## Image normalisation

Two layers reduce file size.

**Browser compression** (`apps/web/src/lib/image-compression.ts`)

- Skips PNG files at or below 2 MB.
- Skips other images at or below 400 KB when no resize is needed.
- Resizes the long edge to 2400 px.
- Encodes WebP at quality 0.9.
- Returns the original file if the browser cannot encode it.

**Server normalisation** (`apps/api/src/lib/image-normalize.ts`)

- Skips files at or below 400 KB.
- Resizes the long edge to 1600 px.
- Encodes WebP at quality 82.
- Never fails the upload. If normalisation fails, the original stays usable.
- Leaves SVG files untouched.
- Records the post-resize `outputWidth` and `outputHeight`.

Existing images can be normalised in place:

```bash
npm run media:normalize --workspace=apps/api            # dry run
npm run media:normalize --workspace=apps/api -- --apply  # write
npm run media:normalize --workspace=apps/api -- --apply --kind avatar
```

## Slot framing (`<MediaFrame />`)

`media_assets` stores optional `width`, `height`, `fit_mode` (`auto` | `cover` | `contain` | `natural`), and `frame_bg` (`auto` | `surface` | `white` | `dark` | `#hex`). When `fit_mode` is `auto`, `<MediaFrame />` adapts to the layout slot. It uses stored or browser-measured image dimensions:

- **`featured` (home):** Uses `natural` for SVGs, `architecture` diagrams, and extreme aspect ratios. Uses `cover` for standard covers.
- **`grid` (3-column cards):** Uses a uniform `aspect-[3/2]` frame. Switches SVGs, `architecture` diagrams, and extreme ratios (`ratio > 1.85` or `< 0.8`) to `contain` so nothing is cropped.
- **`hero` / `gallery` (case studies):** Defaults to `natural` uncropped rendering. An override in the admin console changes it.

## The public manifest

Location: `public-media/public-projects.json` in the public bucket.

The web app fetches it from `NEXT_PUBLIC_MANIFEST_URL` and caches the response under the `public-manifest` tag. The object is served with `Cache-Control: public, max-age=60, s-maxage=300`.

Shape (simplified):

```json
{
  "generatedAt": "2026-06-01T12:00:00.000Z",
  "site": {
    "ownerName": "Jordan Lee",
    "headline": "Software Engineer",
    "heroTitle": "Intelligence, built for the real world.",
    "tagline": "Example tagline",
    "bioMd": "Example biography",
    "showBio": true,
    "location": "Remote",
    "avatarUrl": "https://cdn.example.com/public-media/site/avatar/example",
    "resumeUrl": "https://cdn.example.com/public-media/site/resume/example",
    "contactLinks": [{ "label": "GitHub", "url": "https://github.com/example" }],
    "skills": ["TypeScript"],
    "themeAccent": "#C13822"
  },
  "projects": [
    {
      "slug": "forecasting-pipeline",
      "title": "Forecasting pipeline",
      "summary": "Example summary",
      "sections": [],
      "metrics": [],
      "media": [],
      "repoFacts": { "languages": {}, "stars": 0 }
    }
  ],
  "posts": [
    {
      "slug": "designing-for-out-of-sample",
      "kind": "note",
      "noticeEnabled": false,
      "publishedAt": "2026-05-12T09:00:00.000Z"
    }
  ],
  "recentActivity": []
}
```

Only projects with `visibility = public` and `publish_state = published` are included. When present, each project entry is the stored `published_snapshot`. Edits to a draft do not change the live page until the next publish.

## Revalidation

After writing the manifest, the API calls:

```http
POST {WEB_BASE_URL}/api/revalidate
x-revalidate-secret: <REVALIDATE_SECRET>
content-type: application/json

{ "slugs": ["forecasting-pipeline"], "paths": ["/"], "tags": [] }
```

The web route compares the secret in constant time. It calls `revalidateTag('public-manifest')`, revalidates `/` and `/sitemap.xml`, and revalidates the listed paths and tags. If revalidation fails, the manifest is still current. The site catches up after its cache window.

## Public media keys

```
public-media/
  public-projects.json
  site/<kind>/<uuid>
  <projectId>/<assetId>
```

Private originals:

```
private-media/<projectId>/<assetId>
```

The API selects the public or private bucket from the `public-media/` prefix.

## Image delivery

- Public images are served from the CDN domain, not through the API.
- Next.js optimises the portrait on the home page. Project media is served as stored, so large legacy images can be slow on first request. Normalise them with the CLI.
- SVG project charts are served without optimisation so text stays crisp.

## Adding a new media role

1. Add the role to the shared schema or constants.
2. Accept it in the upload validation.
3. Include it in the manifest builder if it is public.
4. Render it in the relevant component.
5. Update this page and the data model if a new column is needed.
