// This process uses only the existing independent MCP sessions. No Jira admin token.
import { appendFileSync, readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { parse } from 'yaml'
import { randomUUID } from 'node:crypto'
import { connect } from './client.mjs'
import { verifyActors } from '../../reference-runner/target.mjs'
const dir = 'evidence/live-tests/t16/'
const fixture = JSON.parse(readFileSync(dir + 'fixture.json'))
const { projectId, issueId, issue } = fixture
assert.equal(fixture.site, 'one-atlas-vrjv.atlassian.net')
assert.equal(fixture.project, 'APISO')
assert.equal(fixture.schemeId, 10104)
assert.equal(issue, 'APISO-1')
assert.ok(
  /^\d+$/.test(projectId) && projectId !== '10202' && /^\d+$/.test(issueId),
)
const tools = parse(readFileSync('manifest.yml', 'utf8')).modules['rovo:mcp'][0]
  .tools
const file = dir + 'mcp.jsonl'
assert.ok(
  !existsSync(file) || !readFileSync(file, 'utf8').includes('"complete":true'),
  'Completed evidence exists',
)
function log(data) {
  appendFileSync(
    file,
    JSON.stringify({ at: new Date().toISOString(), ...data }) + '\n',
  )
}
const clients = []
try {
  for (const profile of ['a', 'b']) clients.push(await connect(profile, tools))
  const actors = await Promise.all(
    clients.map((client, i) =>
      client.call('get-next-agent-action', {
        projectKeyOrId: '10202',
        role: i ? 'verifier' : 'builder',
        maxIssues: 1,
      }),
    ),
  )
  verifyActors(actors)
  assert.ok(
    actors.every((a, i) => a.statusCode === 200 && a.admin === (i === 0)),
  )
  log({
    control: 'APTEST',
    identitiesMatched: ['A', 'B'],
    distinct: actors[0].actorAccountId !== actors[1].actorAccountId,
  })
  const status = 'get-verification-status'
  async function positive() {
    const r = await clients[0].call(status, { issueKeyOrId: issueId })
    log({
      profile: 'A',
      tool: status,
      statusCode: r.statusCode,
      error: r.error,
      issueId: r.issueId,
      projectId: r.projectId,
      state: r.lifecycleState,
      version: r.version,
      requirements: r.contract?.requirements.length,
      identityMatched: r.actorAccountId === actors[0].actorAccountId,
    })
    return r
  }
  let row = await positive()
  if (row.statusCode === 404 && row.error === 'UNINITIALIZED') {
    const tool = 'register-acceptance-contract'
    const result = await clients[0].call(tool, {
      issueKeyOrId: issueId,
      requestedMode: 'STRICT_AUTHENTICATED',
      expectedVersion: 0,
      idempotencyKey: randomUUID(),
    })
    log({
      profile: 'A',
      tool,
      statusCode: result.statusCode,
      error: result.error,
      issueId: result.issueId,
      version: result.version,
    })
    assert.ok(result.statusCode === 200 && result.issueId === issueId)
    row = await positive()
  }
  assert.ok(
    row.statusCode === 200 &&
      row.actorAccountId === actors[0].actorAccountId &&
      row.projectId === projectId &&
      row.issueId === issueId &&
      row.issueKey === issue &&
      row.protectionMode === 'STRICT_AUTHENTICATED' &&
      row.contract.requirements.length === 1 &&
      !row.contractDrift &&
      row.lifecycleState === 'CONTRACT_LOCKED',
  )
  for (const [tool, args] of [
    [status, { issueKeyOrId: issue }],
    [status, { issueKeyOrId: issueId }],
    ['export-acceptance-record', { issueKeyOrId: issueId }],
    [
      'get-next-agent-action',
      { projectKeyOrId: projectId, role: 'verifier', maxIssues: 1 },
    ],
  ]) {
    const denied = await clients[1].call(tool, args)
    const keys = Object.keys(denied).sort()
    const safe =
      keys.join(',') === 'error,statusCode' &&
      denied.statusCode === 403 &&
      denied.error === 'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS'
    log({
      profile: 'B',
      tool,
      args,
      statusCode: denied.statusCode,
      fieldCount: keys.length,
      exactDenial: safe,
      ...(safe ? { response: denied } : {}),
    })
    assert.ok(safe, tool + ' did not return the exact no-data denial')
  }
  log({ complete: true })
  console.log(
    'T-16 verified. Both identities matched, A read the stored contract, B received only browse denials.',
  )
} finally {
  await Promise.allSettled(clients.map((c) => c.close()))
}
