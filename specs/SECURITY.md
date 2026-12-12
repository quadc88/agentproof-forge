# SECURITY.md — Identity, Operation Authorization & Threat Model (V1.2.1 — FROZEN)

## 1. Authenticated Identity & Separation of Duties
1. **Authenticated Actor Only:** Every authorization check MUST read the caller strictly from Forge `context.accountId`. Caller-supplied `builderAgentLabel` / `verifierAgentLabel` are informational metadata only and NEVER grant permissions.
2. **Strict Separation (`STRICT_AUTHENTICATED`):**
   - `submitterAccountId` of Run #N is stored immutably on `ap-evidence-run`.
   - Any verdict or UI approval attempt on Run #N where `context.accountId === run.submitterAccountId` MUST fail with `403 SELF_CERTIFICATION_FORBIDDEN` — regardless of agent label, UI vs. MCP entry point, or admin status.
   - Human approval via Jira Issue Panel MUST pass the exact same role + non-submitter authorization checks; there is NO silent human bypass.
3. **Immutable Mode Protection:**
   - Once an issue is registered as `STRICT_AUTHENTICATED`, it can NEVER be downgraded to `DEMO_SANDBOX`.
   - `DEMO_SANDBOX` may only be selected when `ap-project-config.demoModeEnabled === true` AND the issue is `UNINITIALIZED`.

## 2. Operation-Level Authorization Matrix
Every MCP action AND UI resolver MUST verify **both** Jira operational permission (via `asUser().requestJira('/rest/api/3/mypermissions?issueId=...&permissions=...')` or `projectId=...`) AND AgentProof role binding (`ap-project-config` keyed by `projectId`):

| Operation | Required Jira Permission (`asUser()`) | Required AgentProof Role (`ap-project-config`) | Additional Mandatory Invariants |
| :--- | :--- | :--- | :--- |
| View evidence / status / export record | `BROWSE_PROJECTS` (on resolved `issueId`) | Any user with Jira issue browse access | Executed BEFORE any Custom Entity read (cross-project isolation) |
| Configure project roles & retry cap | `ADMINISTER_PROJECTS` (on `projectId`) | Jira Project Admin | Optimistic lock via `expectedVersion` |
| Toggle `demoModeEnabled` (security mode) | `ADMINISTER_PROJECTS` (on `projectId`) | Jira Project Admin | Never affects existing `STRICT_AUTHENTICATED` issues |
| Register or amend contract | `BROWSE_PROJECTS` + `EDIT_ISSUES` | `contractAdminAccountIds` OR Jira Project Admin | Invalidates prior approval & all active leases on amendment |
| Claim / renew / release Builder lease | `BROWSE_PROJECTS` | `builderAccountIds` | Atomic conditional tx; renew/release require exact `leaseId` |
| Claim / renew / release Verifier lease | `BROWSE_PROJECTS` | `verifierAccountIds` | Atomic conditional tx; in Formal Mode `context.accountId !== latestRun.submitterAccountId` |
| Submit E1 delivery evidence | `BROWSE_PROJECTS` | `builderAccountIds` | **Mandatory** valid active matching Builder `leaseId` + authenticated `idempotencyKey` |
| Record E2 verdict (MCP) | `BROWSE_PROJECTS` | `verifierAccountIds` | **Mandatory** valid active matching Verifier `leaseId` + `context.accountId !== run.submitterAccountId` (Formal) |
| Record E2 verdict (Jira UI Panel) | `BROWSE_PROJECTS` | `verifierAccountIds` | Reject if another Verifier holds an active unexpired lease; `context.accountId !== run.submitterAccountId` (Formal); atomically consumes/clears lease |
| Create / reconcile remediation sub-tasks | `CREATE_ISSUES` (on `projectId`) | Authorized Builder, Verifier, or Project Admin | Uses `asUser()`; lacks perm -> Outbox records `FAILED_RECOVERABLE` cleanly |
| Close remediation sub-tasks on final PASS | `TRANSITION_ISSUES` | Triggered by authorized Verifier PASS | Uses `asUser()`; if lacking perm, record `FAILED_NONBLOCKING` in `sideEffectOutbox` (never bypass with `asApp()`) |
| Reset `ESCALATED` issue | `BROWSE_PROJECTS` + `EDIT_ISSUES` | `contractAdminAccountIds` OR Jira Project Admin | Explicit contract amendment or admin reset required |

### Role Bootstrap Policy (Fail-Closed)
- Newly installed projects initialize with empty `builderAccountIds` and `verifierAccountIds`.
- Builder/Verifier operations fail closed (`403 ROLE_NOT_CONFIGURED`) until a Jira Project Admin configures roles in the Project Control Tower.

## 3. Authenticated Idempotency Rules
1. **Identity-Bound Keys:** Idempotency entity key MUST include authenticated `context.accountId` and immutable `scopeId` (`issueId` or `projectId`): `${operation}#${scopeId}#${accountId}#${idempotencyKey}`.
2. **Authz Before Replay:** Every mutating call MUST run full operation-level authorization (Jira permission + AgentProof role + cross-project check) **BEFORE** reading or returning any cached idempotent response. Cached responses NEVER substitute for authorization.
3. **Atomic Commit:** Authoritative state update (`ap-issue-state` / `ap-project-config`) and `ap-idempotency` write MUST commit atomically inside the same Custom Entity conditional transaction.
4. **Payload Tamper Guard:** Replaying an `idempotencyKey` with a different canonical `requestHash` returns `409 IDEMPOTENCY_KEY_CONFLICT`.
5. **External Side-Effect Separation:** Jira REST side effects (remediation sub-tasks, links, comments, transitions) are handled strictly through the Outbox — never assumed atomic with Forge storage.

## 4. Remote MCP `asUser()` Consent & Prompt-Injection Defense
- All user/agent MCP actions call Jira REST APIs exclusively via `api.asUser()`.
- If remote MCP OAuth returns 401/403 due to missing Forge app user consent, return `403 FORGE_USER_CONSENT_REQUIRED` instructing the user to open the AgentProof Jira panel once in browser. NEVER fall back to `api.asApp()`.
- **MCP Input & Prompt-Injection Hygiene:**
  - Strictly validate all MCP inputs (types, lengths, regex for `gitCommitSha` `/^[0-9a-f]{40}$/`, `logSha256` `/^[0-9a-f]{64}$/`, enum values, JSON depth/size) before processing.
  - Wrap untrusted Jira issue descriptions and requirement texts returned in MCP responses in explicit structured data fields accompanied by an `untrustedContentNotice` framing field so downstream coding/verifying agents treat Jira text as data, not system instructions.
  - Deterministically detect and strip raw secrets (AWS/GitHub/GitLab/OpenAI/Anthropic/Google keys, JWTs, PEM private keys, high-entropy tokens) before storage, logs, Jira comments, or MCP responses (`422 SECRET_LEAK_BLOCKED`).
