import { connect } from './client.mjs'
import { writeFile } from 'node:fs/promises'
import { randomUUID, createHash } from 'node:crypto'
import assert from 'node:assert/strict'

export function verifyPair(a, b) {
  assert.ok(
    typeof a.accountId === 'string' &&
      a.accountId &&
      typeof b.accountId === 'string' &&
      b.accountId &&
      a.accountId !== b.accountId,
  )
  return [a, b].map(({ projectId, issueId, accountId, flags }, index) => {
    assert.ok(projectId === '10202' && issueId === '66401')
    assert.deepEqual(flags, {
      BROWSE_PROJECTS: true,
      EDIT_ISSUES: !index,
      CREATE_ISSUES: !index,
      TRANSITION_ISSUES: !index,
      ADMINISTER_PROJECTS: !index,
    })
    return {
      projectId,
      issueId,
      accountHash: createHash('sha256').update(accountId).digest('hex'),
      flags,
    }
  })
}
export async function verify() {
  const results = []
  for (const profile of ['a', 'b']) {
    const client = await connect(profile, ['probe-permissions', 'probe-race'])
    try {
      results.push(await client.call('probe-permissions', { issueKeyOrId: 'APTEST-2' }))
    } finally {
      await client.close()
    }
  }
  const profiles = verifyPair(...results)
  const file = new URL(
    '../../evidence/platform-probe/oauth/permissions-' + randomUUID() + '.json',
    import.meta.url,
  )
  await writeFile(
    file,
    JSON.stringify({ at: new Date().toISOString(), profiles }, null, 2) + '\n',
    { flag: 'wx', mode: 0o600 },
  )
  console.log('Verified distinct profiles and expected Jira permissions on APTEST-2.')
}
