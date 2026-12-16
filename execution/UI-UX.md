# UI/UX sprint intake

Implemented locally on engineering/product-completion. Browser acceptance remains BLOCKED. The panel shows up to ten current-project attempts and checks up to six recent created children as the current user. Only confirmed same-project subtasks with the expected parent get links and a Jira category. Other statuses remain unavailable. The board reports up to 25 visible tracked issues and distinguishes creation counts from failed follow-up work. It does not fetch child statuses in bulk.

The server computes gateStatus through gateAllows with current fields and no proposed edits. blockingReasons explain the snapshot. TRANSITION_ISSUES is separate. Workflow execution still checks project, edited fields and state version. The panel distinguishes E1, E2 and demo evidence, shows independent findings and checks record access on every copy. The admin policy form retains version checks. See [remaining browser checks](HANDOFF.md).

## Show the difference between a dispatched fix and a closed Jira issue

The operator saw three formal remediation subtasks under APTEST-3. The [live run](../evidence/live-tests/development/level1.txt) recorded APTEST-9 through APTEST-11 as CREATED. The [workflow evidence](../evidence/live-tests/development/formal-gate.jsonl) confirms they remained attached at Done. The operator reports that subtasks remain in Backlog even though the app presents the internal work as resolved. The evidence records the parent status and child keys. It does not independently establish every child's current Jira status.

The Control Tower currently counts dispatch entries whose state differs from CREATED as open fixes. A zero count means Jira creation succeeded. It cannot establish that those issues were closed. In both formal runs B lacked permission to close the subtasks or add the audit comment. The dispatcher recorded FAILED_NONBLOCKING for those operations. E2 remains valid.

**Proposed changes**

- Label the count “Pending Jira creation”. Keep the separate count of created remediation issues visible.
- Show the Jira key and closure outcome together. Explain failed closure in ordinary language and link to the existing issue. Display “Status unavailable” if access is missing.
- Keep evidence approval, Jira status and side-effect failures separate. Preserve the audit trail. Never grant extra permissions, retry as an administrator or switch to app identity to make the display look complete.

**Sprint verification**

Use the existing APTEST-3 observations as the baseline. Check an authorized viewer, a Browse-only viewer and unavailable child status. Zero pending creations must never imply all children are Done. Verify no duplicate writes or cross-project disclosures. Keep demo warnings and the formal matrix visible, and test keyboard navigation, clipboard denial and the manual copy fallback.
