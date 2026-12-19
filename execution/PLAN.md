# PLAN.md — AgentProof V1.2.1 Execution Roadmap (Target Ready: 2026-12-20)

**Stage 3 · Human Gate 2 · Codegeist 2026 submission materials ready**

Codegeist deadline **2026-12-22 12:00 PM PT**. Production 2.0.0 deployed from clean main e9119eb after lint passed. Runs on Atlassian eligible. All five indexes ACTIVE. See [production evidence](../evidence/production-release/).

**CONTEST-01**. The operator authorized one production deployment for Codegeist 2026 submission only. V1.2.1 standards remain unchanged. R02–R05 live checks, T-19 standalone SDK schema compatibility (SDK-01) and non-judge P1 UI checks remain BLOCKED and deferred.

**PROC-DEV-01 · operator approved.** Production 2.0.0 deployment and the APCLEAN walkthrough preceded final independent GPT sign-off. The post-deployment review of bd059237 returned APPROVED_WITH_PROCESS_DEVIATION for Codegeist 2026 only. Full V1.2.1 P-06b remains BLOCKED because pre-deployment sign-off was absent. R02–R05 live gaps, T-19 standalone SDK schema bug (SDK-01), remaining P1 UI and Level 2 orchestration are deferred to V2.

The [production walkthrough](../evidence/production-release/review.md) passed under CONTEST-01. The operator’s [post-walkthrough check](../evidence/production-release/usage-post-walkthrough-2026-12-18.json) confirmed $0 extra usage and $0 forecast on 18 December 2026 at 11:51 MYT. The dated walkthrough report predates this review decision.

`readyForContestSubmission: true` applies to the [contest materials](SUBMISSION.md). The operator must upload the video and authorize the final Devpost submission. Nothing has been submitted.

Architect/PM closed development for Codegeist. R01–R05 local regression PASS and R01 observable live PASS. R02–R05 live closure and hidden remote-row checks are deferred and unverified. Forge CLI has no supported remote single-row entity reader. M2.8 (Level 2, P1+) moves to post-contest V2. See the [handoff](HANDOFF.md) for audit evidence and SDK-01. Earlier development window instructions are historical.

## Stage 1 — Live Platform Probe (Non-Production Dev Site)
Development 2.2.0 passed P-02 through P-05. Development 3.2.0 was installed under COST-01, SDK-01 and SEQ-02. Stored policy v3, both profiles and Level 1 passed. See [remaining checks](HANDOFF.md). Distribution prerequisites move to Stage 3 without waiver.
- [ ] **M1.1 [P0]** Query Forge MCP Server & inspect `@forge/*` `.d.ts` types (Custom Entity types/transactions, 240 KiB limits, `rovo:mcp`, `app.rovo`, function `jira:workflowValidator`, Forge quotas); log in `evidence/platform-probe/sdk-notes.md`.
- [ ] **M1.2 [P0]** Scaffold minimal compilable Forge probe app + static manifest check (`T-19`); pass `typecheck`, `test`, `forge lint`.
- [x] **M1.3 [HUMAN GATE 1]** Provision dev site (`forge site provision`), configure Account A & Account B, deploy probe to `development`, enable External MCP in Atlassian Admin, complete dual-account OAuth 2.1 consent.
- [ ] **M1.4 [P0]** Execute live probes `P-01`..`P-05` + `P-06a` (distribution prerequisites ONLY — NO `production` deploy); save raw evidence in `evidence/platform-probe/`. Proceed to Stage 2 only when all Stage 1 gates pass (or authorized scope exception is recorded).

SEQ-01 (operator approved 2026-12-15) permits independent Stage 2 code and local tests while Stage 1 live gates remain blocked. No acceptance criteria changed.

## Stage 2 — Autonomous MVP Development (`P0` -> `P1` -> `P1+`)
[Local tests](../evidence/unit-tests/product-local.txt) and [integration results](../evidence/integration-tests/handlers-local.txt) cover M2.1–M2.7 locally. Checkboxes for implementation alone do not grant acceptance. MCP-10 is approved and covered by [local integration tests](../evidence/integration-tests/resumed-local.txt). Restricted-project isolation passed on APISO-1. Standalone SDK compatibility and three browser checks remain BLOCKED.

### Track A: `P0` Mandatory Core & Level 1 Runner
- [x] **M2.1 [P0]** Implement `src/types/protocol.ts` and pure deterministic core (`adfParser`, `contractExtractor`, `antiGamingEngine`, `stateMachine`, `recordBuilder`, payload size guards).
- [x] **M2.2 [P0]** Implement Custom Entity Store repository (`entityStore.ts` keyed by immutable `issueId`/`projectId`), atomic authenticated `idempotencyService.ts`, closed Lease manager, and `outboxReconciler.ts` (`DISPATCHING` expiry -> `UNKNOWN`, JQL polling without blind retry, `RECONCILIATION_ANOMALY`, `MANUAL_RECOVERY_REQUIRED`).
- [x] **M2.3 [P0]** Implement operation-level `authzService.ts` (`asUser()` `/mypermissions` + `ap-project-config`), cross-project move detection/invalidation, and `jiraClient.ts`.
- [x] **M2.4 [P0]** Implement all 8 `rovo:mcp` handlers (`mcpActions.ts`) + function-based `jira:workflowValidator` (`workflowValidator.ts`).
- [ ] **M2.5 [P0]** Implement & pass complete Vitest suite covering `T-01`..`T-19`; save raw reports to `evidence/unit-tests/` and `evidence/integration-tests/`.
- [x] **M2.6 [P0]** Build `demo-target-repo/` and **Level 1 Protocol Runner** (`reference-runner/`); deploy to dev site, execute live dual-account end-to-end & security tamper suite (`T-01`, `T-02`, `T-03`, `T-05`, `T-06`, `T-07`, `T-11`, `T-16`, `T-20 Level 1`), and save raw logs to `evidence/live-tests/` and `evidence/security-tests/`.

### Track B: `P1` Mandatory UI & Exports
- [ ] **M2.7 [P1]** Implement Forge UI Kit `issuePanel.tsx` (distinct Formal vs Demo badges, E1/E2 matrix, Lease/Outbox status, authorized human Verifier controls, one-click Acceptance Record copy), `projectBoard.tsx` (Control Tower + Project Admin role/demo config), and `skill.md` + `README.md`; verify live in dev site.

### Track C: `P1+` Autonomous Agent Runner (Live only after P0 and P1 pass)
- [ ] **M2.8 [P1+] — Deferred to post-contest V2.** Implement **Level 2 Autonomous Agent Runner** (`codex exec` + `skill.md` Builder/Verifier loop against `demo-target-repo/` and live dual-account MCP); execute & save raw transcript to `evidence/live-tests/level2-runner.log`.

## Stage 3 — Independent Acceptance & Authorized Submission
- [x] **M3.1** Prepare [handoff](HANDOFF.md), [review brief and evidence bundle](REVIEW.md) for independent GPT audit. The contest review of bd059237 is complete.
- [ ] **M3.2** [R1](R1.md) corrections and local regression checks complete. Conditional development approval received. Revised UI and [Level 2](LEVEL2.md) implemented and tested locally under sprint authorization. Independent review permits bounded development validation preparation only. See the [candidate checklist](HANDOFF.md). Live acceptance remains BLOCKED.
- [ ] **M3.3 [HUMAN GATE 2 — `P-06b`]** Production deployment, Sharing link installation and core walkthrough completed. Contest review complete under PROC-DEV-01. Operator video upload and final submission authorization remain open.

## Bounded development validation · 2026-12-16

Candidate 1ef6b2b received conditional validation approval. [Authenticated preflight and rollback build](../evidence/development-validation/README.md) succeeded. The single upgrade remains unused pending current cost evidence. [Handoff](HANDOFF.md) separates expired MCP sessions, read-only browser verification, fresh-fixture R1 authorization and deferred Level 2. SDK-01, COST-01 and SEQ-02 remain unchanged.

## OAuth reliability follow-up · subsequent development

Both renewed identities were verified on development 3.2.0. The current client requests offline_access but deliberately discards refresh tokens. Evaluate provider-issued refresh support separately. Require explicit approval for persistent token custody, per-profile secure storage, a single refresh writer per profile, atomic rotation, expiry and revocation handling, exact scope and issuer checks, and independent identity verification after renewal. Never log tokens or share them with the runner roles. Keep manual consent as the fallback on actual expiry or revocation. Do not change the reviewed application or authentication policy in this checkpoint.

## Development 3.3.0 · 2026-12-16

The single authorized upgrade was consumed. [Read-only verification](../evidence/development-validation/upgrade/README.md) passed against the existing installation. Preserve the verified checkpoint and use the [remaining checklist](HANDOFF.md). No additional deployment, live mutation or real agent execution is authorized.

## R1 final live window

Bounded authorization received for APTEST and APISO. [Window status and control limits](../evidence/r1-live/README.md) and [remaining operator checklist](HANDOFF.md) supersede the earlier request for a fixture grant. Preserve the consumed deployment limit, all five unresolved live findings and remaining P0/P1 gates.

Window closed at 60 calls. [Live results](../evidence/r1-live/window-20261216/README.md) supersede the pending cost gate. No further live authority.

Browser consolidation on 2026-12-16 supersedes earlier blank-panel and copy checks. [Release checklist](HANDOFF.md) and [remaining live assertions](R1-REMAINING.md) govern further work. The proposed budget is unapproved.

[Development instrumentation](R1-CANDIDATE.md) compiled locally with an unbound review build and an independently staged clean restoration. The accepted preparation plan grants no live operations pending actual implementation review, fresh cost checks and authorization.

The [reviewed implementation](../evidence/r1-final/prewindow.json) received conditional approval. Fresh Developer Console usage is the outstanding entry condition for the consolidated window. See [handoff](HANDOFF.md).

A [standalone clean restoration watchdog](../scripts/r1-closeout/README.md) has been rehearsed offline. Launch only in the authorized window and require its interlock before bound deployment. No live acceptance credit.
