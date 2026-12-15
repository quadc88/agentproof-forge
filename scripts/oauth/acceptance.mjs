// APTEST-only live controls. Never substitute Jira REST credentials for these calls.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  symlinkSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parse } from 'yaml'
import { connect } from './client.mjs'
import { target, verifyActors } from '../../reference-runner/target.mjs'
import { git, tests } from '../../reference-runner/run.mjs'
const read = (f) => JSON.parse(readFileSync(f))
const root = 'evidence/live-tests/development/'
const mode = process.argv[2]
assert.ok(['race', 'denials', 'demo', 'strict', 'check'].includes(mode))
const demo = mode === 'demo'
const f = target(
  read('execution/STATE.json'),
  demo ? 'APTEST-5' : 'APTEST-4',
  demo ? 'demo' : 'security',
)
const tools = parse(readFileSync('manifest.yml', 'utf8')).modules['rovo:mcp'][0]
  .tools
const clients = []
const log = (r) =>
  appendFileSync(
    root + 'acceptance.jsonl',
    JSON.stringify({ at: new Date().toISOString(), mode, ...r }) + '\n',
  )
async function call(who, i, params = {}, expected = 200) {
  const base = i === 2 ? { projectKeyOrId: '10202' } : { issueKeyOrId: f.id }
  if ([0, 3, 4, 5, 6].includes(i)) base.idempotencyKey = randomUUID()
  const started = Date.now()
  const r = await clients[who].call(tools[i], { ...base, ...params })
  const {
    statusCode,
    error,
    version,
    lifecycleState,
    trustLevel,
    contractDrift,
    runNumber,
    protectionMode,
  } = r
  const row = {
    who,
    tool: tools[i],
    issue: f.id,
    started,
    statusCode,
    error,
    version,
    lifecycleState,
    trustLevel,
    contractDrift,
    runNumber,
    protectionMode,
    action: params.action,
    role: params.role,
    sha: params.gitCommitSha,
    effects: r.sideEffectOutbox?.map((e) => [e.kind, e.status]),
  }
  log(row)
  console.log(who, tools[i], statusCode, error ?? lifecycleState)
  if (expected) assert.equal(statusCode, expected)
  return r
}
const claim = (who, role = 'builder') =>
  call(
    who,
    3,
    { action: 'CLAIM', role, agentLabel: role + '-' + who },
    mode === 'race' ? 0 : 200,
  )
const release = (who, leaseId) =>
  call(who, 3, { action: 'RELEASE', role: 'builder', leaseId })
async function race() {
  const s = await call(0, 1)
  assert.ok(
    !s.activeLease &&
      !s.contractDrift &&
      s.lifecycleState === 'EVIDENCE_REJECTED_PRECHECK',
  )
  const rs = await Promise.all([claim(0), claim(1)])
  const winner = rs.findIndex((r) => r.statusCode === 200)
  assert.ok(winner >= 0)
  await release(winner, rs[winner].activeLease.leaseId)
  assert.equal(rs[1 - winner].statusCode, 409)
  assert.equal(rs[1 - winner].error, 'LEASE_CONFLICT')
}
async function denials() {
  for (const [idx, permission] of [
    [0, 'EDIT_ISSUES'],
    [6, 'CREATE_ISSUES'],
  ]) {
    const r = await call(
      1,
      idx,
      idx ? {} : { requestedMode: 'STRICT_AUTHENTICATED', expectedVersion: 0 },
      403,
    )
    assert.equal(r.error, 'UNAUTHORIZED_JIRA_PERMISSION ' + permission)
  }
}
async function delivery(actors) {
  const who = demo ? 1 : 0
  if (demo) {
    assert.equal((await call(0, 1, {}, 404)).error, 'UNINITIALIZED')
    await call(0, 0, { expectedVersion: 0, requestedMode: 'DEMO_SANDBOX' })
  }
  const s = await call(who, 1)
  assert.equal(s.protectionMode, demo ? 'DEMO_SANDBOX' : 'STRICT_AUTHENTICATED')
  assert.ok(
    !s.contractDrift && s.contract.derivedFromDescription && !s.activeLease,
  )
  assert.deepEqual(
    s.contract.requirements.map((r) => r.description),
    f.requirements,
  )
  assert.equal(
    s.lifecycleState,
    demo ? 'CONTRACT_LOCKED' : 'EVIDENCE_REJECTED_PRECHECK',
  )
  const work = mkdtempSync(join(tmpdir(), 'ap-accept-'))
  const repo = join(work, 'builder'),
    clone = join(work, 'reproduction')
  mkdirSync(repo)
  git(repo, 'init', '-q')
  const files = ['package.json', 'shipping.test.ts', 'shipping.ts']
  for (const name of files)
    copyFileSync(join('demo-target-repo', name), join(repo, name))
  const src = join(repo, 'shipping.ts')
  writeFileSync(
    src,
    readFileSync(src, 'utf8').replace('subtotal > 5000', 'subtotal >= 5000'),
  )
  git(repo, 'add', '--', ...files)
  git(repo, 'commit', '-qm', 'Check inclusive shipping threshold')
  symlinkSync(resolve('node_modules'), join(repo, 'node_modules'), 'dir')
  const { gitCommitSha, report } = tests(repo, false)
  const binding = {
    contractHash: s.contract.contractHash,
    contractVersion: s.contract.version,
    gitCommitSha,
    runId: randomUUID(),
  }
  const { activeLease } = await claim(who)
  const receipt = await call(who, 4, {
    ...binding,
    repoId: 'demo-target-repo',
    leaseId: activeLease.leaseId,
    reportJson: JSON.stringify(report),
  })
  assert.equal(receipt.lifecycleState, 'AWAITING_INDEPENDENT_VERIFICATION')
  const current = await call(1, 1)
  assert.ok(!current.activeLease && current.canReview)
  for (const [key, val] of Object.entries(binding))
    assert.equal(current.latestRun[key], val)
  assert.equal(current.latestRun.submitterAccountId, actors[who].actorAccountId)
  const lease = await claim(1, 'verifier')
  git(work, 'clone', '--no-local', '-q', repo, clone)
  git(clone, 'checkout', '--detach', '-q', gitCommitSha)
  symlinkSync(resolve('node_modules'), join(clone, 'node_modules'), 'dir')
  const reproduction = tests(clone, false)
  assert.equal(reproduction.gitCommitSha, gitCommitSha)
  const verdictsJson = JSON.stringify(
    JSON.parse(reproduction.report.requirementProofsJson).map((p) => ({
      ...p,
      status: 'PASS',
    })),
  )
  const reportJson = JSON.stringify({
    verdictsJson,
    reproductionCommand: 'npm test',
    reproductionExitCode: 0,
    reproductionSummary: 'Detached checkout passed all three shipping tests.',
  })
  const verdict = { ...binding, runNumber: receipt.runNumber, reportJson }
  if (demo)
    assert.equal(
      (await call(0, 5, { ...verdict, leaseId: randomUUID() }, 403)).error,
      'UNAUTHORIZED_AGENTPROOF_ROLE',
    )
  await call(1, 5, { ...verdict, leaseId: lease.activeLease.leaseId })
  const after = await call(1, 1)
  assert.equal(
    after.lifecycleState,
    demo ? 'DEMO_LOGICAL_VERIFIED' : 'VERIFIED_READY_FOR_DONE',
  )
  assert.equal(after.trustLevel, demo ? 'LOGICAL_SEPARATION_ONLY' : 'E2')
  const record = await call(1, 7)
  assert.deepEqual(
    JSON.parse(record.markdown.split('~~~json')[1].split('~~~')[0]),
    record.json,
  )
  assert.equal(record.json.proof.gitCommitSha, gitCommitSha)
  assert.equal(record.json.issueId, f.id)
  if (demo) {
    assert.match(record.markdown, /^# DEMO — NON-AUTHORITATIVE/)
    assert.equal(record.json.proof.actorAccountId, actors[1].actorAccountId)
  } else {
    assert.equal(record.json.proof.builderAccountId, actors[0].actorAccountId)
    assert.equal(record.json.proof.verifierAccountId, actors[1].actorAccountId)
  }
  let data = JSON.stringify(record)
  for (const [i, a] of actors.entries())
    data = data.replaceAll(a.actorAccountId, i ? '[B]' : '[A]')
  writeFileSync(root + mode + '-export.json', data + '\n', {
    flag: 'wx',
    mode: 0o600,
  })
}
try {
  for (const p of ['a', 'b']) clients.push(await connect(p, tools))
  const actors = await Promise.all(
    [0, 1].map((i) =>
      call(i, 2, { role: i ? 'verifier' : 'builder', maxIssues: 3 }),
    ),
  )
  verifyActors(actors)
  assert.ok(actors[0].admin === true && actors[1].admin === false)
  if (mode === 'race') await race()
  else if (mode === 'denials') await denials()
  else if (mode === 'check') await call(0, 1)
  else await delivery(actors)
} finally {
  await Promise.allSettled(clients.map((c) => c.close()))
}
