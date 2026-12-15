// Offline assertions over the archived APTEST-4 run. Never calls Forge or Jira.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
const read = (name) =>
  readFileSync('evidence/live-tests/development/' + name, 'utf8').trim()
const lines = (name) =>
  read(name)
    .split('\n')
    .map((s) => JSON.parse(s))
const [a, b] = JSON.parse(read('discovery-1797316580884.json'))
assert.ok(
  a.profile === 'a' &&
    a.projectId === '10202' &&
    a.identityMatched &&
    a.admin === true &&
    a.statusCode === 200,
)
assert.ok(
  b.profile === 'b' &&
    b.error === 'FORGE_USER_CONSENT_REQUIRED' &&
    b.statusCode === 403,
)
const events = lines('security.jsonl')
const tools = parse(readFileSync('manifest.yml', 'utf8')).modules['rovo:mcp'][0]
  .tools
const security = events.filter((e) => e.issueKeyOrId === '66403')
assert.ok(events.every((e) => e.profile === 'a'))
assert.deepEqual(
  new Set([
    a.inventory
      .find((i) => i.name === 'get-next-agent-action_development')
      .name.replace('_development', ''),
    ...security.map((e) => e.tool),
  ]),
  new Set(tools),
)
assert.equal(tools.length, 8)
console.log(
  'A project discovery and seven issue actions exercised. B project call denied.',
)
const has = (index, code, error) =>
  security.find(
    (e) =>
      e.tool === tools[index] && e.statusCode === code && e.error === error,
  )
const [lock, replay] = security.filter(
  (e) => e.tool === tools[0] && e.statusCode === 200,
)
assert.equal(lock.version, 1)
assert.equal(replay.version, 1)
for (const [index, code, error] of [
  [0, 409, 'IDEMPOTENCY_KEY_CONFLICT'],
  [0, 403, 'DEMO_DOWNGRADE_FORBIDDEN'],
  [3, 409, 'LEASE_MISMATCH'],
  [7, 409, 'RECORD_UNAVAILABLE'],
])
  assert.ok(has(index, code, error))
const submit = has(4, 200),
  vote = has(5, 403, 'SELF_CERTIFICATION_FORBIDDEN')
assert.ok(
  submit.label === 'codex-builder' &&
    vote.label === 'claude-verifier' &&
    submit.sha === vote.sha,
)
assert.ok(submit.lifecycleState === 'AWAITING_INDEPENDENT_VERIFICATION')
const reports = read('security-git.txt')
  .split('\n')
  .filter((s) => s.startsWith('{'))
  .map((s) => JSON.parse(s))
assert.ok(
  reports[1].gitCommitSha === submit.sha &&
    reports[1].testsPassed === 3 &&
    reports[2].gitCommitSha === submit.sha &&
    reports[2].exitCode === 0,
)
console.log(
  'T-01 self-certification rejected for same principal with changed label. Premature export denied.',
)
const workflow = lines('security-workflow-1797316707829435241.jsonl')
const step = (name) => workflow.find((e) => e.step === name)
assert.deepEqual(step('confirm forged').response.value, { readyForDone: true })
assert.equal(step('absent').status, 404)
for (const name of [
  'tampered',
  'deleted',
  'transition edit',
  'persisted drift',
]) {
  const e = step(name)
  assert.equal(e.status, 400)
  assert.match(
    e.response.errorMessages[0],
    name === 'tampered' || name === 'deleted'
      ? /AgentProof.*fail-closed/
      : /Contract drift detected/,
  )
}
assert.equal(step('restored display').status, 200)
assert.equal(step('before').descriptionHash, step('restored').descriptionHash)
assert.equal(step('restored').state, 'Backlog')
const states = security.filter(
  (e) => e.tool === tools[1] && e.version === submit.version,
)
assert.ok(
  states.every(
    (e) => e.trustLevel === 'E1' && e.protectionMode === 'STRICT_AUTHENTICATED',
  ),
)
assert.deepEqual(
  states.slice(0, 3).map((e) => e.contractDrift),
  [false, true, false],
)
console.log(
  'T-06 tampered and missing display blocked. Both drift controls blocked at E1. T-11 after E2 remains open.',
)
const rem = JSON.parse(read('remediation.json'))
const failed = security.find(
  (e) =>
    e.tool === tools[4] && e.lifecycleState === 'EVIDENCE_REJECTED_PRECHECK',
)
assert.ok(
  failed.sha === reports[3].gitCommitSha && reports[3].testsFailed === 1,
)
const [before, reconciliation, after] = security.slice(-3)
assert.ok(reconciliation.tool === tools[6] && reconciliation.statusCode === 200)
assert.deepEqual(before.outbox, after.outbox)
assert.equal(new Set(rem.keys).size, 3)
assert.deepEqual(
  after.outbox,
  rem.verified.map(({ req, key, parent, subtask }) => {
    assert.ok(parent === '66403' && subtask)
    return { req, key, status: 'CREATED' }
  }),
)
console.log(
  'Jira confirmed three remediation sub-tasks. Same keys after reconciliation.',
)
