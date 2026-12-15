const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const manifest = require('yaml').parse(readFileSync('manifest.yml', 'utf8'))
const path = 'evidence/live-tests/development/'
const load = (name) => JSON.parse(readFileSync(path + name + '.json', 'utf8'))
const ver = load('version')
const [before] = load('before')
assert.equal(before.site, 'one-atlas-vrjv.atlassian.net')
assert.equal(before.environment, 'development')
assert.equal(before.product, 'Jira')
assert.equal(ver.environment, 'development')
assert.equal(ver.environmentType, 'DEVELOPMENT')
assert.equal(ver.appVersion, 3)
assert.equal(ver.requiresLicense, false)
for (const field of ['egresses', 'remotes', 'analytics', 'services'])
  assert.deepEqual(ver[field], [])
assert.deepEqual(ver.scopes.sort(), [
  'read:jira-work',
  'storage:app',
  'write:jira-work',
])
assert.deepEqual(ver.scopes, manifest.permissions.scopes.sort())
const sort = (a, b) => a.key.localeCompare(b.key)
const { function: fns, ...modules } = manifest.modules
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
for (const items of Object.values(modules)) items.sort(sort)
// Forge resolves resource:icons;proof.svg to its app/environment-specific CDN URL.
const panel = actual['jira:issuePanel'][0]
assert.match(
  panel.icon,
  /^https:\/\/icon\.cdn\.prod\.atlassian-dev\.net\/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b\/3a717a44-9322-4db2-91a5-c943b37fa04c\/[a-f0-9-]{36}\/icons\/proof\.svg$/,
)
panel.icon = 'resource:icons;proof.svg'
assert.deepEqual(actual, modules)
assert.match(
  readFileSync(path + 'eligibility.txt', 'utf8'),
  /\[3\.\d+\.\d+\].*\[development\] is eligible for the Runs on Atlassian/,
)
assert.equal(actual.action.length, 8)
assert.equal(actual['rovo:mcp'][0].tools.length, 8)
console.log(
  'Major 3 development scopes, functions, modules and zero egress verified.',
)
if (process.argv.includes('--installed')) {
  const after = load('installed')
  assert.equal(after.length, 1)
  for (const k of ['id', 'site', 'environment', 'product'])
    assert.equal(after[0][k], before[k])
  assert.equal(after[0].appVersion, '3')
  assert.equal(after[0].status, 'Up-to-date')
  console.log('Same Jira installation verified on development major 3.')
}
if (process.argv.includes('--indexes')) {
  const rows = load('indexes')
  for (const e of manifest.app.storage.entities) {
    const indexes = rows.filter((row) => row.entityName === e.name)
    assert.ok(
      indexes.length && indexes.every((row) => row.indexStatus === 'ACTIVE'),
      e.name,
    )
    for (const idx of e.indexes ?? [])
      assert.ok(indexes.some((row) => row.indexName === idx.name))
  }
  console.log('All product entity indexes active.')
}
const inventory = load('discovery-1797315273971')
assert.deepEqual(
  inventory.map((r) => r.profile),
  ['a', 'b'],
)
const names = (a, b) => a.name.localeCompare(b.name)
const expected = modules.action
  .map(({ key, inputs }) => ({
    name: key + '_development',
    inputs: Object.keys(inputs).sort(),
    required: Object.keys(inputs)
      .filter((k) => inputs[k].required)
      .sort(),
  }))
  .sort(names)
for (const r of inventory) assert.deepEqual(r.inventory.sort(names), expected)
console.log(
  'A and B discovered all eight development tools with expected input and required keys.',
)
