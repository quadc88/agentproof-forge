# Development handoff

AgentProofProbe 3.0.0 is installed in development on one-atlas-vrjv.atlassian.net. Both existing MCP sessions discovered all eight actions. Project and issue reads returned FORGE_USER_CONSENT_REQUIRED for both accounts. This code also covers Jira 401 and 403 responses. Neither token expiry nor the exact cause is established.

## One operator procedure

1. From the repository in a private terminal run `node scripts/policy-ids.mjs`. Keep the two output lines local. The helper checks the IDs against the original authenticated identities.
2. In separate Jira browser profiles for A and B, open [APTEST-3](https://one-atlas-vrjv.atlassian.net/browse/APTEST-3) → Apps → AgentProof. If prompted, allow only AgentProofProbe development with the expected Jira read/write and app storage permissions. Stop for unexpected access or charges. Check whether each panel shows “No acceptance contract yet.” Leave the issue unchanged. Skip repeat MCP OAuth.
3. As A, open APTEST → AgentProof Control Tower. At policy v0 paste the Builders line (A and B) and Verifiers line (B only). Leave Contract administrators empty. Keep maximum attempts at 5 and check Allow new demo contracts for APTEST-5 testing. Save once and verify v1. If already configured, compare without overwriting. B keeps Jira Browse Projects only. As B, check that the tower has no Save policy control.
4. Report each panel result, policy version and whether B sees an editor. For errors, give only the step and error code. Never send IDs, tokens or consent links.

## Engineering resume

Use `node scripts/oauth/product.mjs` after the browser check. Require the two known identity hashes, APTEST project 10202 and A-only administration. If the handler still returns 403, distinguish app grant from Jira denial or delegated scope issues before considering any new OAuth. Never substitute the Jira administrative credential. Keep the runner locked until the policy, actors, target and free allowance are confirmed.

Continue formal Level 1 on APTEST-3, security and drift on APTEST-4 and isolated demo checks on APTEST-5. Require real protected Done, rejection, recovery, role isolation, UI and export evidence. Preserve [P-02 through P-05](../evidence/platform-probe/hg1/README.md) and [development results](../evidence/live-tests/development/README.md). Avoid repeating provisioning, installation or the untracked round trip.

COST-01 permits bounded free development testing with monitoring. Pause on charge risk. P-01 and standalone SDK validation remain blocked. SDK-01 permits development only. SEQ-02 defers distribution checks to Stage 3. Sharing, production, Marketplace, paid calls and Level 2 remain unauthorized.
