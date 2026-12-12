# ACCEPTANCE.md — Platform Probes, Security Tests & Release Integrity (V1.2.1 — FROZEN)

## 1. Acceptance Integrity Rule (Binding)
- An unverified or failed P0 platform probe or mandatory acceptance test MUST remain explicitly **`BLOCKED`** in `execution/STATE.json` and `execution/BLOCKERS.json` unless an authorized human scope exception is recorded.
- Documenting a platform limitation alone NEVER counts as passing a mandatory acceptance gate.
- In-memory mock tests are required for rapid regression coverage, but platform-dependent claims (`P-01..P-06b`, Custom Entity concurrency, function Workflow Validator, cross-project permission checks, and Jira Outbox integration) MUST be verified against a real Atlassian Forge environment under `evidence/platform-probe/`, `evidence/live-tests/`, and `evidence/security-tests/`.

## 2. Stage 1 vs. Stage 3 Live Platform Probe Gates

### Stage 1 Gates (Non-Production Dev Site — Required Before Stage 2)
Save all raw logs and verification reports in `evidence/platform-probe/`:
- **`P-01` Sandbox, Eligibility & Quota Check:** Minimal Forge app deployed to real dev site (`forge site provision`); `forge eligibility` confirms `Runs on Atlassian` with zero `external.fetch`, zero `licensing`, zero Forge LLM; confirm SDK schemas, Custom Entity type mappings, 240 KiB constraints, and zero unexpected Forge billing triggers in `sdk-notes.md`.
- **`P-02` Dual-Account External MCP:** External MCP enabled in Atlassian Admin; **Account A** and **Account B** connect via OAuth 2.1 to `https://mcp.atlassian.com/forge/<APP_UUID>` and execute live `asUser()` calls returning distinct `context.accountId` values.
- **`P-03` Real Custom Entity Conditional Transaction:** Live concurrency test proving two simultaneous writes against the same `ap-issue-state` `version` yield exactly 1 commit and 1 conflict error in real Forge Custom Entity Store.
- **`P-04` Live Function-Based Workflow Validator:** Attach `jira:workflowValidator` function to `Done` transition on test project and verify live:
  1. Reads authoritative Custom Entity Store cleanly within Forge timeout limits.
  2. Directly modifying or deleting `agentproof_projection` Jira Issue Property does **NOT** unlock `Done`.
  3. Modifying Jira `description` after verification (and during transition screen, if applicable) is detected and blocks `Done`.
- **`P-05` Live Operation-Level Permission Check:** Live `asUser()` `/rest/api/3/mypermissions` verification across a privileged account and a restricted account (`BROWSE_PROJECTS` vs `EDIT_ISSUES`/`CREATE_ISSUES`/`TRANSITION_ISSUES`/`ADMINISTER_PROJECTS`).
- **`P-06a` Distribution Prerequisites Check (Stage 1 — NO Production Deploy):** Verify `manifest.yml` compliance (`no licensing`, `no external.fetch`, Jira-only compatibility, valid `app.rovo`), Developer Console prerequisites, and readiness for Stage 3 Sharing activation — WITHOUT executing an unauthorized `production` deploy.

### Stage 3 Gate (Authorized Production Release — Human Gate 2)
- **`P-06b` Production Sharing & Clean-Site Install:** After explicit human authorization and independent GPT review sign-off, deploy to `production`, enable Sharing installation link, and verify 1-click installation + core walkthrough on a separate clean Jira site.

## 3. Mandatory Automated, Adversarial & Live Test Matrix (`T-01`..`T-20`)

| Test ID | Scenario | Expected Verified Outcome | Evidence Scope |
| :--- | :--- | :--- | :--- |
| **T-01** | Same authenticated `accountId` submits Run #1 as `"codex-builder"`, then attempts approval via MCP or UI as `"claude-verifier"` | Rejected with `403 SELF_CERTIFICATION_FORBIDDEN`. | Unit + Live |
| **T-02** | Authenticated user NOT in `verifierAccountIds` attempts UI or MCP approval | Rejected with `403 UNAUTHORIZED_AGENTPROOF_ROLE`. | Unit + Live |
| **T-03** | User with `BROWSE_PROJECTS` only attempts contract edit, role change, or remediation creation | Operation-level rejection with `403 UNAUTHORIZED_JIRA_PERMISSION`. | Unit + Live |
| **T-04** | Authorized user attempts to downgrade a `STRICT_AUTHENTICATED` issue to `DEMO_SANDBOX` (or toggles project demo mode) | Rejected (`403 DEMO_DOWNGRADE_FORBIDDEN`); existing issue remains `STRICT_AUTHENTICATED`. | Unit + Integration |
| **T-05** | `DEMO_SANDBOX` issue completes single-account logical loop | Terminates strictly in `DEMO_LOGICAL_VERIFIED` (never `VERIFIED_READY_FOR_DONE`); official `Done` Workflow Validator **BLOCKS** transition; export returns watermarked non-authoritative demo record only. | Unit + Live |
| **T-06** | `agentproof_projection` Jira Issue Property is directly modified (`readyForDone: true`) or deleted via Jira REST API | Authoritative Forge Custom Entity unaffected; official `Done` Workflow Validator still **BLOCKS** transition. | Integration + **Live** |
| **T-07** | Two Builders concurrently call `claim-agent-task` on the same issue | Exactly 1 acquires lease; second receives `409 LEASE_CONFLICT`. | Integration + **Live** |
| **T-08** | Lease lifecycle closure: (a) submission without valid/matching `leaseId` or with expired lease; (b) `RENEW`/`RELEASE` with wrong `leaseId`; (c) Builder submits evidence -> Verifier immediately claims without waiting for TTL; (d) Contract amendment / `ESCALATED` clears active lease | (a) Rejected (`409 LEASE_EXPIRED` / `409 LEASE_MISMATCH`); (b) Rejected; (c) Builder lease atomically released on transition; (d) All leases invalidated immediately. | Unit + Integration |
| **T-09** | Authenticated idempotency: (a) Account A replays same `idempotencyKey` + payload; (b) Account A replays same key with mutated payload; (c) Account B uses Account A's `idempotencyKey`; (d) Account A loses permission then replays old `idempotencyKey` | (a) Returns exact cached response without duplicate mutation; (b) `409 IDEMPOTENCY_KEY_CONFLICT`; (c) Isolated by `accountId` (no cross-user cache leak); (d) Authz rechecked first -> `403` rejected. | Unit + Integration |
| **T-10** | Delayed `PASS` verdict arrives for Run #1 after Run #2 was submitted | Rejected with `409 STALE_RUN_VERDICT`. | Unit + Integration |
| **T-11** | Contract requirements or Jira `description` changed AFTER `VERIFIED_READY_FOR_DONE` (including edit during transition) | Prior approval moved to `historicalApprovals` / drift detected; `Done` Workflow Validator immediately **BLOCKS**. | Integration + **Live** |
| **T-12** | Protected verified issue is moved from Project A to Project B (`issueKey` and `projectId` change) | Lookup by immutable `issueId` succeeds; authorization rechecked against Project B; prior formal approval invalidated; `Done` Gate **BLOCKS** until re-verified under Project B roles. | Unit + Integration |
| **T-13** | Builder submits syntactically valid but fabricated `logSha256` without running real checks; or Verifier attempts `PASS` with incomplete REQ coverage or non-zero `reproductionExitCode` | Fabricated digest stays `E1` only (never unlocks Done) and fails independent Verifier reproduction; incomplete/failed E2 PASS rejected with `422 INCOMPLETE_E2_VERDICT`. | Unit + Integration |
| **T-14** | Jira Create Issue times out / returns 5xx AFTER Jira created `FIX-101`, OR Forge crashes leaving expired `DISPATCHING`; subsequent `reconcile-remediations` runs while JQL temporarily returns 0 results | Expired `DISPATCHING` recovers to `UNKNOWN`; empty JQL poll **NEVER** auto-creates `FIX-102`; if next poll finds `FIX-101`, transitions `UNKNOWN -> CREATED`; if 3 polls still return 0, escalates to `MANUAL_RECOVERY_REQUIRED`; if JQL finds `>1` issues, transitions to `RECONCILIATION_ANOMALY`. | Unit + Integration |
| **T-15** | Jira API writes fail during remediation creation, linking, audit comment, or sub-task closure | Authoritative Forge state remains intact; Outbox tracks `FAILED_RECOVERABLE`/`UNKNOWN`; non-blocking comment/close failures recorded in `sideEffectOutbox` without corrupting verification state. | Unit + Integration |
| **T-16** | User without access to restricted Project B requests Project B evidence via MCP or UI | `asUser()` Jira browse check fails first -> rejected with zero KVS data leaked. | Integration + **Live** |
| **T-17** | Issue reaches `maxRemediationAttempts` (5) failures | Enters `ESCALATED`, releases lease, persists `escalationReport`, rejects further auto-claims (`409 RETRY_LIMIT_ESCALATED`). | Unit + Integration |
| **T-18** | Payload size, secret-leak & prompt-injection boundaries | Oversized inputs/entities rejected cleanly below 240 KiB; raw secrets stripped & blocked (`422 SECRET_LEAK_BLOCKED`); MCP responses frame Jira descriptions as untrusted data. | Unit |
| **T-19** | Static Manifest & Policy Audit | Zero `external.fetch`, zero `remotes`, zero `licensing`, zero Forge LLM imports, valid `app.rovo` (`keywords` <= 50 chars), Jira-only compatibility, all 8 `rovo:mcp` tools wired & <= 85 words description. | Automated CI/Vitest |
| **T-20** | End-to-End Runners: **Level 1 (`P0` Mandatory)** & **Level 2 (`P1+`)** | Level 1 runs real Git/tests + dual-account live MCP loop with zero copy-paste relays (`evidence/live-tests/`); Level 2 runs `codex exec` Builder + Verifier loop cleanly after P0+P1 pass. | **Live** |
