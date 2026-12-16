// Offline replay. Live principal hash checks were done before serialization.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { parse } = require('yaml')
const { modules } = parse(
  fs.readFileSync(__dirname + '/../../manifest.yml', 'utf8'),
)
const installed = require('./renewed-installation.json')
assert.deepEqual(installed.installed, require('./installed.json'))
assert.match(installed.eligibility, /\[3\.2\.0\].*\[development\] is eligible/)
const { at, ...workflow } = require('./renewed-workflow.json')
const { at: previous, ...before } = require('./workflow.json')
assert.deepEqual(workflow, before)
const rows = [
  require('./renewed-a-1797386105026.json'),
  require('./renewed-b-1797386116828.json'),
]
const records = [
  require('../live-tests/APTEST-3-1f81a666-5a30-4c8f-8a34-8dd686f411cc.json'),
  require('../live-tests/development/strict-export.json'),
  require('../live-tests/development/demo-export.json'),
]
const inventory = modules.action
  .map(({ key, inputs }) => ({
    name: key + '_development',
    inputs: Object.keys(inputs).sort(),
    required: Object.keys(inputs)
      .filter((k) => inputs[k].required)
      .sort(),
  }))
  .sort((a, b) => a.name.localeCompare(b.name))
assert.equal(inventory.length, 8)
for (const [n, row] of rows.entries()) {
  assert.equal(row.profile, n ? 'b' : 'a')
  assert.equal(row.admin, n === 0)
  assert.equal(row.step, 'verified')
  assert.equal(row.identityMatch, true)
  assert.equal(row.scopeMatch, true)
  assert.equal(row.project, '10202')
  assert.deepEqual(row.inventory, inventory)
  assert.equal(row.permissionsChecked, 57)
  assert.deepEqual(Object.keys(row.grantedByIssue), ['66402', '66403', '66404'])
  for (const flags of [
    row.grantedByProject,
    ...Object.values(row.grantedByIssue),
  ]) {
    if (n) assert.deepEqual(flags, ['BROWSE_PROJECTS'])
    else
      for (const p of [
        'EDIT_ISSUES',
        'ADMINISTER_PROJECTS',
        'BROWSE_PROJECTS',
        'TRANSITION_ISSUES',
        'CREATE_ISSUES',
      ])
        assert(flags.includes(p))
  }
  assert.equal(row.states.length, 3)
  for (const [i, s] of row.states.entries()) {
    const { issueKey, proof } = records[i].json
    assert.equal(s.issue, issueKey)
    assert.equal(s.commit, proof.gitCommitSha)
    assert.equal(s.run, proof.runNumber)
    assert.equal(s.contract, proof.contractVersion)
    assert.equal(s.drift, false)
    assert.equal(s.requirements, 3)
    assert.equal(s.mode, i === 2 ? 'DEMO_SANDBOX' : 'STRICT_AUTHENTICATED')
    assert.equal(
      s.state,
      i === 2 ? 'DEMO_LOGICAL_VERIFIED' : 'VERIFIED_READY_FOR_DONE',
    )
    assert.equal(s.trust, i === 2 ? 'LOGICAL_SEPARATION_ONLY' : 'E2')
    assert.equal(s.pending, 0)
    assert.equal(s.created, i === 2 ? 0 : 3)
    assert.equal(s.failedEffects, i === 2 ? 0 : 4)
  }
}
assert.deepEqual(rows[0].states, rows[1].states)
console.log(
  'Existing 3.2.0 installation and workflow unchanged. Two matched identities, eight schemas each, 57 permissions queried per account. Three shared issue snapshots match archived record versions, runs and commits.',
)
