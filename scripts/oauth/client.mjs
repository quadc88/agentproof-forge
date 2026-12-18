import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { open, lstat, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { bindingVerifier } from './site-binding.mjs'
import { createHash } from 'node:crypto'
import { verifyScope } from './policy.mjs'
const endpoint =
  'https://mcp.atlassian.com/forge/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
const issuer = 'https://auth.atlassian.com/VCeDsk8ZHncYF1g234fKtc4lNipbBhu3'
function check(ok) {
  if (!ok) throw Error('Invalid or expired MCP session')
}
export function permissionLink(text) {
  if (!text?.startsWith('MCP_UNAUTHENTICATED: User consent required')) return
  const link = text.match(
    /Consent URL: (https:\/\/id\.atlassian\.com\/[^\s\x00-\x1f\x7f]+)/,
  )?.[1]
  if (!link) return
  const url = new URL(link)
  if (
    url.origin === 'https://id.atlassian.com' &&
    !url.username &&
    !url.password
  )
    return url.href
}
export function developmentTools(list, tools) {
  return (
    !list.nextCursor &&
    list.tools.length === tools.length &&
    tools.every((k) =>
      list.tools.some((item) => item.name === k + '_development'),
    )
  )
}
export async function connect(
  profile,
  tools,
  consent,
  inventory,
  requireExplicitScope = false,
  deadline,
) {
  return openSession(profile, tools, consent, inventory, requireExplicitScope, deadline)
}

// Only tools/list is permitted for production discovery. No callable handle escapes.
export async function productionInventory(profile, inspect, clean=false) {
  check(typeof inspect === 'function')
  return openSession(profile, [], undefined, undefined, true, AbortSignal.timeout(20000), inspect, clean)
}

// Fixed to the two read actions for the authorized validation project.
export async function cleanAccess(profile, expected) {
  const inspect = await bindingVerifier()
  return openSession(profile, expected, undefined, undefined, true, AbortSignal.timeout(30000),
    token => inspect(token, profile), true, true)
}

async function openSession(profile, tools, consent, inventory, requireExplicitScope, deadline, inspect, clean, readAccess = false) {
  check(['a', 'b'].includes(profile))
  const root = join(homedir(), '.agentproof-probe'),
    dir = join(root, (inspect ? (clean ? 'apclean-sdk-' : 'production-sdk-') : 'sdk-') + profile)
  for (const p of [root, dir]) {
    const info = await lstat(p)
    check(
      info.isDirectory() &&
        info.uid === process.getuid() &&
        !(info.mode & 0o077),
    )
  }
  const f = await open(
    join(dir, 'session.json'),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  )
  let session
  try {
    const info = await f.stat()
    check(
      info.isFile() &&
        info.uid === process.getuid() &&
        !(info.mode & 0o077) &&
        info.size < 32768,
    )
    session = JSON.parse(await f.readFile('utf8'))
  } finally {
    await f.close()
  }
  const { tokens: t, receivedAt } = session
  check(
    session.endpoint === endpoint &&
      t.issuer === issuer &&
      t.token_type?.toLowerCase() === 'bearer' &&
      typeof t.access_token === 'string' &&
      t.access_token.length > 0,
  )
  if (requireExplicitScope || t.scope !== undefined) verifyScope(t.scope)
  const valid = () =>
    check(
      Number.isFinite(t.expires_in) &&
        Number.isSafeInteger(receivedAt) &&
        receivedAt <= Date.now() &&
        Date.now() + 5000 < receivedAt + t.expires_in * 1000,
    )
  valid()
  const identity = inspect ? await inspect(t.access_token) : undefined
  if (readAccess) check(clean && identity.cleanSite && !identity.developmentSite)
  const client = new Client({ name: 'agentproof-local', version: '1.2.1' })
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    fetch: async (url, init) => {
      valid()
      check(String(url.url ?? url) === endpoint)
      const headers = new Headers(init?.headers)
      if (inspect) headers.set('Cache-Control','no-cache, no-store')
      headers.set('Authorization', 'Bearer ' + t.access_token)
      const signal =
        deadline && init?.signal
          ? AbortSignal.any([deadline, init.signal])
          : (deadline ?? init?.signal)
      return fetch(endpoint, { ...init, signal, redirect: 'error', headers })
    },
  })
  try {
    await client.connect(transport)
    const list = await client.listTools()
    if (inspect) {
      check(!list.nextCursor)
      if (readAccess) {
        const names = list.tools.map(t => t.name)
        check(names.length === 8 && new Set(tools).size === 8 && tools.every(n => names.includes(n)))
        const read = async (name, args) => {
          check(names.includes(name))
          const reply = await client.callTool({name, arguments: args})
          check(!reply.isError)
          const row = reply.structuredContent ?? JSON.parse(reply.content[0].text)
          if (row.statusCode === 403 && row.error === 'FORGE_USER_CONSENT_REQUIRED')
            throw Error('FORGE_USER_CONSENT_REQUIRED')
          check(typeof row.actorAccountId === 'string' &&
            createHash('sha256').update(row.actorAccountId).digest('hex') === identity.hash)
          return row
        }
        const project = await read('get-next-agent-action', {
          projectKeyOrId:'APCLEAN', role:profile === 'a' ? 'builder' : 'verifier', maxIssues:1,
        })
        check(!!project.projectId && typeof project.admin === 'boolean')
        const issue = await read('get-verification-status', {issueKeyOrId:'APCLEAN-1'})
        check(issue.projectId === project.projectId && (issue.projectKey === undefined || issue.projectKey === 'APCLEAN') &&
          issue.issueKey === 'APCLEAN-1' && Number.isSafeInteger(issue.policyVersion) &&
          (issue.error === 'UNINITIALIZED'
            ? typeof issue.canBuild === 'boolean' && typeof issue.canVerify === 'boolean'
            : issue.statusCode === 200 && typeof issue.canReview === 'boolean'))
        await client.close()
        return {observedAt:new Date().toISOString(), profile, cleanAudience:true,
          actorMatchesBothReads:true, names, project:'APCLEAN', issue:'APCLEAN-1',
          projectAdmin:project.admin, uninitialized:issue.error === 'UNINITIALIZED',
          policyVersion:issue.policyVersion, maxAttempts:issue.maxAttempts,
          canBuild:issue.canBuild, canVerify:issue.canVerify,
          canReview:issue.canReview, canTransition:issue.canTransition}
      }
      await client.close()
      return { identity, names: list.tools.map(t => t.name) }
    }
    inventory?.(
      list.tools.map((t) => ({
        name: t.name,
        inputs: Object.keys(t.inputSchema?.properties ?? {}),
        required: t.inputSchema?.required ?? [],
      })),
    )
    check(developmentTools(list, tools))
    return {
      close: () => client.close(),
      async call(name, args) {
        check(tools.includes(name))
        const reply = await client.callTool({
          name: name + '_development',
          arguments: args,
        })
        if (reply.isError) {
          const link = permissionLink(reply.content?.[0]?.text)
          if (link) {
            if (
              name === 'get-next-agent-action' ||
              name === 'get-verification-status' ||
              (profile === 'b' && name === 'probe-permissions')
            )
              consent?.(link)
            throw Error('FORGE_USER_CONSENT_REQUIRED')
          }
          const code = reply.content?.[0]?.text?.match(
            /403 UNAUTHORIZED_JIRA_PERMISSION ADMINISTER_PROJECTS|FORGE_USER_CONSENT_REQUIRED|FORBIDDEN|INVALID_INPUT|JIRA_REQUEST_FAILED|INVALID_ISSUE/,
          )?.[0]
          throw Error(code ?? 'MCP_OPERATION_FAILED')
        }
        const data =
          reply.structuredContent ?? JSON.parse(reply.content[0].text)
        check(data && typeof data === 'object')
        return data
      },
    }
  } catch (err) {
    await client.close()
    if (readAccess && err.message === 'FORGE_USER_CONSENT_REQUIRED') throw err
    throw Error('Check OAuth session and exposed tools')
  }
}
