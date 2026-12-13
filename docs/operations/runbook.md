# Runbook

Day-to-day operation of a live instance. Commands use the API environment unless stated otherwise.

## Routine checks

### Daily (or after a deploy)

- [ ] The public site loads on mobile and desktop.
- [ ] The admin console loads and the owner name is correct.
- [ ] The last sync for each repository is `completed`.
- [ ] No new failure alerts appear in email or platform logs.

### Weekly

- [ ] Review **Admin > Backups** for failed or unusually large rows.
- [ ] Confirm that the manifest reflects the latest published project.
- [ ] Check storage growth and the number of bundles per repository.

### Monthly

- [ ] Confirm that the offsite export folder for the previous month exists in B2.
- [ ] Verify `SHA256SUMS` and decrypt the catalog with `restore:open`.
- [ ] Run a restore drill on at least one repository.
- [ ] Review access keys and GitHub App permissions.
- [ ] Confirm that database backups run.

## Common tasks

### Publish a change

1. Edit the project or post in the admin console.
2. Press **Publish**.
3. Confirm that the manifest updated and the page refreshed.

If the page does not refresh, check `REVALIDATE_SECRET` and confirm that the API can reach `WEB_BASE_URL`.

### Force a sync

Press **Sync** in **Admin > Repositories**, or run:

```bash
curl -X POST https://<api-host>/api/admin/projects/<id>/sync \
  -H "Authorization: Bearer <owner-api-token>"
```

### Inspect the queue

```bash
curl https://<api-host>/api/admin/sync/queue \
  -H "Authorization: Bearer <owner-api-token>"
```

Remove a stuck item:

```bash
curl -X DELETE https://<api-host>/api/admin/sync/queue/<projectId> \
  -H "Authorization: Bearer <owner-api-token>"
```

### Prune snapshots

Use the Backups screen. Preview the cleanup, then confirm the deletion. The screen targets failed snapshots. To target other rows, run:

```bash
curl -X POST https://<api-host>/api/admin/snapshots/prune \
  -H "Authorization: Bearer <owner-api-token>" \
  -H "Content-Type: application/json" \
  -d '{"status": "all", "keepLatest": 5, "dryRun": false}'
```

Pruning is destructive. Export first if a snapshot matters. The default request is a dry run.

### Download a bundle

Select **Download** in **Admin > Backups**, or run:

```bash
curl -L https://<api-host>/api/admin/snapshots/<id>/download \
  -H "Authorization: Bearer <owner-api-token>" \
  -o snapshot.bundle
```

## Restore drill

Run a drill at least monthly and after a storage change:

```bash
npm run restore:drill --workspace=apps/api
```

Options:

```bash
npm run restore:drill --workspace=apps/api -- --latest 2
npm run restore:drill --workspace=apps/api -- --project <uuid>
npm run restore:drill --workspace=apps/api -- --all --keep
```

The command exits with a non-zero code on failure. Record the date and result.

## Failure playbook

### A sync failed

1. Open the snapshot row and read `error_message`.
2. Check GitHub App permissions and installation.
3. Check storage credentials and bucket names.
4. Check disk space on the API host.
5. Retry with **Sync**.

If the repository is unusually large, increase the instance memory or disk. Lower `MAX_REPO_SIZE_BYTES` only if you accept exclusion.

### The API is asleep or restarted

- The startup timer replays failed webhook deliveries after 15 seconds.
- The six-hour poll compares branch heads and enqueues only changes.
- No manual action is normally needed.

### The manifest is stale

1. Confirm that the API wrote the object. Check the timestamp in the bucket.
2. Confirm that `REVALIDATE_SECRET` matches.
3. Call the revalidate endpoint manually.
4. Check the web host cache logs.

### The console shows 502

- The API is down or `API_BASE_URL` is wrong.
- Check `/health` from the web host network.
- Redeploy the web app after you fix the variable.

### Passkey lost

Use the reset CLI on the API host:

```bash
npm run auth:reset-passkey --workspace=apps/api
```

Then register again at `/admin/login` with `BOOTSTRAP_SETUP_TOKEN`. If the token is unknown, rotate it in the environment and restart.

### Storage is full or expensive

- Prune failed snapshots in Admin > Backups.
- Lower retention.
- Move bundles to a cheaper bucket.
- Run `dedupe:snapshots` to find duplicates.

### Alerts are not arriving

- `RESEND_API_KEY` and `ALERT_EMAIL_TO` must both be set.
- `ALERT_EMAIL_FROM` must be verified by Resend.
- Check the API logs for `[alerts]`.

## Logs to watch

| Prefix | Meaning |
| --- | --- |
| `[poller]` | Branch polling, maintenance, webhook replay |
| `[sync]` | Bundle creation and upload |
| `[export]` | Monthly offsite export |
| `[alerts]` | Email failures |
| `[media]` | Normalisation fallbacks |

## Maintenance commands

```bash
npm run db:migrate --workspace=apps/api
npm run dedupe:snapshots --workspace=apps/api
npm run media:normalize --workspace=apps/api
npm run restore:drill --workspace=apps/api
npm run restore:export --workspace=apps/api
```

See [CLI reference](../reference/cli.md) for every flag.

## Incident checklist

1. **Stabilise**: Confirm that the public site and the API are up.
2. **Preserve**: Do not delete snapshots or buckets during an incident.
3. **Diagnose**: Check logs, snapshot rows, `/health`, and storage access.
4. **Recover**: Restore or re-sync.
5. **Verify**: Run a drill and check the public page and manifest.
6. **Record**: Write down what happened and what changed.
