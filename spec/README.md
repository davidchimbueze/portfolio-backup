# Formal specification

This folder holds the TLA+ models for two invariants:

1. **Publish gate**: a project appears in the public manifest only when
   `visibility = "public"` **and** `publishState = "published"`.
2. **Backup retention**: completed snapshots are deduplicated by branch-head
   identity. The count is capped at the retention limit. The newest snapshot
   covering a tracked branch is never pruned.

## Run the model checker

```bash
npm run spec
```

The first run downloads `tla2tools.jar` (about 4.5 MB) into `spec/.tools/`. Java 11 or newer must be on `PATH`. The script runs TLC three times:

| Config | Expected result |
| --- | --- |
| `PublishGate.cfg` | no error; `ManifestExact`, `NoPrivateInManifest`, and `NoDraftInManifest` hold |
| `BackupRetention.cfg` | no error; `Bounded`, `UniqueSnapshots`, and `CoversEverSynced` hold |
| `PublishGateCounterexample.cfg` | **must** violate `NoPrivateInManifest` |

The third run matters. A model that cannot fail proves nothing. TLC must find the exact leak that the real gate prevents.

## Mapping to the implementation

| Spec concept | Code |
| --- | --- |
| `visibility` | `projects.visibility` |
| `publishState` | `projects.publish_state` |
| `manifest` | `public-media/public-projects.json` |
| `Gate` | `buildPublicManifest()` in `apps/api/src/lib/manifest.ts` |
| `Publish` / `Unpublish` | `apps/api/src/routes/admin.ts` publish lifecycle |
| `Sync` identity | `computeContentHash()` in `apps/api/src/lib/snapshot-hash.ts` |
| `Prune` | `SyncWorker.pruneRetention()` and `pruneDuplicateSnapshots()` |
| `MaxSnapshots` | `projects.retention_limit` (default 5) |

## Scope

The models abstract away storage, HTTP, and the database. They check the
decision logic: which projects may appear in the manifest and which snapshots
may be retained. They do not model authentication, upload limits, age-based
failed-row pruning, or git bundle integrity. Unit tests and the restore drill
cover those.
