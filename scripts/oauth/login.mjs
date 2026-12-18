import { auth, fetchToken } from '@modelcontextprotocol/sdk/client/auth.js'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { lstat, mkdir, writeFile, rename } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const endpoint =
  'https://mcp.atlassian.com/forge/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
const metadata = new URL(
  endpoint.replace('/forge/', '/.well-known/oauth-protected-resource/forge/'),
)
import { scopes, scope, verifyScope, sessionTokens } from './policy.mjs'
const issuer = 'https://auth.atlassian.com/VCeDsk8ZHncYF1g234fKtc4lNipbBhu3'
const [profile, flag] = process.argv.slice(2)
import { callbackCode, hiddenCallback } from './callback.mjs'
const check = flag === '--preflight'
const manual = flag === '--manual'
import { bindingVerifier, cleanHost } from './site-binding.mjs'
const clean = flag === '--serve-clean'
const persistent = clean || flag === '--serve-production'
const production = persistent || flag === '--production'
let receipt
async function respond(status, message) {
  if (!receipt || receipt.destroyed || receipt.writableEnded) return
  const res = receipt
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
    Connection: 'close',
  })
  await new Promise((resolve) => {
    res.once('close', resolve)
    res.once('error', resolve)
    res.end(message, resolve)
  })
}
let restore
const nonce = () => randomBytes(32).toString('base64url')
let state = nonce()
let stage = 'profile'
const listener = createServer()
function verifyExchange(url, init) {
  assert.equal(String(url), 'https://auth.atlassian.com/oauth/token')
  const params = new URLSearchParams(init.body)
  for (const [key, value] of Object.entries({
    redirect_uri: callback,
    client_id: client.client_id,
    grant_type: 'authorization_code',
    code_verifier: verifier,
    resource: endpoint,
  }))
    assert.deepEqual(params.getAll(key), [value])
  assert.ok(
    !params.has('client_secret') &&
      !new Headers(init.headers).has('authorization'),
  )
}
const safeFetch = async (input, init) => {
  const u = new URL(input.url ?? input)
  assert.ok(
    ['https://mcp.atlassian.com', 'https://auth.atlassian.com'].includes(
      u.origin,
    ),
  )
  if (init?.method === 'POST') {
    if (u.href === issuer + '/dcr/register') {
      const request = JSON.parse(init.body)
      assert.equal(request.scope, scope)
      assert.deepEqual(request.redirect_uris, [callback])
    } else {
      assert.ok(!check)
      verifyExchange(u, init)
    }
  }
  const response = await fetch(input, {
    ...init,
    headers: { ...Object.fromEntries(new Headers(init?.headers)), connection: 'close' },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (stage === 'code exchange' && init?.method === 'POST')
    console.log('Token exchange HTTP', response.status)
  if (u.href === metadata.href) {
    const resource = await response.clone().json()
    assert.equal(resource.resource, endpoint)
    assert.deepEqual(resource.authorization_servers, [issuer])
    assert.ok(scopes.every((s) => resource.scopes_supported.includes(s)))
  }
  if (u.pathname.endsWith('/dcr/register')) {
    console.log('DCR HTTP', response.status)
    const data = await response.clone().json()
    assert.equal(data.token_endpoint_auth_method, 'none')
    assert.deepEqual(data.redirect_uris, [callback])
    if (data.scope !== undefined) verifyScope(data.scope)
  }
  return response
}
let callback, client, verifier, authorization, tokens
const provider = {
  get redirectUrl() {
    return callback
  },
  get clientMetadata() {
    return {
      client_name: production ? 'AgentProof APCLEAN production ' + profile.toUpperCase() : 'AgentProof development probe',
      redirect_uris: [callback],
      scope,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }
  },
  state: () => state,
  clientInformation: () => client,
  saveClientInformation: (value) => {
    client = value
  },
  tokens: () => tokens,
  saveTokens: (value) => {
    stage = 'issuer and access validation'
    assert.ok(value?.issuer === issuer && typeof value.access_token === 'string' && value.access_token)
    stage = 'scope validation'
    if (production) verifyScope(value.scope)
    tokens = sessionTokens(value, issuer)
    if (production) {
      stage = 'token type and expiry validation'
      assert.ok(tokens.token_type?.toLowerCase() === 'bearer' &&
        Number.isSafeInteger(tokens.expires_in) && tokens.expires_in > 0)
    }
  },
  codeVerifier: () => verifier,
  saveCodeVerifier: (value) => {
    verifier = value
  },
  redirectToAuthorization: (url) => {
    authorization = url
  },
}
const opts = {
  serverUrl: endpoint,
  resourceMetadataUrl: metadata,
  scope,
  fetchFn: safeFetch,
}

let dispatch
let saved = false
async function bind() {
  assert.ok(['a', 'b'].includes(profile) && (check || manual || production || !flag))
  if (!check && !production)
    assert.ok(process.stdout.isTTY && (!manual || process.stdin.isTTY))
  process.umask(0o077)
  stage = 'loopback bind'
  listener.listen(production && profile === 'b' ? 48832 : 48831, '127.0.0.1')
  await once(listener, 'listening')
  callback = 'http://127.0.0.1:' + listener.address().port + '/callback'
  listener.on('request', (req, res) => {
    res.on('error', () => {})
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (req.headers.host !== new URL(callback).host)
      return res.writeHead(400).end('Invalid host.')
    if (!dispatch)
      return saved
        ? res.writeHead(200).end('Session saved. Permissions pending.')
        : res.writeHead(503, {'Retry-After':'3'}).end('Preparing authorization.')
    try { dispatch(req, res) } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end('Request failed.')
    }
  })
}

async function run() {
  state = nonce()
  receipt = verifier = authorization = tokens = undefined
  stage = 'discovery and registration'
  assert.equal(await auth(provider, opts), 'REDIRECT')
  stage = 'authorization parameter validation'
  assert.equal(client.issuer, issuer)
  assert.equal(
    authorization.origin + authorization.pathname,
    'https://auth.atlassian.com/authorize',
  )
  const expected = {
    resource: endpoint,
    scope,
    state,
    redirect_uri: callback,
    client_id: client.client_id,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    response_type: 'code',
    prompt: 'consent',
  }
  for (const [key, value] of Object.entries(expected))
    assert.deepEqual(authorization.searchParams.getAll(key), [value])
  console.log(
    'Checked exact loopback redirect, custom resource, issuer, state, S256, consent and scopes',
    scope,
  )
  let finish
  const completion = new Promise((resolve) => {
    finish = resolve
  })
  let used = false
  const validate = (raw) =>
    callbackCode(raw, {
      callback,
      state,
      issuer,
      verifier,
      challenge: expected.code_challenge,
    })
  dispatch = (req, res) => {
    if (
      req.method === 'GET' &&
      req.url === '/ready' &&
      req.headers.host === new URL(callback).host
    ) {
      return res.end(
        'AgentProof loopback ready for profile ' + profile.toUpperCase(),
      )
    }
    if (production && !used && req.method === 'GET' &&
        req.headers.host === new URL(callback).host && req.url === '/start-' + profile) {
      res.writeHead(302, { Location: authorization.href })
      return res.end()
    }
    const bad = () => res.writeHead(400).end('Invalid callback.')
    if (
      used ||
      req.method !== 'GET' ||
      req.headers.host !== new URL(callback).host ||
      req.url?.split('?')[0] !== '/callback'
    )
      return bad()
    const accepted = validate(callback + req.url.slice('/callback'.length))
    if (accepted === undefined) return bad()
    if (accepted === null) {
      used = true
      receipt = res
      return finish(null)
    }
    used = true
    receipt = res
    finish(accepted)
  }
  stage = 'callback and sign-in preflight'
  const ready = new URL('/ready', callback)
  assert.equal(
    await (await fetch(ready)).text(),
    'AgentProof loopback ready for profile ' + profile.toUpperCase(),
  )
  assert.equal((await fetch(callback + '?state=invalid')).status, 400)
  if (check) {
    // Inspect serialization only. Never send a test code to Atlassian.
    const inspected = new Error('inspected')
    const server = await (
      await safeFetch(
        issuer.replace('com/', 'com/.well-known/oauth-authorization-server/'),
      )
    ).json()
    assert.equal(server.issuer, issuer)
    await assert.rejects(
      fetchToken(provider, issuer, {
        metadata: server,
        resource: endpoint,
        authorizationCode: 'local-serialization-check',
        fetchFn: async (url, init) => {
          verifyExchange(url, init)
          throw inspected
        },
      }),
      (err) => err === inspected,
    )
    console.log(
      'Invalid state rejected. Local token request serialization checked. No token POST.',
    )

    const r = await fetch(authorization, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    })
    const next = new URL(r.headers.get('location'))
    console.log('Authorization HTTP', r.status, next.origin + next.pathname)
    assert.equal(r.status, 302)
    assert.equal(next.origin, 'https://id.atlassian.com')
    assert.equal(next.pathname, '/login')
    console.log('Pre-consent only. No code or token requested from a user.')
    return
  }
  if (!production) assert.ok(process.stdout.isTTY)
  stage = 'browser consent'
  if (manual) {
    restore = hiddenCallback(process.stdin, validate, finish)
    console.log(
      'Profile ' +
        profile.toUpperCase() +
        ': open the private URL below in its own browser profile. If loopback does not connect, paste the complete redirected 127.0.0.1 URL here and press Enter. Input is hidden.',
    )
  } else
    console.log(
      'Profile ' +
        profile.toUpperCase() +
        ': confirm ' +
        ready.href +
        ' in the local browser first.',
    )
  if (production) console.log('Open', ready.origin + '/start-' + profile)
  else console.log(authorization.href)
  const timer = setTimeout(() => finish(null), 600000)
  const code = await completion
  clearTimeout(timer)
  restore?.()
  restore = undefined
  if (persistent && !code && !receipt) return
  assert.ok(code)
  stage = 'code exchange'
  assert.equal(
    await auth(provider, { ...opts, authorizationCode: code }),
    'AUTHORIZED',
  )
  assert.ok(tokens?.access_token && tokens.issuer === issuer)

  if (clean) {
    stage = 'signed identity validation'
    const inspect = await bindingVerifier()
    const binding = inspect(tokens.access_token, profile)
    stage = 'site audience validation'
    assert.ok(binding.cleanSite && !binding.developmentSite)
  }
  stage = 'private storage'
  const root = join(homedir(), '.agentproof-probe')
  const dir = join(root, (clean ? 'apclean-sdk-' : production ? 'production-sdk-' : 'sdk-') + profile)
  for (const p of [root, dir]) {
    await mkdir(p, { recursive: true, mode: 0o700 })
    const info = await lstat(p)
    assert.ok(
      info.isDirectory() &&
        info.uid === process.getuid() &&
        !(info.mode & 0o077),
    )
  }
  const temp = join(dir, nonce())
  await writeFile(
    temp,
    JSON.stringify({ endpoint, tokens, receivedAt: Date.now() }),
    { mode: 0o600, flag: 'wx' },
  )
  await rename(temp, join(dir, 'session.json'))
  saved = true
  await respond(200, clean ? 'Clean site and account verified. Session saved. Permissions pending.' : 'Token exchange successful. Session saved. Permissions pending.')
  console.log(
    'OAuth exchange completed for profile ' +
      profile +
      '. Verify account and site permissions separately.',
  )
}
async function failed() {
  if (stage === 'browser consent') await respond(403, 'Authorization declined.')
  else if (stage === 'site audience validation')
    await respond(403, 'Site mismatch. Select only ' + cleanHost + '. No new session saved.')
  else if (stage === 'signed identity validation')
    await respond(403, 'Signed profile could not be verified. No new session saved.')
  else if (stage === 'private storage') await respond(500, 'Session storage failed.')
  else await respond(502, 'Token exchange failed. No validated session.')
  console.error(
    'Stopped at ' + stage + '. Keep login URLs and callbacks private.',
  )
}
try {
  await bind()
  let backoff = 1000
  do {
    try {
      await run()
      backoff = 1000
    } catch {
      await failed()
      if (!persistent) process.exitCode = 1
      else if (!receipt) backoff = Math.min(backoff * 2, 60000)
    } finally {
      dispatch = undefined
      restore?.()
    }
    if (persistent && !saved) await new Promise(resolve => setTimeout(resolve, backoff))
  } while (persistent && !saved)
  if (persistent && saved) {
    receipt = tokens = verifier = authorization = undefined
    await once(listener, 'close')
  }
} catch {
  console.error('Could not run OAuth listener at ' + stage)
  process.exitCode = 1
} finally {
  restore?.()
  listener.close()
  listener.closeIdleConnections()
  setTimeout(() => listener.closeAllConnections(), 3000).unref()
}
