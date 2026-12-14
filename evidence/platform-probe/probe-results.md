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
