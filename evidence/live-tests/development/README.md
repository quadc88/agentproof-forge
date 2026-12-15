# APTEST development integration · 2026-12-15

The authenticated pre-upgrade lint requested a major version approval for write:jira-work. Deployment acknowledged that approval and passed built-in validation. Post-upgrade authenticated lint exited 0. The independent standalone manifest SDK still rejects app.rovo.

The CLI displayed its production-site warning during upgrade. [Demo assignment](../../platform-probe/demo-site.txt), [classifier investigation](../../platform-probe/install-warning.txt), before.json and installed.json identify the same authorized demo site and unchanged Jira development installation. No production deployment occurred.

Run `node scripts/check-product.cjs --installed --indexes` offline against this archive. It compares the canonical modules, functions, scopes and eligibility, verifies all five indexes and compares both discovered inventories. Discovery proves exposure only. Both project reads and both status reads returned the application's consent error. No user grant URL was provided. No credentials or raw user IDs are archived here.

Workflow 933342e8-d8b1-47d2-ac85-f733a8563554 binds the enabled development gate to Done transition 41. The description field was available on all three fixtures. On untracked APTEST-4, transition 41 reached Done and 11 restored Backlog with the original description hash. This does not establish protected enforcement. The script refuses a second run with the archived log present.

The bounded session issued four MCP action calls and one Done transition plus restoration. [Last operator reading](../../platform-probe/hg1/usage-2026-12-15.json) predates these calls. Account billing settings, metric refresh and post-run metered usage remain unverified. CLI paths and whitespace were normalized. Jira evidence retains selected fields and hashes.

## Product security run · 2026-12-15 14:36–14:40 MYT

Run `node scripts/check-security.mjs` to validate the archived observations offline. The [local test report](../../integration-tests/security-local.txt) covers the same application revision. APTEST-3 remains unused by the runner. The operator observed the untracked panel there as A.

- [Project checks](discovery-1797316580884.json) confirmed A's archived identity and admin flag. B authenticated for tool discovery. Both the B project call and [B issue call](b-security-read.json) returned the application consent error without identity data. The error also covers Jira 401/403. The public MCP responses omit the admin-only policy version and full role lists. A's successful builder claims prove effective access. APTEST-5 returned UNINITIALIZED then DEMO_DOWNGRADE_FORBIDDEN, so demo creation was disabled at the time of the call.
- [MCP observations](security.jsonl) record selected response fields, requested roles, labels and modes. A invoked all eight tools including negative controls. Identical contract registration replayed exactly, changed payload conflicted, downgrade failed, incorrect lease renewal failed and premature export returned RECORD_UNAVAILABLE. No positive verdict or successful export is claimed.
- [Actual Git runs](security-git.txt) used the isolated local runner. APTEST-4 run 1 submitted passing E1 evidence as codex-builder. A's verdict request under claude-verifier for the same SHA returned 403 SELF_CERTIFICATION_FORBIDDEN. The detached local check was under A and supplies no independent E2 credit.
- [Workflow responses](security-workflow-1797316707829435241.jsonl) show Done rejected with the forged property and again after deletion. The prior projection was restored and compared. Transition-time and persisted edits both triggered the explicit drift error. The description and Backlog state were restored. MCP reported the same version 6 before, during and after drift. This establishes T-06. T-11 requires another check after E2.
- APTEST-4 was deliberately re-locked as strict contract v2. Run 2 used a real failed shipping test. Jira created [three linked sub-tasks](remediation.json), one for each requirement. Reconciliation preserved exactly those keys. State v16 is EVIDENCE_REJECTED_PRECHECK with no active lease. Leave the subtasks in place for later recovery checks.

The bounded follow-up recorded 27 issue calls as A, two project calls, one issue call as B and four refused Done attempts. The operator's previous usage snapshot is still the latest available. These counts are operational observations, not a fresh billing reading. No new OAuth, provisioning, deployment or scope change occurred.
