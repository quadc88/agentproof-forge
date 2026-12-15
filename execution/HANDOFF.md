# AgentProof • independent OAuth consent

SEQ-01 allows independent Stage 2 implementation and local tests. Live acceptance remains BLOCKED. The demo site, APTEST configuration and External MCP exposure are already set up. [Corrected preflight](../evidence/platform-probe/oauth/v2/README.md)

1. In a private interactive Bash terminal on the repository host run `bash scripts/probe-login.sh both`. Node 22 is required on that host only. Do not record the terminal.
2. Open A’s fresh link in A’s browser profile. Choose only one-atlas-vrjv.atlassian.net and AgentProofProbe. Confirm read:me, read:account, offline_access and read:jira-work. If the browser cannot connect to 127.0.0.1 after consent, copy the full address from the address bar into the waiting hidden prompt and press Enter. Clear the clipboard. If the callback completes automatically, no paste is needed.
3. Repeat for B in B’s own browser profile after A’s exchange succeeds. Stop on unexpected access, cost prompts or provider errors. Report stage, time and error code only. No Windows tools, SSH forwarding or posting callbacks in chat. Refresh tokens are discarded.

## Autonomous resume

Verify two distinct identities and five flags on APTEST-2 before mutation. Test B rejection, A's race and entity round trip. Run protected tamper and drift controls on APTEST-1, preserve original values and collect timings. Confirm usage and console distribution prerequisites. Keep all unverified gates blocked.

## Independent Stage 2 checkpoint

M2.1 is implemented locally in src/types and src/core. Contract extraction recognizes sequential REQ-1 through REQ-N lines or explicit requirements. Approval and lease times use Unix milliseconds. Pure transitions return proposed values. They neither persist state nor certify that external tests actually ran.

M2.2–M2.5 and M2.7 now include the conditional store, eight tools, validator, dispatcher, UI Kit and local integration tests. Use npm run build before lint. The root manifest is for the local product. Never deploy it over AgentProofProbe. The exact installed probe manifest is preserved in probe/manifest.yml.

Authenticated development lint against the registration reports one scope upgrade approval for write:jira-work. No approval was given. The standalone SDK still rejects app.rovo. Forge rejects the frozen 18 and 13 top-level fields. The local reportJson transport preserves the fields inside ten inputs. Keep wire compatibility BLOCKED pending operator review. Tests simulate Jira and storage. They cannot certify platform behavior.

The login command now makes one read-only probe-permissions request per profile after both exchanges. It checks the exact tool inventory, distinct accounts, APTEST-2 (66401), project 10202 and the five expected flags. Successful checks write a new JSON file under evidence/platform-probe/oauth with hashed identities. Report success or the failing stage only. Do not send tokens, callbacks or browser URLs.

[Local results](../evidence/unit-tests/product-local.txt) cover 55 Vitest cases and six OAuth, identity and execution-policy checks. [Runner evidence](../evidence/integration-tests/runner-local.txt) records actual Git and test results. [Security review](../evidence/security-tests/local-review.md) documents the four host-only findings. Level 1 live and Level 2 remain gated. No product installation, scope change, paid call or release is authorized by SEQ-01.
