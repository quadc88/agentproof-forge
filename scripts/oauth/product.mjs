import { connect } from './client.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'yaml'
import assert from 'node:assert/strict'
const read = (file) =>
  readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
const tools = parse(read('manifest.yml')).modules['rovo:mcp'][0].tools
const { profiles } = JSON.parse(
  read(
    'evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json',
  ),
)
const interactive = process.argv[2] === '--private'
if (interactive) assert.ok(process.stdout.isTTY && process.stdin.isTTY)
const results = []
for (const [index, profile] of ['a', 'b'].entries()) {
  const row = { profile, at: new Date().toISOString() }
  results.push(row)
  let client, consent
  try {
    client = await connect(
      profile,
      tools,
      (url) => {
        consent = url
      },
      (items) => {
        row.inventory = items
      },
    )
    const result = await client.call('get-next-agent-action', {
      projectKeyOrId: '10202',
      role: index ? 'verifier' : 'builder',
      maxIssues: 3,
    })
    row.statusCode = result.statusCode
    if (result.error) {
      row.error = /^[A-Z_ ]+$/.test(result.error) ? result.error : 'TOOL_ERROR'
      continue
    }
    assert.ok(
      result.projectId === '10202' && typeof result.actorAccountId === 'string',
    )
    const hash = createHash('sha256')
      .update(result.actorAccountId)
      .digest('hex')
    assert.ok(hash === profiles[index].accountHash)
    assert.equal(result.admin, index === 0)
    row.identityMatched = true
    row.projectId = result.projectId
    row.admin = result.admin
    row.count = result.items.length
    if (interactive)
      console.log(
        'Verified ' + profile.toUpperCase() + ' account ID for policy setup:',
        result.actorAccountId,
      )
  } catch (err) {
    row.error = consent
      ? 'FORGE_USER_CONSENT_REQUIRED'
      : err.name === 'AssertionError'
        ? 'TARGET_MISMATCH'
        : 'PRODUCT_CALL_FAILED'
    if (interactive && consent)
      console.log(
        'Open as ' +
          profile.toUpperCase() +
          ' only. Verify AgentProofProbe and expected scopes.',
        consent,
      )
  } finally {
    if (client) await client.close()
    const { inventory, ...summary } = row
    console.log({ ...summary, tools: inventory?.map((i) => i.name) })
  }
  if (row.error === 'TARGET_MISMATCH') break
}
if (!interactive)
  writeFileSync(
    new URL(
      '../../evidence/live-tests/development/discovery-' + Date.now() + '.json',
      import.meta.url,
    ),
    JSON.stringify(results, null, 2) + '\n',
    { flag: 'wx' },
  )
if (results.some((r) => r.error)) process.exitCode = 1
