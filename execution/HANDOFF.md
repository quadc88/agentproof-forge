# Human Gate 1 • remaining browser actions

[AgentProofProbe development 2.0.0](../evidence/platform-probe/probe-results.md) is installed on [one-atlas-vrjv.atlassian.net](https://one-atlas-vrjv.atlassian.net). Do not provision, register, deploy or install again. The installer warning reflects the Enterprise offering on this Forge-assigned demo site. Confirm the hostname before each change. Stop on any different target, paid seat, billing request or unexpected permission.

The Forge login returned HTTP 401 for direct Jira REST requests. There is no connected Jira admin browser here. Use Account A in the browser. Keep secrets, OAuth links and callbacks local.

## 1. Prepare the isolated project

1. In Developer Console → AgentProof → AgentProofProbe check Usage and costs, refresh time, free headroom and owner access. Confirm distribution prerequisites without activating Sharing. In Jira confirm A has Jira admin rights on the demo site.
2. Create a **company-managed** Kanban software project (space) named AgentProof Sandbox, key APTEST. Do not use shared settings. If that key exists choose a fresh key. Create two Task issues with nonempty descriptions such as “REQ-1 Preserve the sample text.” Leave both outside Done.
3. Register Account B as a distinct Atlassian identity if needed. Invite B to this demo site with Jira access only if free. Give no admin rights. Accept in a separate browser profile.
4. Copy the permission scheme and associate the copy only with APTEST. Grant A browse, edit, create, transition and administer projects. Give B Browse Projects only. Remove inherited broad grants from this copy, including grants via product access, groups, roles, reporter and assignee. Use Permission Helper on both test issues to check A and B. Do not edit other projects or global groups.
5. Use an isolated workflow and workflow scheme for APTEST Tasks. Copy them first if shared. On every transition into Done add the **AgentProof development gate** validator (Validate details in the new editor). Add Description to a dedicated transition screen where supported. Publish the workflow for APTEST only. Record whether the screen passes edits.

## 2. Enable just the two tools

[Atlassian Administration](https://admin.atlassian.com/) → Apps → Sites → one-atlas-vrjv.atlassian.net → Connected apps → AgentProofProbe (development) → External MCP. Enable only **Inspect Jira permissions** (probe-permissions) and **Race conditional writes** (probe-race). Do not enable unrelated tools. Review app and site identity if either tool is absent.

## 3. Consent independently

From this repository run one command at a time. Open the first authorization URL in A's browser profile and the second in B's. Select the demo site each time. Return each callback only to its own local terminal if prompted. The helper uses separate local Codex homes and requests read:jira-work. Stop if prompted for unexpected access. No broad OAuth defaults or new Forge app registration are needed.

```bash
bash scripts/probe-login.sh a
bash scripts/probe-login.sh b
```

Return the two issue keys, project key, transition screen availability, console findings and whether both logins succeeded. Never send tokens or callback URLs. Keep both local profiles available. A failed consent or missing tool leaves P-02 blocked.

## Resume M1.4

Save timestamped, credential-free raw outputs under evidence/platform-probe/ and index them in probe-results.md. Keep failures and uncertain results BLOCKED.

- P-01 and P-06a retain v2 eligibility and capture post-install usage and console distribution prerequisites without enabling Sharing.
- P-02 and P-05 call probe-permissions with the same issueKeyOrId in both profiles. Require distinct account IDs and the expected five permission flags. Verify B cannot run probe-race.
- P-03 as A invoke probe-race with issueKeyOrId and mode BLOCK. Require exactly one commit and one confirmed conditional conflict, matching winner, version increment of one, array/object preservation and omitted optional field. Investigate unknown error codes.
- P-04 require Done denial before and after independently setting agentproof_projection to {"readyForDone":true} and deleting it. Use Jira REST PUT then DELETE on /rest/api/3/issue/{id}/properties/agentproof_projection as A. Run BASELINE on the same issue, edit description and require denial. Rebaseline, change description on transition and require denial. Finally confirm unchanged baseline allows Done. Capture development logs, timing and field presence. This fixture tests platform behavior only and grants no E2 verdict. Never reuse this probe installation as the product.
- Stage 2 stays locked until all live evidence is verified or an explicit exception is logged. Independent review and P-06b remain pending.
