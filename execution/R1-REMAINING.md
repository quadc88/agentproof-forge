# Remaining R1 assertions · proposed development window

[Previous live results](../evidence/r1-live/window-20261216/README.md) stand. [Three combined rehearsals](../test/product.test.ts) use [offline selectors](../test/r1-controls.ts), simulated Jira and a conditional transaction model. [Regression results](../evidence/r1-consolidation/local.txt) do not grant live credit. No production code, resolver, scopes, deployment or runtime flag changed. Installed 3.3.0 cannot arm these faults.

## Proposed controls for independent review

Only after separate approval, prepare an isolated development build restricted to the existing app, development environment, site and installation. Require trusted server context and fail closed on missing bindings. Pin fresh immutable parent IDs P and Q, unique creation markers, APTEST project 10202, policy v3, contract hashes, actor A/B bindings, expected versions and a server deadline. Validate creation receipts against the window ledger before arming. No key-only targeting, caller flags, generic storage access or permission changes. Pin a single requirement REQ-1 per formal contract. Reject unexpected extra work. Keep APISO 10203 free of controls. Consume each fault once at its exact committed state transition. A verifier remains B, even during recovery by A. Never rely on process memory for a live latch.

1. **R01 on P.** A submits failing run 1. After its create reservation commits, suppress the single send and throw inside the existing create catch. Confirm UNKNOWN and zero sends. A submits a corrected run 2, B independently verifies with Browse only. Require E2, earlier UNKNOWN, blocked preview naming remediation, export refusal and actual Jira Done denial with unchanged status. Abort if polling exhausted or another blocker obscures the result.
2. **R05 on P.** During that verdict stop immediately after the AUDIT_COMMENT reservation commits, before the Jira call. Record B binding and reserved time via redacted diagnostics. Verify exact receipt replay cannot send. Wait at least 121 real seconds. Use the R02 reconciliation below to expire the job as FAILED_NONBLOCKING with UNKNOWN_AFTER_INTERRUPTION. Compare original actor and comment counts before and after recovery and another replay. No substitute identity, clock changes or inference about Jira writes from UI status alone.
3. **R02 on P and Q.** On Q suppress one first-run create identically. Capture only fixture-specific correlation labels privately from the reviewed control. A creates two subtasks under Q. One matches P's title, creator and both labels but has the wrong parent. The other matches Q including parent but has a different dispatch label. Confirm exactly one indexed candidate per remediation and immutable IDs before polling. Reconcile P after R05 timeout. Reconcile Q only after the R04 conflict. Require canonical rereads, MANUAL_RECOVERY_REQUIRED with UNVERIFIED_CANDIDATE, no adopted key, no additional creates and stable child counts. No blind retries. A manual result caused solely by empty polls is insufficient.
4. **R04 on Q.** Before its first poll, occupy exactly the next retirement key in the disposable test partition with an unmistakable non-approval collision marker. This requires separate review of a development-only conditional insert, restricted to Q, A and the exact source version, with no overwrite or delete. If safe isolation cannot be established, leave blocked. Require a real archive predicate conflict with unchanged source version, queues, runs, pointer and absent amendment receipt. Check internal evidence through restricted redacted digests only. Advance by Q reconciliation above. Amend at the new version and verify the new archive digest against both prior queues, contract, reason and run boundary. Preserve the original marker. A generic stale-version conflict is insufficient.
5. **R03 on P last.** Confirm active approval still exists and no children belong to P. Verify destination isolation before moving P alone to APISO. Follow immutable ID. Require cleared approval, relock, no source run or export, no stale dispatch and Jira denial. Inspect Jira children and comments again after destination reconciliation. Reuse prior lease and B isolation evidence. A Jira move after the last project check can race an already issued request. No cross-system atomicity claim. Do not inject a shared outage to force this timing.

## Requested ceiling · no authority granted

One 45-minute window, 90 live operations including retries, two fresh parents, two intentional children and no other planned creates. Stop on any unexpected write, target, permission or cost. Do not continue a partial operation without inspecting authoritative state. Allocate calls before sending, including setup, diagnostics, polls and failures. Internal Forge calls also consume metered resources. Verify headroom separately. Prepare any reviewed deployment and removal authorization separately from this test window.

| Unique work | Calls | Minutes |
| --- | ---: | ---: |
| Identity, target, costs, access, ledger, create and bind P/Q | 16 | 7 |
| P deliveries, verdict, replay, export and denial | 15 | 7 |
| Q delivery, two lookalikes, canonical reads and indexed searches | 13 | 6 |
| Reservation evidence, timeout, P recovery and comment comparison | 8 | 4 |
| Q collision, rollback checks, reconciliation and archive readback | 12 | 6 |
| P move, destination assertions and post-reconcile Jira reads | 14 | 7 |
| Retry, latency and closeout reserve | 12 | 8 |
| **Total** | **90** | **45** |

Execute interleaved steps in their stated dependency order. If the budget, session or evidence expires, close the ledger, disable controls and leave unobserved assertions blocked. Review redacted artifacts and prove controls absent from any release build.
