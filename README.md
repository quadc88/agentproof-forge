# AgentProof

AgentProof tracks delivery evidence for Jira issues and checks independent verification before Done. Forge stores the authoritative contract, leases, runs, approvals and remediation state. The Jira property is a display projection. The validator never reads it. E1 is builder-reported. E2 records independent reproduction by a different authenticated reviewer. Neither proves external execution cryptographically. Demo verification cannot unlock Done.

## Local verification

Use Node 22 on the repository host.

```sh
npm ci --no-audit --no-fund
npm ci --prefix scripts/oauth --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run build
npm test
node --test scripts/oauth/policy.test.mjs
node reference-runner/run.mjs --local
```

The build generates the copy frame bundle. The local runner creates a disposable Git repository from demo-target-repo and uses the root Vitest installation offline. It commits the shipping defect, requires exactly the threshold test to fail, commits the fix, clones the repository and repeats the checks at the exact SHA. It removes the temporary checkout. The integration suite runs that same loop through all eight handlers with simulated Jira and storage. See [local reports](evidence/integration-tests/) and [security review](evidence/security-tests/local-review.md). No local result counts as live acceptance.

## Forge and Jira

The installed development app uses [the preserved probe manifest](probe/manifest.yml). Follow the [single operator procedure](execution/HANDOFF.md) for remaining development prerequisites. The root manifest describes the local product and uses AGENTPROOF_PRODUCT_ID. The operator conditionally approved upgrading the existing development installation with write:jira-work after the remaining Stage 1 and cost checks. Standalone manifest validation rejects app.rovo.

After an authorized product installation, a project administrator configures account IDs and remediation limits in the Control Tower. Roles default to empty. The board summarizes up to 25 visible issues. Set the AgentProof Done Gate on every transition to Done in the isolated workflow. An authorized contract administrator locks sequential REQ-1 through REQ-N lines or explicit requirements. The issue panel displays evidence, leases and fixes, and lets authorized verifiers record reproduction and copy the server-generated record.

## Agent integration

Follow [skill.md](skill.md). The tool names and verbs match [the frozen protocol](specs/MCP_PROTOCOL.md). Forge limits each action to ten inputs. The local transport encodes a JSON object as the required reportJson string on two actions. All other inputs stay top-level, including the lease and contract fields. Unknown report keys and overrides are rejected. MCP-10 authorizes this transport for the two actions below. Duplicate JSON keys and unknown proof fields are rejected.

| Action | Fields inside reportJson |
| --- | --- |
| submit-delivery-evidence | changedFilesJson, testCommand, exitCode, testsPassed, testsFailed, testsSkipped, logSha256, testOutputExcerpt, requirementProofsJson |
| record-verification-verdict | reproductionCommand, reproductionExitCode, reproductionSummary, verdictsJson |

Fields ending in Json remain JSON strings. Each requirement proof contains reqId and note. Verdicts also carry status. Check status after mutations for current outbox results. The atomic receipt predates Jira dispatch.

The live Level 1 entry point is reference-runner/run.mjs with --development and the recorded formal fixture APTEST-3. It requires recorded product authorization, BUILDER_MCP_PROFILE=a and VERIFIER_MCP_PROFILE=b, two distinct OAuth identities, the exact custom endpoint, and eight exposed actions. The current two-tool installation cannot run it. The runner checks the formal E2 state and exported record. A real workflow transition must be verified separately. The gated --level2 mode uses isolated ephemeral read-only Codex sessions with agentproof-builder and agentproof-verifier profiles. The runner brokers MCP requests and tests. It accepts only the expected minimal demo patch. Level 2 requires P0 and P1 acceptance and explicit no-cost authorization. Neither live mode has run.
