# AgentProof · offline submission draft

**Private draft.** The operator confirmed clean installation via the production link. The [production walkthrough](../evidence/production-release/review.md) passed. Independent release sign-off, recording, publication and submission approval remain outstanding.

## Short description

AgentProof lets a Jira team inspect what a builder delivered, what a different verifier checked and why an issue can or cannot move to Done.

## How it works

A team locks acceptance requirements on a Jira issue. A builder claims the task and submits commit-bound evidence through Forge MCP. AgentProof evaluates the report, records failed requirements and tracks remediation. A different authenticated verifier checks the corrected delivery and records a decision for each requirement. A Jira workflow validator checks the authoritative record again at transition time.

E1 describes submitted evidence. Its contents are claims. E2 identifies independent authenticated verification. Jira permissions, contract drift and unresolved remediation can still prevent Done. A demonstration using logical role separation is visibly non-authoritative. AgentProof does not independently attest the origin of every test log.

## Demonstration storyboard · 2 minutes 30 seconds

Use previously accepted, redacted evidence. Label historical footage by version. Use a captioned record excerpt when no verified UI capture exists. Mask actor identifiers, tenant details, private labels, signatures, tokens and repository paths.

| Time | Show | Narration |
| --- | --- | --- |
| 0–15 s | Shipping acceptance rules from the [Level 1 record](../evidence/live-tests/development/level1.txt) | “A small boundary mistake can survive a confident delivery report. What evidence should Jira require?” |
| 15–40 s | First commit 00e16ea, two passing tests and one failure | “The first attempt failed. The record keeps that result and the follow-up work.” |
| 40–65 s | Corrected commit f96b0dd and the independent rerun | “The builder corrected the delivery. A second authenticated account checked the same commit. Both reports show three passing tests.” |
| 65–90 s | [Accepted formal export observations](../evidence/r1-consolidation/browser.json) and APTEST-3 Done | “Two attempts, three requirement verdicts and three remediation references survive in one record. A created subtask can still be in Backlog after internal resolution.” |
| 90–115 s | [R01 receipts 38–43](../evidence/r1-final/README.md), explicitly labeled injected interruption | “Even E2 did not clear this gate. Earlier unresolved remediation blocked export and Jira rejected Done.” |
| 115–140 s | APTEST-5 demo watermark and blocked gate | “Three review passes in demo mode cannot authorize a formal transition. The warning travels with the export.” |
| 140–150 s | Closing card with the record and gate side by side | “Inspect the evidence, the reviewer and the remaining blockers before closing work.” |

Use only approved screenshots or clearly labeled evidence excerpts. Never present an unobserved formal matrix or verifier control as live footage. Do not imply Level 2 execution, universal failure recovery, production availability or completed distribution.
