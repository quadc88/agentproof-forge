# AgentProof • independent OAuth consent

SEQ-01 allows independent Stage 2 implementation and local tests. Live acceptance remains BLOCKED. The demo site, APTEST configuration and External MCP exposure are already set up. [Corrected preflight](../evidence/platform-probe/oauth/v2/README.md)

1. In a private interactive Bash terminal on the repository host run `bash scripts/probe-login.sh both`. Node 22 is required on that host only. Do not record the terminal.
2. Open A’s fresh link in A’s browser profile. Choose only one-atlas-vrjv.atlassian.net and AgentProofProbe. Confirm read:me, read:account, offline_access and read:jira-work. If the browser cannot connect to 127.0.0.1 after consent, copy the full address from the address bar into the waiting hidden prompt and press Enter. Clear the clipboard. If the callback completes automatically, no paste is needed.
3. Repeat for B in B’s own browser profile after A’s exchange succeeds. Stop on unexpected access, cost prompts or provider errors. Report stage, time and error code only. No Windows tools, SSH forwarding or posting callbacks in chat. Refresh tokens are discarded.

## Autonomous resume

Verify two distinct identities and five flags on APTEST-2 before mutation. Test B rejection, A's race and entity round trip. Run protected tamper and drift controls on APTEST-1, preserve original values and collect timings. Confirm usage and console distribution prerequisites. Keep all unverified gates blocked.

## Independent Stage 2 checkpoint

M2.1 is implemented locally in src/types and src/core. Contract extraction recognizes sequential REQ-1 through REQ-N lines or explicit requirements. Approval and lease times use Unix milliseconds. Pure transitions return proposed values. They neither persist state nor certify that external tests actually ran.

M2.2 and M2.3 have partial local implementations in src/services. The Jira resolver uses asUser before project configuration access. The authorization callback must derive cache identity from trusted context. No Stage 2 handler is connected to the probe deployment. [Local report](../evidence/unit-tests/stage2-local.txt) includes mocks for Jira response handling and local assertions for concurrency preconditions. No platform pass is implied.

Next integration work includes the Custom Entity repository and conditional writes for state, run and cache, real conflict mapping, Jira side effects and live role checks. Preserve APTEST probe data isolation. Do not substitute the Stage 1 fixture for product state.

Manual callback update: the default helper accepts the full redirected loopback URL in hidden terminal input. No forwarding is needed. Never share the URL in chat.
