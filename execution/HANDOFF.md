# AgentProof development handoff

[Development 3.0.0 results](../evidence/live-tests/development/README.md) include all eight MCP calls, T-01 and T-06, E1 drift rejection and three Jira remediation subtasks. The operator saw “No acceptance contract yet” on APTEST-3 as A. A's saved identity, project administration and builder access are verified. B can list tools, but project and issue reads return 403 FORGE_USER_CONSENT_REQUIRED. APTEST-5 was uninitialized and denied demo registration.

## One operator check

1. As B, open [APTEST-3](https://one-atlas-vrjv.atlassian.net/browse/APTEST-3) → Apps → AgentProof. Accept only the expected development app Jira read/write and storage grant if prompted. Check whether the panel shows “No acceptance contract yet.” In the APTEST Control Tower confirm B has no Save policy button.
2. As A, refresh APTEST → AgentProof Control Tower. Note the displayed policy version. Use `node scripts/policy-ids.mjs` privately to compare the IDs if needed. Builders should be A and B, Verifiers only B, Contract administrators empty, maximum attempts 5. Enable “Allow new demo contracts” for the APTEST-5 test. Save only if changes are needed, then refresh and confirm the persisted version and checkbox. Leave Jira permissions unchanged. Stop on unexpected scope or cost.
3. Report the B panel result, whether B has an editor, and A's refreshed policy version, role match and demo checkbox state. Send only error codes for failures. Do not send IDs, credentials, links or tokens. No MCP login is requested.

## Resume

Use `node scripts/oauth/product.mjs` to recheck both account hashes and A-only administration after the browser check. Do not replace B with Jira administrative credentials. Keep the formal runner locked until access, roles and free headroom are confirmed. A repeated consent error can also reflect a Jira denial. Check the underlying grant before requesting new OAuth.

- APTEST-3 is reserved for the untouched formal Level 1 run. Once ready, use `BUILDER_MCP_PROFILE=a VERIFIER_MCP_PROFILE=b node reference-runner/run.mjs --development APTEST-3`. Verify actual Done and sanitize exported evidence before staging.
- APTEST-4 is ready for the two-builder race at state v16. Keep APTEST-6 through APTEST-8. Test B's permission denial, unauthorized verifier A against a B submission, and both drift paths after valid independent approval on a description-derived contract. Avoid replaying the archived E1 controls.
- APTEST-5 needs demo registration and B's single-account logical loop, watermarked export and denied Done. Verify UI and exports on actual issues. T-16 requires an independently restricted project fixture outside the current APTEST-only authorization. Do not query unrelated projects.

P-02 through P-05 remain passed. COST-01 permits bounded free testing only. SDK-01 and SEQ-02 leave the standalone SDK and distribution checks blocked. Keep Sharing, production, Marketplace, paid calls and Level 2 disabled.
