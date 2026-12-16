# Development-only instrumentation · review gate

Review [the build evidence, hooks and security analysis](../evidence/r1-candidate/README.md) alongside the [remaining assertions](R1-REMAINING.md). This document supersedes the proposed sequencing and budget there. The reviewer accepted implementation c6351095d9a7 for bounded development validation. The operator authorized the proposed execution subject to fresh Developer Console cost verification. The clock has not started.

## Binding and shutdown

Use only AgentProofProbe development on one-atlas-vrjv.atlassian.net. App 61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b, installation e4732a68-d90b-41c5-be1f-f3e1122fecfc, cloud 97a2e2bd-bab7-41bc-b194-9a856e948667. Confirm the existing installation and restoration route before starting. Do not deploy the null-pin review tree.

After review, cost clearance and authorization, start one append-only ledger before setup. Check both existing profiles against the archived hashes and verify policy v3. Generate distinct private random UUIDv4 values for each creation marker and dispatch correlation. Create two A-owned APTEST Task parents with exactly one label each, ap-r1- followed by its marker UUID. Record creation receipts. Verify immutable IDs, no children, creator, project, clock and creation time. No historical IDs. Build a mode-0600 file outside Git containing only start and end (epoch milliseconds from the ledger, at most 2700000 apart) and P and Q objects with id (string), marker (full label) and dispatch (UUID). Do not store credentials or user IDs in it. Run `python3 -B scripts/r1-window/stage.py --receipts PRIVATE_FILE` with that private path. Compare the bindings to the ledger and verify the reviewed file inventories. A mismatch or stale budget ends the attempt. The compiler checks shape and time. The trusted server checks actual Jira provenance.

Perform authenticated development lint and check the target, scopes and inventories on both builds. Deploy only the bound candidate once. Verify version, eligibility and installation. Use the prebuilt clean tree for the single restoration attempt. No speculative retry, install, permission change or additional deployment. Confirm restoration by matching the clean inventory before deploying and checking the returned development version, installation, scopes and modules afterward. Do not use the absence of log entries as proof.

On completion or any interruption stop sending test requests and prioritize clean restoration within the reserved budget. If interrupted before all one-shot points are consumed, remove only the original marker from each still-armed fresh APTEST parent as A after checking its immutable ID and creation receipt, when safe and authorized. A missing marker fails closed. Never restore a marker. A completed reservation cannot fire again because the conditional version has advanced. Time checks run before and after Jira reads. All new fault decisions expire at the original absolute deadline. A disconnected controller cannot instantly cancel a request in flight or guarantee a successful restoration. If target, cost or network prevents safe shutdown, stop, report the exact state and keep restoration BLOCKED until independently confirmed. Never send more calls after the cutoff.

## Exact sequence and evidence

Use explicit v1 requirements on each parent with a single REQ-1 whose description is exactly “Free shipping from 5000 cents inclusive.” Use genuine failing and passing tests on disposable checkouts. Use A as builder and B as independent verifier with separate sessions. Never submit through the panel. Keep caller flags and test keys out of the protocol.

- P and Q separately enter lock v1, claim v2, failed submission v3 and reservation v4. The CAS winner suppresses the create before send and reaches UNKNOWN v5. The dispatch UUID is pinned to permit private construction of lookalikes. No real successful create is represented as lost. Q alone writes the occupied retirement slot in the same transaction as v5 using the existing conditional cache insert. Its marker contains no approval. It cannot be overwritten or deleted by the control.
- On P, A claims v6 and submits corrected run 2 v7. Allow one empty search v8 before creating any lookalike. B claims v9. Observe remaining verifier controls at this point. B approves v10. The committed comment reservation v11 stops before send. Require R1_RESERVED with actorMatches true, exact replay, E2 with unresolved earlier work, blocked export and real Done denial. Do not infer causality from a generic denial alone.
- While the 121-second hold runs, Q's amendment at expected version 5 must fail. Require R1_ARCHIVE with marker and unchanged true, committed and receiptPresent false. Check the authoritative state. Create only two intentional children under Q, one matching P except parent, one matching Q except dispatch. Verify canonical fields and search visibility before reconciliation. Follow the approved R02/R05 checks. Reconcile Q to v6 then v7 with manual recovery, amend at 7 to v8. Require linked, committed and receiptPresent true and equal expected/stored archive digests. Missing diagnostics leave the assertion blocked. Do not delete the occupied v5 marker.
- For P verify the timed-out job, no replay or duplicate, prior approval still present and no child. Move only P to APISO after checking isolation and move permissions. Complete the remaining R03 assertions including Jira readback after reconciliation. No controls operate in APISO. Preserve historical evidence and both disposable parents.

## Hard ledger allocation

Count every attempted live operation, setup, logs, polls, retries and closeout, including deployment commands. Meter internal product work separately through usage monitoring. No retries of ambiguous writes. Keep the clock running during local staging.

| Phase | Calls | Minutes |
| --- | ---: | ---: |
| Context, identities, permissions, creation and binding | 16 | 6 |
| Authenticated validation, deployment and verification | 8 | 7 |
| P evidence, verdict, reservation, export and denial | 15 | 6 |
| Q evidence, collision, candidates, searches and recovery | 18 | 7 |
| P timeout, recovery and UI observations | 8 | 4 |
| Approved move and post-reconcile isolation | 10 | 5 |
| Mandatory shutdown, restoration and verification | 12 | 8 |
| Contingency across phases | 3 | 2 |
| **Total** | **90** | **45** |

Reserve at least 12 calls and eight minutes for shutdown from the start. Stop the test sequence earlier if restoration needs more. Skip optional observations before consuming the reserve. No budget extension is implicit. Count each browser action used for validation. No repeat of accepted exports or historical delivery loops.
