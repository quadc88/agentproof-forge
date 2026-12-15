import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { open, lstat, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { verifyScope } from './policy.mjs'
const endpoint = 'https://mcp.atlassian.com/forge/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
const issuer = 'https://auth.atlassian.com/VCeDsk8ZHncYF1g234fKtc4lNipbBhu3'
function check(ok) {
  if (!ok) throw Error('Invalid or expired MCP session')
}
export async function connect(profile, tools) {
  check(['a', 'b'].includes(profile))
  const root = join(homedir(), '.agentproof-probe'),
    dir = join(root, 'sdk-' + profile)
  for (const p of [root, dir]) {
    const info = await lstat(p)
    check(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077))
  }
  const f = await open(join(dir, 'session.json'), constants.O_RDONLY | constants.O_NOFOLLOW)
  let session
  try {
    const info = await f.stat()
    check(
      info.isFile() && info.uid === process.getuid() && !(info.mode & 0o077) && info.size < 32768,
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
  if (t.scope !== undefined) verifyScope(t.scope)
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
      return fetch(endpoint, { ...init, redirect: 'error', headers })
    },
  })
  try {
    await client.connect(transport)
    const list = await client.listTools()
    check(
      !list.nextCursor &&
        list.tools.length === tools.length &&
        tools.every((k) => list.tools.some((item) => item.name === k)),
    )
    return {
      close: () => client.close(),
      async call(name, args) {
        check(tools.includes(name))
        const reply = await client.callTool({ name, arguments: args })
        check(!reply.isError)
        const data = reply.structuredContent ?? JSON.parse(reply.content[0].text)
        check(data && typeof data === 'object')
        return data
      },
    }
  } catch {
    await client.close()
    throw Error('Check OAuth session and exposed tools')
  }
}
