# R1 evidence · 2026-12-16 MYT

Reviewed commit `4227e9a4cc8b8cce2e03fb4add6bb9aeb79d175a` received REQUEST_CHANGES. Work is isolated on `engineering/review-remediation-r1`. All five findings reproduced. No live application, storage, Jira, OAuth, deployment or billing request was used.

## Reproduction

The first five AP-R tests in [product.test.ts](../../test/product.test.ts) ran against unchanged baseline source with `node_modules/.bin/vitest run test/product.test.ts -t AP-R`. [Baseline output](baseline.txt) records five failed tests. The three diagnostics under AP-R03 are assertions in one test. The local test harness executes the actual handlers, state machine, dispatcher, repository adapter and validator with simulated Jira and transaction transport. It cannot establish Forge behavior after deployment.

| Finding | Baseline observation | R1 assertion |
| --- | --- | --- |
| AP-R01 | Validator allowed Done after run 2 passed while run 1 was UNKNOWN | Every outstanding status vetoes Done and formal export. A validated late recovery clears the veto. |
| AP-R02 | A single unrelated search result became CREATED | A single hit needs an independent issue read and matching provenance. Negative controls vary ID, key, creator, parent, project, type, labels and summary. |
| AP-R03 | Status exposed the previous run, retained work and issued a simulated Jira create in the destination | Move retires both queues, isolates history, blocks stale claims and rejects replay after a round trip. A fresh destination contract can complete. |
| AP-R04 | Six ten-item cycles failed at the 50-entry limit | Six cycles succeed. Test the maximum retry policy, archived manual work, archive collision rollback and repeated amendment replay. |
| AP-R05 | A historical reservation stayed DISPATCHING | Expire missing or stale timestamps. Simulated result loss covers comment, link and closure, with identity checks, duplicate jobs, competing dispatchers and manual remediation. |

## Verified locally

[Command transcript](local.txt) contains typecheck, build, application tests (96 passed), OAuth policy tests (9 passed), seven historical archive checks, standalone SDK audit and offline Forge lint. The failing shipping checkout inside the simulated integration test is intentional. The R1 regression tests and the integration test itself pass. Historical replay prints statements from successive snapshots. Refer to the later 3.2.0 archive for post-E2 controls and APISO for isolation.

- The local manifest and module policy assertions pass. The independent SDK 13.10.0 audit exits 1 on canonical app.rovo. Preserve the metadata. T-19 remains BLOCKED.
- Offline CLI lint exits 1 during credential storage in the isolated configuration. No authenticated fallback was attempted. A prior 3.2.0 validation cannot validate R1.
- The schema, permissions, module wiring, frozen files, runner and prior evidence are unchanged. The implementation uses existing typed conditional writes and JSON fields. No new manifest attribute or live SDK capability is claimed.

## Boundaries for re-review

No R1 code is deployed. The previous 3.2.0 live evidence belongs to its original revision. Re-review the [R1 decisions](../../execution/R1.md) separately from the recorded live results. In particular check transaction conflicts, actual Jira creator and type shapes, legacy records, timeout behavior and the cost of extra Jira reads before any separately authorized live validation.
