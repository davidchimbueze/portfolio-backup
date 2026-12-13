# Backblaze B2 setup for monthly exports

This page explains how to connect the API container to a private Backblaze B2 bucket. Do this once. After that, the API uploads the encrypted export every month.

The container uses the S3-compatible API with an application key. It does not store your Backblaze account password. The key does not expire.

You need:

- A Backblaze account. The free tier includes 10 GB.
- Access to the environment variables on the API host, for example Render, Fly.io, Koyeb, or a VPS.

---

## Step 1: Create the age key pair

Do this first. The export needs the public recipient.

```bash
npm run restore:keygen --workspace=apps/api
```

The command prints two values:

```
recipient: age1...
identity:  AGE-SECRET-KEY-1...
```

- Save the **identity** offline in a password manager or on paper. Never put it on the server and never commit it.
- Copy the **recipient** (`age1...`). Set it as `AGE_RECIPIENT`.

If you lose the identity, you cannot open old encrypted exports. The snapshots in the database and object storage are not affected.

---

## Step 2: Create the bucket

In the Backblaze web console:

1. Open **B2 Cloud Storage > Buckets**.
2. Select **Create a Bucket**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Bucket Unique Name | `portfolio-offsite-<something>`. The name must be unique in your account and DNS-compatible. |
   | Files in Bucket are | **Private** |
   | Default Encryption | **Enabled** (SSE-B2). This adds protection at rest. age encryption is still applied. |
   | Object Lock | Optional. See the note below. |

4. Create the bucket.

**Object Lock note:** Object Lock prevents deletion for a retention period. The export prunes folders older than `EXPORT_KEEP_MONTHS` (default 6 months). If you enable Object Lock, set a retention period shorter than that window, for example 30 days. Otherwise pruning fails. If you are unsure, leave Object Lock off. The bucket is private and the files are already encrypted.

Open the bucket details and note two values:

- **Endpoint**, for example `s3.us-west-004.backblazeb2.com`
- **Region**, for example `us-west-004`

The endpoint must match the bucket region. Do not guess it.

---

## Step 3: Create an application key

1. In the console, open **Application Keys**.
2. Select **Add a New Application Key**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Name of Key | `portfolio-offsite-writer` |
   | Allow access to Bucket(s) | Only the bucket from Step 2 |
   | Type of Access | **Read and Write** |
   | Allow List All Bucket Names | No |

4. Create the key.

Backblaze shows the values once:

- `keyID` goes into `B2_KEY_ID`.
- `applicationKey` goes into `B2_APP_KEY`.

If you close the dialog without copying them, delete the key and create a new one. A read-only key cannot upload or prune.

---

## Step 4: Set the environment variables

### Required

| Variable | Example |
| --- | --- |
| `AGE_RECIPIENT` | `age1...` from Step 1 |
| `B2_ENDPOINT` | `https://s3.us-west-004.backblazeb2.com` |
| `B2_REGION` | `us-west-004` |
| `B2_BUCKET` | `portfolio-offsite-abc123` |
| `B2_KEY_ID` | The key ID from Step 3 |
| `B2_APP_KEY` | The application key from Step 3 |
| `EXPORT_ENABLED` | `true` |

### Optional

| Variable | Default | Meaning |
| --- | --- | --- |
| `EXPORT_CRON` | `0 3 1 * *` | 03:00 on the 1st. The folder is labelled with the previous month. |
| `EXPORT_KEEP_MONTHS` | `6` | Monthly folders kept in the bucket. |
| `EXPORT_LATEST` | `1` | Newest snapshots per repository. |
| `EXPORT_TIMEZONE` | Server time (UTC in the container) | For example `Europe/Berlin`. |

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

Keep `EXPORT_ENABLED=false` locally so your laptop does not run the monthly job. The manual command below still works.

---

## Step 5: Test one export

From the repository root:

```bash
npm run restore:export --workspace=apps/api
```

Expected output:

```
Exported 4 snapshot(s) into <output-dir>
  01.bundle.age  owner/repo  12345678 bytes
Uploaded 6 file(s) to b2:portfolio-offsite-abc123/2026-12
Pruned old monthly folders: <folder names>
```

Open the bucket in the Backblaze console. You should see a `2026-12/` folder with `01.bundle.age`, `catalog.json.age`, `SHA256SUMS`, and `RESTORE.txt`.

The test is complete. It does not need an external sync tool or a browser login.

---

## Step 6: Enable the schedule

Set `EXPORT_ENABLED=true` and redeploy the API. The log at startup shows:

```
[export] scheduled "0 3 1 * *" -> b2:portfolio-offsite-abc123
```

The first run happens on the 1st at 03:00 server time. The folder is labelled with the previous month. A run on 1 January writes `2025-12/`.

---

## Troubleshooting

| Message | Cause | Fix |
| --- | --- | --- |
| `InvalidAccessKeyId` | Wrong key ID | Copy `keyID` again from a new application key |
| `SignatureDoesNotMatch` | Wrong application key, or a key limited to another bucket | Create a new key for this bucket |
| `NoSuchBucket` | Bucket name or endpoint region is wrong | Copy both from the bucket details page |
| `AccessDenied` during upload | Read-only key | Create a **Read and Write** key |
| `AccessDenied` during prune | Object Lock is still active | Shorten the lock retention, or turn Object Lock off |
| `Backblaze B2 is not configured (missing <names>)` | One or more variables are empty | The message names the missing variables |
| `nothing to upload` | No completed snapshots, or all failed verification | Check `/admin/snapshots` |
| Schedule does not run | `EXPORT_ENABLED` is not exactly `true` | The API log prints an `[export]` line at startup |

---

## Retention and cost

- The app uploads `01.bundle.age` and the catalog for the newest snapshot per repository. Then it deletes month folders outside the retention window. It keeps the newest six folders by default.
- Only the newest snapshot per repository is offsite. The full five-snapshot history stays in PostgreSQL and the primary object store.
- B2 storage costs about $6 per TB per month. The free tier includes 10 GB. A few encrypted bundles per month are far below that.
- Downloads for restores have a free daily allowance. Normal use is free.

---

## Security notes

- The bucket is private. The API encrypts files with age before upload, so B2 cannot read repository content.
- The application key is a secret. To rotate it, create a new key, update `B2_KEY_ID` and `B2_APP_KEY`, then delete the old key.
- Keep the age identity offline. It is the only way to decrypt the exports.
- A second bucket in the same provider or account is not offsite. B2 must be a separate account from the database provider and the primary object store.
