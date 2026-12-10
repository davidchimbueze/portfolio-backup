# Google Drive Setup for Monthly Exports

This page explains, step by step, how to connect the API container to your own
Google Drive. You do this **once**. After that, the container uploads the
encrypted export every month by itself.

The connection uses `rclone`. The container does not store your Google password.
It stores an OAuth token that you can revoke at any time.

You need:

- A Windows, macOS or Linux computer with a web browser (your own machine).
- The Google account that owns the Drive space.
- `rclone` installed on that machine.
- The API host's environment-variable settings (Render, Fly.io, Koyeb, or a
  VPS). The examples below use Render and Fly.io.

---

## Step 1 — Create the age key pair (server side first)

Do this before Drive, because the export needs the public recipient.

```bash
npm run restore:keygen --workspace=apps/api
```

The command prints two values:

```
recipient: age1...
identity:  AGE-SECRET-KEY-1...
```

- Save the **identity** in a password manager or on paper. Never put it on the
  server and never commit it.
- Copy the **recipient** (`age1...`). You will put it in `AGE_RECIPIENT`.

If you lose the identity, old encrypted exports cannot be opened. The unencrypted
snapshots in Neon and object storage are not affected.

---

## Step 2 — Install rclone on your own machine

### Windows

In PowerShell:

```powershell
winget install --id Rclone.Rclone -e
```

If `winget` is unavailable, download the Windows zip from
<https://rclone.org/downloads/>, unpack it, and add the folder to `PATH`.

Open a **new** terminal after installation, then check:

```powershell
rclone version
```

You should see a version number (1.60 or newer is fine).

### macOS

```bash
brew install rclone
```

### Linux

```bash
sudo apt install rclone
```

---

## Step 3 — Authorize rclone with Google Drive

Run the interactive configuration:

```powershell
rclone config
```

Answer the questions exactly as follows. Press Enter to accept the value in
brackets.

| Question | Answer |
| --- | --- |
| `No remotes found, make a new one?` | `n` |
| `name>` | `gdrive` |
| `Storage>` | `drive` |
| `client_id>` | Enter (leave empty) |
| `client_secret>` | Enter (leave empty) |
| `scope>` | `3` (this is `drive.file`) |
| `root_folder_id>` | Enter |
| `service_account_file>` | Enter |
| `Edit advanced config?` | `n` |
| `Use web browser to automatically authenticate rclone with remote?` | `y` |
| `Configure this as a Shared Drive (Team Drive)?` | `n` |
| `Keep this "gdrive" remote?` | `y` |
| `q) Quit config` | `q` |

A browser window opens. Sign in with the Google account that owns the Drive
space and allow access. Return to the terminal; you should see
`Successfully configured`.

**Why scope 3 (`drive.file`)?** rclone can then see only the files and folders
that it creates itself. It cannot read the rest of your Drive. This is the
smallest permission that still allows uploads.

Do **not** create the backup folder by hand in the Drive web page. With
`drive.file`, rclone cannot see folders it did not create. Step 4 creates the
folder with rclone instead.

---

## Step 4 — Create the backup folder and test an upload

```powershell
rclone mkdir gdrive:PortfolioBackups
rclone lsd gdrive:
```

`PortfolioBackups` must appear in the list. Then test a real file transfer:

```powershell
"hello" | Out-File -Encoding utf8 test.txt
rclone copy test.txt gdrive:PortfolioBackups
rclone ls gdrive:PortfolioBackups
rclone delete gdrive:PortfolioBackups/test.txt
Remove-Item test.txt
```

Open Google Drive in the browser. You should see `PortfolioBackups`, and the
test file should appear and disappear.

If this test fails, stop here and fix it before you touch the server. See
[Troubleshooting](#troubleshooting).

---

## Step 5 — Extract the token

Print the remote configuration:

```powershell
rclone config show gdrive
```

You get something like:

```
[gdrive]
type = drive
scope = drive.file
token = {"access_token":"ya29...","token_type":"Bearer","refresh_token":"1//0...","expiry":"2026-12-10T15:04:05.000000000Z"}
team_drive =
```

The `token` value is one long JSON line. The `refresh_token` inside it is the
part that lets the server renew access without you. Treat the whole value like a
password.

To print the three server variables directly, run:

```powershell
$conf = rclone config show gdrive
$token = ($conf | Select-String '^token = ').Line.Substring(8)
"RCLONE_CONFIG_GDRIVE_TYPE=drive"
"RCLONE_CONFIG_GDRIVE_SCOPE=drive.file"
"RCLONE_CONFIG_GDRIVE_TOKEN=$token"
```

Copy the three lines. The token line is long; keep it on one line.

---

## Step 6 — Put the values on the API host

Set these variables in the API service environment. The remote name in the
variable is uppercase: remote `gdrive` becomes `RCLONE_CONFIG_GDRIVE_*`.

### Required

| Variable | Value |
| --- | --- |
| `AGE_RECIPIENT` | `age1...` from Step 1 |
| `RCLONE_CONFIG_GDRIVE_TYPE` | `drive` |
| `RCLONE_CONFIG_GDRIVE_SCOPE` | `drive.file` |
| `RCLONE_CONFIG_GDRIVE_TOKEN` | the JSON token from Step 5 |
| `RCLONE_REMOTE` | `gdrive:PortfolioBackups` |
| `EXPORT_ENABLED` | `true` |

### Optional

| Variable | Default | Meaning |
| --- | --- | --- |
| `EXPORT_CRON` | `0 3 1 * *` | 03:00 on the 1st. The folder is labelled with the previous month. |
| `EXPORT_KEEP_MONTHS` | `6` | Number of monthly folders kept on Drive. |
| `EXPORT_LATEST` | `1` | Newest snapshots per repository. |
| `EXPORT_TIMEZONE` | server time (UTC) | For example `Europe/Berlin`. |

### Render

1. Open the API service in the Render dashboard.
2. Go to **Environment**.
3. Add each variable. Paste the token **without** outer quotes.
4. Save. Render redeploys the service automatically.

### Fly.io

```powershell
fly secrets set `
  AGE_RECIPIENT="age1..." `
  RCLONE_CONFIG_GDRIVE_TYPE="drive" `
  RCLONE_CONFIG_GDRIVE_SCOPE="drive.file" `
  RCLONE_CONFIG_GDRIVE_TOKEN="$(Get-Content token.json -Raw)" `
  RCLONE_REMOTE="gdrive:PortfolioBackups" `
  EXPORT_ENABLED="true" `
  EXPORT_CRON="0 3 1 * *" `
  EXPORT_KEEP_MONTHS="6" `
  EXPORT_LATEST="1"
```

Save the token JSON to `token.json` first, then delete that file after the
command.

### Local test (root `.env`)

The root `.env` is gitignored. Add:

```
AGE_RECIPIENT=age1...
RCLONE_CONFIG_GDRIVE_TYPE=drive
RCLONE_CONFIG_GDRIVE_SCOPE=drive.file
RCLONE_CONFIG_GDRIVE_TOKEN='{"access_token":"...","token_type":"Bearer","refresh_token":"...","expiry":"..."}'
RCLONE_REMOTE=gdrive:PortfolioBackups
EXPORT_ENABLED=false
```

Use **single quotes** around the JSON in a `.env` file. The loader removes them.
Keep `EXPORT_ENABLED=false` locally so your laptop does not also run the monthly
job.

---

## Step 7 — Verify from the server

The Docker image now installs rclone. Rebuild or redeploy the API first.

### Render

Open the service **Shell** and run:

```bash
rclone lsd gdrive:
```

### Fly.io

```powershell
fly ssh console -C "rclone lsd gdrive:"
```

You should see `PortfolioBackups`. If you see an error, the token, the remote
name or the variable names are wrong. See below.

Then run one real export by hand:

```bash
npm run restore:export --workspace=apps/api -- --rclone-remote gdrive:PortfolioBackups
```

Check Drive for a `YYYY-MM` folder with `01.bundle.age`, `catalog.json.age`,
`SHA256SUMS` and `RESTORE.txt`.

Finally, enable the schedule (`EXPORT_ENABLED=true`) and redeploy. No further
action is needed each month.

---

## Troubleshooting

| Message | Cause | Fix |
| --- | --- | --- |
| `didn't find section in config file` | Remote name mismatch | The remote is `gdrive`, so variables must start with `RCLONE_CONFIG_GDRIVE_`. |
| `invalid_grant` / `token expired` | Token was revoked, or an OAuth app in "Testing" mode expired it | Run `rclone config reconnect gdrive:` and copy the new token. |
| `403 ... insufficientPermissions` | The token was created with read-only scope | Recreate the remote with scope `3` (`drive.file`). |
| `directory not found` | Folder was made by hand; `drive.file` cannot see it | `rclone mkdir gdrive:PortfolioBackups` and use that folder. |
| `rclone: command not found` | Image was not rebuilt | Rebuild/redeploy the API; the Dockerfile installs rclone. |
| `nothing to upload` | No completed snapshots yet, or `EXPORT_ENABLED` set too early | Check the snapshot ledger in `/admin/snapshots`. |
| Upload works manually, schedule does not | `EXPORT_ENABLED` is not exactly `true`, or `AGE_RECIPIENT` is missing | The API log prints a clear `[export]` line at startup. |

---

## Security notes

- The OAuth token grants access to files that rclone creates. Revoke it at
  <https://myaccount.google.com/permissions> if it leaks.
- The age identity is separate. Keep it offline. It is the only way to decrypt
  the exports.
- Do not commit the token. `.env` is gitignored; PaaS secrets are encrypted at
  rest.
- The server never sees your Google password.
