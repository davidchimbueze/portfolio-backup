# Disaster recovery

This page covers scenarios where important data is gone. Work from the top. Confirm what survived before you change anything.

## First: do not make it worse

- Do not delete buckets, databases, or snapshots while you diagnose.
- Do not rotate keys until you know which credentials are still valid.
- Copy what remains to a separate location before you restore over it.
- Record timestamps and commands as you go.

## Scenario matrix

| Lost | Recover from | RPO |
| --- | --- | --- |
| A single repository on GitHub | Latest snapshot | Time of last sync |
| Primary object storage | Offsite B2 export | Last monthly export |
| PostgreSQL database | Provider backup and offsite export catalog | Provider backup interval |
| API host | Redeploy from git and environment | None (stateless) |
| Web host | Redeploy from git | None |
| Passkey device | Reset CLI and bootstrap token | None |
| GitHub App key | Generate a new key | None |
| `age` identity | Nothing. Old exports are unreadable. | N/A |

## A. Restore one repository

Use this section when GitHub is intact but a repository was deleted or damaged. Use it also when you need a local copy.

### From primary storage

```bash
npm run restore:apply --workspace=apps/api -- --latest
# or
npm run restore:apply --workspace=apps/api -- --project <uuid|slug>
# or
npm run restore:apply --workspace=apps/api -- --snapshot <uuid> --to ./restored/repo
```

The command:

1. Downloads the bundle.
2. Verifies it.
3. Clones all branches and tags.
4. Removes `origin`.
5. Prints the commands to add a new remote and push.

### From the encrypted export

```bash
npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file>

npm run restore:open --workspace=apps/api -- \
  --catalog catalog.json.age --identity <identity-file> \
  --file 01.bundle.age --to ./restored/repo
```

The identity stays local. The command decrypts to a temporary folder, verifies the bundle, clones it, and prints push steps.

### Then

```bash
cd ./restored/<repo>
git remote add origin git@github.com:<owner>/<repo>.git
git push --all origin
git push --tags origin
```

Review the history before you force-push over an existing repository.

## B. Recover after losing primary storage

1. Provision a new public bucket and a new private bucket.
2. Update `S3_*`, `PUBLIC_MEDIA_BASE_URL`, and `NEXT_PUBLIC_MANIFEST_URL`.
3. Restart the API.
4. Restore the database from its backup. See section C.
5. For each repository, restore the newest bundle from B2. Then re-import the repository, or upload the bundle to the new private bucket and let the app reference it.
6. Republish the manifest.
7. Run a restore drill.

B2 object keys do not contain repository names. Use the encrypted `catalog.json.age` to map files to repositories.

## C. Recover the database

The offsite export contains repository bundles. It does not contain a PostgreSQL dump. Use your database provider point-in-time restore for the database.

After you restore PostgreSQL:

1. Point `DATABASE_URL` at the restored instance.
2. Run `npm run db:migrate --workspace=apps/api` to apply newer migrations.
3. Verify the row counts in `owner_auth`, `site_settings`, and `projects`.
4. Re-register the passkey if the credential row is missing.
5. Republish the manifest.
6. Run a sync. The dedupe hash prevents needless bundles.

If the provider has no backup, the content is lost. This includes projects, posts, and settings. You can still restore repository bundles, but the app cannot rebuild titles, sections, and metrics automatically.

## D. Recover the API or web host

Both hosts are stateless.

1. Redeploy the API image or service.
2. Restore environment variables from your secret manager.
3. Verify `/health`.
4. Redeploy the web app.
5. Verify the manifest URL and the revalidation secret.
6. Confirm login and a manual sync.

## E. Recover the passkey

```bash
npm run auth:reset-passkey --workspace=apps/api
```

Then open `/admin/login`, enter `BOOTSTRAP_SETUP_TOKEN`, and register a new passkey.

If the bootstrap token is unknown, set a new random value in the API environment, restart, and use it once.

## F. Recover the GitHub App

1. Create a new private key on the App page.
2. Update `GITHUB_APP_PRIVATE_KEY` and restart.
3. If the App was deleted, create a new App with the same permissions. Install it, then update `GITHUB_APP_ID`, the key, and the webhook secret.
4. The API rediscovers the installation automatically.

## G. Recover the offsite export key

Old exports are encrypted to the old recipient. Without the identity, you cannot read them. If you lose the identity but do not need the old exports, generate a new pair:

```bash
npm run restore:keygen --workspace=apps/api
```

Set the new `AGE_RECIPIENT` and keep the new identity offline. Future exports use it. Old exports remain unreadable.

## H. Full rebuild order

If everything is gone except the repository and the B2 export:

1. Create the database and buckets.
2. Run migrations.
3. Deploy the API.
4. Deploy the web app.
5. Register a passkey.
6. Recreate site settings manually or from your notes.
7. Restore repositories from B2.
8. Re-import them and republish.
9. Recreate writing from your notes or exports.
10. Run a drill.

## Verification after recovery

- [ ] Public site loads.
- [ ] Login works.
- [ ] Each repository has a completed snapshot.
- [ ] Manifest contains the expected projects and posts.
- [ ] A restore drill passes.
- [ ] A test upload works.
- [ ] The next export uploads successfully.

## Post-incident

- Write a short timeline: what was lost, what was used, and what was missing.
- Fix the gap: more frequent exports, database backups, alerting, or documentation.
- Rotate any credential that may have been exposed.
