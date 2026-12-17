# Clean development closure protocol

**Prepared offline on 17 December 2026. No live authority.** The reviewer accepted R01's observable behavior and independent clean restoration at 837d7715ffc4cebfb17aa317d48a146da0659f9d. R02–R05 lack observations. None of these gaps demonstrates a new defect. See the [evidence ledger](../evidence/r1-final/README.md) and [single checklist](HANDOFF.md).

## Minimum proof on development 3.5.0

Use only the retained disposable pair on one-atlas-vrjv.atlassian.net. P is APTEST-17 (66417) and Q is APTEST-18 (66418). Neither the expired timer nor the original control code is reactivated. No new parent or fault is needed. The original UNKNOWN and interrupted reservation were injected before Jira send. Never describe them as external outages.

| Finding | Required clean observations | Remaining dependency |
| --- | --- | --- |
| R02 | Both parents have their original marker, actor, contract and run. P v11 already has one empty poll. Q v5 has zero. Under Q, A creates exactly two lookalikes. One has P's two correlations and incorrect parent. One has Q's correct parent and incorrect dispatch. Require exactly one complete indexed hit each, canonical IDs, creator, title, labels and type. Require each matching key in MANUAL_RECOVERY_REQUIRED with UNVERIFIED_CANDIDATE, unchanged poll count and no adopted key. Repeat canonical reads and prove child counts 0 and 2. | Existing clean interfaces and private correlations suffice. No fabricated timeouts. |
| R05 | Correlate the unique historical R1_RESERVED v11 actor match and timestamp with B's verdict, identical receipts at 38–39, initial zero comments and the same reserved job. After 121 real seconds A reconciles P. Require v13 receipt, v14 E2, FAILED_NONBLOCKING and UNKNOWN_AFTER_INTERRUPTION. Replay the same A request and compare receipt digest, job and zero comments. | Clean MCP hides the actor. The original log establishes B before expiry. The P archive check below verifies B was retained after recovery. Do not infer stored identity from a comment count or claim a new replay of B's historical verdict. |
| R04 | For calls 47–49 require the unique R1_ARCHIVE v5 marker, unchanged source, failed commit, absent receipt and unlinked collision. Compare both the marker and reconstructed preimage digests. Advance Q through v6 to manual v7. If private reads confirmed, amend once at expected v7, replay the identical request to verify the v8 receipt, require a new blocked contract with zero attempts and empty active queues. Compare the retired snapshot and head. | Clean MCP hides the archive head and receipt body. Without a supported read, leave Q at v7. Neither a 409 nor a successful amendment proves linkage. |
| R03 | Move only P with E2 and zero children last. Track by immutable ID in APISO. The first A status commits invalidation. Require v15, NONE, drift, blocked gate, empty requirements, no lease, run, work or export. Require B's precise Jira Browse denial, A's empty reconciliation at v16, unchanged children and zero comments. | Clean interfaces suffice. APISO has no established equivalent protected workflow. This checks Jira access denial and the authoritative gate preview. It does not attempt a Done transition or prove an APISO workflow validator. Retain the earlier lease evidence and T-12 unit/integration scope. |

### Private evidence and deployment decision

Before any write, require exactly one diagnostic of each kind in the historical UTC intervals around 07:02:47 and 07:03:10 on December 16. The CLI only offers a lower time bound in this installation. Filter its bounded development stream in memory and save only matched fields. Missing or malformed diagnostics halt the run. Log retention and format are unverified. A new deployment cannot reconstruct missing historical logs.

The installed CLI storage commands provide remote index listings and local storage administration. No supported remote row reader has been established. Check official access options before approval of the amendment. Never use undocumented APIs, a broad dump, or a generic debug endpoint. If available, obtain only these exact development rows through an authorized read-only path after the run.

| File under the private operator directory | ap-issue-state key | ap-idempotency key |
| --- | --- | --- |
| closure-archive-P.json | 66417 at v16 | retire-cycle#66417#A#14 |
| closure-archive-Q.json | 66418 at v8 | retire-cycle#66418#A#7 |

Replace A locally with the authenticated actor ID. Each owner-only file has fields `key` (full receipt key), `state` and `row` (original entity values with encoded data). Preserve provenance privately with environment, retrieval time and read method. Use `node -r ./scripts/offline.cjs scripts/closure/runner.mjs --archive P` or `--archive Q`. Only the version, linkage and digest are printable. The verifier checks the scope, actor hash, head, cycle, digest of the entire archived payload, both stored hashes and the independent preimage. The P digest includes B's original job identity. Local parsing cannot attest the source of a supplied file.

**No deployment requested.** If no supported read exists, only hidden archive linkage and retained actor proof need a separately reviewed, fixture-bound read mechanism or equivalent Atlassian attestation. Lost rollback evidence may require a new instrumented collision with new authorization. Do not assume that need before checking logs. A missing historical signal remains BLOCKED. Neither alternative is part of this grant.

## Execution after authorization only

The [runner](../scripts/closure/runner.mjs) is restricted to the original app and single development installation, clean reviewed Git tree, existing two identities and private Jira credential. Keep the existing ignored owner-only dist/closure-private/pins.json local and backed up privately before any build cleanup. Its reconstructed source hash must match the reviewed bound delta. No private pins ship in the review package.

1. Complete the [authorization checklist](HANDOFF.md). The two stored sessions were expired at the offline check. Only after authorization, renew each expired profile independently via `node scripts/oauth/login.mjs a --manual` and the corresponding `b` command. Never relay tokens or callback URLs to a reviewer. Require both sessions to outlast the window.
2. After approval, the executing operator or authorized automation creates mode 0600 `~/.config/agentproof/closure-grant.json`. Set scope to `CLEAN_350_66417_66418_ONLY`, approved to true, reviewedHead to the full approved commit, site to the exact hostname above, start to the agreed epoch milliseconds and archiveReadConfirmed to a boolean. Use false unless the direct read is confirmed and authorized. Supply a fresh usage object in the same shape as [the historical example](../evidence/r1-final/usage.json). Never reuse its figures. Reject an observation older than 15 minutes, warnings, nonzero charges or less than the conservative 10% margin.
3. Start once from the checkout with `systemd-run --user --collect --unit=agentproof-clean-closure --working-directory="$PWD" --setenv=PATH="$PATH" --property=UMask=0077 --property=RuntimeMaxSec=1205 /bin/bash scripts/closure/run.sh --authorized`. No AI process is required. The script uses a nonblocking lock, external timeout and absolute journal deadline. Stop with `systemctl --user stop agentproof-clean-closure` on any warning. The service has no deployment or control activation path.
4. Budget is 20 minutes and 84 attempted logical operations. The full nominal simulation used 59 including two connections and two tool listings. Skipping amendment saves three. Extra capacity is for bounded indexing, move visibility and one recovery. Each CLI invocation, Jira request and MCP tool attempt counts. Internal platform HTTP traffic is outside this count. Do not reset the deadline or counters. Browser observations and prerequisite checks are separate read-only tasks.
5. Every attempted operation is checkpointed before transport with a digest. A private atomic, fsynced journal at `~/.config/agentproof/closure-350.json` stores counters, sanitized observations and response hashes. No full Jira body, session, callback or dispatch token belongs in Git. Index polls stop at four and move reads at five. One resume after a transport interruption uses the identical command and grant. It rechecks identities and scope. Never resume an assertion failure as a transport interruption. Never reissue an uncertain create or move. Exact idempotency and payload are preserved for MCP retries. Never delete a journal to retry. Stop on drift, incomplete search, timeout, authorization failure or exhaustion.
6. On interruption in-flight requests may still complete. Preserve the journal and fixtures. No controls require shutdown or rollback. Inspect the sanitized record and exact private proofs offline, then archive only reviewed sanitized results. A closed journal carries no automatic acceptance decision. Jira moves can still race a request already issued by Forge.

## Offline rehearsal

Run only the new suites with the installed dependencies. The binding check is local to the original operator workspace.

```sh
export NODE_OPTIONS="--require=$PWD/scripts/offline.cjs"
node scripts/closure/runner.mjs --bindings
node --test --test-reporter=spec scripts/closure/rehearse.test.mjs
node_modules/.bin/vitest run scripts/closure/handlers.test.js
node scripts/closure/t19.cjs
```

The last command must stay nonzero while the standalone schema rejects canonical metadata. See the [rehearsal and SDK evidence](../evidence/closure/README.md).
