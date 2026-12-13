# Web on Vercel

The web app is a Next.js App Router application. It renders public pages from the manifest and proxies admin calls to the API.

## 1. Import the repository

In Vercel, open **Add New > Project > Import** and select your repository.

The install must run at the repository root because this is an npm workspace.

### Option A: root directory (recommended)

| Setting | Value |
| --- | --- |
| Root Directory | repository root |
| Framework Preset | Next.js |
| Install Command | `npm install` |
| Build Command | `npm run build --workspace=apps/web` |
| Output Directory | `apps/web/.next` |

### Option B: `apps/web` root

Set **Root Directory** to `apps/web` and enable **Include source files outside the Root Directory**. Vercel still needs the workspace lockfile. If the build cannot resolve `@portfolio/shared`, use Option A.

## 2. Environment variables

| Variable | Example | Notes |
| --- | --- | --- |
| `API_BASE_URL` | `https://api.example.com` | Server-side only |
| `NEXT_PUBLIC_MANIFEST_URL` | `https://cdn.example.com/public-media/public-projects.json` | Public |
| `REVALIDATE_SECRET` | same as API | Must match exactly |
| `RP_ORIGIN` | `https://portfolio.example.com` | Public origin for the sitemap and RSS links. Must match the API value. |
| `PUBLIC_MEDIA_BASE_URL` | `https://cdn.example.com` | Optional; used for image domains |

Do not add storage credentials, the GitHub key, or the session secret to Vercel. The web app does not need them.

`next.config.ts` reads `PUBLIC_MEDIA_BASE_URL` or the manifest origin to allow remote images.

## 3. Deploy

1. Deploy.
2. Open the deployment URL.
3. Check that the home page renders. Before the first publish the manifest may be missing. The app falls back to an empty manifest.
4. Open `/admin` and confirm that the proxy reaches the API.

If `/admin` returns a 502, the message includes the configured `API_BASE_URL`. Fix the variable and redeploy.

## 4. Revalidation

The API calls:

```http
POST https://<web-host>/api/revalidate
x-revalidate-secret: <REVALIDATE_SECRET>
```

Vercel must allow this request publicly. The secret is the authentication. Keep `REVALIDATE_SECRET` identical on both apps. If you rotate it, update both at once.

## 5. WebAuthn origin

Set on the **API**:

```dotenv
RP_ID=portfolio.example.com
RP_ORIGIN=https://portfolio.example.com
```

`RP_ID` is the hostname only. It has no scheme and no path. `RP_ORIGIN` is the full origin of the web app. For local development, use `localhost` and `http://localhost:3000`.

If you use a custom domain, add it in Vercel and update both variables. Changing `RP_ORIGIN` invalidates existing passkey sessions until you log in again.

## 6. Cookies

The browser talks only to the web origin. `/api/proxy/*` forwards the `cookie` header to the API and copies `Set-Cookie` back. This keeps the session first-party and avoids CORS.

- Do not point the browser directly at the API.
- Do not add an `Authorization` token to client code.
- If you put the API on the same domain under `/api`, keep the proxy path intact.

## 7. Preview deployments

Preview URLs have a different hostname. Options:

- Use them for read-only rendering. Passkeys configured for the production domain do not work there.
- You cannot add the preview hostname to `RP_ID` because WebAuthn uses one RP ID. Use a stable staging domain instead.
- Add preview origins to bucket CORS only if you upload from previews.

## 8. Caching

- The manifest is cached under the `public-manifest` tag. The API revalidates it.
- Public pages use revalidation windows where configured.
- Publishing refreshes the site. Editing a draft does not.

## 9. Custom domain and SEO

1. Add the domain in Vercel.
2. Set `RP_ORIGIN` on the API and the web app. The web app uses it to build absolute sitemap and RSS URLs. The API uses it for WebAuthn.
3. Verify `/sitemap.xml` and `/writing/rss.xml`.
4. Submit the sitemap to search engines.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Build cannot find `@portfolio/shared` | Use the root-directory build settings |
| 502 from `/api/proxy` | Check `API_BASE_URL` and API health |
| Images 404 | Check `PUBLIC_MEDIA_BASE_URL` and the bucket public access |
| Passkey prompt fails | `RP_ID` and `RP_ORIGIN` do not match the deployment hostname |
| Publish does not refresh the site | `REVALIDATE_SECRET` mismatch, or the web app is unreachable from the API |
