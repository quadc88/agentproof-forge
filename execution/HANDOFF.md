# AgentProof · development validation gate

Reviewed SHA `1ef6b2bdaf84f9e53c6153bc0ba680112f694067` received CONDITIONAL_APPROVAL_FOR_BOUNDED_DEVELOPMENT_VALIDATION. One development upgrade is authorized subject to current headroom, authenticated lint and unchanged scopes. **Zero deployment attempts made.** [Preflight and recovery route](../evidence/development-validation/README.md) and [local checks](../evidence/validation-candidate/local.txt) are available. Keep all historical fixtures and credentials private. The optional subscription adapter remains independently BLOCKED.

## Consolidated checklist in execution order

1. **Operator cost check.** Open AgentProofProbe in the [Developer Console](https://developer.atlassian.com/console/myapps/) and select Usage and costs. Supply observation time, actual and forecast USD, current used and included amounts for functions, storage, reads, writes, logs and any other metered resource. Include refresh timestamp and billing or overage constraints where displayed. Report unavailable fields as unknown. Stop on potential charges, stale or insufficient evidence or inadequate headroom. COST-01 does not waive the current headroom condition.
2. **One conditional upgrade.** No repeat authorization is needed. Use a clean checkout of the reviewed SHA, excluding later evidence-only commits. In AgentProof space verify AgentProofProbe, `ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b`, development, Jira, `one-atlas-vrjv.atlassian.net`, installation `e4732a68-d90b-41c5-be1f-f3e1122fecfc`. Confirm the preflight remains current. The unchanged scopes are read:jira-work, write:jira-work and storage:app. Preserve apforge and nodejs22.x. Use the registration ID as AGENTPROOF_PRODUCT_ID. Build and authenticated lint passed. After the cost gate use `forge deploy -e development --non-interactive` once. Record intent before transmission. Inspect deployment history on uncertainty. Never retry automatically. Verify actual version, same installation, eight tool declarations, active indexes, functions, scopes, zero egress and eligibility again. Stop on a separate install, changed major version or unexpected scope. SDK-01 grants no standalone SDK pass.
3. **Independent MCP checks.** Both old tokens expired, with no refresh material. Restore the profiles near the validation window to avoid another expiry. Run separately in the repository using the matching A and B browser profiles. Paste the full redirected loopback URL only into the hidden terminal prompt if needed. Return only success or sanitized failure.

```sh
bash scripts/probe-login.sh a --manual
bash scripts/probe-login.sh b --manual
```

Use the product inventory and read-only discovery via `node scripts/oauth/product.mjs` without --private. Match both account hashes, role visibility, eight development tools and argument schemas. Avoid the legacy combined probe verifier, which expects the Stage 1 tool pair. Never substitute Jira administrator credentials. Monitor usage before and after live checks.

4. **Read-only browser validation under explicit authorization.** Use existing A and B sessions for one panel and Control Tower pass per identity on APTEST-3 and APTEST-5. Check the three requirement rows, independent notes, E2 versus transition permission, demo watermark, keyboard operation, private Markdown and JSON parity, clipboard denial and manual fallback. Confirm that current gateStatus and blockingReasons are distinct from permission, that an unavailable child does not imply closure and that old readyForDone property values are ignored. Compare current child status, failed closure and restricted visibility. Confirm admin controls only for A. Capture sanitized observations. Do not edit, transition, repeat Level 1 or share clipboard data.
5. **R1 validation under a fresh fixture grant.** Limit the first window to 30 minutes, two disposable parent issues, six children and 60 tool calls. Obtain separate authorization for fresh fixtures and any fault controls. Reuse existing OAuth profiles. Use exclusively approved disposable projects for the move case. Reproduce unresolved earlier work at E2, foreign label collisions, move isolation, amendment archive conflict and interrupted side effects using reviewed fault controls. Verify the validator and recovery outcomes directly. Stop before any unapproved fault injection, ambiguous write, scope expansion or cap. Leave unavailable cases BLOCKED. Archive new results separately. P-01, P-06a and T-19 retain their own gates.
6. **Level 2 requires a later explicit decision.** Subscription execution remains BLOCKED. Only after final P0 and P1 pass and separate AI authorization, verify pinned offline inference and sandbox compatibility separately with synthetic input. Authorize a single fresh APTEST issue with explicit policy and time window, two independent existing profiles, at most five rounds, 100 tool calls and 30 minutes. Monitor usage and stop on any potential charge. Review the exported record, independent session evidence and journal digests privately. The runner never transitions Jira. Keep private journals outside Git. Never repeat consent solely for review.

Keep SEQ-02 limited to deferring distribution checks to Stage 3. T-19 and P-01 remain blocked. No production, Sharing, Marketplace, purchases or paid usage.

## Residual boundaries

Jira authorization, Custom Entity transactions, external test runs and a Jira workflow transition cannot share one commit. Issue moves, policy edits, description changes, permission revocation or concurrent transitions can intervene after the last read. Gate previews assume no transition edits. Jira and the validator decide again at execution. A timed-out create may have succeeded, and search visibility can lag. Preserve UNKNOWN, inspect ambiguous candidates and never recreate from a missing search hit. An internal CREATED entry says nothing about closure. A local journal cannot cancel an in-flight RPC or provide cryptographic proof of independent execution.

## R1 test order after a separate grant

Use a unique cycle label and capture before/after version, project, run, gate reasons, Jira keys, response code and idempotency receipt digest for each step. Never archive OAuth data or lease identifiers. Count every retry. The caps above apply to the entire window. Do not force a case when approved controls are insufficient.

| Case | Fresh-fixture observation required |
| --- | --- |
| R01 | On parent one, interrupt an earlier dispatch under approved control. Later E2 must not clear the preview or actual Done transition until current-cycle work is resolved or explicitly superseded. |
| R02 | Use a same-label child of the other disposable parent. A mismatched parent or identity must not be adopted. Check no duplicate after bounded reconciliation. |
| R04 | On the first parent amend the contract with prior work. Verify attempt reset, retained audit history and atomic rollback on a controlled archive conflict. |
| R05 | Interrupt one reserved side effect. After its timeout verify the authorized actor, bounded recovery, no duplicate and truthful closure status. |
| R03 | Move only the second disposable parent between expressly authorized projects, last. Verify invalidated approval and lease, old-project dispatch suppression and history isolation. Stop if no second project is approved. |

Keep a separate sanitized evidence directory per window. A blocked transition must be observed on Jira. A preview alone and an untriggered fault are insufficient.
