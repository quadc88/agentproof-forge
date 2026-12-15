# AgentProof development handoff · 2026-12-15

Development 3.2.0 is installed on one-atlas-vrjv.atlassian.net. Both identities and stored policy v3 were verified. [Live results and evidence index](../evidence/live-tests/development/README.md) cover Level 1, independent approval, role denial, concurrency, drift, demo isolation, exports and workflow transitions. APTEST-3 and APTEST-4 are Done with E2. APTEST-5 remains demo-only in Backlog. APTEST-6 through APTEST-11 are the existing remediation subtasks. B lacks comment and closure privileges. The nonblocking failures are expected and must remain visible.

## One operator response

1. In the existing Jira session, open [APTEST-3](https://one-atlas-vrjv.atlassian.net/browse/APTEST-3) and [APTEST-5](https://one-atlas-vrjv.atlassian.net/browse/APTEST-5) → Apps → AgentProof. Refresh evidence. Confirm the formal E2 and demo-only badges, three PASS rows, lease and remediation display. Use Copy acceptance record on each and paste privately. Confirm the formal heading and demo non-authoritative watermark. On the Control Tower check all three tracked statuses. Report only results or error codes. No account IDs or clipboard contents.
2. T-16 requires a restricted second Jira project. The current authorization is APTEST only. If desired, authorize one isolated, free, company-managed test project and one disposable issue on the same demo site, accessible to A and denied to B, with no shared scheme changes. Alternatively identify a pre-existing isolated test issue and explicitly authorize that target. Leave T-16 blocked if neither is available.
3. For cost monitoring report the latest displayed usage and actual and forecast charges when available. Include settings and refresh time only if visible. Stop on charge risk.

## Engineering resume

Preserve both OAuth sessions and policy v3. Do not rerun the successful deliveries, modify completed fixtures, re-register the app or reconfigure Jira. Validate saved evidence using `node scripts/check-acceptance.mjs`, `node scripts/check-security.mjs` and the local checks in README. For an authorized restricted fixture verify A's positive control and B's no-data denial with their own MCP sessions. Do not substitute administrative credentials. Reference-runner execution is closed for the completed fixture.

P0 remains blocked on T-16 and standalone SDK validation including T-19. P-01 and P-06a remain blocked under the recorded development exceptions. P1 requires the final live UI check. Level 2, production, Sharing, Marketplace and paid operations remain unauthorized.
