# Stage 1 platform grounding • 2026-12-14

Queried connected Forge MCP search_forge_docs with appId none before scaffolding. Checked local Node 22.24.0, CLI 16.1.0, @forge/api 8.6.0, @forge/kvs 2.1.4, @forge/manifest 13.10.0, TS 5.9.3. These are documentation and SDK findings only. All live probes remain BLOCKED.

## Manifest and invocation

- [Manifest](https://developer.atlassian.com/platform/forge/manifest-reference/) and [compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/). Use registered app.id ARI via environment.variables, runtime.name nodejs22.x, compatibility.jira.required true. Only permissions.scopes read:jira-work and storage:app needed for this read-only Jira probe. Jira writes for tamper testing use the operator independently. No external permissions, providers, remotes, licensing or LLM.
- @forge/manifest/out/schema/manifest.d.ts App, Compatibility and Modules cover storage, function key/handler (index.export), validator and MCP wiring. App lacks rovo even in checked next.4 schema. Published app.rovo requires tag string ≤8, description string ≤100 and keywords string[] totaling ≤50. Frozen agentproof is 10 characters. No silent exception. Do not strip metadata to obtain a pass.
- [Rovo MCP](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) Preview. One key/name/tools list referencing [actions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/) by key, each with name, description, actionVerb, function and inputs keyed by name (title, type, required, description). Handler receives payload then trusted context.accountId. OAuth 2.1 per installation. External exposure defaults off.
- [Workflow validator](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/) Preview, company-managed, key/name/description/function. Lambda receives issue.{id,key}, configuration, context.cloudId, user.accountId, transition.from/to and modifiedFields (v3 shapes, read:jira-work). No project ID guaranteed. Resolve via live issue lookup. Return {result:boolean,errorMessage?:string}. [Invocation limits](https://developer.atlassian.com/platform/forge/limits-invocation/) give 25 s general, 55 s action. No validator-specific timeout outcome established. Measure real transition duration, modifiedFields availability and Jira failure behavior in P-04.
- @forge/api/out/index.d.ts asUser/asApp requestJira with route. [Get issue](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get) then [mypermissions](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-permissions/#api-rest-api-3-mypermissions-get) with issueId or projectId and comma-separated permissions, check permissions[key].havePermission. Both use read:jira-work.

## Storage

- [Entity definitions](https://developer.atlassian.com/platform/forge/storage-reference/entities-manifest/) app.storage.entities[] with name and attributes.<field>.type string, integer, float, boolean or any. Use integer version, string IDs and hashes, boolean fixture flag, any for arrays and nested objects. Null is not listed. Omit absent attributes and decode missing optional values as null. Check round trip live. Isolate probe app because deployed entity attributes may persist.
- [Limits](https://developer.atlassian.com/platform/forge/limits-kvs-ce/) 240 KiB RAW per value, depth 31, key ≤500 characters, 20 entities, 50 attributes and 7 custom indexes per entity. Enforce 180000 UTF-8 JSON bytes before writes.
- @forge/kvs/out/{kvs,conditions,entity-query,interfaces/transaction,interfaces/kvs,errors}.d.ts. kvs.entity<T>(name).get(key) returns T or undefined asynchronously. [Transactions](https://developer.atlassian.com/platform/forge/storage-reference/entities-transactions/) use kvs.transact().set(key,value,{entityName,conditions:new Filter<T>().and('version',FilterConditions.equalTo(expected))}).execute() returning Promise<void>. Use notExists() for initialization. Conditions on set avoid duplicate operations on one key. 4 MB transaction ceiling. Capture ForgeKvsAPIError.code and HTTP status. Never count arbitrary rejection as a conflict.

## Cost and distribution

[Pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/) monthly per app across environments, including development. Free allowances and USD overage per unit are 200000 GB-s compute ($0.000025), 0.1 GB KVS reads ($0.055/GB), 0.1 GB writes ($1.090/GB), 1 GB log writes ($1.005/GB). No live usage checked here. Check Developer Console consumption and applicable entity metering before and after bounded probes. Stop on uncertain headroom or billing prompts. No SQL, paid API, scheduled work or Forge LLM.
[Distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/) requires later production release for sharing. Verify unlicensed Jira-only configuration, owner access and console prerequisites only in Stage 1.

## Offline validation outcome

See [raw checks](local-checks.txt). CLI 16.1.0 has no offline flag. scripts/lint.sh isolates CLI settings, disables analytics and denies Node socket connections. The unset ID stops YAML resolution. A diagnostic invalid value reached the login check. No identity was registered or fabricated. The independent SDK validator reports the unknown app.rovo field and invalid diagnostic ID. Both action descriptions now meet the SDK 255-character ceiling and frozen word bounds. Current stable CLI and manifest npm tags were checked. Recheck compatible releases before attempting deployment. Do not bypass the errors.

## Authorized continuation • 2026-12-14

The operator approved only the internal tag change to apforge. The tag conflict above is resolved. Product and MCP names remain unchanged. Requeried Forge MCP for the date, tag limit and login. The [Rovo MCP reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) sets January 5, 2027 as the start of enforcement. The [metadata reference](https://developer.atlassian.com/platform/forge/manifest-reference/) defines the canonical fields. The date permits testing a temporary development omission now. Server acceptance is unverified. The staging helper refuses new copies from 2027-01-05 UTC. Retire existing copies before that date or sooner if enforcement changes.

Checked the official [Forge CLI](https://www.npmjs.com/package/@forge/cli) and [manifest SDK](https://www.npmjs.com/package/@forge/manifest) publications via npm. Reproduce with bash scripts/forge-versions.sh. [Registry output and archive hashes](registry.txt) show these CLI → exact schema pairs.

| Channel | CLI | Manifest dependency |
| --- | --- | --- |
| latest | 16.1.0 | 13.10.0 |
| next | 16.1.0-next.39 | 13.10.0-next.5 |
| experimental | 16.1.0-next.22-experimental-f9cb552 | 13.10.0-next.3-experimental-f9cb552 |

The separately tagged manifest next is 13.11.0-next.5. All four published JSON schemas exclude app.rovo with additionalProperties false and include rovo:mcp. Their declaration files also lack the metadata field. These are package inspections. No prerelease CLI was executed. The installed stable SDK rejected canonical metadata. The development copy reported only the invalid ID used for the missing-registration diagnostic. [Actual validation and build output](continuation.txt) supersedes the earlier local snapshot.

[CLI lint](https://developer.atlassian.com/platform/forge/cli-reference/lint/) has no offline switch. The installed [command and linter code](lint-path.txt) requires an app ID and uses client plus server checks, including manifest upload and pre-deployment GraphQL validation. Our offline wrapper changes XDG_CONFIG_HOME and blocks sockets. It may hide saved login state and necessarily prevents server checks. Missing ID occurs first. No inference about real credentials can be drawn. Use [interactive login](https://developer.atlassian.com/platform/forge/cli-reference/login/) and normal authenticated lint from HANDOFF.md in a clean terminal. Do not preload offline.cjs, skip checks or approve rules. This CLI traffic is separate from Forge runtime egress.

## Registered AgentProofProbe • 2026-12-14

Read ../AgentProofProbe-registration/manifest.yml directly. The sibling project was unchanged. scripts/registered-id.cjs checks the expected ARI before printing it. The CLI was authenticated and listed the specified AgentProof space. No new registration. The sandbox's read-only CLI credential store initially prevented whoami. Running the approved checks with normal local CLI access succeeded. No credentials captured.

- [Forge runtime reference](https://developer.atlassian.com/platform/forge/manifest-reference/#runtime) and the installed manifest Name union support both nodejs22.x and nodejs24.x. The template uses 24. Both repository manifests retain 22. [Node 22 checks](registered-checks.txt) and [Node 24 checks](node24.txt) each compiled and ran 10 local tests. Neither is a live runtime test.
- [Authenticated CLI results](auth-check.txt) supersede the earlier offline lint failures. With CLI 16.1.0 the canonical manifest passed development lint cleanly. The isolated development copy returned zero errors and a server warning for omitting app.rovo. This confirms the published enforcement date. Prefer the canonical manifest. No approval override or skipped validation was used.
- The independent @forge/manifest 13.10.0 full validator still rejects app.rovo. Its AppSchema does not include this field. Authenticated CLI lint checks different rules and is not proof that the standalone SDK or deployment accepts it. Keep that discrepancy visible. Checking the temporary YAML in probe/ initially looked for probe/src/index.ts. The corrected audit stages the exact temporary YAML alongside src and validates that full directory. It passes with the registered ID.
- [Development version 1 details](development-version.json) from forge version details -e development -v 1 --json show no modules, functions or scopes. The positive eligibility result for the existing 1.1.0 version therefore cannot establish eligibility of the probe. Repeat after a separately authorized development deployment.
- The CLI help and connected Forge MCP provide no account-specific usage or billing reader. [Usage and costs](https://developer.atlassian.com/platform/forge/monitor-usage-metrics/) requires a Developer Console session. Verify current consumption, refresh time and any billing constraints there before authorizing sandbox work. No paid activity or site change was initiated.

## Development deployment • 2026-12-14

Canonical app.rovo was present throughout successful authenticated lint, packaging, platform manifest validation, deployment and Jira installation. Version 2.0.0 is eligible. The check in @forge/manifest 13.10.0 is still incompatible. This narrows the mismatch to the standalone validator among tested paths. The temporary manifest was never deployed. See [current evidence](probe-results.md). No new billing dashboard data was available through the CLI. No live calls to either tool were made.

### APTEST runtime correction (2.1.0)

Live APTEST Jira transition events carried numeric issue.id. Normalize safe positive integers to the same string used for entity keys. The development handler read Custom Entity storage and logged modifiedFields.description presence on a real transition. See [live logs](gate-live.txt). The 25-second general limit is not proof of Jira timeout behavior. No artificial timeout was induced.

## SEQ-01 local product grounding • 2026-12-15

Queried Forge MCP for transactions, action fields, validator, REST and UI Kit modules. Inspected @forge/react 12.6.1, @forge/bridge 7.5.0, @forge/resolver 2.0.2, manifest and KVS declarations. Use native jira:issuePanel and jira:projectPage with separate resource paths and resolver.function. Actions bind typed string and integer inputs. Use version predicates on state/config writes, requestHash absence on first cache write and runId absence on insert. State transitions also compare lifecycleState for verdicts. Query by projectId partition with issueId range. Top-level nulls omitted. The existing limits and billing checks above still apply. Product and deployed probe manifests are separate. No product deployment or registered product identity implied.

### SEQ-01 local product validation

The product manifest uses AGENTPROOF_PRODUCT_ID. The deployed two-tool manifest is preserved at probe/manifest.yml. Authenticated development lint substituted the existing registration only for validation. No deployment or upgrade was requested. The initial lint rejected more than ten top-level inputs (also see @forge/manifest manifest-schema.json maxProperties) and required an issue panel icon. The Forge documentation search did not establish a larger limit. A local SVG and a transport-only reportJson envelope for actions 5 and 6 brought lint to zero errors, with a major-version approval for write:jira-work still outstanding. Frozen flat input compatibility is BLOCKED. The standalone SDK still rejects app.rovo. See evidence/integration-tests/product-*.txt.

Forge MCP Frame examples and installed React types support a bundled resource for clipboard access. The Frame invokes an authorized record resolver, with selection as a fallback when browser clipboard writes are unavailable. Browser behavior, resolver context, conditional failure codes and actual module invocations remain unverified.

### Development 2.2.0 and product upgrade preparation

See [HG1 evidence](hg1/README.md). Both SDK sessions discovered the exact development-suffixed actions. The installed Forge backend context type in @forge/react/out/types/extension.d.ts and @forge/resolver implementation use principal.accountId. Only the runtime second argument supplies authenticated identity. Probe races demonstrated HTTP 400 CONDITIONAL_CHECK_FAILED and validator logs confirm numeric issue IDs and transition description visibility.

A Forge MCP search for attribute deletion was inconclusive. Atlassian's [custom entity reference](https://developer.atlassian.com/platform/forge/storage-reference/entities-manifest/) prohibits removing deployed attributes. The local product now retains every deployed attribute and the probe-done module key. Only the product validator is bound in the product manifest. It rejects legacy rows lacking authoritative product state, even when allowFixture is true. Use fresh isolated APTEST issues for product testing. No row deletion or product deployment occurred. Authenticated lint still requires a scope upgrade. The installed and registry stable @forge/manifest versions are both 13.10.0.

### Operator usage follow-up • 2026-12-15

The [10:07 MYT operator snapshot](hg1/usage-2026-12-15.json) records zero actual and forecast charges, 8.8575 of 200,000 function GB-seconds consumed and all other displayed usage at zero. The displayed allowance had 199,991.1425 GB-seconds remaining at observation. The account billing settings and metrics refresh time were unavailable for verification. This snapshot does not authorize additional charges. The [published SDK check](hg1/sdk-refresh.txt) still shows no app.rovo field in the stable, next and experimental schemas. The upgrade remains conditional.
