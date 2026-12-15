// Never repeat DCR or OAuth here. Use only the existing read-only access tokens.
import { createInterface } from 'node:readline/promises'
import { connect } from './client.mjs'
import { verify } from './verify.mjs'
import { writeFile } from 'node:fs/promises'

const check = process.argv[2] === '--check'
let stage = 'existing OAuth sessions'
async function resume() {
  const tools = ['probe-permissions', 'probe-race']
  let consent
  const c = await connect('b', tools, (url) => {
    consent = url
  })
  try {
    stage = 'B probe-permissions'
    await c.call('probe-permissions', { issueKeyOrId: 'APTEST-2' })
  } catch (e) {
    if (!consent || e.message !== 'FORGE_USER_CONSENT_REQUIRED') throw e
    const record = {
      at: new Date().toISOString(),
      profile: 'b',
      tools: tools.map((k) => k + '_development'),
      issue: 'APTEST-2',
      error: 'MCP_UNAUTHENTICATED: User consent required',
      consentOrigin: new URL(consent).origin,
    }
    if (check) {
      await writeFile(
        new URL(
          '../../evidence/platform-probe/hg1/consent-b-' + Date.now() + '.json',
          import.meta.url,
        ),
        JSON.stringify(record, null, 2) + '\n',
        { flag: 'wx' },
      )
      console.log(record.error)
      return
    }
    if (!process.stdout.isTTY || !process.stdin.isTTY) throw Error()
    const terminal = createInterface({
      input: process.stdin,
      output: process.stdout,
    })
    try {
      console.log(
        'Open privately as B. Check AgentProofProbe development, one-atlas-vrjv.atlassian.net and expected read access. Stop for unexpected scopes or charges.\n' +
          consent,
      )
      await terminal.question(
        'After approving Forge app consent in the browser, press Enter here. Do not paste any URL. ',
      )
    } finally {
      terminal.close()
    }
  } finally {
    await c.close()
  }
  stage = 'independent identity and permission checks'
  await verify()
  if (check) return
  stage = 'restricted write rejection'
  const { race } = await import('./race.mjs')
  await race('b', 'APTEST-2', 'BLOCK')
  console.log('Restricted account correctly denied.')
}
resume().catch(() => {
  console.error(
    'Stopped at ' + stage + '. Keep the session and consent link private.',
  )
  process.exitCode = 1
})
