# STATE_MACHINE.md — Lifecycle, Lease Closure & Invalidation Rules (V1.2.1 — FROZEN)

## 1. Authoritative Issue Lifecycle States (8 States)
1. `UNINITIALIZED` — Issue not yet tracked by AgentProof.
2. `CONTRACT_LOCKED` — Explicit `REQ-1..REQ-N` contract locked (`contractVersion`, `contractHash`); ready for Builder claim.
3. `EVIDENCE_REJECTED_PRECHECK` — Deterministic pre-check rejected Builder Run #N; Outbox remediation queued; `remediationAttempts` incremented.
4. `AWAITING_INDEPENDENT_VERIFICATION` — Run #N passed deterministic pre-check (`E1`); awaiting independent Verifier (`E2` in Formal Mode, or logical check in Demo Mode).
5. `CHANGES_REQUESTED` — Verifier marked >=1 REQ as `FAIL` or `INCOMPLETE`; Outbox remediation queued; `remediationAttempts` incremented.
6. `VERIFIED_READY_FOR_DONE` — **Formal Mode (`STRICT_AUTHENTICATED`) ONLY.** 100% of REQs passed deterministic pre-check AND authenticated `E2` independent reproduction under current `contractVersion`, `contractHash`, `latestRunNumber`, `gitCommitSha`, and `projectId`. Unlocks official `Done` Workflow Validator and official Acceptance Record.
7. `DEMO_LOGICAL_VERIFIED` — **Demo Mode (`DEMO_SANDBOX`) ONLY.** Separate terminal state indicating single-account logical demonstration completed. **NEVER unlocks official `Done` Workflow Validator and NEVER issues an official Acceptance Record.**
8. `ESCALATED` — `remediationAttempts >= maxRemediationAttempts` (default `5`). Automatic loop halted; lease released; `escalationReport` persisted.

## 2. Closed Lease Lifecycle (Mandatory Enforcement)
Every issue has at most one `activeLease` stored in `ap-issue-state`. Lease mutations execute via Custom Entity conditional transactions checking `version`.

| Event | Mandatory Lease Rule |
| :--- | :--- |
| **Claim (`action: "CLAIM"`)** | Succeeds ONLY if `activeLease === null` OR `now > activeLease.expiresAt`. Role must match state (`builder` for `CONTRACT_LOCKED` / `EVIDENCE_REJECTED_PRECHECK` / `CHANGES_REQUESTED`; `verifier` for `AWAITING_INDEPENDENT_VERIFICATION` with `accountId !== latestRun.submitterAccountId` in Formal Mode). Same account attempting a second `CLAIM` while already holding an active lease MUST use `RENEW` with exact `leaseId` (else `409 LEASE_CONFLICT`). Concurrent claims yield exactly 1 winner and `409 LEASE_CONFLICT` for losers. Default TTL: `900s` (range `60..3600s`). |
| **Renew (`action: "RENEW"`)** | MUST pass exact `leaseId` matching `activeLease.leaseId` AND `context.accountId === activeLease.holderAccountId` AND `now <= activeLease.expiresAt`; else `409 LEASE_MISMATCH` / `409 LEASE_EXPIRED`. |
| **Release (`action: "RELEASE"`)** | MUST pass exact `leaseId` matching `activeLease.leaseId` AND (`context.accountId === activeLease.holderAccountId` OR Jira Project Admin); sets `activeLease = null`. |
| **Builder submits Evidence** | **MANDATORY** valid, unexpired Builder `leaseId` matching `activeLease` and `context.accountId` (no optional bypass). On successful state transition (whether pre-check passes, rejects, or escalates), **atomically release `activeLease = null`** in the same conditional transaction so Verifier or next Builder can claim immediately without waiting for TTL expiry. |
| **Verifier submits Verdict (MCP)** | **MANDATORY** valid, unexpired Verifier `leaseId` matching `activeLease` and `context.accountId`. On successful state transition (`VERIFIED_READY_FOR_DONE`, `DEMO_LOGICAL_VERIFIED`, `CHANGES_REQUESTED`, or `ESCALATED`), **atomically release `activeLease = null`** in the same transaction. |
| **Verifier submits Verdict (Jira UI)** | Rejected (`409 LEASE_CONFLICT`) if a different Verifier holds an unexpired lease; on successful transition, **atomically clears `activeLease = null`**. |
| **Lease Expired** | Any submission referencing an expired lease is rejected with `409 LEASE_EXPIRED`. |
| **Contract Amendment** | Immediately invalidates and clears `activeLease = null`. |
| **Cross-Project Move** | Immediately invalidates and clears `activeLease = null`. |
| **Entering `ESCALATED`** | Atomically releases `activeLease = null` and blocks all subsequent automatic claims (`409 RETRY_LIMIT_ESCALATED`). |

## 3. State Transitions & Invalidation Rules
- **Contract Registration (`UNINITIALIZED -> CONTRACT_LOCKED`):** Locks `contractVersion = 1`, `contractHash`, `sourceDescriptionHash`, `protectionMode`.
- **Contract Amendment (`ANY tracked -> CONTRACT_LOCKED`):** Increments `contractVersion`, recomputes hashes, moves `activeApproval` (if any) to `historicalApprovals` (`invalidatedReason: "CONTRACT_AMENDED"`), sets `activeApproval = null` and `demoVerification = null`, clears `activeLease = null`, resets `remediationAttempts = 0`.
- **Evidence Submission (`CONTRACT_LOCKED | EVIDENCE_REJECTED_PRECHECK | CHANGES_REQUESTED | VERIFIED_READY_FOR_DONE | DEMO_LOGICAL_VERIFIED -> ...`):**
  - Requires exact `contractVersion` and `contractHash` match (`409 STALE_CONTRACT_VERSION`).
  - Immediately invalidates prior `activeApproval` / `demoVerification` (moves prior `activeApproval` to `historicalApprovals` with `invalidatedReason: "NEW_EVIDENCE_RUN"`).
  - Runs `antiGamingEngine`. If rejected: increments `remediationAttempts`; if `>= maxRemediationAttempts` -> `ESCALATED` with `escalationReport`, else `EVIDENCE_REJECTED_PRECHECK` + `PENDING` Outbox items. If passed -> `AWAITING_INDEPENDENT_VERIFICATION`.
- **Verdict Recording (`AWAITING_INDEPENDENT_VERIFICATION -> ...`):**
  - Must match exact `latestRunNumber`, `runId`, `contractVersion`, `contractHash`, `gitCommitSha`, and current `projectId` (else `409 STALE_RUN_VERDICT`).
  - Conditional transaction asserts `version` AND `lifecycleState === "AWAITING_INDEPENDENT_VERIFICATION"` (concurrent second verdict -> `409 CONCURRENT_STATE_CONFLICT`).
  - **Complete E2 PASS Requirements:** To record a passing verdict, ALL of the following are mandatory:
    1. Every single locked `REQ-id` (100% coverage) has an explicit verdict entry with `status === "PASS"` and non-empty verification note (>= 15 chars).
    2. `reproductionCommand` is non-empty, `reproductionExitCode === 0`, and `reproductionSummary` is non-empty (>= 20 chars).
    3. Verdict `gitCommitSha` exactly matches Run #N's `gitCommitSha`.
  - If all pass:
    - In `STRICT_AUTHENTICATED`: transition to **`VERIFIED_READY_FOR_DONE`**, write `activeApproval` (`trustLevel: "E2"`), queue non-blocking audit comment / sub-task closure in `sideEffectOutbox`.
    - In `DEMO_SANDBOX`: transition to **`DEMO_LOGICAL_VERIFIED`**, write `demoVerification` (`activeApproval` remains `null`).
  - If any REQ is `FAIL` or `INCOMPLETE` (or `reproductionExitCode !== 0`): increment `remediationAttempts`; if `>= maxRemediationAttempts` -> `ESCALATED`, else `CHANGES_REQUESTED` + `PENDING` Outbox items.

## 4. Deterministic Pre-Check Rules (`antiGamingEngine.ts`)
1. **Binding Integrity:** Non-empty `repoId`, 40-char lowercase hex `gitCommitSha`, matching `contractVersion` & `contractHash`, valid `runId`.
2. **100% Requirement Coverage:** Every locked `REQ-id` present (`MISSING_REQUIREMENT_COVERAGE`).
3. **Test Execution Integrity:** Non-empty `testCommand`, `exitCode === 0`, `testsPassed >= 1`, `testsFailed === 0`, `testsSkipped === 0` (`INVALID_TEST_EVIDENCE`).
4. **Premature-Stop / Stub Detection:** Rejects `TODO`, `FIXME`, `not implemented`, `placeholder`, `mocked only`, `skipped for now`, `left as future work`, `unable to verify`, or bare claims < 25 meaningful chars (`PREMATURE_STOP_DETECTED`).
5. **Artifact Format Integrity (Explicitly E1 Only):** Non-empty `changedFiles[]` (<= 100), valid 64-char lowercase hex `logSha256`, non-empty `testOutputExcerpt` (<= 4,000 chars). Explicitly labeled as E1 format validation, NOT execution proof.
6. **Secret-Leak Guard:** Deterministic regex + entropy scan rejecting and stripping any raw secrets (`SECRET_LEAK_BLOCKED`).
