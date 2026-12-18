import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const issuer = 'https://auth.atlassian.com'
export const cleanHost = 'agentproof-clean-2026.atlassian.net'
const devHost = 'one-atlas-vrjv.atlassian.net'

// All lookups are public, unauthenticated and pinned. Never forward MCP credentials.
async function metadata(url) {
  const r = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(10000)})
  assert.ok(r.ok)
  return r.json()
}

export function siteMatch(aud, id) {
  return Array.isArray(aud) && aud.some(v => typeof v === 'string' &&
    v.startsWith('ari:cloud:') && v.endsWith(':site/' + id))
}

export async function bindingVerifier() {
  const [{keys}, clean, dev] = await Promise.all([
    metadata(issuer + '/.well-known/jwks.json'),
    metadata('https://' + cleanHost + '/_edge/tenant_info'),
    metadata('https://' + devHost + '/_edge/tenant_info'),
  ])
  for (const t of [clean,dev]) assert.match(t.cloudId,/^[a-f0-9-]{36}$/i)
  assert.notEqual(clean.cloudId,dev.cloudId)
  const {profiles} = JSON.parse(readFileSync(new URL(
    '../../evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json',import.meta.url)))
  return (token, profile) => {
    const parts = token.split('.')
    assert.equal(parts.length,3)
    const [head,body,signature] = parts
    const decode = x => JSON.parse(Buffer.from(x,'base64url'))
    const header = decode(head)
    assert.equal(header.alg,'RS256')
    const key = keys.find(k => k.kid === header.kid && k.kty === 'RSA')
    assert.ok(key && verify('RSA-SHA256',Buffer.from(head+'.'+body),
      createPublicKey({key,format:'jwk'}),Buffer.from(signature,'base64url')))
    const c = decode(body)
    const now=Date.now()/1000
    assert.ok(c.iss===issuer && c.nbf<=now && now<c.exp)
    assert.ok(typeof c.sub==='string' && c.sub.length>0)
    const hash = createHash('sha256').update(c.sub).digest('hex')
    assert.ok(hash===profiles[['a','b'].indexOf(profile)].accountHash)
    return {hash,cleanSite:siteMatch(c.aud,clean.cloudId),developmentSite:siteMatch(c.aud,dev.cloudId)}
  }
}
