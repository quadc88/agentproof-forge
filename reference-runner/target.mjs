import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const evidence = (file) =>
  JSON.parse(readFileSync(new URL('../evidence/platform-probe/' + file, import.meta.url)))
const { profiles } = evidence('oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json')
const appId = 'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
export function target(state, issue, role = 'formal') {
  const grant = state.conditionalProductUpgrade
  assert.ok(state.priorityGates.productDevelopmentAuthorized === true && grant.status === 'READY')
  // A run cannot rely on the release flag alone. Only a specific, operator-recorded
  // gate exception can allow development without changing a failed test to PASS.
  for (const gate of [
    'P01_sandboxEligibilityQuotas',
    'P02_dualAccountMcp',
    'P03_customEntityConditionalTx',
    'P04_functionWorkflowValidator',
    'P05_operationPermissions',
    'P06a_distributionPrerequisites',
  ]) {
    const exception = state.authorizedScopeExceptions.some(
      (entry) => entry.approvedBy === 'operator' && entry.developmentGate === gate,
    )
    assert.ok(
      state.platformProbe[gate] === 'PASS' || exception,
      'Unresolved development prerequisite ' + gate,
    )
  }
  assert.ok(
    grant.costVerified === true ||
      (grant.freeAllowanceTestingAuthorized === true &&
        state.authorizedScopeExceptions.some(
          (entry) => entry.id === 'COST-01' && entry.approvedBy === 'operator',
        )),
  )

  assert.ok(
    grant.appId === appId &&
      grant.project === 'APTEST' &&
      grant.environment === 'development' &&
      grant.site === 'one-atlas-vrjv.atlassian.net',
  )
  assert.ok(['formal', 'demo', 'security'].includes(role))
  const fixture = evidence('hg1/agentproof-v121-' + role + '.json')
  assert.ok(fixture.role === role && fixture.projectId === '10202' && issue === fixture.key)
  assert.ok(/^\d+$/.test(fixture.id) && !['66400', '66401'].includes(fixture.id))
  return fixture
}
export function verifyActors(results) {
  assert.equal(results.length, 2)
  for (const [index, result] of results.entries()) {
    const expected = profiles[index]
    assert.equal(result.projectId, expected.projectId)
    assert.ok(
      typeof result.actorAccountId === 'string' &&
        createHash('sha256').update(result.actorAccountId).digest('hex') === expected.accountHash,
      'Unexpected OAuth principal',
    )
  }
}
