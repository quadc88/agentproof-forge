// Check a saved Forge CLI snapshot. This does not exercise live Jira operations.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { parse } = require('yaml')
const manifest = parse(readFileSync('probe/manifest.yml', 'utf8'))
const snapshot = (name) =>
  JSON.parse(readFileSync('evidence/platform-probe/' + name + '.json', 'utf8'))
const live = process.argv.includes('--hg1')
const v = snapshot(live ? 'hg1/version' : 'development-v2')
assert.equal(v.environment, 'development')
assert.equal(v.environmentType, 'DEVELOPMENT')
assert.equal(v.appVersion, 2)
assert.equal(v.requiresLicense, false)
for (const key of ['egresses', 'remotes', 'analytics', 'services'])
  assert.deepEqual(v[key], [])
assert.deepEqual(v.scopes.sort(), ['read:jira-work', 'storage:app'])
assert.deepEqual(v.scopes, manifest.permissions.scopes.sort())
const byKey = (a, b) => a.key.localeCompare(b.key)
assert.deepEqual(
  v.functions.sort(byKey),
  manifest.modules.function
    .map((fn) => ({
      ...fn,
      runtimeName: 'nodejs22.x',
    }))
    .sort(byKey),
)
const actual = Object.fromEntries(
  v.modules.map(({ type, items }) => [
    type,
    items.map(({ key, properties }) => ({ key, ...properties })).sort(byKey),
  ]),
)
const expected = structuredClone(manifest.modules)
delete expected.function
for (const items of Object.values(expected)) items.sort(byKey)
assert.deepEqual(actual, expected)
const [install] = snapshot(live ? 'hg1/after-install' : 'installations')
assert.equal(snapshot(live ? 'hg1/after-install' : 'installations').length, 1)
assert.equal(install.site, 'one-atlas-vrjv.atlassian.net')
assert.equal(install.environment, 'development')
assert.equal(install.product, 'Jira')
assert.equal(install.appVersion, String(v.appVersion))
assert.equal(install.status, 'Up-to-date')
assert.ok(
  snapshot(live ? 'hg1/indexes' : 'entity-indexes').some(
    (i) => i.entityName === 'ap-issue-state' && i.indexStatus === 'ACTIVE',
  ),
)
console.log(
  'Development v2 snapshot matches canonical modules, handlers, scopes, Jira installation and active entity index.',
)
