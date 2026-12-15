// Replay the recorded Stage 1 evidence. Never infer live product acceptance.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const path = 'evidence/platform-probe/hg1/'
const read = (name) => fs.readFileSync(path + name, 'utf8')
const files = fs.readdirSync(path).sort()
const races = files
  .filter((f) => f.startsWith('a-APTEST-'))
  .map((f) => JSON.parse(read(f)))
assert.ok(races.length >= 4)
for (const { before, result: r, mode } of races) {
  assert.equal(r.projectId, '10202')
  assert.equal(r.issueId, before.issueId)
  assert.deepEqual(Object.values(before.flags), [true, true, true, true, true])
  assert.equal(r.outcomes.length, 2)
  assert.equal(r.outcomes.filter((o) => o.committed).length, 1)
  assert.equal(r.outcomes.find((o) => o.committed).winner, r.stored.winner)
  assert.ok(
    r.outcomes.some(
      (o) =>
        !o.committed &&
        o.code === 'CONDITIONAL_CHECK_FAILED' &&
        o.status === 400,
    ),
  )
  assert.equal(r.stored.version, r.expectedVersion + 1)
  assert.equal(r.stored.allowFixture, mode === 'BASELINE')
  assert.ok(r.omitted && r.stored.details.nested.enabled)
  assert.deepEqual(r.stored.samples, ['one', 'two'])
}
const fixture = races.filter((x) => x.issueKeyOrId === 'APTEST-1')
assert.equal(fixture.at(-1).mode, 'BLOCK')
const hash = fixture.at(-1).result.stored.descriptionHash
const rows = files
  .filter((f) => f.endsWith('.jsonl'))
  .flatMap((f) =>
    read(f)
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
  )
const step = (name) => rows.find((r) => r.step === name)
for (const name of [
  'protected',
  'tamper',
  'deleted',
  'screen drift',
  'persisted drift',
]) {
  const r = step(name)
  assert.equal(r.status, 400)
  assert.match(r.response.errorMessages[0], /Probe blocked by stored state/)
  assert.equal(step(name + ' check').state, 'Backlog')
}
assert.equal(step('read forged').response.value.readyForDone, true)
assert.equal(step('confirm absence').status, 404)
assert.equal(step('matching baseline check').state, 'Done')
assert.notEqual(step('persisted drift check').descriptionHash, hash)
assert.equal(step('screen drift check').descriptionHash, hash)
assert.ok(
  rows.filter(
    (r) =>
      r.step === 'restored' &&
      r.state === 'Backlog' &&
      r.descriptionHash === hash,
  ).length >= 3,
)
const gate = read('gate.txt')
assert.match(gate, /reason: 'baseline'/)
assert.match(gate, /descriptionEdited: true/)
const elapsed = [...gate.matchAll(/elapsedMs: (\d+)/g)].map((m) => Number(m[1]))
assert.ok(elapsed.length >= 6)
console.log(
  'P-03 and P-04 fixture evidence verified.',
  races.length,
  'races.',
  elapsed.length,
  'gate invocations.',
  Math.max(...elapsed),
  'ms maximum handler time.',
)

// Pair the completed consent run with the privileged positive and restricted negative controls.
const pair = JSON.parse(
  read('../oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json'),
)
const negative = JSON.parse(read('b-APTEST-2-BLOCK-1797300325327.json'))
assert.equal(pair.profiles.length, 2)
const [a, b] = pair.profiles
assert.notEqual(a.accountHash, b.accountHash)
for (const profile of pair.profiles) {
  assert.match(profile.accountHash, /^[0-9a-f]{64}$/)
  const elevated = profile === a
  assert.deepEqual(profile.flags, {
    BROWSE_PROJECTS: true,
    EDIT_ISSUES: elevated,
    CREATE_ISSUES: elevated,
    TRANSITION_ISSUES: elevated,
    ADMINISTER_PROJECTS: elevated,
  })
  assert.equal(profile.projectId, '10202')
  assert.equal(profile.issueId, '66401')
}
const positive = races.find(
  (x) => x.issueKeyOrId === 'APTEST-2' && x.profile === 'a',
)
assert.deepEqual({ accountHash: positive.accountHash, ...positive.before }, a)
assert.deepEqual({ accountHash: negative.accountHash, ...negative.before }, b)
assert.equal(negative.profile, 'b')
assert.equal(negative.issueKeyOrId, 'APTEST-2')
assert.equal(negative.mode, 'BLOCK')
assert.equal(
  negative.denied,
  '403 UNAUTHORIZED_JIRA_PERMISSION ADMINISTER_PROJECTS',
)
assert.ok(!Object.hasOwn(negative, 'result'))
const delta = Date.parse(negative.at) - Date.parse(pair.at)
assert.ok(delta >= 0 && delta < 60000)
console.log(
  'P-02 PASS. Distinct authenticated account hashes for the same project and issue.',
)
console.log(
  'P-05 PASS. All five flags match both roles. A committed, B denied at ADMINISTER_PROJECTS.',
)
