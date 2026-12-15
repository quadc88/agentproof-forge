// One APTEST-4 round trip for the installed product's untracked path.
// No role configuration, evidence submission or authorization is performed via REST.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const out = 'evidence/live-tests/development/'
const file = out + 'untracked.jsonl'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const wf = read(out + 'workflow.json')
assert.equal(wf.id, '933342e8-d8b1-47d2-ac85-f733a8563554')
assert.ok(
  wf.done.length &&
    wf.done.every(
      (t) =>
        t.screen === '10434' &&
        t.validators.filter(
          (v) =>
            v.disabled === 'false' &&
            v.key ===
              'ari:cloud:ecosystem::extension/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b/3a717a44-9322-4db2-91a5-c943b37fa04c/static/probe-done',
        ).length === 1,
    ),
)
assert.ok(
  !existsSync(file),
  'Already attempted. Inspect saved results before any changes.',
)
const site = 'one-atlas-vrjv.atlassian.net'
const [install] = read(out + 'installed.json')
assert.ok(
  install.site === site &&
    install.product === 'Jira' &&
    install.environment === 'development' &&
    install.appVersion === '3',
)
const { cloudId } = JSON.parse(
  execFileSync('curl', [
    '-fsS',
    '--max-time',
    '12',
    'https://' + site + '/_edge/tenant_info',
  ]),
)
assert.equal(cloudId, '97a2e2bd-bab7-41bc-b194-9a856e948667')
const log = (data) =>
  appendFileSync(
    file,
    JSON.stringify({ at: new Date().toISOString(), ...data }) + '\n',
  )
function request(path, body) {
  const opts = body
    ? ['-H', 'Content-Type: application/json', '--data-binary', '@-']
    : []
  const before = Date.now()
  const raw = execFileSync(
    'curl',
    [
      '-sS',
      '--max-time',
      '42',
      '--netrc-file',
      homedir() + '/.config/agentproof/jira.netrc',
      ...opts,
      '-w',
      '\n%{http_code}',
      'https://api.atlassian.com/ex/jira/' + cloudId + '/rest/api/3/' + path,
    ],
    { encoding: 'utf8', input: body && JSON.stringify(body) },
  )
  const status = Number(raw.slice(-3))
  log({
    path,
    transition: body?.transition?.id,
    status,
    elapsedMs: Date.now() - before,
  })
  assert.equal(status, body ? 204 : 200)
  return body ? undefined : JSON.parse(raw.slice(0, -4))
}
const scheme = request('workflowscheme/project?projectId=10202').values[0]
assert.equal(String(scheme.workflowScheme.id), '10203')
assert.equal(scheme.workflowScheme.defaultWorkflow, wf.name)
assert.deepEqual(scheme.workflowScheme.issueTypeMappings, {})
function inspect(f) {
  const { id, key, fields } = request(
    'issue/' + f.id + '?fields=project,labels,status,description',
  )
  assert.ok(
    id === f.id &&
      key === f.key &&
      fields.project.id === '10202' &&
      fields.labels.includes(f.label),
  )
  const h = createHash('sha256')
    .update(JSON.stringify(fields.description))
    .digest('hex')
  log({ key, id, descriptionHash: h, status: fields.status.name })
  return { status: fields.status.name, h }
}
let baseline
for (const role of ['formal', 'demo', 'security']) {
  const f = read(
    'evidence/platform-probe/hg1/agentproof-v121-' + role + '.json',
  )
  assert.ok(/^6640[234]$/.test(f.id))
  baseline = inspect(f)
  assert.equal(baseline.status, 'Backlog')
  const options = request(
    'issue/' + f.id + '/transitions?expand=transitions.fields',
  ).transitions
  const done = options.filter((o) => o.to.statusCategory.key === 'done')
  assert.ok(
    done.length &&
      done.every(
        (o) =>
          o.hasScreen &&
          o.fields.description &&
          wf.done.some((t) => t.id === o.id),
      ),
  )
  assert.ok(options.some((o) => o.id === '11' && o.to.name === 'Backlog'))
  log({ key: f.key, done: done.map((o) => o.id), descriptionScreen: true })
}
const security = read(
  'evidence/platform-probe/hg1/agentproof-v121-security.json',
)
assert.equal(security.id, '66403')
const move = (id) => request('issue/66403/transitions', { transition: { id } })
try {
  move('41')
  assert.deepEqual(inspect(security), { ...baseline, status: 'Done' })
} finally {
  const current = inspect(security)
  if (current.status === 'Done') move('11')
  assert.deepEqual(inspect(security), baseline)
}
console.log(
  'All three fixture screens verified. Untracked APTEST-4 reached Done and returned to Backlog.',
)
