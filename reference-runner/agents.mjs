// Dormant until the live P0 and P1 gates and separate no-cost authorization are recorded.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
export function agents(gates) {
  assert.equal(gates.P0_coreAndLevel1Runner, 'PASS')
  assert.equal(gates.P1_uiAndExports, 'PASS')
  assert.equal(gates.level2NoCostAuthorized, true)
  const sop = readFileSync(new URL('../skill.md', import.meta.url), 'utf8')
  function ask(role, cwd, task) {
    const result = spawnSync(
      'codex',
      ['exec', '--ephemeral', '--sandbox', 'read-only', '--profile', 'agentproof-' + role, '-'],
      {
        cwd,
        input:
          sop +
          '\nRole: ' +
          role +
          '. Brokered mode. Inspect only shipping.ts and shipping.test.ts. ' +
          task,
        env: { HOME: process.env.HOME, PATH: process.env.PATH },
        timeout: 180000,
        encoding: 'utf8',
        maxBuffer: 1000000,
      },
    )
    assert.equal(result.status, 0, 'Agent execution blocked')
    return JSON.parse(result.stdout)
  }
  return {
    fix(cwd, report) {
      const answer = ask(
        'builder',
        cwd,
        'The broker ran the tests and recorded the failing delivery. Return only JSON {"source":"complete corrected shipping.ts"} for the minimal threshold fix. Test data: ' +
          JSON.stringify(report),
      )
      assert.equal(typeof answer.source, 'string')
      return answer.source
    },
    verify(cwd, commit, report) {
      const answer = ask(
        'verifier',
        cwd,
        'The broker independently ran npm test in this detached checkout at ' +
          commit +
          '. Adjudicate the source and reproduction. Return only a JSON array of {reqId,status,note}, one per requirement. Use PASS, FAIL or INCOMPLETE. Give a concrete note of at least 15 characters. Test data: ' +
          JSON.stringify(report),
      )
      assert.ok(Array.isArray(answer) && answer.length === 3)
      return answer.map(({ reqId, status, note }) => ({ reqId, status, note }))
    },
  }
}
