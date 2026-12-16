import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync, openSync, closeSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { tools, requirements } from './run.mjs'
import { verifyActors } from './target.mjs'
import { agents } from './agents.mjs'
import { journal } from './journal.mjs'
import { hash, patch, fixture, measure } from './sandbox.mjs'

const caps = {
  rounds: 10,
  calls: 100,
  wall: 1800000,
  test: 60000,
  agent: 180000,
  invocations: 20,
}
const roles = ['builder', 'verifier']
const strict = 'STRICT_AUTHENTICATED'
export function adjudicate(rows, report) {
  assert(Array.isArray(rows) && rows.length === requirements.length)
  return requirements.map(({ reqId }) => {
    const row = rows.find((r) => r.reqId === reqId)
    assert(row && ['PASS', 'FAIL', 'INCOMPLETE'].includes(row.status))
    assert.deepEqual(Object.keys(row).sort(), ['note', 'reqId', 'status'])
    assert(
      typeof row.note === 'string' &&
        /^[a-zA-Z0-9 .,()<>!?-]{15,500}$/.test(row.note) &&
        (row.note.match(/[a-zA-Z0-9]/g)?.length ?? 0) >= 15,
    )
    if (row.status === 'PASS')
      assert(
        JSON.parse(report.requirementProofsJson)
          .find((p) => p.reqId === reqId)
          ?.note.endsWith(' · passed'),
      )
    return row
  })
}
export async function controller(options) {
  // Hold an advisory lock across the full session, including an ambiguous transport response.
  const fd = openSync(options.dir, 'r')
  try {
    assert(
      spawnSync('/usr/bin/flock', ['-n', '3'], {
        stdio: ['ignore', 'ignore', 'ignore', fd],
        env: {},
      }).status === 0,
      'Journal busy',
    )
    return await drive(options)
  } finally {
    closeSync(fd)
  }
}
function budgets(limits) {
  const budget = { ...caps, rounds: 5, ...limits }
  for (const [k, v] of Object.entries(budget))
    assert(Number.isSafeInteger(v) && v > 0 && v <= caps[k])
  return budget
}
async function drive({
  dir,
  target,
  clients,
  rolesApi,
  limits = {},
  verify,
  now = Date.now,
}) {
  const budget = budgets(limits)
  const { data: d, save } = journal(dir, { target, budget, requirements })
  assert(!d.denied, 'Review the prior authorization failure')
  const remaining = () => {
    const t = now(),
      left = d.started + budget.wall - t
    assert(
      t >= d.started &&
        left > 0 &&
        (!target.validUntil || t < target.validUntil),
      'Wall budget',
    )
    return Math.min(left, (target.validUntil ?? Infinity) - t)
  }
  async function call(w, i, args) {
    remaining()
    assert(d.calls < budget.calls, 'Call budget')
    d.calls++
    save()
    let timer
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error('Transport timeout')),
          Math.min(30000, remaining()),
        )
      })
      const result = await Promise.race([
        clients[w].call(tools[i], args),
        timeout,
      ])
      remaining()
      if ([401, 403].includes(result.statusCode)) {
        d.denied = true
        save()
      }
      assert(
        result.statusCode === 200 ||
          (!d.contract &&
            i === 1 &&
            result.statusCode === 404 &&
            result.error === 'UNINITIALIZED'),
        'Transport denied or unavailable',
      )
      return result
    } finally {
      clearTimeout(timer)
    }
  }
  const discover = (w) =>
    call(w, 2, { projectKeyOrId: target.projectId, role: roles[w] })
  const identities = [await discover(0), await discover(1)]
  verify(identities)
  const ids = identities.map((i) => i.actorAccountId)
  assert(
    ids[0] &&
      ids[1] &&
      ids[0] !== ids[1] &&
      identities.every((i) => i.projectId === target.projectId),
  )
  const principals = ids.map(hash)
  if (d.principals) assert.deepEqual(principals, d.principals)
  d.principals = principals
  const issue = { issueKeyOrId: target.id }
  function stage(w, i, params) {
    assert(!d.pending)
    const args = { ...issue, ...params, idempotencyKey: randomUUID() }
    d.pending = { w, i, args, digest: hash(JSON.stringify(args)), tries: 0 }
    save()
  }
  async function commit() {
    const p = d.pending,
      { w, i, args } = p
    assert(
      args.issueKeyOrId === target.id &&
        [0, 3, 4, 5, 6].includes(i) &&
        (i === 3
          ? (args.action === 'CLAIM' ||
              (args.action === 'RENEW' && args.leaseId === d.lease)) &&
            [0, 1].includes(w) &&
            roles[w] === args.role
          : w === Number(i === 5)) &&
        p.digest === hash(JSON.stringify(args)) &&
        ++p.tries <= 3,
      'Unsafe retry',
    )
    const r = await call(w, i, structuredClone(args))
    assert(r.issueId === target.id)
    if (i === 0) {
      assert(r.contractVersion === 1 && /^[a-f0-9]{64}$/.test(r.contractHash))
      d.contract = { contractHash: r.contractHash, contractVersion: 1 }
    } else {
      assert(
        r.contractVersion === 1 && r.contractHash === d.contract.contractHash,
      )
      if (i === 3) {
        assert(
          r.activeLease?.holderAccountId === ids[w] &&
            r.activeLease.role === roles[w] &&
            r.activeLease.leaseId &&
            (args.action !== 'RENEW' || r.activeLease.leaseId === args.leaseId),
        )
        d.lease = r.activeLease.leaseId
      } else if (i === 4 || i === 5) {
        assert(r.runId === args.runId && r.runNumber === d.rounds.length)
        delete d.lease
        d.rounds.at(-1)[i === 4 ? 'submitted' : 'reviewed'] = true
      }
    }
    d.last = { i, key: args.idempotencyKey, digest: p.digest }
    delete d.pending
    save()
  }
  if (!d.contract) {
    for (const w of [0, 1]) {
      const s = await call(w, 1, issue)
      assert(
        s.actorAccountId === ids[w] &&
          s.issueId === target.id &&
          s.issueKey === target.key &&
          s.projectId === target.projectId &&
          s.policyVersion === target.policyVersion &&
          s.maxAttempts === target.maxAttempts,
      )
      if (s.error === 'UNINITIALIZED') assert(w ? s.canVerify : s.canBuild)
      else
        assert(
          d.pending?.i === 0 &&
            s.lifecycleState === 'CONTRACT_LOCKED' &&
            s.contract.version === 1 &&
            !s.activeLease &&
            !s.contractDrift &&
            s.protectionMode === strict,
        )
    }
    if (!d.pending)
      stage(0, 0, {
        expectedVersion: 0,
        requestedMode: strict,
        requirementsJson: JSON.stringify(requirements),
      })
    assert(d.pending.i === 0)
    await commit()
  }
  async function status(w) {
    const s = await call(w, 1, issue)
    assert(
      s.issueId === target.id &&
        s.issueKey === target.key &&
        s.projectId === target.projectId &&
        s.actorAccountId === ids[w],
    )
    assert(
      s.protectionMode === strict &&
        !s.contractDrift &&
        s.contract.version === 1 &&
        s.contract.contractHash === d.contract.contractHash,
      'Stale contract',
    )
    assert.deepEqual(s.contract.requirements, requirements)
    assert(
      s.policyVersion === target.policyVersion &&
        s.maxAttempts === target.maxAttempts,
      'Policy changed',
    )
    return s
  }
  function bound(s, n) {
    assert(s.latestRunNumber === n, 'Unexpected run')
    if (!n) return assert(!s.latestRun)
    const r = s.latestRun,
      local = d.rounds[n - 1]
    assert(
      r?.runNumber === n &&
        r.runId === local.runId &&
        r.gitCommitSha === local.sha &&
        r.repoId === 'demo-target-repo' &&
        r.submitterAccountId === ids[0] &&
        r.projectId === target.projectId &&
        r.issueId === target.id &&
        r.contractVersion === 1 &&
        r.contractHash === d.contract.contractHash,
      'Run mismatch',
    )
    if (r.verdict)
      assert(
        r.verdict.runId === r.runId &&
          r.verdict.runNumber === n &&
          r.verdict.gitCommitSha === r.gitCommitSha &&
          r.verdict.contractVersion === 1 &&
          r.verdict.contractHash === d.contract.contractHash &&
          r.verdict.verifierAccountId === ids[1] &&
          local.verdicts &&
          JSON.stringify(
            r.verdict.verdicts.map(({ reqId, status, note }) => [
              reqId,
              status,
              note,
            ]),
          ) ===
            JSON.stringify(
              local.verdicts.map(({ reqId, status, note }) => [
                reqId,
                status,
                note,
              ]),
            ),
      )
  }
  function owned(s, w, margin = 0) {
    const l = s.activeLease
    assert(
      d.lease &&
        l?.leaseId === d.lease &&
        l.holderAccountId === ids[w] &&
        l.role === roles[w] &&
        l.expiresAt > now() + margin,
      'Lease lost or near expiry',
    )
  }
  function ask(w, data) {
    assert(++d.agents <= budget.invocations, 'Invocation budget')
    save()
    const result = rolesApi[roles[w]](
      structuredClone({ ...data, requirements }),
      Math.min(budget.agent, remaining()),
    )
    remaining()
    return result
  }
  for (;;) {
    const s = await status(0),
      n = d.rounds.length,
      last = d.rounds.at(-1),
      pending = d.pending
    if (d.terminal)
      assert(
        s.lifecycleState === 'ESCALATED' &&
          s.latestRun?.runId === d.terminal.runId,
        'Terminal run changed',
      )
    const submitted = n - Number(!!last && !last.submitted)
    if (pending?.i === 4 && s.latestRunNumber === n) bound(s, n)
    else bound(s, submitted)
    if (s.lifecycleState === 'ESCALATED') {
      assert(
        n > 0 &&
          s.latestRunNumber === n &&
          !s.activeLease &&
          s.remediationAttempts === target.maxAttempts &&
          s.escalationReport?.unresolvedReqs?.length,
        'Invalid escalation',
      )
      const run = s.latestRun
      assert(
        run.verdict
          ? run.verdict.verdicts.some((v) => v.status !== 'PASS')
          : run.precheckFindings.length > 0,
        'Missing failure',
      )
      assert(
        !pending || pending.i === (run.verdict ? 5 : 4),
        'Unexpected escalation',
      )
      d.terminal = { outcome: 'ESCALATED', runId: run.runId, rounds: n }
      save()
      return d.terminal
    }
    if (pending) {
      const { w, i } = pending,
        current = w ? await status(w) : s
      assert(current.version === s.version)
      if (i === 3 && pending.args.action === 'RENEW') owned(current, w)
      if (i === 3 && current.activeLease)
        assert(
          current.activeLease.holderAccountId === ids[w] &&
            current.activeLease.role === roles[w] &&
            current.activeLease.expiresAt > now(),
        )
      if (
        (i === 4 && s.latestRunNumber !== n) ||
        (i === 5 && !s.latestRun?.verdict)
      )
        owned(current, w)
      if (i === 6)
        assert(
          !current.activeLease &&
            !current.outbox.some((o) =>
              ['MANUAL_RECOVERY_REQUIRED', 'RECONCILIATION_ANOMALY'].includes(
                o.status,
              ),
            ),
        )
      await commit()
      continue
    }
    assert(!last || last.submitted)
    if (last?.reviewed) assert(s.latestRun.verdict, 'Missing recorded review')
    const open = s.outbox.filter((o) => o.status !== 'CREATED' || !o.subTaskKey)
    if (open.length) {
      assert(
        !s.activeLease &&
          open.every(
            (o) =>
              [
                'PENDING',
                'FAILED_RECOVERABLE',
                'UNKNOWN',
                'DISPATCHING',
              ].includes(o.status) && o.reconcilePollCount < 3,
          ),
        'Manual recovery',
      )
      assert(
        open.every(
          (o) => o.status !== 'DISPATCHING' || now() >= o.dispatchedAt + 120000,
        ),
        'Await dispatch timeout',
      )
      assert(++d.polls <= 3, 'Reconciliation budget')
      stage(0, 6, {})
      continue
    }
    d.polls = 0
    if (s.lifecycleState === 'VERIFIED_READY_FOR_DONE') {
      assert(
        last?.reviewed &&
          last.verdicts.every((v) => v.status === 'PASS') &&
          s.latestRun.verdict &&
          !s.activeLease &&
          s.gateStatus === 'CLEAR' &&
          s.trustLevel === 'E2',
      )
      const { json, markdown } = await call(1, 7, issue)
      const proof = json.proof
      assert(
        json.issueId === target.id &&
          json.issueKey === target.key &&
          json.trust.startsWith('E2:') &&
          proof.runNumber === n &&
          proof.runId === last.runId &&
          proof.gitCommitSha === last.sha &&
          proof.contractHash === d.contract.contractHash &&
          proof.contractVersion === 1 &&
          proof.builderAccountId === ids[0] &&
          proof.verifierAccountId === ids[1],
      )
      assert.deepEqual(
        JSON.parse(markdown.split('~~~json')[1].split('~~~')[0]),
        JSON.parse(JSON.stringify(json)),
      )
      assert((await status(1)).version === s.version)
      d.exportDigest = hash(markdown)
      save()
      return { outcome: s.lifecycleState, rounds: n, digest: d.exportDigest }
    }
    const w = Number(s.lifecycleState === 'AWAITING_INDEPENDENT_VERIFICATION')
    if (w) assert(last && !last.reviewed && !s.latestRun.verdict)
    else {
      assert(
        [
          'CONTRACT_LOCKED',
          'CHANGES_REQUESTED',
          'EVIDENCE_REJECTED_PRECHECK',
        ].includes(s.lifecycleState),
      )
      assert(n < Math.min(budget.rounds, target.maxAttempts), 'Round budget')
      if (s.lifecycleState === 'CHANGES_REQUESTED')
        assert(last.reviewed && s.latestRun.verdict)
    }
    const current = w ? await status(w) : s
    assert(current.version === s.version)
    if (!d.lease) {
      assert(!current.activeLease, 'Unexpected lease')
      const page = await discover(w)
      assert(
        page.actorAccountId === ids[w] &&
          page.projectId === target.projectId &&
          page.items.some(
            (i) => i.issueId === target.id && i.issueKey === target.key,
          ),
        'No eligible task',
      )
      stage(w, 3, { role: roles[w], action: 'CLAIM' })
      continue
    }
    owned(current, w)
    const margin = budget.agent + budget.test + 60000
    if (current.activeLease.expiresAt <= now() + margin) {
      assert(d.renewed !== d.lease, 'Renewal did not restore lease window')
      d.renewed = d.lease
      stage(w, 3, { action: 'RENEW', role: roles[w], leaseId: d.lease })
      continue
    }
    const sources = d.rounds.map((r) => r.source)
    let source = last?.source ?? fixture('shipping.ts')
    if (!w && last) {
      const proposal = ask(0, {
        source,
        failedTests: last.excerpt,
        findings: s.latestRun.precheckFindings,
        review: last.verdicts ?? [],
      })
      const next = patch(proposal)
      assert(next !== source, 'No change')
      source = next
    }
    if (!w) sources.push(source)
    const { gitCommitSha, report } = measure(
      sources,
      w ? last.sha : null,
      Math.min(remaining(), budget.test),
    )
    const args = { ...d.contract, gitCommitSha, leaseId: d.lease }
    let proposal
    if (w) {
      const verdicts = adjudicate(
        ask(1, { source, gitCommitSha, reproduction: report }),
        report,
      )
      proposal = verdicts
      Object.assign(args, {
        runNumber: n,
        runId: last.runId,
        reportJson: JSON.stringify({
          reproductionCommand: report.testCommand,
          reproductionExitCode: report.exitCode,
          reproductionSummary: report.testOutputExcerpt,
          verdictsJson: JSON.stringify(verdicts),
        }),
      })
    } else {
      const runId = randomUUID()
      proposal = {
        source,
        sha: gitCommitSha,
        runId,
        excerpt: report.testOutputExcerpt,
      }
      Object.assign(args, {
        runId,
        repoId: 'demo-target-repo',
        reportJson: JSON.stringify(report),
      })
    }
    const fresh = await status(w)
    assert(fresh.version === current.version)
    bound(fresh, n)
    owned(fresh, w, 30000)
    if (w) last.verdicts = proposal
    else d.rounds.push(proposal)
    stage(w, w ? 5 : 4, args)
  }
}

export async function live(state, issue) {
  const grant = state.level2Grant,
    g = state.conditionalProductUpgrade
  assert(
    grant?.authorizedBy === 'operator' &&
      grant.freeHeadroomVerified === true &&
      (grant.runtime?.adapter === 'subscription'
        ? grant.subscriptionIncludedOnly === true
        : grant.localInferenceOnly === true),
  )
  assert(
    g.environment === 'development' &&
      g.project === 'APTEST' &&
      g.site === 'one-atlas-vrjv.atlassian.net' &&
      g.appId ===
        'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b',
  )
  assert(
    Number.isSafeInteger(grant.validUntil) &&
      grant.validUntil > Date.now() &&
      grant.validUntil <= Date.now() + 3600000,
  )
  const target = {
    ...grant.target,
    validUntil: grant.validUntil,
    runtimeDigest: hash(JSON.stringify(grant.runtime)),
  }
  assert(
    target.key === issue &&
      /^APTEST-[1-9]\d+$/.test(issue) &&
      Number(issue.slice(7)) > 11 &&
      target.projectId === '10202' &&
      /^[1-9]\d+$/.test(target.id),
  )
  assert(
    Number.isInteger(target.policyVersion) &&
      target.policyVersion > 0 &&
      Number.isInteger(target.maxAttempts) &&
      target.maxAttempts >= 1 &&
      target.maxAttempts <= 10,
  )

  // Fail before creating a journal or opening either Jira client.
  if (grant.runtime.adapter === 'subscription')
    agents(state.priorityGates, grant.runtime)
  const dir = homedir() + '/.agentproof-level2-' + target.id
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const budget = budgets(grant.limits)
  const { data } = journal(dir, { target, budget, requirements })
  assert(!data.denied, 'Review the prior authorization failure')
  const deadline = Math.min(data.started + budget.wall, target.validUntil)
  function checkTime() {
    const left = deadline - Date.now()
    assert(left > 0 && Date.now() >= data.started, 'Startup budget')
    return left
  }
  checkTime()
  const rolesApi = agents(state.priorityGates, grant.runtime, checkTime)
  const { connect } = await import('../scripts/oauth/client.mjs')
  const signal = AbortSignal.timeout(checkTime())
  const clients = []
  try {
    for (const p of ['a', 'b']) {
      checkTime()
      clients.push(await connect(p, tools, undefined, undefined, true, signal))
    }
    const result = await controller({
      dir,
      target,
      clients,
      rolesApi,
      limits: grant.limits,
      verify: verifyActors,
    })
    console.log(JSON.stringify(result))
  } finally {
    await Promise.allSettled(clients.map((c) => c.close()))
  }
}
