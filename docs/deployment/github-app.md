# GitHub App

The API uses a GitHub App to read repository contents. The API does not use a personal access token. The App provides short-lived installation tokens, per-repository access, and a clear revocation path.

## 1. Create the App

In GitHub, open **Settings > Developer settings > GitHub Apps > New GitHub App**.

| Field | Value |
| --- | --- |
| Name | Any name, for example `portfolio-backup` |
| Homepage URL | Your site or API URL |
| Webhook URL | `https://<api-host>/api/webhooks/github` |
| Webhook secret | A random string; use it as `GITHUB_WEBHOOK_SECRET` |
| Repository permissions > Contents | **Read-only** |
| Repository permissions > Metadata | **Read-only** |
| Subscribe to events | **Push** |

Do not grant write permissions, administration, issues, or actions access. The backup reads Git data only.

## 2. Generate a private key

On the App page, select **Generate a private key**. The `.pem` file downloads once.

Convert it to a single-line environment value:

```bash
# Linux / macOS
awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' private-key.pem
```

```powershell
# PowerShell
(Get-Content private-key.pem -Raw) -replace "`r`n","`n" -replace "`n","\n"
```

Set:

```dotenv
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=<the same random string>
```

The API unescapes `\n` before it signs the JWT. Keep the key out of git and out of the web app.

## 3. Install the App

Install the App on your account. Choose **Only select repositories** (recommended) or all repositories.

The API discovers the installation ID automatically the first time you open **Admin > Repositories** or request the repository list. It stores the ID in `owner_auth.github_installation_id`. You can set or replace the ID in the GitHub connection panel on the Repositories screen.

If you add repositories later, update the installation in GitHub. No redeploy is needed.

## 4. Verify

1. Open **Admin > Repositories**.
2. The repository list populates.
3. Import a repository.
4. Press **Sync** and confirm that a snapshot appears.

Common errors:

| Error | Cause |
| --- | --- |
| `GitHub App installation not found` | The App is not installed, or it is installed on a different account |
| `Bad credentials` | The App ID or private key is malformed |
| `Resource not accessible by integration` | The App is missing the `Contents: Read` permission |
| Webhook `401` | `GITHUB_WEBHOOK_SECRET` does not match the App settings |
| Nothing happens on push | The push was to an untracked branch, or the webhook URL is wrong |

## Local development without webhooks

GitHub cannot reach `localhost`. Options:

- Use a tunnel, for example ngrok or Cloudflare Tunnel, and set the webhook URL to the tunnel.
- Rely on the six-hour poller.
- Press **Sync** manually after a push.

The worker also asks GitHub to replay failed webhook deliveries after a restart. This helps on hosts that sleep.

## Security notes

- Installation tokens are minted on demand and expire within an hour.
- The private key is read only by `apps/api`.
- The web app and browser never see GitHub credentials.
- Revoke access by uninstalling the App or rotating the private key.
- If the key leaks, generate a new one immediately and update the API environment. The old key stops working after GitHub processes the rotation.

See [Key rotation](../operations/key-rotation.md).
