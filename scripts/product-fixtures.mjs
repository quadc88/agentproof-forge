// Jira sandbox setup only. No MCP or product invocation and no automatic create retries.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('../evidence/platform-probe/hg1/', import.meta.url)
const curl = (args, input) =>
  execFileSync('curl', ['--max-time', '25', '-fsS', ...args], { input, encoding: 'utf8' })
const { cloudId } = JSON.parse(curl(['https://one-atlas-vrjv.atlassian.net/_edge/tenant_info']))
assert.equal(cloudId, '97a2e2bd-bab7-41bc-b194-9a856e948667')
function jira(path, body) {
  const opts = body ? ['-H', 'Content-Type: application/json', '--data-binary', '@-'] : []
  return JSON.parse(
    curl(
      [
        '--netrc-file',
        homedir() + '/.config/agentproof/jira.netrc',
        ...opts,
        'https://api.atlassian.com/ex/jira/' + cloudId + '/rest/api/3/' + path,
      ],
      body && JSON.stringify(body),
    ),
  )
}
const project = jira('project/APTEST')
assert.ok(
  project.id === '10202' &&
    project.key === 'APTEST' &&
    project.simplified === false &&
    project.issueTypes.some((t) => t.name === 'Task' && t.id === '10002'),
)
const { permissions } = jira(
  'mypermissions?projectId=10202&permissions=BROWSE_PROJECTS,CREATE_ISSUES',
)
assert.ok(permissions.BROWSE_PROJECTS.havePermission && permissions.CREATE_ISSUES.havePermission)
const requirements = [
  'Charge 500 cents for orders below 5000 cents.',
  'Ship for free at and above 5000 cents.',
  'Reject negative and non-integer subtotals.',
]
const description = {
  type: 'doc',
  version: 1,
  content: requirements.map((text, i) => ({
    type: 'paragraph',
    content: [{ type: 'text', text: 'REQ-' + (i + 1) + ': ' + text }],
  })),
}
for (const [role, title] of Object.entries({
  formal: 'Independent shipping verification',
  security: 'Contract drift and permission controls',
  demo: 'Demo isolation',
})) {
  const label = 'agentproof-v121-' + role
  const file = new URL(label + '.json', dir)
  const summary = 'AgentProof | ' + title
  let stored
  if (existsSync(file)) {
    stored = JSON.parse(readFileSync(file))
    assert.ok(stored.id, 'Unconfirmed create. Reconcile this label manually before any retry.')
  } else {
    const result = jira(
      'search/jql?fields=key&maxResults=2&jql=' +
        encodeURIComponent('project = 10202 AND labels = "' + label + '"'),
    )
    assert.ok(result.isLast === true && result.issues.length <= 1)
    if (result.issues.length) stored = result.issues[0]
    else {
      assert.equal(process.argv[2], '--create')
      writeFileSync(
        file,
        JSON.stringify({ label, at: new Date().toISOString(), status: 'DISPATCHING' }),
        { flag: 'wx' },
      )
      stored = jira('issue', {
        fields: {
          project: { id: '10202' },
          issuetype: { id: '10002' },
          summary,
          labels: [label],
          description,
        },
      })
    }
  }
  assert.ok(
    /^\d+$/.test(stored.id) &&
      /^APTEST-\d+$/.test(stored.key) &&
      !['66400', '66401'].includes(stored.id),
  )
  if (!existsSync(file) || !JSON.parse(readFileSync(file)).id)
    writeFileSync(file, JSON.stringify({ id: stored.id, key: stored.key, label }))
  const { id, key, fields } = jira(
    'issue/' + stored.id + '?fields=summary,project,labels,description,status,issuetype',
  )
  assert.equal(key, stored.key)
  assert.equal(id, stored.id)
  assert.ok(
    fields.project.id === '10202' &&
      fields.project.key === 'APTEST' &&
      fields.issuetype.id === '10002' &&
      fields.labels.includes(label) &&
      fields.summary === summary &&
      fields.status.name === 'Backlog',
  )
  assert.deepEqual(
    fields.description.content.map((p) => p.content.map((t) => t.text).join('')),
    description.content.map((p) => p.content[0].text),
  )
  const done = jira('issue/' + id + '/transitions?expand=transitions.fields').transitions.filter(
    (t) => t.to.statusCategory.key === 'done',
  )
  assert.ok(done.length && done.every((t) => t.hasScreen && t.fields.description))
  writeFileSync(
    file,
    JSON.stringify(
      {
        role,
        id,
        key,
        label,
        summary,
        projectId: fields.project.id,
        initialStatus: fields.status.name,
        requirements,
        doneTransitions: done.map((t) => ({ id: t.id, descriptionScreen: !!t.fields.description })),
      },
      null,
      2,
    ) + '\n',
  )
  console.log(key, role, 'verified')
}
