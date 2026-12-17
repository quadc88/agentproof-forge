# AgentProof V1.2.1 · consolidated independent acceptance review

**Recommendation: withhold release.** Review only, offline. Preserve the frozen [acceptance matrix](../specs/ACCEPTANCE.md) and all existing evidence. Do not authenticate, deploy, run agents or change fixtures. No approval for production, Sharing or distribution is implied.

Start with the [final window audit](../evidence/r1-final/README.md), [release checklist](HANDOFF.md) and [blockers](BLOCKERS.json). The reviewed instrumentation was c6351095d9a7. The inference-independent watchdog was checkpointed at 2e7de794c14e. Development 3.4.0 ran the bound controls. Clean 3.5.0 was restored on the original installation. The reviewed clean source is 659e3ad61105. The package contains instrumentation outside the clean application for inspection only.

## Decision requested

1. Assess R01 against the combined run, status, export, transition and Jira readback evidence. Separate the injected ambiguity from a real Jira failure. Report any evidence contradicting the narrow PASS.
2. Assess R02–R05 separately. Distinguish partial observations and missing assertions from demonstrated product defects. No local rehearsal substitutes for live evidence.
3. Check both build inventories, the operation ledger, timing, [watchdog](../scripts/r1-closeout/restore.py) and [closeout](../evidence/r1-final/verification.json). Decide whether restoration evidence is sufficient independently of product acceptance.
4. Return a decision per remaining P0/P1 and distribution gate. Cite files, operation numbers, and the minimum missing proof. The [browser update](../evidence/r1-consolidation/browser.json) covers the reviewer-accepted real clipboard outputs. It does not prove formal matrix rendering or role-specific UI controls.

## Historical evidence map

| Scope | Evidence |
| --- | --- |
| P-02 through P-05 | [Stage 1 archive](../evidence/platform-probe/hg1/README.md) |
| T-01, T-04, T-06 and negative controls | [Security controls](../evidence/live-tests/development/security.jsonl) and [workflow results](../evidence/live-tests/development/security-workflow-1797316707829435241.jsonl) |
| T-02, T-03, T-05, T-07, T-11 and Level 1 | [Development 3.2.0 archive](../evidence/live-tests/development/README.md), including the three exports, Jira transition results and Git reports |
| T-16 | [APISO isolation](../evidence/live-tests/t16/README.md) |
| T-08 through T-10, T-12 through T-15, T-17 and T-18 | [Local unit and integration report](../evidence/integration-tests/review-local.txt). Check simulated dependencies against the live evidence separately. |
| T-19 | [Standalone SDK failure](../evidence/integration-tests/review-sdk.txt) and [authenticated deployment](../evidence/live-tests/development/restored-deploy.txt) |
| P1 | [Operator report](../evidence/live-tests/development/operator-ui-2026-12-15.json), [local UI checks](../evidence/integration-tests/review-ui.txt) and [remaining browser checks](HANDOFF.md) |

The earlier E1 archive predates the post-E2 drift pass. The earlier consent denials predate the verified identities and policy v3. Follow timestamps and fixture IDs. The deliberate first-run shipping failure is part of the Level 1 acceptance test.

## Offline evidence verification

From the extracted package run `python3 evidence/r1-final/audit.py`. No network, Git metadata or installed SDK is required. The [prior independent review record](R1.md), [local controls](../evidence/r1-candidate/README.md), [earlier live window](../evidence/r1-live/window-20261216/README.md) and [standalone SDK failure](../evidence/validation-candidate/local.txt) retain their original scope.

The review archive contains development identifiers and pseudonymous actor hashes. Keep it private. From the clean Git checkout, `python3 scripts/review-bundle.py` packages tracked HEAD with a companion SHA-256 checksum. The zip comment contains its full Git revision.
