// Local transport regression only. No Atlassian requests or real session files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

const login = fileURLToPath(new URL('./login.mjs', import.meta.url))
for (const [mode, status, body] of [
  ['success', 200, 'Token exchange successful. Session saved. Permissions pending.'],
  ['persistent', 502, 'Token exchange failed. No validated session.'],
  ['failure', 502, 'Token exchange failed. No validated session.'],
  ['deny', 403, 'Authorization declined.'],
  ['storage', 500, 'Session storage failed.'],
]) test('loopback HTTP ' + mode, {timeout: 10000}, async () => {
  const home = await mkdtemp(join(tmpdir(), 'ap-http-'))
  let child
  try {
    if (mode === 'storage') await writeFile(join(home,'.agentproof-probe'),'')
    const fixture = join(home, 'fixture.mjs')
    const source = (await import('node:fs')).readFileSync(login,'utf8')
    const issuer = source.match(/const issuer = '([^']+)'/)[1]
    await writeFile(fixture, `
      import {registerHooks} from 'node:module'
      import {createHash} from 'node:crypto'
      const issuer = ${JSON.stringify(issuer)}
      const realFetch = globalThis.fetch
      globalThis.fetch = (u,...args) => {
        if (new URL(u).hostname !== '127.0.0.1') throw Error('offline only')
        return realFetch(u,...args)
      }
      globalThis.fixtureAuth = async (p,o) => {
        if (o.authorizationCode) {
          await new Promise(r=>setTimeout(r,40))
          if(['persistent','failure'].includes(process.env.MODE))throw Error('synthetic failure')
          p.saveTokens({issuer,access_token:'fixture',scope:o.scope,expires_in:3600,token_type:'Bearer'})
          return 'AUTHORIZED'
        }
        const verifier='x'.repeat(48)
        p.saveCodeVerifier(verifier)
        p.saveClientInformation({issuer,client_id:'fixture'})
        const url=new URL('https://auth.atlassian.com/authorize')
        url.search=new URLSearchParams({resource:o.serverUrl,scope:o.scope,state:p.state(),
          redirect_uri:p.redirectUrl,client_id:'fixture',code_challenge_method:'S256',
          code_challenge:createHash('sha256').update(verifier).digest('base64url'),
          response_type:'code',prompt:'consent'})
        p.redirectToAuthorization(url)
        return 'REDIRECT'
      }
      registerHooks({resolve(s,c,next){
        if(s==='@modelcontextprotocol/sdk/client/auth.js')return {
          shortCircuit:true,url:'data:text/javascript,export const auth=globalThis.fixtureAuth,fetchToken=null'}
        return next(s,c)
      }})
    `)
    child = spawn(process.execPath,['--import',fixture,login,'a',mode==='persistent'?'--serve-production':'--production'],
      {env:{HOME:home,MODE:mode},stdio:['ignore','pipe','ignore'],timeout:8000})
    const exit = once(child,'exit')
    let output=''
    for await (const chunk of child.stdout.iterator({destroyOnReturn:false})) {
      output+=chunk
      if(output.includes('/start-a')) break
    }
    assert.ok(output.includes('/start-a'))
    const origin='http://127.0.0.1:48831'
    const start=await fetch(origin+'/start-a',{redirect:'manual'})
    assert.equal(start.status,302)
    const params=new URL(start.headers.get('location')).searchParams
    const query=new URLSearchParams({state:params.get('state')})
    query.set(mode==='deny'?'error':'code','fixture')
    const res=await fetch(origin+'/callback?'+query)
    assert.equal(res.status,status)
    assert.equal(res.headers.get('cache-control'),'no-store')
    assert.equal(await res.text(),body)
    if (mode==='persistent') {
      await new Promise(resolve=>setTimeout(resolve,1500))
      const next=await fetch(origin+'/start-a',{redirect:'manual'})
      assert.equal(next.status,302)
      assert.notEqual(new URL(next.headers.get('location')).searchParams.get('state'),params.get('state'))
      assert.equal((await fetch(origin+'/callback?'+query)).status,400)
      assert.equal((await fetch(origin+'/ready')).status,200)
      child.kill()
      await exit
      return
    }
    assert.equal((await exit)[0],mode==='success'?0:1)
    const saved=access(join(home,'.agentproof-probe/production-sdk-a/session.json'))
    if(mode==='success') await saved
    else await assert.rejects(saved)
  } finally {
    child?.kill()
    await rm(home,{recursive:true,force:true})
  }
})
