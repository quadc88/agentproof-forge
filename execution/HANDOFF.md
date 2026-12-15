# AgentProof • independent OAuth consent

SEQ-01 allows independent Stage 2 implementation and local tests. Live acceptance remains BLOCKED. The demo site, APTEST configuration and External MCP exposure are already set up. [Corrected preflight](../evidence/platform-probe/oauth/v2/README.md)

1. Use a private terminal on the computer running your browser. If the repository is on a remote SSH host, connect from the browser computer with `ssh -o ExitOnForwardFailure=yes -L 127.0.0.1:48831:127.0.0.1:48831 user@host` using your own SSH destination. Keep this connection open. Do not publish the port.
2. From the repository run once with Node 22.

```bash
bash scripts/probe-login.sh both
```

3. For A, check http://127.0.0.1:48831/ready in the same browser. Confirm profile A appears, then open the fresh authorization URL from the terminal. Select only one-atlas-vrjv.atlassian.net and AgentProofProbe. Review read:me, read:account, offline_access and read:jira-work. After the terminal confirms exchange, repeat for B in B's independent browser profile. No code copying. If B alone fails, use `bash scripts/probe-login.sh b` when retrying. Stop on unexpected access or costs.
4. Report the result promptly. Share only stage, time and error code on failure. Never send URLs, callbacks, tokens or session files. Refresh tokens are discarded. Access sessions expire.

## Autonomous resume

Verify two distinct identities and five flags on APTEST-2 before mutation. Test B rejection, A's race and entity round trip. Run protected tamper and drift controls on APTEST-1, preserve original values and collect timings. Confirm usage and console distribution prerequisites. Keep all unverified gates blocked.

## Independent Stage 2 checkpoint

M2.1 is implemented locally in src/types and src/core. Contract extraction recognizes sequential REQ-1 through REQ-N lines or explicit requirements. Approval and lease times use Unix milliseconds. Pure transitions return proposed values. They neither persist state nor certify that external tests actually ran.

M2.2 and M2.3 have partial local implementations in src/services. The Jira resolver uses asUser before project configuration access. The authorization callback must derive cache identity from trusted context. No Stage 2 handler is connected to the probe deployment. [Local report](../evidence/unit-tests/stage2-local.txt) includes mocks for Jira response handling and local assertions for concurrency preconditions. No platform pass is implied.

Next integration work includes the Custom Entity repository and conditional writes for state, run and cache, real conflict mapping, Jira side effects and live role checks. Preserve APTEST probe data isolation. Do not substitute the Stage 1 fixture for product state.
