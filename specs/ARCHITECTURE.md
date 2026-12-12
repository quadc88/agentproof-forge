# ARCHITECTURE.md — AgentProof Technical Architecture (V1.2.1 — FROZEN)

## 1. Trust Boundary & Zero-Egress Design
- **Inside Atlassian Forge (Authoritative Control Plane):**
  - Runtime: latest supported Forge Node runtime (`nodejs22.x` / verified via Forge MCP Server).
  - Compatibility: **Jira Cloud only** (`read:jira-work`, `write:jira-work`, `storage:app`).
  - Zero `permissions.external.fetch`, zero `remotes`, zero Forge LLM calls, zero `licensing`.
  - Mandatory `app.rovo` metadata block (`tag`, `description`, `keywords` <= 50 chars combined) for Jan 5, 2027 compliance.
  - Verify actual Forge free-tier quotas and confirm zero unexpected billing triggers in `evidence/platform-probe/sdk-notes.md`.
- **Outside Forge (Local Optional Execution Layer):**
  - `reference-runner/` and `demo-target-repo/` run strictly on the operator's local environment using authorized CLI credentials and Atlassian's official MCP endpoint (`https://mcp.atlassian.com/forge/<APP_UUID>`). Forge never initiates outbound connections.

## 2. Stable Persistent Identifiers (Immutable IDs vs. Mutable Keys)
Jira `issueKey` and `projectKey` change when issues move across projects or projects are renamed.
- **Persistent Primary Keys:** Always use immutable Jira `issueId` and `projectId` in Forge Custom Entity Store, idempotency keys, lease bindings, and approval bindings.
- **Display & Query Metadata:** Store `issueKey` and `projectKey` strictly as mutable display metadata refreshed on Jira API resolution.
- **Input Resolution Rule:** Every MCP tool or UI resolver accepting `issueKeyOrId` MUST first resolve the issue via `api.asUser().requestJira('/rest/api/3/issue/{issueKeyOrId}?fields=project,summary,description,status,issuetype')` to obtain canonical `{ issueId, issueKey, projectId, projectKey }` BEFORE reading or writing Custom Entity Store.
- **Cross-Project Move Invalidation:** Whenever `resolved.projectId !== storedState.projectId`:
  1. Re-evaluate all authorization rules against the **new** `projectId`'s `ap-project-config`.
  2. Immediately invalidate any active formal approval (move `activeApproval` to `historicalApprovals` with `invalidatedReason: "PROJECT_MOVED"`, set `activeApproval = null`), invalidate any `activeLease`, update stored `projectId`/`projectKey`/`issueKey`, and transition `VERIFIED_READY_FOR_DONE` back to `CONTRACT_LOCKED` (requiring re-verification under the new project's authorized roles).

## 3. Authoritative Storage: Forge Custom Entity Store & 240 KiB Bounds
Plain KVS `kvs.transact()` does NOT support conditional checks. AgentProof MUST declare **Custom Entities** in `manifest.yml` (`app.storage.entities`) and use Custom Entity conditional transactions enforcing monotonic `version` checks. Exact attribute type mappings (arrays, nested objects, null/optional handling) MUST be validated against Forge MCP docs and verified live in Stage 1 (`P-03`).

### Hard Payload & Storage Size Bounds (Enforced in Code to Stay Safely Below 240 KiB/Entity)
| Field / Collection | Hard Cap | Enforcement Behavior |
| :--- | :--- | :--- |
| Requirements per contract (`requirements[]`) | Max **25** items; each description <= **500** chars | Reject with `400 PAYLOAD_LIMIT_EXCEEDED` |
| `changedFiles[]` per Run | Max **100** paths; each path <= **260** chars | Reject with `400 PAYLOAD_LIMIT_EXCEEDED` |
| `testOutputExcerpt` per Run | Max **4,000** chars | Reject or deterministically truncate with `truncated: true` marker |
| `requirementProofs[]` / `verdicts[]` note per REQ | Max **1,000** chars each | Reject with `400 PAYLOAD_LIMIT_EXCEEDED` |
| `historicalApprovals[]` retained inside `ap-issue-state` | Max **20** latest compact summaries (FIFO archive cap) | Keep `ap-issue-state` well under 40 KiB |
| `outbox[]` entries per `ap-issue-state` | Max **50** entries total (bounded by 5 attempts x max 10 active fix items per cycle) | Cap per-run spawned remediations at **10** (excess rolled into 1 summary remediation) |
| Full E1/E2 Run payload | Stored in separate `ap-evidence-run` entity per Run (`${issueId}#run#${runNumber}`) | Prevents unbounded growth on `ap-issue-state` |
| Total serialized entity size pre-write guard | Assert `Buffer.byteLength(JSON.stringify(entity), 'utf8') <= 180_000` (180 KiB safety ceiling below 240 KiB limit) | Fail cleanly with `422 ENTITY_SIZE_LIMIT_EXCEEDED` before storage write |

### Entity Definitions
1. **`ap-project-config`** (Key: `projectId`)
   - `projectId`, `projectKey`
   - `builderAccountIds[]`, `verifierAccountIds[]`, `contractAdminAccountIds[]`
   - `demoModeEnabled` (default `false`; permits creating NEW `DEMO_SANDBOX` issues only)
   - `maxRemediationAttempts` (default `5`, bounds `1..10`)
   - `version`, `updatedByAccountId`, `updatedAt`

2. **`ap-issue-state`** (Key: `issueId`) — *Authoritative Acceptance Record*
   - `issueId`, `issueKey`, `projectId`, `projectKey`
   - `protectionMode: "STRICT_AUTHENTICATED" | "DEMO_SANDBOX"` (**immutable once locked as `STRICT_AUTHENTICATED`**)
   - `lifecycleState`: `"UNINITIALIZED" | "CONTRACT_LOCKED" | "EVIDENCE_REJECTED_PRECHECK" | "AWAITING_INDEPENDENT_VERIFICATION" | "CHANGES_REQUESTED" | "VERIFIED_READY_FOR_DONE" | "DEMO_LOGICAL_VERIFIED" | "ESCALATED"`
   - `contract`: `{ version, contractHash, sourceDescriptionHash, derivedFromDescription, requirements[], lockedByAccountId, lockedAt }`
   - `activeLease`: `{ leaseId, role, holderAccountId, holderAgentLabel, acquiredAt, expiresAt } | null`
   - `latestRunNumber`, `remediationAttempts`
   - `activeApproval`: `{ approvalId, trustLevel: "E2", contractVersion, contractHash, runNumber, runId, repoId, gitCommitSha, builderAccountId, verifierAccountId, projectId, approvedAt } | null` (**always `null` in `DEMO_SANDBOX`**)
   - `demoVerification`: `{ demoRecordId, contractVersion, contractHash, runNumber, runId, repoId, gitCommitSha, actorAccountId, verifiedAt } | null` (**used ONLY in `DEMO_SANDBOX`; never authorizes official Done Gate**)
   - `historicalApprovals[]` (capped <= 20; audit only, NEVER current authorization)
   - `outbox[]` (`RemediationOutboxItem[]`)
   - `sideEffectOutbox[]` (tracks non-blocking Jira comment / sub-task closure side effects with status `PENDING | DONE | FAILED_NONBLOCKING` so Jira write errors never corrupt authoritative state)
   - `escalationReport`: `{ reason, unresolvedReqs[], escalatedAt } | null`
   - `version` (monotonic integer enforced in every conditional transaction)

3. **`ap-evidence-run`** (Key: `${issueId}#run#${runNumber}`)
   - Immutable E1 submission (`runId`, `issueId`, `projectId`, `contractVersion`, `contractHash`, `repoId`, `gitCommitSha`, `submitterAccountId`, `builderAgentLabel`, `changedFiles[]`, `testCommand`, `exitCode`, `testsPassed`, `testsFailed`, `testsSkipped`, `logSha256`, `testOutputExcerpt`, `requirementProofs[]`), `precheckFindings[]`, and E2/Demo `verdict` (`verifierAccountId`, `verifierAgentLabel`, `reproductionCommand`, `reproductionExitCode`, `reproductionSummary`, `verdicts[]`, `recordedAt`).

4. **`ap-idempotency`** (Key: `${operation}#${scopeId}#${accountId}#${idempotencyKey}`)
   - `scopeId` is immutable `issueId` (or `projectId` for project-level config mutations).
   - Bound strictly to authenticated `context.accountId`.
   - Committed **atomically in the same Custom Entity conditional transaction** as the authoritative state mutation (`ap-issue-state` or `ap-project-config`).
   - Stores `{ operation, scopeId, accountId, requestHash, statusCode, responseJson, createdAt }`.

## 4. Non-Authoritative Jira Issue Property Projection
- Key: `agentproof_projection` (display/query convenience only).
- **Strict Invariant:** No security check, MCP tool, UI authorization decision, or `jira:workflowValidator` may EVER read `agentproof_projection` as authorization truth. Altering or deleting `agentproof_projection` MUST have zero effect on workflow enforcement.

## 5. Function-Based Jira Workflow Validator (`jira:workflowValidator`)
- Implemented as a **Forge function validator** (NOT an issue-property Jira expression).
- Must verify exact validator payload fields, return shape (`{ result: boolean, errorMessage?: string }`), and timeout behavior live in Stage 1 (`P-04`).
- **Fail-Closed Verification Algorithm:**
  1. Resolve immutable `issueId` and current `projectId` from validator payload.
  2. Read authoritative `ap-issue-state` by `issueId` from Forge Custom Entity Store.
  3. If entity does not exist (`UNINITIALIZED`), return `{ result: true }` (untracked issues unaffected).
  4. If `protectionMode === "DEMO_SANDBOX"` or `lifecycleState === "DEMO_LOGICAL_VERIFIED"`, return `{ result: false, errorMessage: "Demo-mode issues cannot unlock an official AgentProof Done Gate." }`.
  5. Verify project continuity: if `currentProjectId !== state.projectId`, return `{ result: false, errorMessage: "Issue moved across projects after verification. Re-verify under the new project's authorized roles." }`.
  6. Verify ALL authoritative formal acceptance invariants:
     - `lifecycleState === "VERIFIED_READY_FOR_DONE"`
     - `activeApproval !== null` AND `activeApproval.trustLevel === "E2"`
     - `activeApproval.contractVersion === contract.version` AND `activeApproval.contractHash === contract.contractHash`
     - `activeApproval.runNumber === latestRunNumber`
     - `activeApproval.projectId === currentProjectId`
     - `activeApproval.verifierAccountId !== activeApproval.builderAccountId`
     - Zero unresolved `outbox` items in `PENDING | DISPATCHING | UNKNOWN | RECONCILIATION_ANOMALY | MANUAL_RECOVERY_REQUIRED` for the current cycle.
  7. **Contract Drift & Transition-Screen Edit Detection:**
     - If `contract.derivedFromDescription === true`, inspect BOTH any `description` modified inside the transition screen payload (if provided by Forge validator event) AND live Jira issue `description` fetched via Jira REST API (`asApp()` inside validator only; return boolean/message only, never leak evidence).
     - Compute canonical `currentDescriptionHash`. If `currentDescriptionHash !== contract.sourceDescriptionHash`, return `{ result: false, errorMessage: "Contract drift detected: Jira requirements changed during or after verification. Re-lock contract and re-verify." }`.
  8. **Fail-Closed Catch:** Any storage exception, Jira API failure, or missing required validator field for a protected issue MUST return `{ result: false, errorMessage: "AgentProof could not verify authoritative acceptance state (fail-closed)." }`.
  9. **Acceptance Integrity:** If Stage 1 live testing proves Forge cannot execute any required validator step reliably (e.g., storage/REST restriction or timeout), `P-04` remains explicitly `BLOCKED` pending an authorized scope exception — never marked passing.

## 6. Reliable Remediation Outbox (No Blind Retry on Empty JQL)
Jira Create Issue is outside Forge's storage transaction, and Jira JQL search is **eventually consistent**.

- Deterministic `remediationId = sha256("${issueId}|v${contractVersion}|run${runNumber}|${reqId}").slice(0, 16)`.
- Every created Jira remediation issue carries unique label `ap-rem-${remediationId}`.
- **Outbox Item Fields:** `{ remediationId, reqId, runNumber, title, failureReason, passCriteria, status, subTaskKey?, matchedKeys[]?, dispatchedAt?, dispatchTimeoutSeconds: 120, reconcilePollCount, maxReconcilePolls: 3, lastError?, updatedAt }`.
- **Valid Outbox States:**
  - `PENDING` — Guaranteed not yet dispatched.
  - `DISPATCHING` — Dispatch in flight with timestamp `dispatchedAt`.
  - `CREATED` — Confirmed created with single `subTaskKey`.
  - `FAILED_RECOVERABLE` — Jira returned a definite 4xx error guaranteeing NO issue was created (e.g., `400`, `403`, `404`). Safe to retry after fixing permission/payload.
  - `UNKNOWN` — Ambiguous outcome (timeout, 5xx, network drop, OR crashed/expired `DISPATCHING` where `now - dispatchedAt > dispatchTimeoutSeconds`).
  - `RECONCILIATION_ANOMALY` — JQL found **multiple (`> 1`)** Jira issues matching `ap-rem-${remediationId}`; records all `matchedKeys[]` and halts automatic mutation for human cleanup.
  - `MANUAL_RECOVERY_REQUIRED` — Bounded reconciliation polling exhausted without confirmation; halts automatic creation permanently until operator resolves.
- **Strict Transition & Reconciliation Rules:**
  1. **Stale `DISPATCHING` Recovery:** Any item stuck in `DISPATCHING` past `dispatchTimeoutSeconds` (120s) MUST transition to `UNKNOWN` — NEVER back to `PENDING` for blind creation.
  2. **Dispatch (`PENDING` / `FAILED_RECOVERABLE` only):** Conditionally transition to `DISPATCHING` (`dispatchedAt = now`) -> resolve project issue type (`subtask === true` preferred; fallback `Task` + `Relates` link) -> call Jira Create Issue (`asUser()`) with label `ap-rem-${remediationId}`.
     - 2xx -> `CREATED` (`subTaskKey`).
     - Definite 4xx -> `FAILED_RECOVERABLE`.
     - Timeout / 5xx / network error -> `UNKNOWN`.
  3. **Reconciling `UNKNOWN` (Zero-Duplicate Rule):**
     - Query Jira via JQL: `project = "${projectId}" AND labels = "ap-rem-${remediationId}"` (or `labels = "ap-rem-${remediationId}"` filtered by `projectId`).
     - If `matches.length === 1` -> adopt `matches[0].key`, transition `UNKNOWN -> CREATED`.
     - If `matches.length > 1` -> record all `matchedKeys`, transition `UNKNOWN -> RECONCILIATION_ANOMALY`.
     - If `matches.length === 0` -> **NEVER transition to `PENDING` and NEVER automatically call Create Issue again** (due to JQL eventual consistency). Increment `reconcilePollCount`. If `reconcilePollCount >= maxReconcilePolls` (3), transition `UNKNOWN -> MANUAL_RECOVERY_REQUIRED`; otherwise keep `UNKNOWN` for a subsequent bounded reconciliation poll.
  4. **Non-Blocking Jira Side Effects (`sideEffectOutbox`):** Audit comment posting, fallback `Relates` issue linking, and closing remediation sub-tasks on final PASS are tracked separately so transient Jira write failures never roll back or corrupt authoritative Forge state and can be idempotently retried/surfaced.

## 7. Reference Runner Architecture (`reference-runner/` + `demo-target-repo/`)
- **`demo-target-repo/`:** Small real Node.js/TypeScript repository with 3 concrete business requirements (`REQ-1`, `REQ-2`, `REQ-3`) and Vitest suite, initialized with a genuine business edge-case defect so Run #1 fails legitimately and Run #2 fixes it via a real Git commit.
- **Level 1 — Protocol Runner (`P0` Mandatory):** Deterministic Node/TS script (`<350` lines) using two pre-authorized local MCP OAuth profiles (`BUILDER_MCP_PROFILE`, `VERIFIER_MCP_PROFILE`). Runs real `git` commands and `npm test`, drives live `rovo:mcp` dual-account closed loop (Contract Lock -> Lease Claim -> Run #1 fail/remediation -> Run #2 fix -> E2 independent reproduction PASS -> Done Gate unlock -> Acceptance Record export) with zero human copy-paste relays.
- **Level 2 — Autonomous Agent Runner (`P1+` After P0 & P1 Pass):** Thin local loop over `codex exec` + `skill.md` invoking separate Builder and Verifier Codex sessions against `demo-target-repo/` and live dual-account MCP, halting cleanly on `VERIFIED_READY_FOR_DONE`, `ESCALATED`, or hard blocker.
