# AgentProof V1.2.1 · consolidated independent acceptance review

**Recommendation: withhold release.** Review only, offline. Preserve the frozen [acceptance matrix](../specs/ACCEPTANCE.md) and all existing evidence. Do not authenticate, deploy, run agents or change fixtures. No approval for production, Sharing or distribution is implied.

Start with the [final window audit](../evidence/r1-final/README.md), [release checklist](HANDOFF.md) and [blockers](BLOCKERS.json). The reviewed instrumentation was c6351095d9a7. The inference-independent watchdog was checkpointed at 2e7de794c14e. Development 3.4.0 ran the bound controls. Clean 3.5.0 was restored on the original installation. The reviewed clean source is 659e3ad61105. The package contains instrumentation outside the clean application for inspection only.

## Decision recorded and remaining review

The reviewer accepted R01 only for the observable behavior, inference-independent shutdown and the original installation restored to clean development 3.5.0 at 837d771. R02–R05 are incomplete, with no new defect demonstrated. Production is unapproved. Preserve all accepted historical results.

Review the [clean-only protocol](CLOSURE.md), [driver](../scripts/closure/plan.mjs), [live adapter and shutdown](../scripts/closure/runner.mjs), [local evidence](../evidence/closure/README.md) and [submission draft](SUBMISSION.md). Check fixture targeting, interruption handling, digest reconstruction and the distinction between missing and negative evidence. Retain the [browser and clipboard results](../evidence/r1-consolidation/browser.json). Return only outstanding decisions against the [release checklist](HANDOFF.md). No historical test replay is requested.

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
