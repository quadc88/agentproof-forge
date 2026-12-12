# PRODUCT.md — AgentProof Unified Product Specification (V1.2.1 — FROZEN)

## 1. Mission
**AgentProof** is a deterministic **Multi-Agent Delivery Evidence, Independent Verification, and Auto-Remediation Control Plane** built natively inside Jira Cloud with Atlassian Forge and `rovo:mcp`.

It resolves six concrete failures of AI-assisted software delivery:
1. Coding agents stopping prematurely (`TODO`, skipped tests, partial requirement coverage).
2. Passing unit tests that do not verify business acceptance criteria.
3. Unverifiable self-reported "Done" claims lacking artifact and commit bindings.
4. Self-certification bias (a coding agent approving its own work).
5. Humans forced to act as manual copy-paste relays between Builder and Verifier agents.
6. Closing Jira issues without server-verified acceptance state.

## 2. Evidence Trust Levels & Honesty Boundary
Every evidence record, UI badge, and exported Acceptance Record MUST display its exact trust level and MUST NOT claim cryptographic proof of external execution:

| Level | Label | Exact Meaning & Trust Boundary | Active in V1.2.1? |
| :--- | :--- | :--- | :--- |
| **E1** | `E1: Builder-Reported` | Structured submission from an authenticated Builder bound to `contractVersion`, `contractHash`, `repoId`, full 40-char `gitCommitSha`, `runId`, and `submitterAccountId`. Passing syntax/digest validation does **not** prove tests actually executed. | Yes (input stage only; never unlocks official Done Gate) |
| **E2** | `E2: Independently Reproduced` | Verified by a separate authenticated, authorized Verifier (`verifierAccountId !== submitterAccountId`) who independently inspected the exact `gitCommitSha`, reproduced acceptance checks (`reproductionExitCode === 0`), and adjudicated 100% of locked requirements `PASS`. **Trust Boundary:** `E2` proves a second authenticated identity performed review and reported independent reproduction; Forge itself does not cryptographically prove execution on an external computer. | Yes (required for official `VERIFIED_READY_FOR_DONE`) |
| **E3** | `E3: Trusted CI Attestation` | Signed provenance from a trusted external CI/CD runner. | Reserved for post-contest V2 (never emitted in V1.2.1) |

## 3. Strict Isolation: Formal Mode vs. Demo Sandbox Mode
Formal Mode and Demo Sandbox Mode are strictly isolated at contract registration and terminate in **different lifecycle states**:

| Capability | Formal Mode (`STRICT_AUTHENTICATED`) | Demo Mode (`DEMO_SANDBOX`) |
| :--- | :--- | :--- |
| Same Atlassian account as Builder & Verifier | **FORBIDDEN** (`403 SELF_CERTIFICATION_FORBIDDEN`) | Allowed (explicitly marked `LOGICAL_SEPARATION_ONLY`) |
| Auto-remediation sub-tasks & 5-attempt cap | Supported | Supported |
| Real Git & test execution via Runner | Supported | Supported |
| Terminal verified state | **`VERIFIED_READY_FOR_DONE`** | **`DEMO_LOGICAL_VERIFIED`** (never `VERIFIED_READY_FOR_DONE`) |
| Authenticated Independent Verification (`E2`) | Supported | **NOT SUPPORTED** |
| Unlock official Jira `Done` Workflow Validator | Supported | **FORBIDDEN** (always rejected by official gate) |
| Official Server-Generated Acceptance Record | Supported | **FORBIDDEN** |
| Watermarked Non-Authoritative Demo Record | N/A | Supported (explicit non-authoritative banner) |
| Downgrade an existing `STRICT_AUTHENTICATED` issue | **IMPOSSIBLE** (immutable invariant) | N/A |

## 4. Contest Scope & Priority Freeze (Target Ready Date: 2026-12-20)

### Priority `P0` (Mandatory Release-Blocking Core)
1. Real Forge deployment (`Runs on Atlassian`, zero external egress, zero Forge LLM, zero `licensing`) + live `rovo:mcp` dual-account OAuth 2.1 connectivity.
2. Authenticated Separation of Duties + Operation-Level Authorization (`specs/SECURITY.md`).
3. Authoritative Forge Custom Entity Store keyed by immutable `issueId`/`projectId` + conditional transactions + non-authoritative Jira Issue Property projection + bounded object sizes (< 240 KiB).
4. Deterministic E1 submission, Anti-Gaming pre-check, complete E2 independent reproduction verdict, contract/evidence invalidation on change or cross-project move.
5. Mandatory atomic Lease lifecycle, authenticated idempotency, `remediationId` + `UNKNOWN`/`RECONCILIATION_ANOMALY` Outbox recovery, and 5-attempt cap -> `ESCALATED`.
6. Function-based `jira:workflowValidator` enforcement (including live transition/description drift detection).
7. **Level 1 Protocol Runner** (`reference-runner/` + `demo-target-repo/`): deterministic local runner executing real Git commits, real failing/passing tests, and live dual-account `rovo:mcp` closed loop.

### Priority `P1` (Mandatory Complete Judge Experience)
1. `jira:issuePanel` (UI Kit): authoritative state badge (distinct `VERIFIED_READY_FOR_DONE` vs `DEMO_LOGICAL_VERIFIED`), trust level (`E1`/`E2`), requirement-by-requirement matrix, lease & Outbox status, authorized human Verifier controls, one-click Acceptance Record copy.
2. Server-generated Acceptance Record export (Markdown + JSON) with explicit trust boundary statement and Official vs. Demo distinction.
3. `jira:projectPage` (UI Kit): compact Project Control Tower (status summary, tracked issues, active leases, open remediations, project role/policy admin panel).

### Priority `P1+` (Executed Immediately After All Mandatory `P0` and `P1` Gates Pass)
1. **Level 2 Autonomous Agent Runner**: thin local wrapper invoking real `codex exec` Builder and Verifier sessions with `skill.md` against `demo-target-repo/` and live dual-account MCP, stopping cleanly on `VERIFIED_READY_FOR_DONE`, `ESCALATED`, or hard blocker.

### Priority `P2` (Post-Contest V2 — Strictly Out of Scope for Contest)
- Native Confluence auto-publishing, `E3` CI/CD webhook attestation, advanced analytics dashboards, visual polish beyond clean UI Kit defaults, and Level 3 Enterprise Orchestrator.
