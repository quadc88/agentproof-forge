# Development 3.3.0 · one authorized upgrade

The [operator reading](usage.json) showed zero actual extra and forecast USD at 09:58 MYT on 16 December 2026. KVS reads used 0.6% of the allowance and writes used 0.2%. Functions used about 0.06014%. Backend refresh time was unavailable. Billing settings and post-deployment usage remain unverified.

The [intent](intent.json) pins the reviewed revision. The working branch at 795b321 differed from that revision only under execution and evidence. The [single deployment](deploy.txt) passed Forge lint and manifest validation. [Installation](installed.json) confirms the same development Jira installation on major 3. [Eligibility](eligibility.txt) identifies 3.3.0. [Version details](version.json) verify unchanged modules, functions and scopes with no egress. [Indexes](indexes.json) were active. The [read-only resumption check](resume.json) reconfirmed installation and eligibility after the interruption. No further deployment is authorized.

The [workflow](workflow.json) retained the enabled AgentProof development validator on transition 41 and screen 10434. No transition was attempted. The two existing OAuth profiles independently listed their eight tool schemas, invoked get-next-agent-action and read get-verification-status on three issues each. The actor IDs matched their distinct historical hashes before serialization. Compare [A](verified-a-1797386531097.json) and [B](verified-b-1797386540406.json) with the [pre-upgrade observations](../renewal.md). Administration and transition permission were present only for A. Both saw policy version 3 with maximum attempts 5. The 57-permission bulk query belongs to the earlier snapshot.

| Fixture | Version / run | Evidence | Gate preview | Created / pending | Failed follow-up actions |
| --- | --- | --- | --- | --- | --- |
| APTEST-3 | 22 / 2 | E2 | CLEAR | 3 / 0 | 4 |
| APTEST-4 | 30 / 3 | E2 | CLEAR | 3 / 0 | 4 |
| APTEST-5 | 5 / 1 | Demo only | BLOCKED | 0 / 0 | 0 |

Both profiles retained the same contract versions, commits, run numbers, requirement counts and state versions as before the upgrade. No drift or active leases were observed. Prior follow-up failures remain visible. Creation does not confirm child closure. The new fields are previews, not executed transitions. No new Jira fixture or acceptance mutation occurred.

Replay with `node evidence/development-validation/upgrade/check.cjs` from the repository root. The first summary reports the historical 3.2.0 comparison and the second reports 3.3.0. Final P0/P1, live R1 fault cases, direct browser observations, SDK compatibility, release and Level 2 remain blocked.
