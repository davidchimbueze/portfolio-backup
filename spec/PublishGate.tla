---------------------------- MODULE PublishGate ----------------------------
\* Formal model of the public manifest publish gate.
\*
\* The manifest must contain a project only when the project is BOTH
\* visibility = "public" AND publishState = "published".  Every state change
\* that can affect the gate rebuilds the manifest in the same atomic step, so
\* a draft or a private project can never leak into the live manifest.
EXTENDS Naturals, TLC

CONSTANTS Projects, AllowUncheckedPublish

VARIABLES visibility, publishState, manifest

vars == <<visibility, publishState, manifest>>

\* The correct manifest query.
Gate(v, s) == { p \in Projects : v[p] = "public" /\ s[p] = "published" }

\* The buggy query used by the counterexample configuration: it forgets to
\* check visibility and trusts publishState alone.
GateBuggy(s) == { p \in Projects : s[p] = "published" }

Init ==
  /\ visibility = [p \in Projects |-> "private"]
  /\ publishState = [p \in Projects |-> "draft"]
  /\ manifest = {}

MakePublic(p) ==
  /\ visibility[p] = "private"
  /\ visibility' = [visibility EXCEPT ![p] = "public"]
  /\ UNCHANGED publishState
  /\ manifest' = Gate(visibility', publishState)

MakePrivate(p) ==
  /\ visibility[p] = "public"
  /\ visibility' = [visibility EXCEPT ![p] = "private"]
  /\ UNCHANGED publishState
  /\ manifest' = Gate(visibility', publishState)

Publish(p) ==
  /\ visibility[p] = "public"
  /\ publishState[p] = "draft"
  /\ publishState' = [publishState EXCEPT ![p] = "published"]
  /\ UNCHANGED visibility
  /\ manifest' = Gate(visibility, publishState')

Unpublish(p) ==
  /\ publishState[p] = "published"
  /\ publishState' = [publishState EXCEPT ![p] = "draft"]
  /\ UNCHANGED visibility
  /\ manifest' = Gate(visibility, publishState')

\* Deliberately broken action, enabled only by the counterexample config.
PublishUnchecked(p) ==
  /\ AllowUncheckedPublish
  /\ publishState[p] = "draft"
  /\ publishState' = [publishState EXCEPT ![p] = "published"]
  /\ UNCHANGED visibility
  /\ manifest' = GateBuggy(publishState')

Rebuild ==
  /\ manifest' = Gate(visibility, publishState)
  /\ UNCHANGED <<visibility, publishState>>

Next ==
  \/ \E p \in Projects : MakePublic(p)
  \/ \E p \in Projects : MakePrivate(p)
  \/ \E p \in Projects : Publish(p)
  \/ \E p \in Projects : Unpublish(p)
  \/ \E p \in Projects : PublishUnchecked(p)
  \/ Rebuild

Spec == Init /\ [][Next]_vars

\* The manifest is exactly the set of projects that pass the gate.
ManifestExact == manifest = Gate(visibility, publishState)

\* No private project is ever visible in the manifest.
NoPrivateInManifest == \A p \in manifest : visibility[p] = "public"

\* No draft project is ever visible in the manifest.
NoDraftInManifest == \A p \in manifest : publishState[p] = "published"

=============================================================================
