# AgentProof V1.2.1 • Human Gate 1

**BLOCKED pending separate deployment and installation authorization.** [Demo site](https://one-atlas-vrjv.atlassian.net) is assigned to the authenticated developer, active and expires 2027-03-14. Jira Cloud responded at this URL. Do not register or provision again. [Evidence](../evidence/platform-probe/probe-results.md)

## 1. Confirm scope

Request approval to deploy the canonical AgentProofProbe to development and install it on Jira only at one-atlas-vrjv.atlassian.net. Use AgentProof Developer Space a868cc8a-8815-42f2-be7b-56effd1ae060 and app 61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b. This creates development Custom Entity schema ap-issue-state and installs two MCP actions and one workflow validator. Expect only read:jira-work and storage:app. External exposure and workflow attachment are separate site changes.

Account A should confirm Jira admin access. The operator observed zero usage, USD 0 extra and forecast charges at approximately 11:40 MYT on 2026-12-14. Verify current headroom and any billing restrictions before proceeding. Refresh time and account billing settings are unverified. Stop on any payment, subscription, billing commitment, unexpected scope, validation error or target mismatch.

## 2. Development only after explicit authorization

Run from the repository root in Bash. Use canonical nodejs22.x and apforge. CLI lint passed. The standalone SDK still rejects app.rovo. Preserve the metadata and stop if official validation fails. Never skip checks or automatically switch manifests.

```bash
set -euo pipefail
ROOT="$PWD"
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
FORGE_APP_ID="$(node scripts/registered-id.cjs)"
export FORGE_APP_ID
readonly SITE=one-atlas-vrjv.atlassian.net
node -e 'if (Date.now() >= Date.parse("2027-03-14T00:00:00Z")) process.exit(1)'
npm run typecheck
npm run build
npm test
forge lint -e development
forge deploy -e development
forge version list -e development --json | tee evidence/platform-probe/probe-versions.json
forge eligibility -e development | tee evidence/platform-probe/probe-eligibility.txt
```

Before installation confirm the new version matches the deployment output, contains the expected functions and modules and is eligible for Runs on Atlassian. Empty version 1.1.0 does not count. With installation authorization, run in the same shell and review the consent screen.

```bash
forge install -e development -p Jira -s "${SITE:?missing approved demo hostname}"
```

Verify the installed app in Connected apps and check usage again. Only with site configuration authorization create a disposable company-managed Jira project and an issue with a nonempty description. Give Account A browse, edit, create, transition and project administration. Give Account B Jira access and browse only. Check inherited permissions.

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
