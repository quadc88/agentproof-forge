import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scope, sessionTokens, verifyScope } from './policy.mjs'
test('require all base scopes and only read access to Jira', () => {
  verifyScope('read:jira-work read:account offline_access read:me')
  for (const bad of [
    'read:jira-work',
    scope + ' email',
    scope + ' write:jira-work',
    scope + ' read:me',
    scope.replaceAll(' ', ','),
    scope.replace('offline_access ', ''),
  ])
    assert.throws(() => verifyScope(bad))
})
test('drop refresh, ID tokens and unrelated response fields before storage', () => {
  const value = {
    access_token: 'local-test',
    issuer: 'local',
    scope,
    refresh_token: 'discard',
    id_token: 'discard',
    extra: 'discard',
  }
  const kept = JSON.parse(JSON.stringify(sessionTokens(value, 'local')))
  assert.deepEqual(kept, { access_token: 'local-test', issuer: 'local', scope })
  assert.throws(() => sessionTokens(value, 'different'))
  assert.throws(() => sessionTokens({ ...value, scope: scope + ' email' }, 'local'))
})

import { callbackCode, hiddenCallback } from './callback.mjs'
import { createHash } from 'node:crypto'
import { PassThrough } from 'node:stream'
const ctx = {
  callback: 'http://127.0.0.1:48831/callback',
  state: 'localOnly',
  verifier: 'a'.repeat(64),
  issuer: 'https://issuer.example',
}
ctx.challenge = createHash('sha256').update(ctx.verifier).digest('base64url')
const ok = ctx.callback + '?state=localOnly&code=test'
test('callback checks exact URI, state, duplicates, issuer, PKCE and denial', () => {
  assert.equal(callbackCode(ok, ctx), 'test')
  for (const input of [
    ok + '#fragment',
    ok + '&code=other',
    ok + '&iss=https://example.org',
    ok + '&state=localOnly',
    ok.replace('localOnly', 'wrong'),
    ok.replace('48831', '8888'),
    ok.replace('127.0.0.1', 'localhost'),
    ok.replace('/callback', '/a/../callback'),
  ])
    assert.equal(callbackCode(input, ctx), undefined)
  assert.equal(callbackCode(ok, { ...ctx, verifier: 'b'.repeat(64) }), undefined)
  assert.equal(callbackCode(ctx.callback + '?state=localOnly&error=access_denied', ctx), null)
})
test('hidden reader restores TTY, handles fragmented paste and accepts once', () => {
  const tty = new PassThrough()
  tty.isTTY = true
  tty.setRawMode = (mode) => {
    tty.isRaw = mode
  }
  const results = []
  hiddenCallback(
    tty,
    (x) => callbackCode(x, ctx),
    (x) => results.push(x),
  )
  assert.equal(tty.isRaw, true)
  tty.write(ok.slice(0, 15))
  tty.write(ok.slice(15) + '\r' + ok + '\n')
  assert.deepEqual(results, ['test'])
  assert.equal(tty.isRaw, false)
})

import { verifyPair } from './verify.mjs'
test('profile verification checks exact project, issue, identity separation and permissions', () => {
  const profile = (admin) => ({
    accountId: admin ? 'one' : 'two',
    projectId: '10202',
    issueId: '66401',
    flags: {
      BROWSE_PROJECTS: true,
      EDIT_ISSUES: admin,
      CREATE_ISSUES: admin,
      TRANSITION_ISSUES: admin,
      ADMINISTER_PROJECTS: admin,
    },
  })
  const a = profile(true),
    b = profile(false)
  assert.ok(!JSON.stringify(verifyPair(a, b)).includes('accountId'))
  for (const patch of [
    { accountId: a.accountId },
    { projectId: '20' },
    { issueId: '123' },
    { flags: a.flags },
  ])
    assert.throws(() => verifyPair(a, { ...b, ...patch }))
})

import { agents } from '../../reference-runner/agents.mjs'
test('level two cannot start before P0, P1 and explicit no-cost authorization', () => {
  const gates = {}
  for (const field of ['P0_coreAndLevel1Runner', 'P1_uiAndExports', 'level2NoCostAuthorized']) {
    assert.throws(() => agents(gates))
    gates[field] = 'PASS'
  }
  assert.throws(() => agents(gates))
})

import { permissionLink, developmentTools } from './client.mjs'
test('allow only development tools and private Atlassian consent origin', () => {
  const list = {
    tools: [{ name: 'probe-permissions_development' }, { name: 'probe-race_development' }],
  }
  const keys = ['probe-permissions', 'probe-race']
  assert.ok(developmentTools(list, keys))
  assert.ok(!developmentTools({ ...list, nextCursor: 'more' }, keys))
  assert.ok(!developmentTools({ tools: [list.tools[0], { name: 'probe-race_production' }] }, keys))
  const msg = 'MCP_UNAUTHENTICATED: User consent required\nConsent URL: '
  assert.equal(
    permissionLink(msg + 'https://id.atlassian.com/list'),
    'https://id.atlassian.com/list',
  )
  for (const bad of [
    'https://id.atlassian.com.example.org/',
    'https://id.atlassian.com@other.test/',
    'http://id.atlassian.com/',
  ])
    assert.equal(permissionLink(msg + bad), undefined)
})

import { target, verifyActors } from '../../reference-runner/target.mjs'
import { readFileSync } from 'node:fs'
test('conditional grant alone cannot start a product run, even if one approval flag changes', () => {
  const state = JSON.parse(readFileSync(new URL('../../execution/STATE.json', import.meta.url)))
  state.conditionalProductUpgrade.status = 'BLOCKED'
  state.priorityGates.productDevelopmentAuthorized = true
  assert.throws(() => target(state, 'APTEST-3'))
  state.conditionalProductUpgrade.status = 'READY'
  state.conditionalProductUpgrade.costVerified = false
  state.platformProbe.P01_sandboxEligibilityQuotas = 'BLOCKED'
  state.authorizedScopeExceptions = []
  assert.throws(() => target(state, 'APTEST-3'), /Unresolved development prerequisite/)
  for (const key of Object.keys(state.platformProbe)) state.platformProbe[key] = 'PASS'
  assert.throws(() => target(state, 'APTEST-3'))
  state.conditionalProductUpgrade.costVerified = true
  assert.equal(target(state, 'APTEST-3').id, '66402')
  for (const wrong of ['APTEST-1', 'APTEST-2', 'APTEST-4', 'OTHER-3'])
    assert.throws(() => target(state, wrong))
  state.conditionalProductUpgrade.environment = 'production'
  assert.throws(() => target(state, 'APTEST-3'))
  assert.throws(() =>
    verifyActors([
      { projectId: '10202', actorAccountId: 'wrong' },
      { projectId: '10202', actorAccountId: 'other' },
    ]),
  )
})

test('bounded testing requires both the cost decision and the development grant', () => {
  const state = JSON.parse(readFileSync(new URL('../../execution/STATE.json', import.meta.url)))
  const grant = state.conditionalProductUpgrade
  grant.status = 'READY'
  grant.costVerified = false
  // Exercise both grant states on this test's private copy, even after development closes.
  grant.freeAllowanceTestingAuthorized = true
  state.priorityGates.productDevelopmentAuthorized = false
  assert.throws(() => target(state, 'APTEST-3'))
  state.priorityGates.productDevelopmentAuthorized = true
  assert.equal(target(state, 'APTEST-3').key, 'APTEST-3')
  grant.freeAllowanceTestingAuthorized = false
  assert.throws(() => target(state, 'APTEST-3'))
  grant.freeAllowanceTestingAuthorized = true
  state.authorizedScopeExceptions = state.authorizedScopeExceptions.filter(e => e.id !== 'COST-01')
  assert.throws(() => target(state, 'APTEST-3'))
})
