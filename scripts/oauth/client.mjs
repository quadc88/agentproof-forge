import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { open, lstat, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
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
  check(['a', 'b'].includes(profile))
  const root = join(homedir(), '.agentproof-probe'),
    dir = join(root, 'sdk-' + profile)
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
  const client = new Client({ name: 'agentproof-local', version: '1.2.1' })
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    fetch: async (url, init) => {
      valid()
      check(String(url.url ?? url) === endpoint)
      const headers = new Headers(init?.headers)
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
  } catch {
    await client.close()
    throw Error('Check OAuth session and exposed tools')
  }
}
