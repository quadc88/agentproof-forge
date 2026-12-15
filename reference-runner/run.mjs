import {
  mkdtempSync,
  copyFileSync,
  writeFileSync,
  readFileSync,
  symlinkSync,
  rmSync,
  mkdirSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { target as authorizedTarget, verifyActors } from './target.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const tools = [
  'register-acceptance-contract',
  'get-verification-status',
  'get-next-agent-action',
  'claim-agent-task',
  'submit-delivery-evidence',
  'record-verification-verdict',
  'reconcile-remediations',
  'export-acceptance-record',
]
const files = ['package.json', 'shipping.ts', 'shipping.test.ts']
const requirements = [
  'Charge 500 cents for orders below 5000 cents.',
  'Ship for free at and above 5000 cents.',
  'Reject negative and non-integer subtotals.',
].map((description, i) => ({ reqId: 'REQ-' + (i + 1), description }))
function run(cwd, program, args, status = 0) {
  const result = spawnSync(program, args, {
    cwd,
    encoding: 'utf8',
    timeout: 60000,
    env: {
      PATH: process.env.PATH,
      HOME: cwd,
      CI: '1',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      npm_config_ignore_scripts: 'true',
      npm_config_offline: 'true',
    },
  })
  assert.equal(result.status, status, program + ' unexpected exit')
  return result.stdout.trim()
}
export function git(dir, ...args) {
  return run(dir, 'git', [
    '-c',
    'user.name=AgentProof Demo',
    '-c',
    'user.email=demo@example.invalid',
    '-c',
    'core.hooksPath=/dev/null',
    ...args,
  ])
}
export function tests(dir, fail) {
  const gitCommitSha = git(dir, 'rev-parse', 'HEAD')
  assert.match(gitCommitSha, /^[a-f0-9]{40}$/)
  run(dir, 'npm', ['test'], Number(fail))
  const raw = readFileSync(join(dir, 'report.json'), 'utf8')
  const r = JSON.parse(raw),
    rows = r.testResults.flatMap((t) => t.assertionResults)
  assert.equal(rows.length, 3)
  const requirementProofsJson = JSON.stringify(
    requirements.map(({ reqId }) => {
      const row = rows.find((t) => t.title.startsWith(reqId + ' '))
      assert.equal(row.status, fail && reqId === 'REQ-2' ? 'failed' : 'passed')
      return { reqId, note: row.title + ' · ' + row.status }
    }),
  )
  assert.equal(git(dir, 'status', '--porcelain', '--untracked-files=no'), '')
  const report = {
    changedFilesJson: JSON.stringify(
      git(dir, 'diff-tree', '--root', '--no-commit-id', '--name-only', '-r', 'HEAD').split('\n'),
    ),
    testCommand: 'npm test',
    exitCode: Number(fail),
    testsPassed: r.numPassedTests,
    testsFailed: r.numFailedTests,
    testsSkipped: r.numPendingTests,
    logSha256: createHash('sha256').update(raw).digest('hex'),
    testOutputExcerpt: rows.map((t) => t.title + ' ' + t.status).join('\n'),
    requirementProofsJson,
  }
  console.log(JSON.stringify({ gitCommitSha, ...report }))
  return { gitCommitSha, report }
}
export async function loop(issueKeyOrId, clients, sessions, fixture) {
  if (fixture)
    assert.deepEqual(
      fixture.requirements,
      requirements.map((r) => r.description),
    )
  const issue = fixture?.id ?? issueKeyOrId
  const folder = mkdtempSync(join(tmpdir(), 'agentproof-'))
  const builder = join(folder, 'builder'),
    verifier = join(folder, 'verifier')
  function dependencies(path) {
    symlinkSync(join(root, 'node_modules'), join(path, 'node_modules'), 'dir')
  }
  async function call(who, index, params = {}) {
    const target = index === 2 ? { projectKeyOrId: 'APTEST' } : { issueKeyOrId: issue }
    if ([0, 3, 4, 5, 6].includes(index)) target.idempotencyKey = randomUUID()
    const result = await clients[who].call(tools[index], { ...target, ...params })
    if (fixture) {
      const { statusCode, error, version, lifecycleState, trustLevel, runNumber } = result
      console.log(JSON.stringify({ at: new Date().toISOString(), issue, who, tool: tools[index],
        statusCode, error, version, lifecycleState, trustLevel, runNumber,
        remediation: result.outbox?.map(o => [o.status, o.subTaskKey]),
        effects: result.sideEffectOutbox?.map(o => [o.kind, o.status]) }))
    }
    assert.equal(result.statusCode, 200, tools[index] + ' failed')
    assert.notEqual(result.lifecycleState, 'ESCALATED')
    return result
  }
  async function claim(who) {
    const role = who ? 'verifier' : 'builder'
    // The project index is eventually consistent. Only retry read-only discovery.
    for (const delay of [0, 250, 750, 1500, 3000]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
      const { items } = await call(who, 2, { role })
      if (items.some((i) => i.issueKey === issueKeyOrId && (!fixture || i.issueId === fixture.id)))
        break
      if (delay === 3000) throw Error('Issue unavailable for claim')
    }
    const { activeLease } = await call(who, 3, { action: 'CLAIM', role })
    assert.ok(activeLease.leaseId)
    return activeLease.leaseId
  }
  try {
    mkdirSync(builder)
    for (const file of files)
      copyFileSync(join(root, 'demo-target-repo', file), join(builder, file))
    git(builder, 'init', '-q')
    dependencies(builder)
    let binding
    if (clients) {
      const a = await call(0, 2, { role: 'builder' }),
        b = await call(1, 2, { role: 'verifier' })
      assert.ok(
        a.actorAccountId &&
          b.actorAccountId &&
          a.actorAccountId !== b.actorAccountId &&
          a.projectId === b.projectId &&
          (issueKeyOrId.startsWith('APTEST-') ? a.projectId === '10202' : true),
      )
      if (fixture) verifyActors([a, b])
      const c = await call(0, 0, {
        expectedVersion: 0,
        requestedMode: 'STRICT_AUTHENTICATED',
        requirementsJson: JSON.stringify(requirements),
      })
      binding = { contractVersion: c.contractVersion, contractHash: c.contractHash }
    }
    let final, previousReport
    for (const fail of [true, false]) {
      const leaseId = clients ? await claim(0) : undefined
      if (clients) {
        const current = await call(0, 1)
        assert.ok(!current.contractDrift && current.contract.contractHash === binding.contractHash)
        assert.deepEqual(current.contract.requirements, requirements)
      }
      if (!fail) {
        const path = join(builder, 'shipping.ts')
        const expected = readFileSync(path, 'utf8').replace('subtotal > 5000', 'subtotal >= 5000')
        const proposed = sessions ? sessions.fix(builder, previousReport) : expected
        if (sessions) {
          // Refuse unrelated edits before executing any agent-supplied code.
          assert.ok(proposed.trim() === expected.trim())
        }
        writeFileSync(path, proposed)
      }
      git(builder, 'add', '--', ...files)
      git(
        builder,
        'commit',
        '-qm',
        fail ? 'Add shipping policy and regression tests' : 'Include threshold in free shipping',
      )
      const { gitCommitSha, report } = tests(builder, fail)
      previousReport = report
      final = { gitCommitSha, ...binding, runId: randomUUID() }
      if (clients) {
        const receipt = await call(0, 4, {
          ...final,
          repoId: 'demo-target-repo',
          leaseId,
          reportJson: JSON.stringify(report),
        })
        assert.equal(
          receipt.lifecycleState,
          fail ? 'EVIDENCE_REJECTED_PRECHECK' : 'AWAITING_INDEPENDENT_VERIFICATION',
        )
        if (fail) {
          await call(0, 6)
          const { outbox } = await call(0, 1)
          assert.ok(outbox.length && outbox.every((o) => o.status === 'CREATED'))
        }
      }
    }
    const leaseId = clients ? await claim(1) : undefined
    if (clients) {
      const { latestRun } = await call(1, 1)
      for (const k of Object.keys(final)) assert.equal(latestRun[k], final[k])
      assert.equal(latestRun.runNumber, 2)
    }
    git(folder, 'clone', '-q', '--no-local', builder, verifier)
    git(verifier, 'checkout', '-q', '--detach', final.gitCommitSha)
    dependencies(verifier)
    const reproduction = tests(verifier, false)
    assert.equal(reproduction.gitCommitSha, final.gitCommitSha)
    if (!clients) {
      console.log('Local Git and tests only. No Forge or MCP acceptance.')
      return
    }
    const verdictsJson = JSON.stringify(
      sessions
        ? sessions.verify(verifier, final.gitCommitSha, reproduction.report)
        : JSON.parse(reproduction.report.requirementProofsJson).map((p) => ({
            ...p,
            status: 'PASS',
          })),
    )
    const reportJson = JSON.stringify({
      reproductionCommand: 'npm test',
      reproductionExitCode: 0,
      reproductionSummary: 'Fresh detached checkout passed all three shipping tests.',
      verdictsJson,
    })
    await call(1, 5, { ...final, runNumber: 2, leaseId, reportJson })
    const status = await call(1, 1)
    if (status.lifecycleState === 'CHANGES_REQUESTED') await call(0, 6)
    assert.equal(status.lifecycleState, 'VERIFIED_READY_FOR_DONE')
    assert.equal(status.trustLevel, 'E2')
    const record = await call(1, 7)
    assert.equal(record.json.proof.gitCommitSha, final.gitCommitSha)
    return record
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
async function main() {
  if (process.argv[2] === '--local') return loop()
  const [flag, issue] = process.argv.slice(2)
  assert.ok(['--development', '--level2'].includes(flag) && /^APTEST-[1-9]\d*$/.test(issue))
  const state = JSON.parse(readFileSync(join(root, 'execution/STATE.json')))
  const fixture = authorizedTarget(state, issue)
  const sessions =
    flag === '--level2' ? (await import('./agents.mjs')).agents(state.priorityGates) : undefined
  const profiles = [process.env.BUILDER_MCP_PROFILE, process.env.VERIFIER_MCP_PROFILE]
  assert.deepEqual(profiles, ['a', 'b'])
  const { connect } = await import('../scripts/oauth/client.mjs')
  const clients = []
  try {
    for (const profile of profiles) clients.push(await connect(profile, tools))
    const record = await loop(issue, clients, sessions, fixture)
    const { builderAccountId, verifierAccountId } = record.json.proof
    verifyActors([builderAccountId, verifierAccountId].map(actorAccountId => ({ actorAccountId, projectId: record.json.proof.projectId })))
    assert.deepEqual(JSON.parse(record.markdown.split('~~~json')[1].split('~~~')[0]), record.json)
    const archive = JSON.stringify(record).replaceAll(builderAccountId, '[A]').replaceAll(verifierAccountId, '[B]')
    writeFileSync(
      join(root, 'evidence/live-tests', issue + '-' + randomUUID() + '.json'),
      archive + '\n',
      { mode: 0o600, flag: 'wx' },
    )
  } finally {
    await Promise.allSettled(clients.map((c) => c.close()))
  }
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(() => {
    console.error(
      'Runner stopped. Check authorization, profiles, tool inventory and expected test results.',
    )
    process.exitCode = 1
  })
