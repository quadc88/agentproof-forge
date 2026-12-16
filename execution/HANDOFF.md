# AgentProof R1 · Independent re-review handoff

**Stop at independent re-review.** The reviewer requested changes on `4227e9a4cc8b8cce2e03fb4add6bb9aeb79d175a`. Review branch `engineering/review-remediation-r1` contains local corrections for all five reproduced findings. No R1 deployment or live validation occurred. The existing development installation remains 3.2.0.

Start with [the remediation decisions](R1.md), [failure and regression evidence](../evidence/review-r1/README.md) and [the frozen acceptance matrix](../specs/ACCEPTANCE.md). Compare the baseline with the review branch. Run `npm run typecheck`, `npm run build`, `npm test`, `node --test scripts/oauth/policy.test.mjs` and the offline replay commands in [REVIEW.md](REVIEW.md). Do not execute live scripts. Read [the Level 2 proposal](LEVEL2.md) only.

The local suite passed 96 application and nine OAuth policy tests. Offline evidence checks validate historical observations only. Standalone SDK validation still rejects app.rovo. Offline CLI lint failed at credential storage. Keep T-19, P-01, P-06a, live R1 verification and remaining P1 checks BLOCKED. The archived 3.2.0 approval and denial results remain intact.

## Consolidated operator checklist

- Obtain independent decisions for AP-R01 through AP-R05, including any new blockers. This is the current gate. No release or Level 2 decision is requested.
- When browser checks are authorized and free headroom is confirmed, verify the three requirement rows and both private clipboard copies on APTEST-3 and APTEST-5, plus the demo panel watermark. Preserve [previous observations](../evidence/live-tests/development/operator-ui-2026-12-15.json). Never send clipboard contents or credentials.
- Before any subsequent live R1 work, confirm actual and forecast charges, free headroom, billing settings and metric refresh if available. Authorize a separate bounded development validation scope and disposable fixtures. Keep APTEST, APISO, the existing installation and original live archive unchanged in this round. The future checks should cover authenticated lint and SDK compatibility, archive conflict rollback, truthful Jira candidate fields, move isolation, interrupted jobs, and earlier unresolved remediation blocking Done after E2. Defer distribution prerequisites to Stage 3 under SEQ-02.

No repeated login, approval weakening or administrative substitution is needed for this review. The [UI/UX sprint intake](UI-UX.md) remains open. Production, Sharing, Marketplace, paid activity and Level 2 execution remain disabled.
