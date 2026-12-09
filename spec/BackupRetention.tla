-------------------------- MODULE BackupRetention ---------------------------
\* Formal model of snapshot deduplication and per-repository retention.
\*
\* A snapshot is represented by the set of tracked branches it covers.  The
\* content hash is a function of that set, so two snapshots with the same
\* branch-head state are the same identity.  DEDUP: a sync whose identity is
\* already in history is a no-op.  RETENTION: after appending, prune until the
\* history length is at most MaxSnapshots, but never remove the newest snapshot
\* that covers a branch.
EXTENDS Naturals, Sequences, TLC

CONSTANTS Branches, RefSets, MaxSnapshots

VARIABLES history, everSynced

vars == <<history, everSynced>>

Init ==
  /\ history = <<>>
  /\ everSynced = {}

Contains(s, R) == \E i \in 1..Len(s) : s[i] = R

\* i is removable when it is not the newest coverer of any branch.
Removable(s, i) ==
  ~ \E b \in Branches :
      b \in s[i] /\ \A j \in (i + 1)..Len(s) : b \notin s[j]

RemoveAt(s, i) ==
  [j \in 1..(Len(s) - 1) |-> IF j < i THEN s[j] ELSE s[j + 1]]

\* Drop the oldest removable snapshot until the retention window is honored.
RECURSIVE Prune(_)
Prune(s) ==
  IF Len(s) <= MaxSnapshots THEN s
  ELSE
    LET i == CHOOSE i \in 1..Len(s) :
                Removable(s, i) /\ \A k \in 1..(i - 1) : ~Removable(s, k)
    IN  Prune(RemoveAt(s, i))

Sync(R) ==
  /\ R \in RefSets
  /\ everSynced' = everSynced \cup R
  /\ IF Contains(history, R)
     THEN UNCHANGED history
     ELSE history' = Prune(Append(history, R))

Next == \E R \in RefSets : Sync(R)

Spec == Init /\ [][Next]_vars

\* The retention limit always holds.
Bounded == Len(history) <= MaxSnapshots

\* The same branch-head state never appears twice.
UniqueSnapshots ==
  \A i, j \in 1..Len(history) : i # j => history[i] # history[j]

\* Retention never drops the last snapshot that covers a branch we have synced.
CoversEverSynced ==
  \A b \in everSynced : \E i \in 1..Len(history) : b \in history[i]

=============================================================================
