import assert from 'node:assert/strict'

export const scopes = ['read:me', 'read:account', 'offline_access', 'read:jira-work']
export const scope = scopes.join(' ')

export function verifyScope(value) {
  assert.equal(typeof value, 'string')
  assert.deepEqual(value.split(' ').sort(), [...scopes].sort())
}

// Public client, single interactive session. Never persist refresh or ID tokens.
export function sessionTokens(value, issuer) {
  assert.ok(value && value.issuer === issuer && typeof value.access_token === 'string' && value.access_token)
  if (value.scope !== undefined) verifyScope(value.scope)
  return {
    access_token: value.access_token,
    token_type: value.token_type,
    expires_in: value.expires_in,
    scope: value.scope,
    issuer
  }
}
