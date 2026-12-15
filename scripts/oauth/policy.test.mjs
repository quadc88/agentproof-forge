import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scope, sessionTokens, verifyScope} from './policy.mjs'
test('require all base scopes and only read access to Jira', () => {
  verifyScope('read:jira-work read:account offline_access read:me')
  for (const bad of ['read:jira-work',scope+' email',scope+' write:jira-work',scope+' read:me',scope.replaceAll(' ',','),scope.replace('offline_access ','')])
    assert.throws(()=>verifyScope(bad))
})
test('drop refresh, ID tokens and unrelated response fields before storage', () => {
  const value = {access_token:'local-test',issuer:'local',scope,refresh_token:'discard',id_token:'discard',extra:'discard'}
  const kept = JSON.parse(JSON.stringify(sessionTokens(value,'local')))
  assert.deepEqual(kept,{access_token:'local-test',issuer:'local',scope})
  assert.throws(()=>sessionTokens(value,'different'))
  assert.throws(()=>sessionTokens({...value,scope:scope+' email'},'local'))
})
