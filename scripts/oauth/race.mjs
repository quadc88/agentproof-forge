import { connect } from './client.mjs'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
export async function race(profile, issueKeyOrId, mode) {
  assert.ok(
    ['a', 'b'].includes(profile) &&
      ['APTEST-1', 'APTEST-2'].includes(issueKeyOrId),
  )
  assert.ok(
    mode === 'BLOCK' ||
      (profile === 'a' && issueKeyOrId === 'APTEST-1' && mode === 'BASELINE'),
  )
  const c = await connect(profile, ['probe-permissions', 'probe-race'])
  const target = { issueKeyOrId }
  const hash = (id) => createHash('sha256').update(id).digest('hex')
  const evidence = { at: new Date().toISOString(), profile, issueKeyOrId, mode }
  try {
    const { accountId, ...before } = await c.call('probe-permissions', target)
    assert.ok(
      accountId &&
        before.projectId === '10202' &&
        before.issueId === (issueKeyOrId === 'APTEST-1' ? '66400' : '66401'),
    )
    assert.deepEqual(before.flags, {
      BROWSE_PROJECTS: true,
      EDIT_ISSUES: profile === 'a',
      CREATE_ISSUES: profile === 'a',
      TRANSITION_ISSUES: profile === 'a',
      ADMINISTER_PROJECTS: profile === 'a',
    })
    evidence.accountHash = hash(accountId)
    evidence.before = before
    if (profile === 'b') {
      await assert.rejects(c.call('probe-race', { ...target, mode }), (e) => {
        if (
          e.message !== '403 UNAUTHORIZED_JIRA_PERMISSION ADMINISTER_PROJECTS'
        )
          return false
        evidence.denied = e.message
        return true
      })
    } else {
      const { accountId: actor, ...result } = await c.call('probe-race', {
        ...target,
        mode,
      })
      assert.ok(actor === accountId)
      evidence.result = result
      const { stored, outcomes, expectedVersion, omitted } = result
      const winners = outcomes.filter((o) => o.committed)
      assert.equal(winners.length, 1)
      assert.ok(
        outcomes.length === 2 &&
          outcomes.some(
            (o) =>
              !o.committed &&
              o.code === 'CONDITIONAL_CHECK_FAILED' &&
              o.status === 400,
          ),
      )
      assert.equal(stored.version, expectedVersion + 1)
      assert.equal(stored.winner, winners[0].winner)
      assert.ok(
        omitted &&
          stored.details.nested.enabled &&
          stored.allowFixture === (mode === 'BASELINE'),
      )
      assert.deepEqual(stored.samples, ['one', 'two'])
    }
    console.log(
      profile,
      issueKeyOrId,
      mode,
      evidence.denied ?? 'one winning commit and one version conflict',
    )
  } finally {
    await c.close()
    await writeFile(
      new URL(
        '../../evidence/platform-probe/hg1/' +
          profile +
          '-' +
          issueKeyOrId +
          '-' +
          mode +
          '-' +
          Date.now() +
          '.json',
        import.meta.url,
      ),
      JSON.stringify(evidence, null, 2) + '\n',
      { flag: 'wx' },
    )
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  race(...process.argv.slice(2)).catch(() => {
    console.error(
      'Probe stopped. Review the private session and saved fixture state.',
    )
    process.exitCode = 1
  })
