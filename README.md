# AgentProof

[Independent review remediation R1](execution/R1.md) is local to the remediation branch. The [handoff](execution/HANDOFF.md) distinguishes regression evidence from historical development 3.2.0 results.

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
node scripts/check-acceptance.mjs
node scripts/check-t16.mjs
node reference-runner/run.mjs --local
```

The build generates the copy frame bundle. The local runner creates a disposable Git repository from demo-target-repo and uses the root Vitest installation offline. It commits the shipping defect, requires exactly the threshold test to fail, commits the fix, clones the repository and repeats the checks at the exact SHA. It removes the temporary checkout. The integration suite runs that same loop through all eight handlers with simulated Jira and storage. See [local reports](evidence/integration-tests/) and [security review](evidence/security-tests/local-review.md). No local result counts as live acceptance.

## Forge and Jira

Development 3.2.0 uses the root manifest and AGENTPROOF_PRODUCT_ID. The [probe manifest](probe/manifest.yml) is historical. Authenticated validation passed and the standalone SDK still rejects app.rovo. See the [operator procedure](execution/HANDOFF.md) and [deployment evidence](evidence/live-tests/development/).

After an authorized product installation, a project administrator configures account IDs and remediation limits in the Control Tower. Roles default to empty. The board summarizes up to 25 visible issues. Set the AgentProof Done Gate on every transition to Done in the isolated workflow. An authorized contract administrator locks sequential REQ-1 through REQ-N lines or explicit requirements. The issue panel displays evidence, leases and fixes, and lets authorized verifiers record reproduction and copy the server-generated record.

## Agent integration

Follow [skill.md](skill.md). The tool names and verbs match [the frozen protocol](specs/MCP_PROTOCOL.md). Forge limits each action to ten inputs. The local transport encodes a JSON object as the required reportJson string on two actions. All other inputs stay top-level, including the lease and contract fields. Unknown report keys and overrides are rejected. MCP-10 authorizes this transport for the two actions below. Duplicate JSON keys and unknown proof fields are rejected.

| Action | Fields inside reportJson |
| --- | --- |
| submit-delivery-evidence | changedFilesJson, testCommand, exitCode, testsPassed, testsFailed, testsSkipped, logSha256, testOutputExcerpt, requirementProofsJson |
| record-verification-verdict | reproductionCommand, reproductionExitCode, reproductionSummary, verdictsJson |

Fields ending in Json remain JSON strings. Each requirement proof contains reqId and note. Verdicts also carry status. Check status after mutations for current outbox results. The atomic receipt predates Jira dispatch.

The [live Level 1 run](evidence/live-tests/development/level1.txt) completed on APTEST-3 with A building and B verifying. The runner executed real Git checkouts, compared both identities, validated the exported Markdown and JSON and archived sanitized evidence. Jira separately accepted Done. Preserve the completed fixtures. The Level 2 runner remains gated on P0, P1 and explicit no-cost authorization.
