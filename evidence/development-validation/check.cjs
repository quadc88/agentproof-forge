// Offline replay of pre-deployment development inventory. No user tokens or live calls.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const m = require('yaml').parse(fs.readFileSync('manifest.yml', 'utf8'))
const read = (file) => require('./' + file + '.json')
const ver = read('version')
const before = require('../live-tests/development/installed.json')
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
  /\[3\.2\.0\].*\[development\] is eligible for the Runs on Atlassian/,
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
assert.equal(read('latest').status, 'Success')
assert.equal(read('latest').majorVersion, '3')
assert.match(
  fs.readFileSync(__dirname + '/lint.txt', 'utf8'),
  /No issues found/,
)
console.log(
  'Verified existing development 3.2.0 Jira installation, authenticated lint, scopes, modules, eight declared tools, functions, indexes and eligibility. No new deployment or OAuth acceptance implied.',
)
const j = read('jira')
assert.equal(j.projectId, '10202')
assert.equal(j.cloudId, '97a2e2bd-bab7-41bc-b194-9a856e948667')
assert.deepEqual(
  j.issues.map((i) => [i.key, i.id, i.status]),
  [
    ['APTEST-3', '66402', 'Done'],
    ['APTEST-4', '66403', 'Done'],
    ['APTEST-5', '66404', 'Backlog'],
  ],
)
for (const row of j.issues)
  assert.deepEqual(row.permissions, {
    BROWSE_PROJECTS: true,
    EDIT_ISSUES: true,
    TRANSITION_ISSUES: true,
    CREATE_ISSUES: true,
    ADMINISTER_PROJECTS: true,
  })
assert.deepEqual(
  j.issues.map((i) => Object.keys(i.children).length),
  [3, 3, 0],
)
assert(
  j.issues.every((i) =>
    Object.values(i.children).every((s) => s === 'Backlog'),
  ),
)
const wf = read('workflow')
assert.equal(wf.workflowScheme, 10203)
assert.equal(wf.permissionScheme, 10103)
assert.deepEqual(
  wf.workflow,
  require('../live-tests/development/workflow.json'),
)
assert.equal(read('grants').scheme, wf.permissionScheme)
assert.deepEqual(read('grants').accountBDirectGrants, ['BROWSE_PROJECTS'])
assert.equal(read('grants').forgeSystemRoleGrants, 57)
console.log(
  'Verified APTEST associations, Done validator and screen, A REST permissions, B direct grant and parent/child Jira statuses. B effective permissions require independent MCP.',
)
