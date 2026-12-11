# Disaster recovery

This page covers the scenarios where something important is gone. Work from the top: confirm what survived before changing anything.

## First: do not make it worse

- Do not delete buckets, databases, or snapshots while diagnosing.
- Do not rotate keys until you know which credentials are still valid.
- Copy what remains to a separate location before restoring over it.
- Record timestamps and commands as you go.

## Scenario matrix

| Lost | Recover from | RPO |
| --- | --- | --- |
| A single repository on GitHub | Latest snapshot | Time of last sync |
| Primary object storage | Offsite B2 export | Last monthly export |
| PostgreSQL database | Provider backup + offsite export catalog | Provider backup interval |
| API host | Redeploy from git + env | None (stateless) |
| Web host | Redeploy from git | None |
| Passkey device | Reset CLI + bootstrap token | None |
| GitHub App key | Generate a new key | None |
| `age` identity | Nothing — old exports are unreadable | N/A |

## A. Restore one repository

Use this when GitHub is fine but a repository was deleted or damaged, or when you need a local copy.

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

The identity stays local. The command decrypts to a temporary folder, verifies, clones, and prints push steps.

### Then

```bash
cd ./restored/<repo>
git remote add origin git@github.com:<owner>/<repo>.git
git push --all origin
git push --tags origin
```

Review the history before force-pushing over an existing repository.

## B. Recover after losing primary storage

1. Provision a new public and private bucket.
2. Update `S3_*`, `PUBLIC_MEDIA_BASE_URL`, and `NEXT_PUBLIC_MANIFEST_URL`.
3. Restart the API.
4. Restore the database from its backup (see C).
5. For each repository, restore the newest bundle from B2 and either:
   - re-import the repository, or
   - upload the bundle to the new private bucket and let the app reference it.
6. Republish the manifest.
7. Run a restore drill.

Repository names are absent from B2 object keys. Use the encrypted `catalog.json.age` to map files to repositories.

## C. Recover the database

The offsite export contains repository bundles, not a PostgreSQL dump. Use your database provider's point-in-time restore for the database itself.

After restoring PostgreSQL:

1. Point `DATABASE_URL` at the restored instance.
2. Run `npm run db:migrate --workspace=apps/api` to apply any newer migrations.
3. Verify `owner_auth`, `site_settings`, and `projects` row counts.
4. Re-register the passkey if the credential row is missing.
5. Republish the manifest.
6. Run a sync; the dedupe hash prevents needless bundles.

If the provider has no backup, the content (projects, posts, settings) is lost. Repository bundles can still be restored, but titles, sections, and metrics cannot be reconstructed automatically.

## D. Recover the API or web host

Both are stateless.

1. Redeploy the API image or service.
2. Restore environment variables from your secret manager.
3. Verify `/health`.
4. Redeploy the web app.
5. Verify the manifest URL and revalidation secret.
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
3. If the App itself was deleted, create a new App with the same permissions, install it, and update `GITHUB_APP_ID`, the key, and the webhook secret.
4. The installation is rediscovered automatically.

## G. Recover the offsite export key

Old exports are encrypted to the old recipient. Without the identity, they cannot be read. If the identity is lost but the exports are not needed, generate a new pair:

```bash
npm run restore:keygen --workspace=apps/api
```

Set the new `AGE_RECIPIENT` and keep the new identity offline. Future exports use it; old ones remain unreadable.

## H. Full rebuild order

If everything is gone except the repository and the B2 export:

1. Create the database and buckets.
2. Deploy the API and web app.
3. Run migrations.
4. Register a passkey.
5. Recreate site settings manually (or from your notes).
6. Restore repositories from B2.
7. Re-import them and republish.
8. Recreate writing from your notes or exports.
9. Run a drill.

## Verification after recovery

- [ ] Public site loads.
- [ ] Login works.
- [ ] Each repository has a completed snapshot.
- [ ] Manifest contains the expected projects and posts.
- [ ] A restore drill passes.
- [ ] A test upload works.
- [ ] The next export uploads successfully.

## Post-incident

- Write a short timeline: what was lost, what was used, what was missing.
- Fix the gap: more frequent exports, database backups, alerting, or documentation.
- Rotate any credential that may have been exposed.
