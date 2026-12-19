# AgentProof · Codegeist 2026

**Operator handoff.** Materials ready under CONTEST-01 and PROC-DEV-01. Upload the video and authorize final Devpost submission before publishing. Keep the installation URL in the designated Devpost field only. No public submission has been made.

## Demo storyboard · 2 minutes 30 seconds

Lead with **Production 2.0.0 · clean Jira site · APCLEAN-1 through APCLEAN-4**. Show sanitized, captioned evidence excerpts when no approved capture exists. Mask identities, browser chrome, credentials and private links. Keep the environment and version visible whenever the evidence changes.

| Time | Picture and evidence | Narration |
|---|---|---|
| 0:00–0:15 | Open on APCLEAN-1 and the free-shipping requirement. Highlight “at 5000 cents.” | “An AI builder says the change is ready. Before I close this issue, I want to know which commit was tested, who checked it, and what happened to the first failure.” |
| 0:15–0:45 | [Run 1](../evidence/production-release/apclean-trace.jsonl) · `34a8c594` · 2 passed / 1 failed. Show APCLEAN-2, APCLEAN-3 and APCLEAN-4. Preview [HTTP 400](../evidence/production-release/apclean-workflow.jsonl) with the caption “Later, after Run 2 and before review.” | “The first implementation gives free shipping above the threshold. At exactly 5000 cents it still charges the customer. AgentProof rejects the evidence and creates three remediation subtasks. Here’s the test that matters. Even after the builder fixes the code, an early attempt to move the issue to Done hits AgentProof Done Gate. Jira rejects it.” |
| 0:45–1:20 | Run 2 · `899847e5` · change `>` to `>=`. Show 3 passed, E1, blocked export, Account B's detached checkout, [three PASS verdicts](../evidence/production-release/apclean-e2.json) and `VERIFIED_READY_FOR_DONE` (E2). | “One character fixes the boundary. All three tests now pass. At E1, that is still the builder’s report. Export is blocked. Account B claims the verifier role, checks out the exact commit in a fresh clone and reruns the tests. Below the threshold, right at the threshold, and invalid inputs all behave as required. A different authenticated identity submits a verdict for each requirement. Now we have E2.” |
| 1:20–1:45 | Show `AUDIT_COMMENT` and three `CLOSE_SUBTASK` effects marked DONE. Show [Jira HTTP 204 and final readback](../evidence/production-release/apclean-jira-final.json) alongside the [transition response](../evidence/production-release/apclean-workflow.jsonl). Compare Markdown and embedded JSON. | “AgentProof posts the audit comment and closes the three subtasks. The same validator now accepts Done. Jira returns 204 and all four issues read back as Done. Both accounts export the same acceptance record. The Markdown digest starts with 8ad43001 and stays the same after the transition.” |
| 1:45–2:15 | **Historical development evidence only.** [APTEST-17](../evidence/r1-final/README.md) · Dev 3.4.0 injected interruption, clean Dev 3.5.0 restored afterward. [APTEST-5](../evidence/live-tests/development/README.md) · Dev 3.2.0 Demo watermark. | “Two older development tests show the limits. An injected interruption left a Run 1 creation outcome UNKNOWN. Even after E2, export and Done stayed blocked. In a separate single-account demo, all three checks passed, but the record was watermarked and Done stayed blocked. E2 identifies an independent reporter. Signed CI attestation and autonomous Level 2 orchestration are future work.” |
| 2:15–2:30 | Return to Production 2.0.0. Show the matching commit and verdicts, then the [eligibility result](../evidence/production-release/eligibility.txt). | “AgentProof puts the evidence where your team decides to close work. It’s eligible for Runs on Atlassian, with zero external egress from the app and zero Forge LLM cost.” |

## Devpost Submission Copy

### Tagline

AgentProof — The Trust Layer for AI Software Delivery

### Elevator Pitch

AI agents can write code. AgentProof enforces independent verification before Jira lets it ship.

### Inspiration

A pull request says “all tests passed.” The Jira issue says “Done.” Between those two statements, a reviewer still has to find the tested commit, check the acceptance criteria and chase the fixes from the previous attempt. We wanted that history to travel with the issue and affect the decision to close it.

### What it does

AgentProof locks a versioned acceptance contract on a Jira issue. A builder claims work and submits commit-bound evidence. A different authenticated verifier checks the same commit and reports a verdict for each requirement. Jira checks the current record when someone tries to move the tracked issue to Done.

Teams can inspect blockers, follow remediation subtasks and export the acceptance record as Markdown with embedded JSON. A single-account Demo makes the process easy to explore while keeping its record watermarked and Done blocked.

### How we built it

We built a Jira Cloud app on Atlassian Forge. Eight Rovo MCP tools connect builders and verifiers to the same Jira issue. Forge Custom Entity Store holds contracts, leases, attempts and approvals. An outbox tracks Jira side effects. A function-based workflow validator checks the record at transition time.

Our Level 1 runner uses real Git checkouts and tests outside Forge. The app declares zero external egress and makes no Forge LLM calls. Project leads configure roles in Control Tower. Reviewers inspect individual requirements in the issue panel.

### Challenges we ran into

A timeout during subtask creation can leave Jira and the caller with different views of what happened. Retrying blindly can create duplicates. We record the uncertain outcome, search for existing work and keep the gate closed when the result is unresolved.

A second challenge was keeping evidence attached to the right issue and project as requirements change. We bind approval to the contract version, project, run and commit, then recheck those bindings before Done.

### Accomplishments

On a clean Jira site running Production 2.0.0, we exercised all eight MCP tools with two accounts. The first shipping calculation failed at exactly 5000 cents. Three remediation subtasks were created. After the fix, all three tests passed, yet Jira still rejected premature Done with HTTP 400.

The verifier independently reproduced the corrected commit and submitted three passing verdicts. The subtasks closed, Jira accepted Done with HTTP 204, and both accounts received matching exports. We read all four issues back from Jira to confirm their final status.

### What we learned

A passing test and a trustworthy release decision answer different questions. E1 tells us what the builder reported. E2 adds a distinct authenticated verifier and a reproducible commit. Neither proves cryptographically that a command ran. Making that distinction visible helps reviewers decide what evidence they still need.

### What's next

V2 will focus on Level 2 sandboxed orchestration and E3 signed CI attestation. We also plan to extend live testing for recovery and issue moves, and improve the review interface.

### Built With

Atlassian Forge, Jira Cloud, Rovo MCP, Forge Custom Entity Store, Forge UI Kit, TypeScript, Node.js, React, OAuth 2.1 with PKCE, Git and Vitest.

### Target Track

Apps for Software Teams

### Bonus Prize

Best app with Atlassian MCP

### Installation

`<Sharing Installation Link provided on Devpost>`
