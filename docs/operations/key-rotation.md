# Key rotation

Rotate on a schedule, after a suspected leak, or when someone leaves. Each section lists the impact and the order of operations.

## Rules

1. Rotate one credential at a time. Verify the system afterwards.
2. Keep the old value until the new one works, unless the value is compromised.
3. Update both sides of a shared secret, the API and web app, together.
4. Record the rotation date and owner in your secret manager.

## Session secret

**What it protects:** signed owner session cookies.

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

1. Set `SESSION_SECRET` on the API.
2. Restart.
3. All sessions are invalidated. Log in again.

## Bootstrap setup token

**What it protects:** first-passkey registration.

1. Generate a new random hex value.
2. Set `BOOTSTRAP_SETUP_TOKEN` and restart.
3. Use it once if you need to re-register. Otherwise leave it unused.

The token does not affect an already-registered passkey.

## Owner API token

**What it protects:** non-browser automation.

```bash
npm run auth:create-token --workspace=apps/api
```

1. Copy the printed SHA-256 hash to `ADMIN_API_TOKEN_HASH`.
2. Restart the API.
3. Give the plaintext to the client.
4. Confirm that the old token now returns 401.

The API never stores the plaintext.

## Revalidation secret

**What it protects:** the `/api/revalidate` endpoint.

1. Generate a new value.
2. Set it on **both** the API and web app.
3. Redeploy both.
4. Publish a test change and confirm that the site refreshes.

## GitHub App private key

**What it protects:** minting installation tokens.

1. On the App page, select **Generate a private key**.
2. Update `GITHUB_APP_PRIVATE_KEY` and restart.
3. Press **Sync** to confirm.
4. Delete the old key from the App page.

If the App was compromised, also rotate `GITHUB_WEBHOOK_SECRET` and reinstall the App.

## GitHub webhook secret

1. Set a new random value in the App webhook settings.
2. Update `GITHUB_WEBHOOK_SECRET` and restart.
3. Push a test commit to a tracked branch and confirm that a snapshot appears.

## Storage access keys

**What it protects:** object storage read and write.

1. Create a new key with the same bucket scope.
2. Update `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`, or the `AWS_*` equivalents.
3. Restart.
4. Upload a test image and run a manual sync.
5. Disable the old key.
6. Run a restore drill.

Never give the web app storage credentials.

## Backblaze B2 application key

1. Create a new key limited to the export bucket.
2. Update `B2_KEY_ID` and `B2_APP_KEY`.
3. Run `npm run restore:export --workspace=apps/api -- --no-upload --to ./tmp-export` first to test encryption.
4. Run the real export once.
5. Delete the old key.

## age recipient and identity

The `age` key pair encrypts monthly exports. You cannot re-encrypt old exports without the old identity.

1. Run `npm run restore:keygen --workspace=apps/api`.
2. Store the new identity offline, in a different place from the B2 key.
3. Set the new `AGE_RECIPIENT`.
4. Keep the old identity until the old exports fall out of retention.
5. Label future exports with the key generation if you rotate often.

If the identity leaks, generate a new pair and treat old exports as exposed.

## Database password

1. Rotate in the provider.
2. Update `DATABASE_URL`.
3. Restart the API.
4. Confirm `/health` and run a query in the admin console.

If the provider allows only one connection string, expect a brief outage.

## Resend API key

1. Create a new key in Resend.
2. Update `RESEND_API_KEY`.
3. Restart.
4. Trigger a harmless test failure or wait for the next alert.

## Leak response

If any credential was committed or posted publicly:

1. Rotate it immediately.
2. Check logs for use from unknown locations.
3. Review bucket access logs and GitHub App installations.
4. If the database URL leaked, assume that data was readable. Review provider audit logs.
5. If the age identity leaked, assume that exports are readable.
6. Document the incident and the rotation.

See [Disaster recovery](disaster-recovery.md) for recovery steps.
