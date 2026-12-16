# Final R1 window · pending post-upgrade usage

Baseline ba9eecf0dfc2, installed development 3.3.0. The 09:58 MYT reading predates the 10:00 MYT [deployment intent](../development-validation/upgrade/intent.json). No later usage snapshot was available. No R1 live request, issue creation, move, transition or fault injection occurred. The live window has not started.

[Operator UI observations](operator-ui.json) are distinct from the [earlier authenticated checks](../development-validation/upgrade/README.md). No signed-in browser was connected to the workspace. The [local copy checker](private-copy-check.html) is a standalone file with network access disallowed by its content security policy. Open it locally and paste only a copied APTEST-3 or APTEST-5 acceptance record. It checks actor hashes, replaces verified identities with archive markers, normalizes line endings and checks the Markdown including the fenced JSON against the corresponding archived digest. A mismatch requires review. It never requests clipboard read permission or clears the system clipboard. Never share the record.

[Offline results](offline.txt) cover three new Vitest rehearsals and synthetic paste-event checks using the archived exports. No agent sessions, actual clipboard operations, browser results or live acceptance are inferred.

## Controls available on the installed revision

- **R01.** A fresh failed B delivery can exercise the CREATE_ISSUES denial. Check the actual Jira Done validator while blocked, then authorized recovery and exact receipt replay. A later A submission also dispatches recoverable work. If work clears before E2, the required earlier unresolved case remains unverified.
- **R02.** The dispatcher checks candidates only for UNKNOWN. A foreign label on its own cannot trigger that path. Do not create an unrelated child unless the required condition can be observed. No shared failure injection.
- **R04.** Two amendment requests with distinct keys and the same expected version can test contention, one winner, replay and attempt reset. A stale-version denial cannot prove an archive-key collision. The internal receipt is intentionally absent from the status response.
- **R05.** A missing Jira grant or an interrupted client connection does not establish an interrupted server reservation. Observe the actual reservation and outcome after its 120-second timeout if available. No automatic write replay.
- **R03.** Check current project membership, APTEST move permission, APISO create permission and B exclusion before moving only the second fresh parent. Use the [Jira move operation](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-bulk-operations/#api-rest-api-3-bulk-issues-move-post) only if available and mappings are verified. Follow immutable issue ID. Check source lease invalidation, absence of old work and history, re-lock requirement and independent B denial. A lease-only run cannot prove prior approval invalidation.

No fixture-specific server fault switch was found in the eight action schemas or dispatcher. Existing local tests can seed simulated ambiguous outcomes and archive collisions. Do not treat them as a live control. Do not modify shared permissions, alter installed code or directly write the authoritative store.
