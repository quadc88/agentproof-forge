// Replay the sanitized Jira and MCP observations. This command makes no network calls.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (file) =>
  readFileSync('evidence/live-tests/t16/' + file, 'utf8').trim()
const lines = (file) =>
  read(file)
    .split('\n')
    .map((s) => JSON.parse(s))
const f = JSON.parse(read('fixture.json'))
const jira = lines('jira.jsonl'),
  mcp = lines('mcp.jsonl')
assert.deepEqual(
  [f.site, f.style, f.project, f.issue, f.projectId, f.issueId, f.schemeId],
  [
    'one-atlas-vrjv.atlassian.net',
    'classic',
    'APISO',
    'APISO-1',
    '10203',
    '66411',
    10104,
  ],
)
assert.deepEqual(
  jira.filter((e) => e.createdProject).map((e) => String(e.createdProject)),
  [f.projectId],
)
assert.deepEqual(
  jira.filter((e) => e.createdIssue).map((e) => e.createdIssue),
  [f.issue],
)
assert.deepEqual(
  jira.filter((e) => e.createdScheme).map((e) => e.createdScheme),
  [f.schemeId],
)
const before = jira.findIndex(
  (e) => e.scheme === f.schemeId && e.associations?.length === 0,
)
const created = jira.findIndex((e) => e.createdProject)
assert.ok(before >= 0 && created > before)
const removed = jira.filter((e) => e.method === 'DELETE')
assert.equal(new Set(removed.map((e) => e.path)).size, 21)
for (const e of removed) {
  assert.ok(jira.indexOf(e) > before && jira.indexOf(e) < created)
  assert.ok(
    /^permissionscheme\/10104\/permission\/\d+$/.test(e.path) &&
      e.status === 204,
  )
}
assert.deepEqual(jira.findLast((e) => e.scheme === f.schemeId).associations, [
  f.projectId,
])
assert.ok(
  jira.some(
    (e) =>
      e.schemeId === f.schemeId &&
      e.onlyHuman === 'projectLead' &&
      e.systemGrants === 57,
  ),
)
for (const profile of ['A', 'B']) {
  const rows = jira.findLast((e) => e.profile === profile).effective
  const grant = rows.find((e) => e.permission === 'BROWSE_PROJECTS')
  assert.deepEqual(grant.projects, profile === 'A' ? [10203] : [])
  assert.deepEqual(grant.issues, profile === 'A' ? [66411] : [])
}
assert.deepEqual(mcp[0].identitiesMatched, ['A', 'B'])
assert.equal(mcp[0].distinct, true)
const a = mcp.find(
  (e) =>
    e.profile === 'A' &&
    e.tool === 'get-verification-status' &&
    e.statusCode === 200,
)
assert.ok(
  a.identityMatched &&
    a.state === 'CONTRACT_LOCKED' &&
    a.requirements === 1 &&
    a.issueId === f.issueId &&
    a.projectId === f.projectId,
)
const denied = mcp.filter((e) => e.profile === 'B')
assert.deepEqual(
  denied.map((e) => [e.tool, e.args.issueKeyOrId ?? e.args.projectKeyOrId]),
  [
    ['get-verification-status', f.issue],
    ['get-verification-status', f.issueId],
    ['export-acceptance-record', f.issueId],
    ['get-next-agent-action', f.projectId],
  ],
)
for (const row of denied) {
  assert.ok(
    row.exactDenial &&
      row.fieldCount === 2 &&
      row.statusCode === 403 &&
      mcp.indexOf(row) > mcp.indexOf(a),
  )
  assert.deepEqual(row.response, {
    statusCode: 403,
    error: 'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS',
  })
}
assert.equal(mcp.at(-1).complete, true)
console.log(
  'T-16 PASS. One exclusive scheme, one restricted project and one issue. Distinct MCP principals. A read the locked contract. Four B responses contained only the browse denial.',
)
