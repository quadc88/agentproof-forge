# Production 2.0.0 submission review · 18 December 2026

**Hold submission.** The operator installed via the production distribution link. Control Tower and the issue panel rendered. Refresh showed no visible error and the expected empty state. See [manual report](clean-site-manual.json). This establishes link use and UI smoke only.

[Automated observations](validation.json) cover Forge production install list (site match, major 2, up to date), eligibility (deployment 2.0.0), five active indexes, lint, typecheck and direct dependencies. The installation listing only establishes the major version. Source and manifest match e9119eb. [Offline assertions](local-check.cjs) exercise actual local functions with synthetic inputs. [Results](local-check.txt) establish no live enforcement.

| Finding | Source | Decision |
|---|---|---|
| B's two production reads succeeded after the operator refreshed the Jira panel. No additional prompt was reported. Both signed accounts match their intended profiles. | [Discovery](dual-discovery-20261218-112059.json), [operator record](clean-site-manual.json), [MCP trace](apclean-trace.jsonl) | Access verified. The exact cause of the earlier 403 remains unknown. |
| Strict policy v1, two delivery attempts, independent reproduction and matching evidence exports passed. | [Test and action trace](apclean-trace.jsonl), [selected E2 fields](apclean-e2.json) | All eight actions returned 200 at least once. |
| The isolated workflow initially lacked the validator. After the scoped fix, Jira denied Done before E2 and accepted it after E2. | [Workflow validation and transitions](apclean-workflow.jsonl), [Jira readback](apclean-jira-final.json) | All four issues are Done. The separate Resolution field remains unset. |
| Native Node test invocation incorrectly included three Vitest files. Those results are invalid. Standalone Node policy suite passed 8 of 9. Test 9 assumes development remains authorized. | scripts/oauth/policy.test.mjs, reference-runner/target.mjs | Reproduced rejection with the closed grant. An isolated in-memory fixture with development authorization reproduced the expected positive branch. After testing both grant states on a private fixture, [all nine checks passed](policy-retest.txt). No grant was changed. |
| Independent acceptance, R02–R05 live, hidden row proof, SDK-01, outstanding P1 UI and post-deploy usage remain open. | execution/HANDOFF.md, execution/BLOCKERS.json | Keep CONTEST-01 limited. Do not claim complete acceptance. |
| Demo storyboard uses development evidence. | execution/SUBMISSION.md | Label versions, redact identities, keep install link private until authorized, and obtain video and submission approval. |

## P-06b decision

Production 2.0.0 clean-site walkthrough PASS under CONTEST-01. A and B exercised all eight MCP tools between them. B independently reproduced run 2 and issued three PASS verdicts. E2 and matching exports were verified. Jira denied premature Done (400), then accepted Done (204). APCLEAN-1 through APCLEAN-4 read back as Done.

Full V1.2.1 P-06b remains BLOCKED. The independent review on file authorized development only. No pre-deployment independent GPT release sign-off is recorded. CONTEST-01 preserves this requirement. See [acceptance criteria](../../specs/ACCEPTANCE.md) and the [independent review record](../../execution/REVIEW.md). B's E2 verdict concerns the shipping fixture. It cannot serve as release approval for AgentProof. Keep submission on hold.

## Reproduction and verification

The isolated Level 1 builder checkout failed REQ-2 at 5000 cents. The fix included the threshold. B claimed a verifier lease, checked out the same corrected commit in a fresh detached clone, and independently ran all three tests. The submitted Git hashes refer to that fixture, outside the product repository.

The temporary client incorrectly passed repoId to record-verification-verdict. The service rejected it with HTTP 400 INVALID_INPUT. Readback confirmed unchanged version 13 and the same lease. The client checked the repository against the live run, removed the unsupported field and submitted the same verified results with a fresh idempotency key. Jira side effects included an audit comment and three subtask closures. A and B exports matched, including after Done. Earlier trace filtering omitted numeric trust labels. A fresh signed status read confirmed E2 at version 22 without reconstructing old entries.

Run `python3 evidence/production-release/check-walkthrough.py` from the repository root to verify evidence consistency offline. All published records are selected fields. Raw OAuth sessions, private identifiers, lease values, unredacted exports and private journals remain excluded. No production action needs replay. Post-run billing review, unresolved acceptance items and the independent release decision remain open.
