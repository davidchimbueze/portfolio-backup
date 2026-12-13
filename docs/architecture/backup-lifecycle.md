# Backup lifecycle

The backup system protects each repository against the loss of GitHub. The owner must be able to recover the repository without the original host.

## Triggers

| Trigger | When it runs | Source |
| --- | --- | --- |
| Webhook | On a push to a tracked branch | GitHub to `POST /api/webhooks/github` |
| Poll | Every six hours, plus a run 15 seconds after startup | `RepoPoller` |
| Manual | When the owner presses **Sync** | `POST /api/admin/projects/:id/sync` |
| Recovery | At startup and every hour, the poller replays failed GitHub deliveries | `RepoPoller.replayWebhooks()` |

Webhook payloads are verified with `X-Hub-Signature-256`. The API acknowledges and ignores a push to an untracked branch.

## Sync sequence

```mermaid
sequenceDiagram
  participant T as Trigger
  participant W as Sync worker
  participant GH as GitHub
  participant S as Private bucket
  participant DB as PostgreSQL

  T->>W: enqueue(projectId, source)
  W->>W: skip a queued duplicate
  W->>GH: mint installation token
  W->>GH: fetch tracked branches and tags
  W->>W: git init --bare, fetch, then git bundle
  W->>W: verify bundle and record size
  W->>S: upload private-backups/<project>/<snapshot>/<bundle-name>
  W->>DB: insert snapshot and refs, status=completed
  W->>DB: apply retention
  W-->>T: queue continues with next project
```

The worker is sequential by design. One repository at a time keeps peak memory and temporary disk usage predictable on small hosts.

## What goes into a bundle

- Every tracked branch, with its full history.
- Tags fetched from the remote. A tag failure does not discard the branch snapshot.
- No other branches, no pull-request refs, and no GitHub metadata.

The bundle is a normal `git bundle`, so `git clone` can read it without this project.

## Deduplication

Before syncing, the worker compares the remote branch heads with the newest completed snapshot:

```
sha256( sorted("branch:sha" for each tracked branch) )
```

If the hash matches, the worker creates no snapshot. Polling stays cheap, and retention does not fill with identical backups.

## Verification

The worker checks a bundle before upload:

1. `git bundle verify` succeeds.
2. The bundle contains only the tracked branch refs.
3. The worker records the file size.

If verification fails, the snapshot is marked `failed`. The worker deletes the temporary file and sends an alert when Resend is configured.

## Storage layout

```
private-backups/
  <projectId>/
    <snapshotId>/
      <owner-repo>-YYYYMMDD-HHMM.bundle
```

The private bucket has no public read access. Bundle names are readable to the owner and include a timestamp and the repository name. The monthly offsite export is the layer that removes repository names from object keys.

## Retention

- Default: keep the newest **5 completed snapshots per project**.
- The worker also keeps the newest snapshot that covers each branch.
- Failed snapshots older than seven days are pruned.
- Pruning removes the database row and the object. It is not reversible.
- `npm run dedupe:snapshots --workspace=apps/api` reports duplicates. Add `-- --apply` to remove them and keep the newest row in each group.

Retention runs during poller maintenance and after each successful sync.

## Restore paths

| Path | Use when | Command |
| --- | --- | --- |
| Direct restore | Object storage is available | `restore:apply` |
| Restore drill | Proving the archive still works | `restore:drill` |
| Offsite export | Primary storage or database is gone | `restore:open` |

All three paths verify the bundle. Direct restore and offsite open clone without an `origin` remote, so a restored repository cannot push over the original.

### Direct restore

```bash
npm run restore:apply --workspace=apps/api -- --latest
npm run restore:apply --workspace=apps/api -- --project <uuid|slug>
npm run restore:apply --workspace=apps/api -- --snapshot <uuid> --to ./restored/repo
```

Pass one of `--latest`, `--project`, or `--snapshot`.

### Drill

```bash
npm run restore:drill --workspace=apps/api
npm run restore:drill --workspace=apps/api -- --latest 2
npm run restore:drill --workspace=apps/api -- --project <uuid>
npm run restore:drill --workspace=apps/api -- --all --keep
```

The drill exits non-zero if any bundle fails verification or does not match its recorded branch heads. Run it after you change storage providers or credentials.

## Monthly offsite export

A second layer protects against loss of the primary bucket and the database.

```mermaid
flowchart LR
  S[(Private bucket)] -->|newest snapshot per project| E[API container]
  E -->|verify| E
  E -->|age encrypt| E
  E -->|S3 API| B[(Backblaze B2)]
  E -->|retention| E
```

Each monthly folder contains:

| File | Contents |
| --- | --- |
| `01.bundle.age`, `02.bundle.age`, and so on | One encrypted bundle per repository |
| `catalog.json.age` | Encrypted index of repositories, refs, hashes, and sizes |
| `SHA256SUMS` | Checksums of encrypted files |
| `RESTORE.txt` | Instructions without plaintext repository names |

The last six folders are kept by default. See [Backblaze B2 setup](../backblaze-b2-setup.md) and [Disaster recovery](../operations/disaster-recovery.md).

## What the backup does not cover

- The PostgreSQL database itself. Back it up with your database provider snapshots.
- Object storage contents outside snapshots (media and manifest). You can regenerate them from the database and uploads only if you still have both.
- GitHub Issues, pull requests, releases, Actions artifacts, and wikis.

For a complete disaster plan, combine repository snapshots with database backups and an export copy.
