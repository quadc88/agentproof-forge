# AgentProof V1.2.1 • Human Gate 1 remaining actions

**BLOCKED pending console checks and authorization.** Registration, terms, Account A login and authenticated validation are done. Do not register again. [Evidence index](../evidence/platform-probe/probe-results.md) · [SDK findings](../evidence/platform-probe/sdk-notes.md)

## 1. Check costs and authorize the sandbox

In [Developer Console](https://developer.atlassian.com/console/myapps/) select AgentProof → AgentProofProbe → Usage and costs. Verify current monthly compute, storage reads/writes and log usage across environments, last refresh, free headroom and billing status. Confirm owner access and distribution prerequisites without changing settings. Stop if charges are possible. Return a redacted summary and explicit authorization for demo site provisioning. No credentials needed.

## 2. Only after authorization

Use Bash in the repository root. Run the following only after approval to provision a new demo site. Omit the final command if the approved demo site already exists.

```bash
set -euo pipefail
ROOT="$PWD"
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
FORGE_APP_ID="$(node scripts/registered-id.cjs)"
export FORGE_APP_ID
forge site provision
```

Confirm the demo hostname and obtain explicit development deployment and Jira installation approval for that site and AgentProofProbe. Use the canonical manifest with nodejs22.x and apforge. Authenticated lint passed. The standalone SDK discrepancy remains open. Do not switch to the metadata-free copy or bypass any validation. In the same terminal, only after authorization run the following.

```bash
read -rp 'Approved demo hostname (example.atlassian.net): ' SITE
[[ "$SITE" =~ ^[a-z0-9-]+\.atlassian\.net$ ]]
[[ "$FORGE_APP_ID" == "$(node scripts/registered-id.cjs)" ]]
npm run typecheck
npm run build
npm test
forge lint -e development
forge deploy -e development
forge install -e development -p Jira -s "$SITE"
forge eligibility -e development | tee evidence/platform-probe/probe-eligibility.txt
```

Stop on validation, scope or cost problems. Confirm eligibility against the newly deployed version. Existing version 1.1.0 has no modules. On the authorized demo site create a disposable company-managed Jira project and an issue with a nonempty description. Give Account A browse, edit, create, transition and project administration. Give Account B Jira access and browse only. Check inherited permissions.

## 3. Workflow and dual consent

On the approved test workflow attach **AgentProof development gate** to Done, include Description on the transition screen where supported and activate for the test project only. In Atlassian Administration → Apps → Sites → demo site → Connected apps → AgentProofProbe, enable External MCP only for probe-permissions and probe-race.

Use separate browser profiles. Approve the demo site as A for the first add and B for the second. If add does not launch consent, run the corresponding login command.

```bash
url="https://mcp.atlassian.com/forge/${FORGE_APP_ID##*/}"
codex mcp add agentproof-a --url "$url"
# If needed: codex mcp login agentproof-a
codex mcp add agentproof-b --url "$url"
# If needed: codex mcp login agentproof-b
cd "$ROOT"
```

Return the demo hostname, issue key, ARI, profile names and sandbox probe authorization. Review logs for secrets before sharing. No production, Sharing or Marketplace actions.

## Resume M1.4

Save timestamped, credential-free raw outputs under evidence/platform-probe/ and index them in probe-results.md. Keep failures and uncertain results BLOCKED.

- P-01 and P-06a capture eligibility, usage before/after, scope and console distribution prerequisites without enabling Sharing.
- P-02 and P-05 call probe-permissions with the same issueKeyOrId in both profiles. Require distinct account IDs and the expected five permission flags. Verify B cannot run probe-race.
- P-03 as A invoke probe-race with issueKeyOrId and mode BLOCK. Require exactly one commit and one confirmed conditional conflict, matching winner, version increment of one, array/object preservation and omitted optional field. Investigate unknown error codes.
- P-04 require Done denial before and after independently setting agentproof_projection to {"readyForDone":true} and deleting it. Use Jira REST PUT then DELETE on /rest/api/3/issue/{id}/properties/agentproof_projection as A. Run BASELINE on the same issue, edit description and require denial. Rebaseline, change description on transition and require denial. Finally confirm unchanged baseline allows Done. Capture development logs, timing and field presence. This fixture tests platform behavior only and grants no E2 verdict. Never reuse this probe installation as the product.
- Stage 2 stays locked until all live evidence is verified or an explicit exception is logged. Independent review and P-06b remain pending.
