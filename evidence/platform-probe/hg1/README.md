# Development probe 2.2.0 • 2026-12-15

The CLI [deployment](deploy.txt) used the exact two-action probe manifest in an isolated working directory. [Before](installations.json) and [after](after-install.json) show the same Jira installation. The [major version definition](version.json) and [index status](indexes.json) match the probe. The product was linted only.

## Authentication

Both existing OAuth sessions connected and listed exactly probe-permissions_development and probe-race_development. No new login, client registration or refresh was performed. Initial invocations returned FORBIDDEN from the 2.1.0 handler. The 2.2.0 fix normalizes the trusted backend principal before the asUser Jira calls, rejecting conflicting identities. The A race files include the preceding live permission results with SHA-256 account pseudonyms. B initially received MCP_UNAUTHENTICATED with a separate consent URL at id.atlassian.com. Only the origin and error are retained. The operator added B as a Viewer contributor and completed Forge consent.

P-02 and P-05 passed on 2026-12-15 at 02:05 UTC. The [paired results](../oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json) match the independent [privileged write](a-APTEST-2-BLOCK-1797299104251.json) and [restricted rejection](b-APTEST-2-BLOCK-1797300325327.json). Pseudonyms differ on the same immutable project and issue. A has all five flags. B has only Browse and received 403 UNAUTHORIZED_JIRA_PERMISSION ADMINISTER_PROJECTS. Run `sha256sum -c evidence/platform-probe/hg1/pair.sha256` and `node scripts/check-hg1.cjs` from the repository root. These checks read only saved evidence.

## Live platform evidence

- P-03 passed. Each of four A invocations seeded one version then sent two concurrent conditional writes. Each produced one winner and one HTTP 400 CONDITIONAL_CHECK_FAILED. The following read confirmed version, winner, nested data, array and omitted optional field. This does not prove the product's multi-entity atomicity.
- P-04 passed. The BLOCK trace shows rejection with no projection, with a confirmed forged readyForDone=true, and after deletion. The first BASELINE trace shows a successful transition to Done and return to Backlog, followed by rejection of a transition-screen edit. The first saved-drift request timed out at the client after 18 seconds. The [handler log](gate.txt) recorded a rejection at 01:46:18 UTC. Cleanup verified the original text and status before an isolated retry. The second BASELINE trace captured HTTP 400 with the expected message and verified restoration. Handler times were 206–521 ms. The final BLOCK fixture on APTEST-1 was version 6. APTEST-2 remains blocked at version 2. No real product E2 approval was simulated or credited.

Workflow traces preserve HTTP status, timing, rejection bodies, target checks and description hashes. Original Jira text, unrelated fields, credentials and consent links are excluded. Recheck with `node scripts/check-hg1.cjs` and `node scripts/check-deployment.cjs --hg1`.

[Local tests](verification.txt) cover the normalized principal, observed conflict mapping, protected legacy rows and tool inventory. [Product lint](product-lint.txt) exited 1 for the write scope approval. [Standalone manifest validation](product-sdk.txt) still rejects app.rovo.
