# Stage 1 evidence index • 2026-12-14

## Canonical deployment • 2026-12-14

All live gates remain BLOCKED pending full evidence. This entry supersedes the earlier pre-deployment snapshots.

| Gate | Observed | Remaining |
| --- | --- | --- |
| P-01 | [Clean lint](predeploy-lint.txt), [deployment](deploy.txt), [eligible 2.0.0](probe-eligibility.txt), [operator usage](operator-usage.json), [Jira install](installations.json) | Post-install usage, storage mapping and standalone SDK discrepancy |
| P-02 | [401 challenge](mcp-challenge.txt), [public metadata](oauth-resource.json) | Admin enablement, two independent OAuth sessions and distinct context IDs |
| P-03 | [Active key index](entity-indexes.json) | Live conditional race and round trip |
| P-04 | [Validator and handler deployed](development-v2.json) | Live attachment, positive control, tamper and drift checks with timings |
| P-05 | [Operator Jira REST scope failure](jira-access.txt) | Real asUser checks for both accounts |
| P-06a | [Deployed modules and zero egress](development-v2.json) | Developer Console distribution prerequisites and metadata check without Sharing |

The [installer warning](install.txt) says production site. The [CLI 16.1.0 check](install-warning.txt) tests whether the offering label includes free, developer or sandbox. [Forge demo sites](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/) use Enterprise editions. The [assignment](demo-site.txt) and installation record match the exact authorized demo hostname. No production environment deployment was requested. The CLI confirmed the two preverified scopes only. No paid plan was selected.

Run `node scripts/check-deployment.cjs` to compare snapshots with the canonical manifest. The v2 CLI output omits top-level app.rovo. It confirms the deployed tools and validator, while the standalone SDK issue remains open. Advertised OAuth scopes are capabilities, not grants. Neither the unauthenticated challenge nor the admin REST 401 is an MCP user permission test.

## Human Gate 1 site checkpoint • 2026-12-14 11:47 MYT

- [Operator usage snapshot](operator-usage.json) at approximately 11:40 MYT showed zero usage, USD 0 extra and USD 0 forecast. Refresh time and account billing configuration remain unverified. No payment, subscription or billing prompt appeared.
- [Official CLI output](demo-site.txt) records one provisioning request followed by the [documented continuation check](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/). The CLI returned the authenticated developer's existing active assignment, one-atlas-vrjv.atlassian.net, expiring 2027-03-14. Do not provision another site.
- [Jira serverInfo](jira-site.json) returned HTTP 200 and the expected Cloud base URL. The isolated demo site is suitable for development testing. Developer assignment is confirmed. Anonymous serverInfo cannot prove Jira admin permissions or organization ownership. Use disposable test data only.
- Read-only forge eligibility -e development again reported eligible version 1.1.0. This is still the empty registration version. No deployment, installation, site configuration or live acceptance test occurred. P-01 remains BLOCKED.

## APTEST live configuration • 2026-12-14 14:51 MYT

This supersedes the Jira access blocker above. The operator's temporary scoped Jira account worked through api.atlassian.com/ex/jira/97a2e2bd-bab7-41bc-b194-9a856e948667. No credentials or email addresses are in the snapshots. The authenticated A identity matched. The exact B email search returned a single distinct active Atlassian user, confirmed by a repeat lookup. Jira hid B's email field. Confirm B's MCP identity at consent.

- [Permission scheme 10103](aptest/scheme.json) was already exclusive to APTEST (10202). Checked association IDs for all 21 classic projects. Added A to APTEST Administrators and B as an individual browse grantee before deleting 23 broad application grants. All 57 grants for atlassian-addons-project-access stayed identical. No group or shared grants changed.
- Jira POST permissions/check results for A [before](aptest/a-before.json) and [after](aptest/a-after.json), B [before](aptest/b-before.json) and [after](aptest/b-after.json) cover all 57 project permission keys and both issue IDs. B has only browse. A has all five required permissions, corroborated by [issue](aptest/confirmA.json) and [project](aptest/confirmproject.json) mypermissions. These administrative checks are partial P-05 evidence. Still need both live asUser MCP checks.
- Preserved the Jira-managed original. Created and [validated](aptest/validation.json) a dedicated copy using the same status IDs, bound the [Forge rule](aptest/checkwf.json) reported by workflow capabilities to global Done transition 41 and selected screen 10434. Jira names this capability forge:expression-validator even for the installed function. Cloud [workflow API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-workflows/) supports the extension key. The switch returned 303. [Readback](aptest/live.json) and [usage](aptest/usedwf.json) confirm the new scheme 10203 and workflow belong only to APTEST. Both [screens](aptest/done-screens.json) expose Description. Recheck snapshots with node scripts/check-aptest.cjs.
- P-04 [first untracked control](aptest/untracked-initial.txt) failed closed because the string-only guard rejected Jira's numeric ID. [Version 2.1.0](gate-deploy.txt) normalizes positive safe integers. [Retry](aptest/untracked-retry.txt) and [transition edit](aptest/description-transition.txt) succeeded. [Logs](gate-live.txt) confirm number, untracked reads at 319 and 145 ms, and descriptionEdited true on the second success. Both controls restored APTEST-1 status, resolution and description. History remains visible. These checks do not establish protected issue denial or timeout behavior.
- [Eligibility](aptest/eligibility.txt) and [installation](aptest/installations.json) reconfirmed. No new scopes. No authenticated External MCP session. No documented activation endpoint found in the Jira OpenAPI paths, Forge CLI or [Forge MCP reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/). Use the per-installation Admin control. Do not use undocumented endpoints.

All six gates remain BLOCKED. Resume with dual OAuth, conditional race, protected workflow controls, post-run usage and console checks.

## OAuth update • 2026-12-14

Operator confirmed External MCP exposure enabled. See [CIMD and DCR investigation](oauth/README.md). Both SDK profiles reached the sign-in boundary. No authenticated tools were called. P-02 and all dependent gates remain BLOCKED.

## December 15 correction

[Updated OAuth scope and loopback evidence](oauth/v2/README.md) supersedes earlier instructions. Both earlier registration methods failed before callback. P-02 remains BLOCKED. Operator exception SEQ-01 allows independent Stage 2 local implementation and tests without waiving any gates.
