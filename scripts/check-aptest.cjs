// Replay assertions on saved Jira responses. No OAuth or live acceptance implied.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const base = 'evidence/platform-probe/aptest/'
const read = name => JSON.parse(fs.readFileSync(base + name + '.json', 'utf8'))
const scheme = read('scheme')
assert.equal(scheme.schemeId, 10103)
assert.deepEqual(scheme.associations, ['10202'])
assert.equal(scheme.systemRoleGrantsUnchanged, 57)
const required = ['BROWSE_PROJECTS','EDIT_ISSUES','CREATE_ISSUES','TRANSITION_ISSUES','ADMINISTER_PROJECTS']
for (const account of ['a','b']) {
  const rows = read(account + '-after').projectPermissions
  assert.equal(new Set(rows.map(row => row.permission)).size, 57)
  for (const row of rows) {
    if (account === 'a' && !required.includes(row.permission)) continue
    const granted = account === 'a' || row.permission === 'BROWSE_PROJECTS'
    assert.deepEqual(row.projects, granted ? [10202] : [])
    assert.deepEqual(row.issues.sort(), granted ? [66400,66401] : [])
  }
}
const wf = read('checkwf').values[0]
const active = read('live').values[0].workflowScheme
assert.equal(active.defaultWorkflow, wf.name)
assert.deepEqual(active.issueTypeMappings, {})
assert.equal(String(active.id), read('used').workflowSchemeId)
assert.equal(wf.id, read('usedwf').workflowId)
for (const file of ['used','usedwf']) {
  assert.deepEqual(read(file).projects, {nextPageToken:null,values:[{id:'10202'}]})
}
const done = read('checkwf').statuses.filter(s => s.statusCategory === 'DONE')
const transitions = wf.transitions.filter(t => done.some(s => t.toStatusReference === s.statusReference))
assert.ok(transitions.length)
for (const t of transitions) {
  const bindings = t.validators.filter(v => v.parameters.key ===
    'ari:cloud:ecosystem::extension/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b/3a717a44-9322-4db2-91a5-c943b37fa04c/static/probe-done')
  assert.equal(bindings.length, 1)
  assert.equal(bindings[0].parameters.disabled, 'false')
  assert.equal(t.transitionScreen.parameters.screenId, '10434')
}
const screens = read('done-screens')
assert.equal(screens.length, 2)
for (const issue of screens) {
  assert.equal(issue.length, transitions.length)
  for (const t of issue) assert.ok(t.hasScreen && t.fields.includes('description'))
}
console.log('Verified APTEST snapshots for both users, project-only bindings, Done validator and Description screens.')
