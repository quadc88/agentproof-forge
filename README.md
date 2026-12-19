# AgentProof — The Trust Layer for AI Software Delivery

**AI agents can write code. AgentProof enforces independent verification before Jira lets it ship.**

A builder reports three green tests. Who checked the commit? What happened to the earlier failure? AgentProof keeps the answers on the Jira issue and checks them when someone tries to move tracked work to Done.

[Five-minute judge guide](JUDGE_GUIDE.md) · [Production walkthrough](evidence/production-release/review.md) · [Agent protocol](skill.md) · [Frozen specifications](specs/)

## See the decision change

Install on Jira Cloud using `<Sharing Installation Link provided on Devpost>`. Use an isolated company-managed project, attach **AgentProof Done Gate**, and lock an acceptance contract. Issues without a contract remain untracked.

In the Production 2.0.0 clean-site walkthrough, the shipping rule offered free shipping above 5000 cents but missed exactly 5000.

| Evidence on APCLEAN-1 | Result |
|---|---|
| First commit `34a8c594` | Two tests passed, one failed. AgentProof created three remediation subtasks. |
| Corrected commit `899847e5` | All three tests passed. The builder's report alone left Done blocked. Jira returned HTTP 400. |
| Independent checkout by Account B | All three requirements passed on the same commit. AgentProof recorded E2, added an audit comment and closed the subtasks. |
| Final transition | Jira returned HTTP 204. The parent and three subtasks read back as Done. |

Inspect the [transition log](evidence/production-release/apclean-workflow.jsonl), [acceptance record extract](evidence/production-release/apclean-e2.json) and [Jira readback](evidence/production-release/apclean-jira-final.json). To check these archived fields locally, run `python3 evidence/production-release/check-walkthrough.py`. This offline check does not invoke Jira.

## How it works

1. **Lock the contract.** Forge Custom Entity Store holds versioned requirements, leases, runs and approvals. Immutable `issueId` and `projectId` bind evidence to the issue and project. A project move or contract drift can invalidate approval.
2. **Separate delivery and review.** Eight `rovo:mcp` tools let authenticated clients claim tasks, report evidence and review exact commits. The Control Tower configures roles. The issue panel shows progress and exports a server-generated Markdown record with JSON.
3. **Reconcile Jira work.** An outbox records remediation requests. If creation has an uncertain outcome, reconciliation looks for existing work before another attempt. Jira and Forge storage do not share a transaction.
4. **Check Done.** A function-based `jira:workflowValidator` checks current evidence on the configured transition. A stale approval or unresolved creation can still block Done after E2.

The Jira-only Forge app has zero declared external egress, no app licensing and no Forge LLM calls. It is [eligible for Runs on Atlassian](evidence/production-release/eligibility.txt). Git and test commands run in the participants' own environments.

## Honest Trust Boundary

| Level | What the record establishes | Can it unlock Done? |
|---|---|---|
| E1 | The builder reported a commit, tests and requirement evidence. | No |
| E2 | A distinct authenticated verifier reported successful independent reproduction of that commit. | Yes, when the contract, Jira permissions and remaining gate checks also pass |
| Demo | One account may play both logical roles. Exports are watermarked and non-authoritative. | No |
| V2 E3 | Signed CI attestation is planned. Today's reports do not cryptographically prove execution. | Unavailable |

Level 2 sandboxed autonomous orchestration is also planned for V2. The current walkthrough uses Level 1 with separate authenticated accounts and local checkouts.

## Release scope

The independent post-deployment review approved the Codegeist 2026 materials with a [recorded process deviation](execution/HANDOFF.md). The live walkthrough passed. Full V1.2.1 P-06b remains blocked because independent release sign-off did not precede deployment.
