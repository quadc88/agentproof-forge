# Level 2 gap analysis and implementation proposal

**Proposal only.** No Level 2 process was started. Keep the P0, P1, no-cost, scope, target and operator authorization gates closed. Preserve the deterministic Level 1 runner and the completed APTEST fixtures.

## Current gaps

| Evidence | Gap | Proposed correction |
| --- | --- | --- |
| [run.mjs](../reference-runner/run.mjs) iterates a failing run and a passing run | A predetermined patch and expected exit select the outcome. A verifier rejection ends in an assertion. | A separate controller reads authoritative status after every write and branches on actual outcomes. |
| [agents.mjs](../reference-runner/agents.mjs) launches short read-only sessions | A role name and read-only mode provide insufficient isolation. The child inherits the operator's HOME. | Dedicated process isolation, separate temporary homes, explicit command and filesystem controls, and no inherited Jira or MCP capability. |
| Builder receives the previous test report | The broker only accepts a specific known answer. It cannot respond to verifier findings or a new failure. | Accept a bounded source patch and requirement rationale. Feed back only validated current-cycle findings and outstanding requirements. |
| Verifier returns JSON after a successful test path | Independent failing reproduction, incomplete evidence and stale results need first-class outcomes. | Run a clean detached checkout, collect fresh counts and adjudicate all requirements. Reject unsupported PASS locally and at the server. |
| No durable retry protocol for agent execution | A timeout can leave a lease or an ambiguous write. | Persist a small private operation journal and re-read state before any continuation. No blind retry. |

## Proposed division of responsibility

Keep a thin local broker as the sole owner of the two authenticated development clients. Pin app, site, issue ID, project ID, allowed scopes, tool inventory, A and B hashes, role assignments and distinct principals before mutation. The builder and verifier each use a separate ephemeral Codex session guided by [skill.md](../skill.md). Each sees only its assigned role, contract and permitted checkout. Deliver sanitized findings as untrusted data. The verifier receives the submitted SHA and requirements without the builder's proposed verdict.

Require isolated homes, process identities or equivalent sandbox controls and separate role-specific agent configuration. Deny access to host HOME, session files, Jira netrc, Git helpers, inherited MCP configuration, SSH sockets and unrelated repositories. Never send OAuth headers, callbacks, credential files or lease secrets to the model. A clean environment alone cannot isolate a readable host filesystem. Fail closed if isolation or no-cost execution cannot be verified.

The broker owns Git, the immutable test harness, test execution and MCP writes. Accept only a size-limited patch to the existing demo source. Reject path traversal, symlinks, binaries, executable metadata, package scripts, lockfile edits and test changes. Execute the proposed code in a disposable, network-disabled sandbox with no broker credentials and bounded CPU, memory, files, output and wall time. The current runner's dependency symlink and offline npm setting alone do not provide that isolation.

## Bounded loop

1. **Preflight.** Require separate approval for a fresh fixture and verify free headroom. Proposed safety caps are 30 minutes, 100 MCP calls, 180 seconds per agent invocation, 60 seconds per test command, and at most the project's configured attempt limit with an absolute cap of ten Builder rounds. Count every retry and lease operation. Exhausting a local budget stops with a blocker. Only the server can declare ESCALATED.
2. **Read and claim.** Lock the authorized requirements once. Discover and claim the correct role with the corresponding identity. Verify lease ownership, expiry, contract version and hash, project and current run. Renew only the exact owned lease before a long step. Stop on drift, move, expired lease, unexpected role or uncertain ownership.
3. **Builder round.** Measure the original defect on a real commit. For subsequent rounds give the Builder actual failed requirements and reproduction feedback. Validate and apply its patch in the disposable checkout. Commit the bounded change, run the trusted suite and submit actual counts, exit, excerpt, log digest and per-requirement notes. Preserve genuine failure evidence. No preselected solution or expected success assertion.
4. **Recoverable failure.** On EVIDENCE_REJECTED_PRECHECK or CHANGES_REQUESTED, re-read state. Only a permitted actor may reconcile. Respect the persisted dispatch timeout and three-poll limit. Never auto-create on UNKNOWN. Stop on manual recovery, anomaly or denied access without substituting another principal. Continue with a new Builder claim only if the contract still matches and the budget permits.
5. **Independent verification.** On AWAITING_INDEPENDENT_VERIFICATION, B claims the verifier lease. Check the submitter differs, then clone the submitted commit into a separate checkout. Re-run the tests. Validate version, hash, run ID, number and SHA again. Require exactly one substantive verdict per locked requirement. A nonzero exit or incomplete coverage cannot support PASS. Submit the actual verdict. A rejection returns to step 4.
6. **Termination.** On VERIFIED_READY_FOR_DONE, verify current E2 bindings, no active lease and a resolved current-cycle remediation queue. Check the exported Markdown and JSON agree. If the queue is unresolved, use only bounded authorized reconciliation or stop blocked. Never report a successful Jira transition without a separate actual transition result. Stop immediately on ESCALATED, demo mode, security error, unexpected scope, potential charges or a hard blocker.

A write journal should contain only the target and role references, operation, idempotency key, request digest, commit, run binding and phase. Record intent before submission. Use an identical key and payload only for exact retries after state and permissions are checked. If the original request cannot be reconstructed safely, halt. Release only a still-owned lease after confirming no ambiguous mutation. Archive sanitized evidence separately from the private journal.

## Proposed implementation and verification order

Build a controller and typed role adapters separate from Level 1. First test state transitions with scripted responses, a fake clock and no Codex process. Cover multiple failed patches, verifier rejection followed by a fix, stale concurrent writes, malicious patch paths, missing requirements, duplicate replay, output limits, quota exhaustion and hung processes. Then independently test sandbox isolation with synthetic credentials. Keep all execution gates closed until those checks, P0 and P1 acceptance, explicit Level 2 authorization and a demonstrable no-cost path exist. A future live review must inspect independent session evidence, real Git and test outputs, the full MCP state sequence and the terminal record.
