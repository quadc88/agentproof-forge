# Human Gate 1 • independent OAuth consent

External MCP is enabled per operator confirmation. Keep the current site, installation and permission scheme. [Diagnostic evidence](../evidence/platform-probe/oauth/README.md) covers the pre-consent path only.

## Next browser step

Use Node 22 in this repository on the same computer as the browser. Use a local terminal that is not recorded. The official SDK helper opens an ephemeral loopback listener for ten minutes. It prints a private, one-time authorization link. Never send the link, callback or credentials to anyone.

1. Use A's browser profile. Open only the newly printed link and select **one-atlas-vrjv.atlassian.net** and AgentProofProbe. Review the permission request. Stop on unexpected access, site or payment prompts.

```bash
npm ci --prefix scripts/oauth --ignore-scripts --no-audit --no-fund
bash scripts/probe-login.sh a --sdk
```

2. Only after A's terminal confirms exchange, have B independently consent using a separate browser profile with the same local terminal host.

```bash
bash scripts/probe-login.sh b --sdk
```

3. Report success separately for A and B. If rejected, stop and report the stage, error code and time only. No repeated consent attempts or broader scopes. Keep the two SDK sessions private and available locally. No offline_access is requested, so resume promptly.

If the browser cannot reach the terminal host's loopback, the separate Codex CLI alternative is `bash scripts/probe-login.sh a` and then `bash scripts/probe-login.sh b`. This path forces DCR with --no-browser. Return callback URLs only to their originating local terminal. Do not mix SDK and Codex profiles. Post-deployment usage and billing refresh checks in Developer Console remain outstanding.

## Autonomous resume

- P-02/P-05 verify distinct authenticated IDs against the Jira accounts on APTEST-2, A's five flags and B's browse-only result. Require B's probe-race denial before storage.
- P-03 call probe-race as A on APTEST-2 in BLOCK mode. Require exactly one conditional conflict and one verified winner with expected version increment and storage mapping.
- P-04 use APTEST-1. Test BLOCK against original, forged and removed projection, then BASELINE against live drift, transition edits and unchanged text. Preserve and restore original values, check development logs and timing. Keep unverified behavior blocked.
- P-01/P-06a reconcile usage and console evidence. The standalone SDK discrepancy remains open. No Stage 2 until every Stage 1 gate passes or a scoped exception is recorded.
