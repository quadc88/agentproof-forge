# AgentProof V1.2.1 • Human Gate 1

**BLOCKED.** The operator approved apforge only. Canonical app.rovo remains required. The temporary probe omits that one field through January 4, 2027 at the latest. Never reuse it for product compliance. [SDK investigation](../evidence/platform-probe/sdk-notes.md) · [Build and nine local tests](../evidence/platform-probe/continuation.txt) · [Blockers](BLOCKERS.json)

## 1. Register and validate only

Use a fresh Bash terminal at the repository root with Node 22, Forge CLI and Codex CLI. Normal authenticated lint sends the manifest to Atlassian. Use the approved development Developer Space only. Review terms personally and stop on any cost or billing requirement. Run create once. If already registered, skip create and set FORGE_APP_ID to the existing full development probe ARI. Keep credentials local.

```bash
set -euo pipefail
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
ROOT="$PWD"
OUT="$ROOT/evidence/platform-probe"
npm ci
npm run typecheck
npm run build
npm test
forge login
REG="$(mktemp -d)/probe"
forge create AgentProofProbe --template blank --directory "$REG" --skip-dependencies
FORGE_APP_ID="$(node -e 'console.log(require("yaml").parse(require("fs").readFileSync(process.argv[1],"utf8")).app.id)' "$REG/manifest.yml")"
export FORGE_APP_ID
[[ "$FORGE_APP_ID" =~ ^ari:cloud:ecosystem::app/[a-fA-F0-9-]{36}$ ]]
```

Capture both independent canonical results. A failure keeps canonical acceptance blocked. Only the known app.rovo incompatibility permits continuing to the separate development test. Stop on any other error.

```bash
npm run audit:manifest 2>&1 | tee "$OUT/canonical-sdk.txt" || echo 'Canonical SDK BLOCKED'
npm run lint:authenticated 2>&1 | tee "$OUT/canonical-lint.txt" || echo 'Canonical lint BLOCKED'
```

If metadata support is still missing, run the following before the cutoff. If both canonical checks pass, set `DEV="$ROOT"`, skip the next block and retire the temporary copy. The isolated manifest must pass its own SDK and authenticated CLI checks. Stop on any failure or skipped server checks.

```bash
npm run audit:probe 2>&1 | tee "$OUT/dev-sdk.txt"
DEV="$(node scripts/stage-probe.cjs)"
cd "$DEV"
npm ci
npm run build
forge lint -e development 2>&1 | tee "$OUT/dev-lint.txt"
```

## 2. Development site only after explicit authorization

**No deployment or site changes are authorized yet.** Obtain sandbox provisioning approval, run `forge site provision` and confirm the resulting demo hostname. Create a disposable company-managed Jira project and an issue with a description. Give A browse, edit, create, transition and project admin. Give B Jira access and browse only. Check inherited groups and free usage headroom. Confirm ownership, exact ARI and site, then obtain development deployment and installation authorization. Use the same shell in the validated probe directory before the cutoff.

```bash
read -rp 'Authorized demo hostname (example.atlassian.net): ' SITE
[[ "$SITE" =~ ^[a-z0-9-]+\.atlassian\.net$ ]]
[[ "$PWD" == "$DEV" ]]
node -e 'if(Date.now()>=Date.parse("2027-01-05T00:00:00Z")) process.exit(1)'
forge lint -e development
forge deploy -e development
forge install -e development -p Jira -s "$SITE"
forge eligibility -e development 2>&1 | tee "$OUT/eligibility.txt"
```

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
