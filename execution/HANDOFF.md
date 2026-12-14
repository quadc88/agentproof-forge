# Human Gate 1 • remaining operator actions

Development 2.1.0 is installed on [the assigned demo site](https://one-atlas-vrjv.atlassian.net). APTEST permissions, workflow, validator and Description screen are configured. Both issues are available. Do not recreate them. [Live evidence](../evidence/platform-probe/probe-results.md)

1. In [Atlassian Administration](https://admin.atlassian.com/) select Apps → Sites → **one-atlas-vrjv.atlassian.net** → Connected apps → **AgentProofProbe (development)** → External MCP. Enable only **Inspect Jira permissions** (probe-permissions) and **Race conditional writes** (probe-race). If this app or either tool is missing, stop and report the message. [Official instructions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/).
2. From the repository run the commands below separately. Use A's browser profile for a and B's independent profile for b. Each person selects the same demo site. The helper requests read:jira-work in separate local Codex homes. Return callback URLs only to the corresponding local terminal. Stop on unexpected scopes, sites or cost prompts.

```bash
bash scripts/probe-login.sh a
bash scripts/probe-login.sh b
```

3. In Developer Console → AgentProofProbe → Usage and costs, confirm post-deployment usage, charges and last refresh if shown. Confirm owner access and distribution prerequisites without enabling Sharing. Return the results and whether both logins succeeded. Do not send tokens, callback URLs or account details.

## Autonomous resume

- P-02/P-05 verify distinct authenticated IDs against the Jira accounts on APTEST-2, A's five flags and B's browse-only result. Require B's probe-race denial before storage.
- P-03 call probe-race as A on APTEST-2 in BLOCK mode. Require exactly one conditional conflict and one verified winner with expected version increment and storage mapping.
- P-04 use APTEST-1. Test BLOCK against original, forged and removed projection, then BASELINE against live drift, transition edits and unchanged text. Preserve and restore original values, check development logs and timing. Keep unverified behavior blocked.
- P-01/P-06a reconcile usage and console evidence. The standalone SDK discrepancy remains open. No Stage 2 until every Stage 1 gate passes or a scoped exception is recorded.
