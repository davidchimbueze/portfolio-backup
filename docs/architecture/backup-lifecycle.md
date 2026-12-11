# Backup lifecycle

The backup system exists to answer one question: *if GitHub disappeared tomorrow, could I get this repository back?*

## Triggers

| Trigger | When it runs | Source |
| --- | --- | --- |
| Webhook | On a push to a tracked branch | GitHub → `POST /api/webhooks/github` |
| Poll | Every six hours and 15 seconds after startup | `RepoPoller` |
| Manual | When the owner presses **Sync** | `POST /api/admin/projects/:id/sync` |
| Recovery | At startup, GitHub delivery replay is attempted | `RepoPoller.replayWebhooks()` |

Webhook payloads are verified with `X-Hub-Signature-256`. A push to an untracked branch is acknowledged and ignored.

## Sync sequence

```mermaid
sequenceDiagram
  participant T as Trigger
  participant W as Sync worker
  participant GH as GitHub
  participant S as Private bucket
  participant DB as PostgreSQL

  T->>W: enqueue(projectId, source)
  W->>W: mark/refuse duplicate active job
  W->>GH: mint installation token
  W->>GH: fetch tracked branches and tags
  W->>W: git clone --bare + git bundle
  W->>W: verify bundle refs and hash
  W->>S: upload private-backups/<project>/<snapshot>/...
  W->>DB: insert snapshot + refs, status=completed
  W->>DB: apply retention
  W-->>T: queue continues with next project
```

The worker is sequential by design. One repository at a time keeps peak memory and temporary disk usage predictable on small hosts.

## What goes into a bundle

- Every tracked branch, with its full history.
- Tags fetched from the remote (best-effort; a tag failure does not discard the branch snapshot).
- No other branches, no pull-request refs, no GitHub-specific metadata.

The bundle is a normal `git bundle`, so `git clone` can read it without this project.

## Deduplication

Before syncing, the worker compares the remote branch heads with the newest completed snapshot:

```
sha256( sorted("branch:sha" for each tracked branch) )
```

If the hash matches, no new snapshot is created. This makes polling cheap and prevents retention from filling with identical backups.

## Verification

A bundle is verified before upload:

1. `git bundle verify` succeeds.
2. The refs inside the bundle match the refs recorded for the snapshot.
3. The file size is recorded.

If verification fails, the snapshot is marked `failed`, the temporary file is deleted, and an alert is sent when Resend is configured.

## Storage layout

```
private-backups/
  <projectId>/
    <snapshotId>/
      <owner-repo>-<UTC timestamp>.bundle
```

The private bucket has no public read access. Bundle names are readable to the owner but include a timestamp and the repository name; the monthly offsite export is the layer that removes repository names from object keys.

## Retention

- Default: keep the newest **5 completed snapshots per project**.
- Failed snapshots older than the window are pruned.
- Pruning removes the database row and the object; it is not reversible.
- `npm run dedupe:snapshots --workspace=apps/api` reports duplicates. Add `-- --apply` to remove them, keeping the newest row in each group.

Retention is enforced during maintenance in the poller and after successful syncs.

## Restore paths

| Path | Use when | Command |
| --- | --- | --- |
| Direct restore | Object storage is available | `restore:apply` |
| Restore drill | Proving the archive still works | `restore:drill` |
| Offsite export | Primary storage or database is gone | `restore:open` |

All three verify the bundle and clone without an `origin` remote, so a restored repository cannot accidentally push over the original.

### Direct restore

```bash
npm run restore:apply --workspace=apps/api -- --latest
npm run restore:apply --workspace=apps/api -- --project <uuid|slug>
npm run restore:apply --workspace=apps/api -- --snapshot <uuid> --to ./restored/repo
```

### Drill

```bash
npm run restore:drill --workspace=apps/api
npm run restore:drill --workspace=apps/api -- --latest 2
npm run restore:drill --workspace=apps/api -- --all --keep
```

The drill exits non-zero if any bundle fails verification or does not match its recorded branch heads. Run it after changing storage providers or credentials.

## Monthly offsite export

A second layer protects against losing the primary bucket *and* the database.

```mermaid
flowchart LR
  S[(Private bucket)] -->|newest snapshot per repo| E[API container]
  E -->|verify| E
  E -->|age encrypt| E
  E -->|S3 API| B[(Backblaze B2)]
  E -->|retention| E
```

Each monthly folder contains:

| File | Contents |
| --- | --- |
| `01.bundle.age` | One repository's newest bundle, encrypted |
| `catalog.json.age` | Encrypted index of repositories, refs, hashes, sizes |
| `SHA256SUMS` | Checksums of encrypted files |
| `RESTORE.txt` | Instructions without plaintext repository names |

The last six folders are kept by default. See [Backblaze B2 setup](../backblaze-b2-setup.md) and [Disaster recovery](../operations/disaster-recovery.md).

## What the backup does not cover

- The PostgreSQL database itself. Back it up with your database provider's snapshots.
- Object storage contents outside snapshots (media, manifest). These can be regenerated from the database and uploads only if you still have them.
- GitHub Issues, Pull Requests, Releases, Actions artifacts, and wikis.

For a complete disaster plan, combine repository snapshots with database backups and an export copy.
