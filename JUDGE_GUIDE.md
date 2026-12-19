# Judge AgentProof in five minutes

**Can a builder close a Jira issue with a green test report alone?** Try the steps below in a prepared sandbox. Installation, admin access and running tests can take longer than five minutes.

**No admin access?** Compare the [two transition results](evidence/production-release/apclean-workflow.jsonl), [E2 record](evidence/production-release/apclean-e2.json) and [final Jira states](evidence/production-release/apclean-jira-final.json). Look for HTTP 400 before independent review and 204 afterward on the same issue.

## Install on Jira Cloud · 0:00–0:30

Use the one-click link `<Sharing Installation Link provided on Devpost>`. As a site admin, select your test site, review permissions and install. Production 2.0.0 is [eligible for Runs on Atlassian](evidence/production-release/eligibility.txt). The Forge app has zero declared external egress, no app licensing and no Forge LLM calls.

## 1. Choose your roles · 0:30–1:15

Open a **company-managed** test project → **AgentProof Control Tower** → **Project policy**. A project administrator must save the policy. Enter Atlassian account IDs, not display names.

| Route | Builders | Verifiers | Contract administrators | Allow new demo contracts |
|---|---|---|---|---|
| One account | Your ID | Your ID | Your ID | On |
| Formal E2 | Builder ID | Different verifier ID | Builder ID | Off |

Leave the attempt limit at 5 and select **Save policy**. Give both participants Jira access, the contract owner edit permission, and the relevant users permission to create and transition subtasks. Use a fresh issue for each mode. The checkbox permits new Demo contracts only.

## 2. Attach the validator · 1:15–2:00

As a Jira admin, open **Project settings → Workflows**. Edit the workflow for the test issue type. Use an isolated copy if shared. Select each transition into **Done** and add **AgentProof Done Gate** under **Validators** or **Rules → Validate details**. Save and publish. Confirm the issue uses that workflow.

Untracked issues can pass. Try Done **after locking the contract** in step 4, using an account with transition permission.

## 3. Find the evidence · 2:00–2:45

Open the issue → **AgentProof** → **Refresh evidence**. Grant access if prompted. A fresh issue shows **No acceptance contract yet**. Return here after each action in step 4.

- Inspect the contract lock, E1/E2 badge, requirement matrix and gate reasons.
- Follow remediation links to check the actual Jira status of each child.
- When eligible, copy the server-generated **Acceptance record**. Compare the commit, verdicts and history in Markdown and embedded JSON. Demo exports carry a non-authoritative watermark.

## 4. Connect a Production MCP client · 2:45–5:00

In Atlassian Administration, open **Apps → Sites → your site → Connected apps → AgentProof → Details → Tools**. Enable **Expose tools to MCP-compatible apps**. Add this remote server in an MCP-compatible client:

```text
https://mcp.atlassian.com/forge/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b
```

Use separate browser profiles for formal review. Select the installation site in OAuth. Check `tools/list` for these eight names. If you see only `_development` names, stop and check site selection.

| Tool | What to try |
|---|---|
| `register-acceptance-contract` | Lock numbered requirements. Choose `STRICT_AUTHENTICATED` for formal review or `DEMO_SANDBOX` for one account. |
| `get-verification-status` | Read the contract version, hash, current run and blockers. |
| `get-next-agent-action` | Find work for the builder or verifier. |
| `claim-agent-task` | Claim a time-limited lease for the current role. |
| `submit-delivery-evidence` | Submit the real commit, test counts and evidence for each requirement. |
| `reconcile-remediations` | Check pending Jira task creation before retrying. |
| `record-verification-verdict` | Claim as verifier, independently test the exact commit and report a verdict per requirement. |
| `export-acceptance-record` | Retrieve the eligible record and compare it with the panel. |

**Quick live check.** Put `REQ-1: Ship free at 5000 cents.` in the issue description. Ask the client to register it using your selected mode, read status and stop. Refresh the panel and try Done. Expect an AgentProof denial. For the full two-run exercise, follow the [role protocol](skill.md) with real Git checkouts. Retry Done after formal E2 and a clear gate.

## Honest Trust Boundaries

**E1** records a builder's report. **E2** records successful reproduction reported by another authenticated verifier against the same commit and requirements. Jira still checks current state and unresolved work. **Demo** separates logical roles only. A passing Demo cannot unlock Done. Cryptographic **E3** signed CI attestation and **Level 2** sandboxed autonomous orchestration are V2 roadmap items.
