# Human Gate 1 • remaining operator actions

AgentProofProbe 2.2.0 is installed on one-atlas-vrjv.atlassian.net in development. [P-03 and P-04 passed](../evidence/platform-probe/hg1/README.md). Both existing OAuth sessions reached the MCP service. A returned all five Jira permissions. B needs separate Forge app consent.

1. On the repository host run the following in a private interactive terminal.

   ```bash
   node scripts/oauth/resume.mjs
   ```

   Open the displayed Atlassian link in B’s browser profile only. Check the development probe, site and expected read access. Stop on any mismatch, payment prompt or new scope. Approve the app consent and press Enter in the terminal. No callback paste or new OAuth login is needed. The helper rechecks both identities, checks B is browse-only, then tests denial of the protected race. Report the final status only. Never send the link or sessions.

2. In Developer Console check the refreshed usage time, remaining free headroom, forecast, extra charges, billing settings and distribution prerequisites for AgentProofProbe. Report any unavailable fields. Keep Sharing off.

3. Decide whether to approve the reportJson transport for actions 5 and 6 and the subsequent development-only major upgrade on the existing app and site. The upgrade adds write:jira-work, installs the eight product actions in place of the two probes, and requires product-only APTEST fixtures, workflow checks and role configuration. Authorize those tests only after outstanding Stage 1 checks are resolved. A decision on the transport does not waive live acceptance or the standalone SDK discrepancy.

## Engineering resume

Verify the new evidence under evidence/platform-probe/oauth and evidence/platform-probe/hg1 before crediting P-02 or P-05. Keep the installation unchanged until authorization and gates permit the upgrade. Verify the exact current registration, installation, billing, scope diff and index readiness. Recheck every Done binding and eight-tool exposure. Keep legacy rows blocked. Use fresh issues in APTEST. Use only independent asUser sessions. Stop if expanded consent is required. Do not infer product acceptance from probe tests.

The local product uses AGENTPROOF_PRODUCT_ID. The installed manifest is probe/manifest.yml. [Local verification](../evidence/platform-probe/hg1/verification.txt) and [security review](../evidence/security-tests/local-review.md) are separate from product acceptance. No production, paid services, Sharing, new registration, site or Level 2 execution is authorized.
