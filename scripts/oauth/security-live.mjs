import { execFileSync } from 'node:child_process'
import { connect } from './client.mjs'
import { parse } from 'yaml'
import { appendFileSync, readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const tools = parse(readFileSync('manifest.yml', 'utf8')).modules['rovo:mcp'][0]
  .tools
const folder = 'evidence/live-tests/development/'
const archive = folder + 'security.jsonl'
const logs = readFileSync(archive, 'utf8').trim().split('\n')
const completed = logs.some((line) => JSON.parse(line).version === 16)
const mode = process.argv[2]
assert.ok(
  ['lock', 'demo', 'builder', 'submit', 'remediate', 'status'].includes(mode),
)
if (completed)
  assert.ok(
    ['status', 'demo'].includes(mode),
    'Completed APTEST-4 controls are archived',
  )
const log = completed ? folder + 'followup-' + Date.now() + '.jsonl' : archive
const client = await connect('a', tools)
const issueKeyOrId = process.argv[2] === 'demo' ? '66404' : '66403'
const strict = {
  expectedVersion: 0,
  requestedMode: 'STRICT_AUTHENTICATED',
  idempotencyKey: randomUUID(),
}
async function call(index, args = {}, code = 200) {
  const r = await client.call(tools[index], { issueKeyOrId, ...args })
  const {
    statusCode,
    error,
    version,
    lifecycleState,
    protectionMode,
    contractDrift,
    trustLevel,
    contractVersion,
  } = r
  const row = {
    at: new Date().toISOString(),
    issueKeyOrId,
    profile: 'a',
    tool: tools[index],
    statusCode,
    error,
    version,
    lifecycleState,
    protectionMode,
    contractDrift,
    trustLevel,
    contractVersion,
    outbox: r.outbox?.map((o) => ({
      status: o.status,
      key: o.subTaskKey,
      req: o.reqId,
    })),
    label: args.agentLabel,
    sha: args.gitCommitSha,
    derived: r.contract?.derivedFromDescription,
    mode: args.requestedMode,
    action: args.action,
    role: args.role,
  }
  console.log(
    row.tool,
    statusCode,
    error ?? lifecycleState,
    Object.keys(r).join(','),
  )
  appendFileSync(log, JSON.stringify(row) + '\n')
  assert.equal(statusCode, code)
  return r
}
try {
  const { profiles } = JSON.parse(
    readFileSync(
      'evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json',
    ),
  )
  const actor = await client.call(tools[2], {
    projectKeyOrId: '10202',
    role: 'builder',
    maxIssues: 3,
  })
  assert.ok(
    actor.statusCode === 200 &&
      actor.admin === true &&
      actor.projectId === '10202',
  )
  assert.ok(
    createHash('sha256').update(actor.actorAccountId).digest('hex') ===
      profiles[0].accountHash,
  )
  if (process.argv[2] === 'lock') {
    await call(1, {}, 404)
    const lock = await call(0, strict)
    assert.deepEqual(await call(0, strict), lock)
    await call(0, { ...strict, requestedMode: 'DEMO_SANDBOX' }, 409)
    const s = await call(1)
    assert.ok(s.contract.derivedFromDescription && !s.contractDrift)
    await call(
      0,
      {
        ...strict,
        expectedVersion: s.version,
        idempotencyKey: randomUUID(),
        requestedMode: 'DEMO_SANDBOX',
      },
      403,
    )
  } else if (process.argv[2] === 'demo') {
    assert.equal((await call(1, {}, 404)).error, 'UNINITIALIZED')
    await call(0, { ...strict, requestedMode: 'DEMO_SANDBOX' })
    assert.equal((await call(1)).protectionMode, 'DEMO_SANDBOX')
    assert.equal(
      (
        await call(
          3,
          { role: 'verifier', action: 'CLAIM', idempotencyKey: randomUUID() },
          403,
        )
      ).error,
      'UNAUTHORIZED_AGENTPROOF_ROLE',
    )
  } else if (process.argv[2] === 'builder') {
    const lease = (action, leaseId) => ({
      role: 'builder',
      action,
      leaseId,
      idempotencyKey: randomUUID(),
    })
    const { activeLease } = await call(3, lease('CLAIM'))
    assert.equal(
      (await call(3, lease('RENEW', randomUUID()), 409)).error,
      'LEASE_MISMATCH',
    )
    await call(3, lease('RELEASE', activeLease.leaseId))
    assert.equal((await call(7, {}, 409)).error, 'RECORD_UNAVAILABLE')
    await call(6, { idempotencyKey: randomUUID() })
  } else if (process.argv[2] === 'submit') {
    const s = await call(1)
    assert.equal(s.lifecycleState, 'CONTRACT_LOCKED')
    assert.ok(
      !s.contractDrift && !s.activeLease && s.contract.derivedFromDescription,
    )
    const fixture = JSON.parse(
      readFileSync('evidence/platform-probe/hg1/agentproof-v121-security.json'),
    )
    assert.deepEqual(
      s.contract.requirements.map((r) => r.description),
      fixture.requirements,
    )
    const raw = execFileSync(
      process.execPath,
      ['reference-runner/run.mjs', '--local'],
      { encoding: 'utf8' },
    )
    const [, success, detached] = raw
      .split('\n')
      .slice(0, 3)
      .map((v) => JSON.parse(v))
    assert.equal(success.gitCommitSha, detached.gitCommitSha)
    assert.equal(success.testsPassed, 3)
    appendFileSync('evidence/live-tests/development/security-git.txt', raw)
    const { gitCommitSha, ...report } = success
    const { activeLease } = await call(3, {
      role: 'builder',
      action: 'CLAIM',
      idempotencyKey: randomUUID(),
    })
    const binding = {
      contractVersion: s.contract.version,
      contractHash: s.contract.contractHash,
      gitCommitSha,
      runId: randomUUID(),
    }
    const response = await call(4, {
      ...binding,
      agentLabel: 'codex-builder',
      repoId: 'demo-target-repo',
      leaseId: activeLease.leaseId,
      reportJson: JSON.stringify(report),
      idempotencyKey: randomUUID(),
    })
    assert.equal(response.lifecycleState, 'AWAITING_INDEPENDENT_VERIFICATION')
    const verdictsJson = JSON.stringify(
      JSON.parse(report.requirementProofsJson).map((p) => ({
        ...p,
        status: 'PASS',
      })),
    )
    const reportJson = JSON.stringify({
      verdictsJson,
      reproductionCommand: 'npm test',
      reproductionExitCode: 0,
      reproductionSummary:
        'Same account detached checkout, negative self-certification control.',
    })
    assert.equal(
      (
        await call(
          5,
          {
            ...binding,
            runNumber: response.runNumber,
            leaseId: activeLease.leaseId,
            agentLabel: 'claude-verifier',
            reportJson,
            idempotencyKey: randomUUID(),
          },
          403,
        )
      ).error,
      'SELF_CERTIFICATION_FORBIDDEN',
    )
    const after = await call(1)
    assert.ok(!after.activeLease && after.trustLevel === 'E1')
  } else if (process.argv[2] === 'remediate') {
    const s = await call(1)
    assert.equal(s.version, 6)
    assert.equal(s.trustLevel, 'E1')
    assert.ok(
      !s.contractDrift &&
        !s.activeLease &&
        !s.outbox.length &&
        s.contract.derivedFromDescription,
    )
    const raw = execFileSync(
      process.execPath,
      ['reference-runner/run.mjs', '--local'],
      { encoding: 'utf8' },
    )
    const { gitCommitSha, ...report } = JSON.parse(raw.split('\n')[0])
    assert.equal(report.testsFailed, 1)
    appendFileSync('evidence/live-tests/development/security-git.txt', raw)
    const { contractVersion, contractHash } = await call(0, {
      ...strict,
      expectedVersion: s.version,
    })
    assert.equal(contractVersion, 2)
    const agentLabel = 'codex-builder'
    const { activeLease } = await call(3, {
      role: 'builder',
      action: 'CLAIM',
      agentLabel,
      idempotencyKey: randomUUID(),
    })
    const receipt = await call(4, {
      contractVersion,
      contractHash,
      gitCommitSha,
      runId: randomUUID(),
      agentLabel,
      repoId: 'demo-target-repo',
      leaseId: activeLease.leaseId,
      reportJson: JSON.stringify(report),
      idempotencyKey: randomUUID(),
    })
    assert.equal(receipt.lifecycleState, 'EVIDENCE_REJECTED_PRECHECK')
    const after = await call(1)
    assert.ok(!after.activeLease && after.outbox.length === 3)
    if (after.outbox.every((o) => o.status === 'CREATED')) {
      await call(6, { idempotencyKey: randomUUID() })
      const checked = await call(1)
      assert.deepEqual(checked.outbox, after.outbox)
    }
  } else if (process.argv[2] === 'status') await call(1)
} finally {
  await client.close()
}
