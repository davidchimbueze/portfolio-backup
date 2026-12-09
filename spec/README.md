# Formal specification

This folder holds the TLA+ models for the two invariants that matter most:

1. **Publish gate** — a project appears in the public manifest only when
   `visibility = "public"` **and** `publishState = "published"`.
2. **Backup retention** — completed snapshots are deduplicated by branch-head
   identity, capped at the retention limit, and the newest snapshot covering a
   tracked branch is never pruned.

## Run the model checker

```bash
npm run spec
```

The first run downloads `tla2tools.jar` (≈4.5 MB) into `spec/.tools/`. You need
Java 11 or newer on `PATH`. The script runs TLC three times:

| Config | Expected result |
| --- | --- |
| `PublishGate.cfg` | no error; `ManifestExact`, `NoPrivateInManifest`, `NoDraftInManifest` hold |
| `BackupRetention.cfg` | no error; `Bounded`, `UniqueSnapshots`, `CoversEverSynced` hold |
| `PublishGateCounterexample.cfg` | **must** violate `NoPrivateInManifest` |

The third run matters. A model that cannot fail proves nothing; TLC must find
the exact leak that the real gate prevents.

## Mapping to the implementation

| Spec concept | Code |
| --- | --- |
| `visibility` | `projects.visibility` |
| `publishState` | `projects.publish_state` |
| `manifest` | `public-media/public-projects.json` |
| `Gate` | `buildPublicManifest()` in `apps/api/src/lib/manifest.ts` |
| `Publish` / `Unpublish` | `apps/api/src/routes/admin.ts` publish lifecycle |
| `Sync` identity | `computeContentHash()` in `apps/api/src/lib/snapshot-hash.ts` |
| `Prune` | `pruneRetention()` and `pruneDuplicateSnapshots()` |
| `MaxSnapshots` | `projects.retention_limit` (default 10) |

## Scope

The models abstract away storage, HTTP, and the database. They check the
*decision logic*: which projects may appear in the manifest and which snapshots
may be retained. They do not model authentication, upload limits, failed-row
pruning (age-based), or git bundle integrity — those are covered by unit tests
and the restore drill.
