// Offline validation of development 3.2 evidence only.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
const read = (f) =>
  readFileSync('evidence/live-tests/development/' + f, 'utf8').trim()
const lines = (f) =>
  read(f)
    .split('\n')
    .map((s) => JSON.parse(s))
const profile = JSON.parse(read('discovery-1797317994265.json'))
assert.deepEqual(
  profile.map((p) => [p.profile, p.projectId, p.identityMatched, p.admin]),
  [
    ['a', '10202', true, true],
    ['b', '10202', true, false],
  ],
)
assert.deepEqual(
  JSON.parse(read('policy-check.txt').replace(/^AP_POLICY_CHECK /, '')),
  {
    version: 3,
    buildersAB: true,
    verifierB: true,
    noContractAdmins: true,
    max: 5,
    demo: true,
  },
)
assert.match(read('restored-deploy.txt'), /3\.2\.0.*development.*eligible/)
const level = lines('level1.txt')
const calls = level.filter((e) => e.tool)
assert.ok(calls.every((e) => e.issue === '66402' && e.statusCode === 200))
assert.deepEqual(
  new Set(calls.map((e) => e.tool)),
  new Set(
    parse(readFileSync('manifest.yml', 'utf8')).modules['rovo:mcp'][0].tools,
  ),
)
assert.deepEqual(
  calls
    .filter((e) => e.tool === 'submit-delivery-evidence')
    .map((e) => [e.who, e.lifecycleState]),
  [
    [0, 'EVIDENCE_REJECTED_PRECHECK'],
    [0, 'AWAITING_INDEPENDENT_VERIFICATION'],
  ],
)
assert.ok(
  calls.some(
    (e) =>
      e.tool === 'record-verification-verdict' &&
      e.who === 1 &&
      e.lifecycleState === 'VERIFIED_READY_FOR_DONE',
  ),
)
console.log(
  'Policy v3 and both account checks verified. Level 1 exercised eight tools.',
)
const checks = lines('acceptance.jsonl')
const race = checks.filter((e) => e.mode === 'race' && e.action === 'CLAIM')
assert.deepEqual(new Set(race.map((e) => e.who)), new Set([0, 1]))
assert.equal(race.length, 2)
assert.ok(
  Math.max(...race.map((e) => e.started)) <
    Math.min(...race.map((e) => Date.parse(e.at))),
)
assert.equal(race.filter((e) => e.statusCode === 200).length, 1)
assert.equal(race.find((e) => e.statusCode === 409).error, 'LEASE_CONFLICT')
assert.deepEqual(
  checks.filter((e) => e.statusCode === 403).map((e) => [e.who, e.error]),
  [
    [1, 'UNAUTHORIZED_JIRA_PERMISSION EDIT_ISSUES'],
    [1, 'UNAUTHORIZED_JIRA_PERMISSION CREATE_ISSUES'],
    [0, 'UNAUTHORIZED_AGENTPROOF_ROLE'],
  ],
)
console.log(
  'T-02, T-03 and T-07 verified from role, permission and overlapping lease calls.',
)
for (const [i, mode] of ['formal', 'strict', 'demo'].entries()) {
  const demo = i === 2
  const gate = lines(mode + '-gate.jsonl')
  const { json, markdown } = JSON.parse(
    read(
      i === 0
        ? '../APTEST-3-1f81a666-5a30-4c8f-8a34-8dd686f411cc.json'
        : mode + '-export.json',
    ),
  )
  assert.deepEqual(
    JSON.parse(markdown.split('~~~json')[1].split('~~~')[0]),
    json,
  )
  assert.equal(json.issueId, String(66402 + i))
  assert.equal(json.issueKey, 'APTEST-' + (3 + i))
  const events = i === 0 ? calls : checks.filter((e) => e.mode === mode)
  const reports =
    i === 0 ? level.filter((e) => e.gitCommitSha) : lines(mode + '-git.jsonl')
  if (i === 0) assert.equal(reports[0].testsFailed, 1)
  assert.ok(
    reports.length === (i === 0 ? 3 : 2) &&
      reports
        .slice(-2)
        .every(
          (r) =>
            r.gitCommitSha === json.proof.gitCommitSha &&
            r.testsPassed === 3 &&
            r.exitCode === 0,
        ),
  )
  assert.equal(json.history.at(-1).commit, json.proof.gitCommitSha)
  assert.deepEqual(
    json.history.at(-1).verdicts.map((v) => v.status),
    ['PASS', 'PASS', 'PASS'],
  )
  const status = events.findLast((e) => e.tool === 'get-verification-status')
  assert.ok(
    events.at(-1).tool === 'export-acceptance-record' &&
      events.at(-1).statusCode === 200,
  )
  assert.ok(gate.every((e) => e.key === json.issueKey))
  assert.equal(gate[0].digest, gate.at(-1).digest)
  assert.equal(gate.at(-1).state, demo ? 'Backlog' : 'Done')
  assert.deepEqual(
    gate.at(-1).children.sort(),
    json.trace.map((t) => t.subTaskKey).sort(),
  )
  if (demo) {
    assert.equal(json.proof.actorAccountId, '[B]')
    assert.equal(status.lifecycleState, 'DEMO_LOGICAL_VERIFIED')
    assert.match(markdown, /^# DEMO — NON-AUTHORITATIVE/)
    assert.ok(
      gate.some((e) => e.status === 400 && e.errors[0].startsWith('Demo-mode')),
    )
  } else {
    assert.equal(json.proof.builderAccountId, '[A]')
    assert.equal(json.proof.verifierAccountId, '[B]')
    assert.equal(status.trustLevel, 'E2')
    assert.equal(json.trace.length, 3)
    assert.ok(json.trace.every((t) => t.status === 'CREATED'))
    assert.ok(
      status.effects.length === 4 &&
        status.effects.every(([, v]) => v === 'FAILED_NONBLOCKING'),
    )
    assert.ok(gate.some((e) => e.step === 'verified Done' && e.status === 204))
  }
  if (i === 1) {
    for (const step of ['screen drift', 'persisted drift'])
      assert.ok(
        gate.some(
          (e) =>
            e.step === step &&
            e.status === 400 &&
            e.errors[0].startsWith('Contract drift'),
        ),
      )
    assert.notEqual(
      gate.find((e) => e.step === 'changed').digest,
      gate[0].digest,
    )
  }
  console.log(
    json.issueKey,
    json.trust,
    gate.at(-1).state,
    'export and Jira workflow verified.',
  )
}
