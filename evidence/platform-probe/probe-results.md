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
