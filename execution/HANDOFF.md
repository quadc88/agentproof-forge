# AgentProof development handoff · 2026-12-15

Development 3.2.0 is installed on one-atlas-vrjv.atlassian.net. Both identities and stored policy v3 were verified. [Live results and evidence index](../evidence/live-tests/development/README.md) cover Level 1, independent approval, role denial, concurrency, drift, demo isolation, exports and workflow transitions. APTEST-3 and APTEST-4 are Done with E2. APTEST-5 remains demo-only in Backlog. APTEST-6 through APTEST-11 are the existing remediation subtasks. B lacks comment and closure privileges. The nonblocking failures are expected and must remain visible.

## T-16 complete

[Restricted project evidence](../evidence/live-tests/t16/README.md) confirms A can read the stored APISO-1 contract. B received exactly the expected browse denial on four requests. Scheme 10104 is exclusive to APISO. Keep this fixture isolated and preserve both independent sessions. No APTEST settings changed.

## Independent review

The [review brief](REVIEW.md) maps the frozen requirements to the evidence. The [UI/UX sprint intake](UI-UX.md) tracks the discrepancy between successful remediation creation and subtasks still in Backlog. No permissions were changed to close them. The two additional local panel tests reconstruct archived rows with a simulated bridge. They do not verify the live rendering.

## Remaining browser check

The [operator observations](../evidence/live-tests/development/operator-ui-2026-12-15.json) confirm the formal E2 badge, Jira statuses, Control Tower, persisted policy and visible subtasks. On [APTEST-3](https://one-atlas-vrjv.atlassian.net/browse/APTEST-3) and [APTEST-5](https://one-atlas-vrjv.atlassian.net/browse/APTEST-5), open AgentProof. Check REQ-1 through REQ-3 for builder evidence and PASS reviews. Verify the demo-only panel warning on APTEST-5. Copy each record and paste privately, checking the formal title and non-authoritative demo watermark. Report only missing rows, warning visibility and whether each copy succeeded or needed a fallback. Do not send the clipboard contents.

## Engineering resume

Run the offline evidence checks documented in README. Preserve all fixtures and existing reports. Do not repeat successful OAuth, live delivery, provisioning or T-16. Earlier snapshots include consent failures and E1-only checks. The later acceptance and isolation archives supersede them.

T-19 remains BLOCKED because the installed standalone SDK rejects app.rovo. P-01 and P-06a remain blocked under the recorded development exceptions. The 10:07 MYT operator reading predates these tests. Neither post-run charges nor the billing settings or refresh timestamp have been confirmed. Check free headroom before any additional live testing. Level 2, production, Sharing, Marketplace and paid operations remain unauthorized.
