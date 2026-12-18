// From repository root: node -r ./scripts/offline.cjs evidence/production-release/local-check.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const manifest = require('yaml').parse(fs.readFileSync('manifest.yml','utf8'))
assert.deepEqual(Object.keys(manifest.app.compatibility), ['jira'])
assert(manifest.app.rovo.tag && !manifest.app.licensing && !manifest.permissions.external && !manifest.remotes && !manifest.providers)
for (const r of manifest.resources) assert(fs.existsSync(r.path))
for (const f of manifest.modules.function) {
  const [file, name] = f.handler.split('.')
  assert(new RegExp('export (?:async )?(?:function|const) '+name+'\\b').test(fs.readFileSync('src/'+file+'.ts','utf8')))
}
console.log('Manifest boundaries, handler names and resources OK')
const code = require('esbuild').buildSync({
  stdin:{contents:"export {gateAllows} from './src/core/recordBuilder'; export {role} from './src/services/authzService'",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'cjs'
}).outputFiles[0].text
const mod = {exports:{}}
new Function('module','require',code)(mod, require)
const {gateAllows,role} = mod.exports
const issue = {issueId:'1',projectId:'2'}
const contract = {version:1,contractHash:'a'.repeat(64),derivedFromDescription:false}
const approval = {projectId:'2',trustLevel:'E2',runNumber:1,contractVersion:1,contractHash:contract.contractHash,runId:'r',repoId:'repo',gitCommitSha:'b'.repeat(40),builderAccountId:'builder',verifierAccountId:'reviewer'}
const state = {...issue,contract,activeApproval:approval,latestRunNumber:1,protectionMode:'STRICT_AUTHENTICATED',lifecycleState:'VERIFIED_READY_FOR_DONE',outbox:[]}
assert.equal(gateAllows(undefined,issue),true)
assert.equal(gateAllows(state,issue),true)
for(const change of [{requiresRelock:true},{protectionMode:'DEMO_SANDBOX'},{activeApproval:undefined},{activeApproval:{...approval,trustLevel:'E1'}},{outbox:[{status:'UNKNOWN'}]},{activeApproval:{...approval,verifierAccountId:'builder'}}])
  assert.equal(gateAllows({...state,...change},issue),false)
const access = {now:1,actor:{...issue,accountId:'reviewer',permissions:{BROWSE_PROJECTS:true}},config:{projectId:'2',verifierAccountIds:['reviewer']}}
role(state,access,'verifier','builder')
assert.throws(()=>role(state,access,'verifier','reviewer'),/SELF_CERTIFICATION_FORBIDDEN/)
console.log('10 synthetic local gate and role assertions OK. No Jira or Forge calls.')
