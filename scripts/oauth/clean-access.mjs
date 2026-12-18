import { cleanAccess } from './client.mjs'
import { parse } from 'yaml'
import { readFileSync } from 'node:fs'

const manifest = parse(readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8'))
try {
  const report = await cleanAccess(process.argv[2], manifest.modules['rovo:mcp'][0].tools)
  console.log(JSON.stringify(report, null, 2))
} catch (e) {
  if (e.message === 'FORGE_USER_CONSENT_REQUIRED') console.error('Check the AgentProof panel consent and Jira access for this profile.')
  else console.error('Clean-site identity, inventory or APCLEAN read not verified.')
  process.exitCode = 1
}
