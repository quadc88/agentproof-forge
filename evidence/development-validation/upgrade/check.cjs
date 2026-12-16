// Offline replay of post-deployment development inventory. No user tokens or live calls.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const m = require('yaml').parse(fs.readFileSync('manifest.yml', 'utf8'))
const read = (file) => require('./' + file + '.json')
const ver = read('version')
const before = require('../../live-tests/development/installed.json')
assert.deepEqual(read('installed'), before)
assert.equal(before.length, 1)
assert.equal(before[0].site, 'one-atlas-vrjv.atlassian.net')
assert.equal(before[0].product, 'Jira')
assert.equal(before[0].environment, 'development')
assert.equal(before[0].status, 'Up-to-date')
assert.equal(ver.environmentType, 'DEVELOPMENT')
assert.equal(ver.environment, 'development')
assert.equal(ver.appVersion, 3)
assert.equal(ver.requiresLicense, false)
assert.equal(m.app.rovo.tag, 'apforge')
assert.equal(m.app.runtime.name, 'nodejs22.x')
assert.deepEqual(ver.scopes.sort(), [
  'read:jira-work',
  'storage:app',
  'write:jira-work',
])
assert.deepEqual(ver.scopes, m.permissions.scopes.sort())
for (const key of ['egresses', 'remotes', 'analytics', 'services'])
  assert.deepEqual(ver[key], [])
assert.match(
  fs.readFileSync(__dirname + '/eligibility.txt', 'utf8'),
  /\[3\.3\.0\].*\[development\] is eligible for the Runs on Atlassian/,
)
const sort = (a, b) => a.key.localeCompare(b.key)
const { function: fns, ...modules } = m.modules
assert.deepEqual(
  ver.functions.sort(sort),
  fns.map((f) => ({ ...f, runtimeName: 'nodejs22.x' })).sort(sort),
)
const actual = Object.fromEntries(
  ver.modules.map((m) => [
    m.type,
    m.items.map((i) => ({ key: i.key, ...i.properties })).sort(sort),
  ]),
)
const panel = actual['jira:issuePanel'][0]
assert.match(
  panel.icon,
  /^https:\/\/icon\.cdn\.prod\.atlassian-dev\.net\/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b\/3a717a44-9322-4db2-91a5-c943b37fa04c\/[a-f0-9-]{36}\/icons\/proof\.svg$/,
)
panel.icon = 'resource:icons;proof.svg'
for (const rows of Object.values(modules)) rows.sort(sort)
assert.deepEqual(actual, modules)
assert.equal(actual.action.length, 8)
assert.deepEqual(
  actual['rovo:mcp'][0].tools.slice().sort(),
  actual.action.map((a) => a.key).sort(),
)
const indexes = read('indexes')
for (const entity of m.app.storage.entities) {
  const rows = indexes.filter((i) => i.entityName === entity.name)
  assert(rows.length && rows.every((i) => i.indexStatus === 'ACTIVE'))
  for (const idx of entity.indexes ?? [])
    assert(rows.some((i) => i.indexName === idx.name))
}
const intent = read('intent')
assert.equal(intent.attempt, 1)
assert.equal(intent.installation, before[0].id)
assert.equal(intent.revision, '1ef6b2bdaf84f9e53c6153bc0ba680112f694067')
assert.equal(intent.environment, 'development')
assert.equal(
  intent.appId,
  'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b',
)
const receipt = fs.readFileSync(__dirname + '/deploy.txt', 'utf8')
assert.match(
  receipt,
  /No issues found\.[\s\S]+Deployed AgentProofProbe to the development environment\.[\s\S]+\[3\.3\.0\]/,
)
assert.deepEqual(read('resume').installed, before)
assert.match(
  read('resume').eligibility,
  /\[3\.3\.0\].*\[development\] is eligible/,
)
const { at, ...wf } = read('workflow')
const { at: priorAt, ...previous } = require('../renewed-workflow.json')
assert.deepEqual(wf, previous)
require('../check-renewal.cjs')
const prior = [
  require('../renewed-a-1797386105026.json'),
  require('../renewed-b-1797386116828.json'),
]
const after = [
  read('verified-a-1797386531097'),
  read('verified-b-1797386540406'),
]
for (const [i, row] of after.entries()) {
  assert.equal(row.step, 'verified')
  assert(Date.parse(row.at) > Date.parse(intent.at))
  for (const k of [
    'profile',
    'identityMatch',
    'scopeMatch',
    'project',
    'admin',
    'inventory',
  ])
    assert.deepEqual(row[k], prior[i][k])
  assert.equal(row.states.length, 3)
  for (const [n, state] of row.states.entries()) {
    const {
      gateStatus,
      blockingReasons,
      canTransition,
      policyVersion,
      maxAttempts,
      ...common
    } = state
    assert.deepEqual(common, prior[i].states[n])
    assert.equal(policyVersion, 3)
    assert.equal(maxAttempts, 5)
    assert.equal(canTransition, i === 0)
    assert.equal(gateStatus, n === 2 ? 'BLOCKED' : 'CLEAR')
    if (n === 2)
      assert(blockingReasons.includes('Demo evidence cannot authorize Done.'))
    else assert.deepEqual(blockingReasons, [])
  }
}
console.log(
  '3.3.0 confirmed on the original development installation. Both actors retained their eight tool schemas and all six prior issue snapshots. Formal gates clear, demo blocked, transition permission A only. No transition performed.',
)
