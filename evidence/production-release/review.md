# Production 2.0.0 submission review · 18 December 2026

**Hold submission.** The operator installed via the production distribution link. Control Tower and the issue panel rendered. Refresh showed no visible error and the expected empty state. See [manual report](clean-site-manual.json). This establishes link use and UI smoke only.

[Automated observations](validation.json) cover Forge production install list (site match, major 2, up to date), eligibility (deployment 2.0.0), five active indexes, lint, typecheck and direct dependencies. The installation listing only establishes the major version. Source and manifest match e9119eb. [Offline assertions](local-check.cjs) exercise actual local functions with synthetic inputs. [Results](local-check.txt) establish no live enforcement.

| Finding | Source | Decision |
|---|---|---|
| A and B have distinct signed identities, clean audiences and eight unsuffixed tools each. B project and issue reads return 403 FORGE_USER_CONSENT_REQUIRED. | [Fresh discovery](dual-discovery-20261218-112059.json), [Jira permission check](b-permission-check.json), [live calls](apclean-trace.jsonl) | BLOCKED. B has Browse permission. Jira 401/403 can also produce this code. B must check panel consent. |
| A is a project admin. Policy v1 permits A to claim and submit. The first run failed the inclusive threshold test. The second passed all three. | [A access](apclean-v1-a.json), [production calls and test digests](apclean-trace.jsonl) | Run 2 awaits B. Remediation creation does not establish closure. |
| The isolated workflow lacked a Done validator. The validated update added AgentProof Done Gate. Jira rejected early Done with HTTP 400 and unchanged status. | [Live workflow checks](apclean-workflow.jsonl) | Negative control passed. Final successful transition remains unverified. |
| Native Node test invocation incorrectly included three Vitest files. Those results are invalid. Standalone Node policy suite passed 8 of 9. Test 9 assumes development remains authorized. | scripts/oauth/policy.test.mjs, reference-runner/target.mjs | Reproduced rejection with the closed grant. An isolated in-memory fixture with development authorization reproduced the expected positive branch. After testing both grant states on a private fixture, [all nine checks passed](policy-retest.txt). No grant was changed. |
| Independent acceptance, R02–R05 live, hidden row proof, SDK-01, outstanding P1 UI and post-deploy usage remain open. | execution/HANDOFF.md, execution/BLOCKERS.json | Keep CONTEST-01 limited. Do not claim complete acceptance. |
| Demo storyboard uses development evidence. | execution/SUBMISSION.md | Label versions, redact identities, keep install link private until authorized, and obtain video and submission approval. |

## Production checkpoint

The manual policy report and earlier site picker observations are in the [operator record](clean-site-manual.json). The first two sessions were development-bound. The fresh clean grants supersede those observations. The local Git fixture ran in an isolated copy. Only that copy received the one-line correction from > to >= at 5000 cents. Both original test report digests and commit IDs were checked against the saved local artifacts. The live trace contains selected fields only. OAuth credentials, private journals, raw authorizations and actor identities are excluded.

Seven distinct tools were invoked. Registration, discovery, status, claim, delivery and reconciliation succeeded for A. Early export returned the expected 409 twice. The verifier action has not been called. A's status reports canReview false. This is no substitute for a negative self-review attempt.

## Remaining P-06b work

1. With B, open APCLEAN-1 in Jira and grant AgentProof access if prompted. Confirm both project and issue reads through the bound profile. Stop if the verified identity or target differs.
2. Resume at run 2, version 12. Preserve the builder checkout and private receipts. Do not register, submit or create remediation children again. B must claim, reproduce from a detached checkout of the submitted commit, and submit independent findings.
3. Verify E2, matching export, gate clearance, actual Done transition and Jira readback. Check post-run usage before the final release decision. CONTEST-01 does not waive unresolved checks or authorize submission.
