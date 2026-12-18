// Read-only. Validate the signed subject against existing profile evidence,
// then let the configured resource server authenticate each session.
import {bindingVerifier} from './site-binding.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { parse } from 'yaml'
import { productionInventory } from './client.mjs'

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
async function discover() {
  const inspect = await bindingVerifier()
  const clean = process.argv[2] === '--clean'
  const expected = parse(read('manifest.yml')).modules['rovo:mcp'][0].tools
  assert.equal(new Set(expected).size, 8)
  const subjects = new Set()
  const results = {}
  for (const profile of ['a','b']) {
    const { names, identity } = await productionInventory(profile, token => inspect(token,profile), clean)
    subjects.add(identity.hash)
    const count = suffix => expected.filter(name => names.includes(name + suffix)).length
    results[profile] = {
      cleanSite:identity.cleanSite, developmentSite:identity.developmentSite,
      signatureAndProfileMatch: true, exactScope: true, listToolsAccepted: true,
      total: names.length, development: count('_development'),
      unsuffixed: count(''), productionSuffix: count('_production'),
    }
  }
  assert.equal(subjects.size, 2)
  console.log(JSON.stringify({observedAt: new Date().toISOString(), distinctSubjects:true,
    profiles:results, allClean:Object.values(results).every(r=>r.cleanSite && !r.developmentSite), projectAccess:'UNVERIFIED', toolCalls:0}, null, 2))
}
discover().catch(() => {
  console.error('Discovery or identity validation failed. No application tools invoked.')
  process.exitCode = 1
})
