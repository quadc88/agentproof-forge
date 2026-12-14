# AgentProof V1.2.1 • Human Gate 1

**BLOCKED before deployment.** TypeScript compiled and 8 local tests passed. [Local output](../evidence/platform-probe/local-checks.txt) and [SDK findings](../evidence/platform-probe/sdk-notes.md) cover M1.1 and M1.2 progress. No live acceptance evidence exists. Two probe actions cover a subset of T-19. The full eight-action audit remains open. No scope exception has been granted.

## Operator runbook

1. Resolve metadata first. The frozen tag agentproof exceeds the documented 8-character maximum. Record explicit operator approval for a shorter tag (suggested apforge) before changing it and its policy test. Keep specs frozen. Recheck CLI and @forge/manifest releases for app.rovo support and update compatible tooling. **Do not deploy while either error persists.**
2. On the operator workstation, use Node 22, run `npm ci` at the repository root and authenticate interactively with `forge login`. The Forge app builder skill reserves Developer Space selection and terms acceptance for the operator. Register a separate disposable probe identity once in the intended Developer Space. Stop at any cost or billing requirement. Keep the generated blank project outside this repository.

```sh
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
probe_dir="$(mktemp -d)/probe"
forge create AgentProofProbe --template blank --directory "$probe_dir" --skip-dependencies
export FORGE_APP_ID="$(node -e 'console.log(require("yaml").parse(require("fs").readFileSync(process.argv[1],"utf8")).app.id)' "$probe_dir/manifest.yml")"
npm run typecheck && npm run build && npm test && npm run audit:manifest && npm run lint:offline
```

3. Require all checks to pass. If isolated lint cannot authenticate, use the CLI's secure local environment credentials through a credential manager. Keep tokens out of chat, shell history, evidence and Git. If offline lint requires network access, preserve the error and keep M1.2 blocked. Never skip validation.
4. After explicit authorization for the development sandbox, run `forge site provision`. Verify the new demo hostname. In a disposable company-managed Jira project create an issue with a nonempty description. Give A project admin, browse, edit, create and transition rights. Give B Jira access and browse only, checking inherited groups. Verify free headroom across environments and Developer Console ownership. Confirm the exact ARI and hostname before separate development deploy/install authorization.
5. Only with that authorization and passing preflight, set SITE to the demo hostname and run each command in order. Stop on any error, unexpected scope or cost.

```sh
forge deploy -e development
forge install -e development -p Jira -s "${SITE:?set demo hostname}"
forge eligibility -e development
```

6. Attach **AgentProof development gate** to the test workflow's Done transition, include Description on the transition screen where supported, and activate the workflow on this project only. In Atlassian Administration → Apps → Sites → demo site → Connected apps → AgentProofProbe, enable External MCP for probe-permissions and probe-race only.
7. Use separate authenticated browser profiles for A and B. Run the first pair as A and the second pair as B. Select the same demo site in each OAuth 2.1 flow. If add already completed consent, skip that login.

```sh
url="https://mcp.atlassian.com/forge/${FORGE_APP_ID##*/}"
codex mcp add agentproof-a --url "$url"
codex mcp login agentproof-a
codex mcp add agentproof-b --url "$url"
codex mcp login agentproof-b
```

8. Return the development hostname, test issue key, registered ARI, profile names and authorization for the sandbox probes. Keep credentials local. No production, Sharing, Marketplace or paid activity.

## Resume M1.4

Save timestamped, credential-free raw outputs under evidence/platform-probe/ and index them in probe-results.md. Keep failures and uncertain results BLOCKED.

- P-01 and P-06a capture eligibility, usage before/after, scope and console distribution prerequisites without enabling Sharing.
- P-02 and P-05 call probe-permissions with the same issueKeyOrId in both profiles. Require distinct account IDs and the expected five permission flags. Verify B cannot run probe-race.
- P-03 as A invoke probe-race with issueKeyOrId and mode BLOCK. Require exactly one commit and one confirmed conditional conflict, matching winner, version increment of one, array/object preservation and omitted optional field. Investigate unknown error codes.
- P-04 require Done denial before and after independently setting agentproof_projection to {"readyForDone":true} and deleting it. Use Jira REST PUT then DELETE on /rest/api/3/issue/{id}/properties/agentproof_projection as A. Run BASELINE on the same issue, edit description and require denial. Rebaseline, change description on transition and require denial. Finally confirm unchanged baseline allows Done. Capture development logs, timing and field presence. This fixture tests platform behavior only and grants no E2 verdict. Never reuse this probe installation as the product.
- Stage 2 stays locked until all live evidence is verified or an explicit exception is logged. Independent review and P-06b remain pending.
