# Object storage

The app needs two S3-compatible buckets:

| Bucket | Public? | Contents |
| --- | --- | --- |
| `portfolio-public` | Yes, read-only | Manifest, portrait, résumé, OG image, published media |
| `portfolio-private` | No | Original uploads, repository bundles |

Any S3-compatible provider works. Cloudflare R2 is the usual choice because it has no egress fees; Backblaze B2 and Neon Object Storage also work.

## 1. Create the buckets

### Cloudflare R2

1. R2 → **Create bucket** → `portfolio-public`.
2. Repeat for `portfolio-private`.
3. For the public bucket, enable a **Public Development URL** or connect a custom domain. Note the base URL; this is `PUBLIC_MEDIA_BASE_URL`.
4. Create an API token with **Object Read & Write** for both buckets.

```dotenv
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_PUBLIC_BUCKET=portfolio-public
S3_PRIVATE_BUCKET=portfolio-private
PUBLIC_MEDIA_BASE_URL=https://pub-<id>.r2.dev
```

### Backblaze B2

1. Create two private buckets. Make only the public one public (or front it with a CDN).
2. Create an application key limited to those buckets.
3. Use the S3 endpoint shown in bucket details.

```dotenv
S3_ENDPOINT=https://s3.us-west-004.backblazeb2.com
S3_REGION=us-west-004
```

The monthly export uses a **separate** B2 bucket and key. See [Backblaze B2 setup](../backblaze-b2-setup.md).

### Neon Object Storage

If you deploy with `neon deploy` and run `neon env pull`, the `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` variables are injected automatically. You still set the bucket names and public base URL.

## 2. Public access

Only the public bucket may allow anonymous `GET`. The private bucket must deny it:

- No public bucket policy.
- No public development URL.
- No CDN in front of it.

The API resolves keys by prefix:

```ts
objectKey.startsWith('public-media/') ? publicBucket : privateBucket
```

Never upload a private bundle key into the public bucket. The worker hardcodes `private-backups/...`; the storage client routes it to the private bucket.

## 3. CORS

The browser uploads directly with presigned URLs, so the buckets need CORS for the web origin.

```json
[
  {
    "AllowedOrigins": ["https://portfolio.example.com", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

For R2, set this in the bucket's CORS policy. For S3, use a CORS configuration. Include every origin you use, including preview deployments if you upload from them.

## 4. Verify

```bash
# After starting the API
curl -I https://<public-base>/public-media/public-projects.json
# 200 after the first publish, 404 before

curl -I https://<public-base>/private-backups/...
# must be 403/404, never 200
```

Then upload an image in the console and confirm it appears on the public site.

## 5. Storage layout

```
public-bucket/
  public-media/
    public-projects.json
    <site media>
    <projectId>/<assetId>

private-bucket/
  private-media/<projectId>/<assetId>
  private-backups/<projectId>/<snapshotId>/<name>.bundle
```

## 6. Lifecycle and cost

- Enable object lifecycle rules only if you understand retention. The app already prunes snapshots.
- Repository bundles are the largest objects. Five per repository is usually small.
- Public media is served from the CDN; keep origin requests low.
- There is no need for versioning on the public bucket; it is regenerable.

## 7. Moving providers

1. Create the new buckets with the same names or update the env.
2. Copy objects with `rclone` or the provider's migration tool.
3. Update `S3_*` and `PUBLIC_MEDIA_BASE_URL`.
4. Restart the API.
5. Run a manual sync and a restore drill.
6. Keep the old buckets read-only for one retention window.

See [Disaster recovery](../operations/disaster-recovery.md) for the full migration checklist.
