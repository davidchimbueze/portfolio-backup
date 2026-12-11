# Backblaze B2 Setup for Monthly Exports

This page explains, step by step, how to connect the API container to a private
Backblaze B2 bucket. You do this **once**. After that, the API uploads the
encrypted export every month by itself.

The container talks to B2 through the S3-compatible API with an application key.
It never stores your Backblaze account password, and the key does not expire.

You need:

- A Backblaze account (the free tier includes 10 GB).
- Access to the API host's environment variables (Render, Fly.io, Koyeb or a VPS).

---

## Step 1 — Create the age key pair

Do this first: the export needs the public recipient.

```bash
npm run restore:keygen --workspace=apps/api
```

The command prints two values:

```
recipient: age1...
identity:  AGE-SECRET-KEY-1...
```

- Save the **identity** offline (password manager or paper). Never put it on the
  server and never commit it.
- Copy the **recipient** (`age1...`). It goes into `AGE_RECIPIENT`.

If you lose the identity, old encrypted exports cannot be opened. The normal
snapshots in your database and object storage are not affected.

---

## Step 2 — Create the bucket

In the Backblaze web console:

1. Open **B2 Cloud Storage → Buckets**.
2. Select **Create a Bucket**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Bucket Unique Name | `portfolio-offsite-<something>` (must be unique in your account and DNS-compatible) |
   | Files in Bucket are | **Private** |
   | Default Encryption | **Enabled** (SSE-B2). This is extra protection at rest; age encryption is still applied. |
   | Object Lock | Optional. See the note below. |

4. Create the bucket.

**Object Lock note:** Object Lock prevents deletion for a retention period.
The export prunes folders older than `EXPORT_KEEP_MONTHS` (default 6 months). If
you enable Object Lock, set a retention period **shorter** than that window
(for example 30 days), or pruning will fail. If you are unsure, leave Object
Lock off; the bucket is private and the files are already encrypted.

Open the bucket details and note two values:

- **Endpoint**, for example `s3.us-west-004.backblazeb2.com`
- **Region**, for example `us-west-004`

The endpoint must match the bucket's region. Do not guess it.

---

## Step 3 — Create an application key

1. In the console, open **Application Keys**.
2. Select **Add a New Application Key**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Name of Key | `portfolio-offsite-writer` |
   | Allow access to Bucket(s) | only the bucket from Step 2 |
   | Type of Access | **Read and Write** |
   | Allow List All Bucket Names | No |

4. Create the key.

Backblaze shows the values **once**:

- `keyID` — goes into `B2_KEY_ID`
- `applicationKey` — goes into `B2_APP_KEY`

If you close the dialog without copying them, delete the key and create a new
one. A read-only key cannot upload or prune.

---

## Step 4 — Set the environment variables

### Required

| Variable | Example |
| --- | --- |
| `AGE_RECIPIENT` | `age1...` from Step 1 |
| `B2_ENDPOINT` | `https://s3.us-west-004.backblazeb2.com` |
| `B2_REGION` | `us-west-004` |
| `B2_BUCKET` | `portfolio-offsite-abc123` |
| `B2_KEY_ID` | the key ID from Step 3 |
| `B2_APP_KEY` | the application key from Step 3 |
| `EXPORT_ENABLED` | `true` |

### Optional

| Variable | Default | Meaning |
| --- | --- | --- |
| `EXPORT_CRON` | `0 3 1 * *` | 03:00 on the 1st. The folder is labelled with the previous month. |
| `EXPORT_KEEP_MONTHS` | `6` | Monthly folders kept in the bucket. |
| `EXPORT_LATEST` | `1` | Newest snapshots per repository. |
| `EXPORT_TIMEZONE` | server time (UTC) | For example `Europe/Berlin`. |

### Render

1. Open the API service in the Render dashboard.
2. Go to **Environment**.
3. Add each variable.
4. Save. Render redeploys automatically.

### Fly.io

```powershell
fly secrets set `
  AGE_RECIPIENT="age1..." `
  B2_ENDPOINT="https://s3.us-west-004.backblazeb2.com" `
  B2_REGION="us-west-004" `
  B2_BUCKET="portfolio-offsite-abc123" `
  B2_KEY_ID="..." `
  B2_APP_KEY="..." `
  EXPORT_ENABLED="true" `
  EXPORT_CRON="0 3 1 * *" `
  EXPORT_KEEP_MONTHS="6" `
  EXPORT_LATEST="1"
```

### Local test (root `.env`)

The root `.env` is gitignored. Add:

```
AGE_RECIPIENT=age1...
B2_ENDPOINT=https://s3.us-west-004.backblazeb2.com
B2_REGION=us-west-004
B2_BUCKET=portfolio-offsite-abc123
B2_KEY_ID=...
B2_APP_KEY=...
EXPORT_ENABLED=false
```

Keep `EXPORT_ENABLED=false` locally so your laptop does not also run the monthly
job. The manual command below still works.

---

## Step 5 — Test one export

From the repository root:

```bash
npm run restore:export --workspace=apps/api
```

Expected output:

```
Exported 4 snapshot(s) into ...
  01.bundle.age  owner/repo  12345678 bytes
  ...
Uploaded 6 file(s) to b2:portfolio-offsite-abc123/2026-12
Pruned old monthly folders: ...
```

Open the bucket in the Backblaze console. You should see a `2026-12/` folder with
`01.bundle.age`, `catalog.json.age`, `SHA256SUMS` and `RESTORE.txt`.

That is the whole test. No external sync tool and no browser login are involved.

---

## Step 6 — Enable the schedule

Set `EXPORT_ENABLED=true` and redeploy the API. The log at startup shows:

```
[export] scheduled "0 3 1 * *" -> b2:portfolio-offsite-abc123
```

The first run happens on the 1st at 03:00 server time. The folder is labelled
with the previous month, so a run on 1 January writes `2025-12/`.

---

## Troubleshooting

| Message | Cause | Fix |
| --- | --- | --- |
| `InvalidAccessKeyId` | Wrong key ID | Copy `keyID` again from a new application key |
| `SignatureDoesNotMatch` | Wrong application key, or key limited to another bucket | Create a new key for this bucket |
| `NoSuchBucket` | Bucket name or endpoint region is wrong | Copy both from the bucket details page |
| `AccessDenied` during upload | Read-only key | Create a **Read and Write** key |
| `AccessDenied` during prune | Object Lock still active | Shorten the lock retention, or turn Object Lock off |
| `Backblaze B2 is not configured (missing ...)` | One or more variables are empty | The message names the missing variables |
| `nothing to upload` | No completed snapshots, or all failed verification | Check `/admin/snapshots` |
| Schedule does not run | `EXPORT_ENABLED` is not exactly `true` | The API log prints an `[export]` line at startup |

---

## Retention and cost

- The app uploads `01.bundle.age` and the catalog for the newest snapshot per
  repository, then deletes month folders older than the newest six.
- Only the newest snapshot per repository is offsite. The full 5-snapshot history
  stays in Neon.
- B2 storage is about $6 per TB per month; the free tier includes 10 GB. A
  handful of encrypted bundles per month is far below that.
- Downloads (restores) have a free daily allowance; normal use is free.

---

## Security notes

- The bucket is private. Files are encrypted with age before upload, so B2
  cannot read repository content.
- The application key is a secret. Rotate it by creating a new key, updating
  `B2_KEY_ID` and `B2_APP_KEY`, then deleting the old key.
- Keep the age identity offline. It is the only way to decrypt the exports.
- A second bucket in the **same** provider or account is not offsite. B2 must be
  a separate account from Neon and from the primary object store.
