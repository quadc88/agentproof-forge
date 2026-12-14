# Stage 1 evidence index • 2026-12-14

All live probes remain BLOCKED. The following partial results supersede the unregistered diagnostics.

| Gate | Observed | Remaining evidence |
| --- | --- | --- |
| P-01 | [CLI lint and eligibility](auth-check.txt), [empty existing version](development-version.json), [registered SDK checks](registered-checks.txt), [Node 24](node24.txt) | Actual usage and cost headroom, development probe deployment, eligibility for that version, live storage behavior |
| P-02 | No site or OAuth tests | External exposure and two distinct authenticated callers |
| P-03 | Local code compiled | Real conditional race and entity round trip |
| P-04 | Local drift and failure checks only | Attached validator, positive control, tamper and drift tests with timing |
| P-05 | Local authorization tests only | Five Jira flags for each account and restricted write rejection |
| P-06a | Canonical CLI lint clean, SDK rejects metadata | Deployed canonical compatibility and console prerequisites, without Sharing |

## Human Gate 1 site checkpoint • 2026-12-14 11:47 MYT

- [Operator usage snapshot](operator-usage.json) at approximately 11:40 MYT showed zero usage, USD 0 extra and USD 0 forecast. Refresh time and account billing configuration remain unverified. No payment, subscription or billing prompt appeared.
- [Official CLI output](demo-site.txt) records one provisioning request followed by the [documented continuation check](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/). The CLI returned the authenticated developer's existing active assignment, one-atlas-vrjv.atlassian.net, expiring 2027-03-14. Do not provision another site.
- [Jira serverInfo](jira-site.json) returned HTTP 200 and the expected Cloud base URL. The isolated demo site is suitable for development testing. Developer assignment is confirmed. Anonymous serverInfo cannot prove Jira admin permissions or organization ownership. Use disposable test data only.
- Read-only forge eligibility -e development again reported eligible version 1.1.0. This is still the empty registration version. No deployment, installation, site configuration or live acceptance test occurred. P-01 remains BLOCKED.
