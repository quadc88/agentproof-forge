import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scope, sessionTokens, verifyScope} from './policy.mjs'
test('require all base scopes and only read access to Jira', () => {
  verifyScope('read:jira-work read:account offline_access read:me')
  for (const bad of ['read:jira-work',scope+' email',scope+' write:jira-work',scope+' read:me',scope.replaceAll(' ',','),scope.replace('offline_access ','')])
    assert.throws(()=>verifyScope(bad))
})
test('drop refresh, ID tokens and unrelated response fields before storage', () => {
  const value = {access_token:'local-test',issuer:'local',scope,refresh_token:'discard',id_token:'discard',extra:'discard'}
  const kept = JSON.parse(JSON.stringify(sessionTokens(value,'local')))
  assert.deepEqual(kept,{access_token:'local-test',issuer:'local',scope})
  assert.throws(()=>sessionTokens(value,'different'))
  assert.throws(()=>sessionTokens({...value,scope:scope+' email'},'local'))
})

import {callbackCode,hiddenCallback} from './callback.mjs'
import {createHash} from 'node:crypto'
import {PassThrough} from 'node:stream'
const ctx={callback:'http://127.0.0.1:48831/callback',state:'localOnly',verifier:'a'.repeat(64),issuer:'https://issuer.example'}
ctx.challenge=createHash('sha256').update(ctx.verifier).digest('base64url')
const ok=ctx.callback+'?state=localOnly&code=test'
test('callback checks exact URI, state, duplicates, issuer, PKCE and denial',()=>{
 assert.equal(callbackCode(ok,ctx),'test')
 for(const input of [ok+'#fragment',ok+'&code=other',ok+'&iss=https://example.org',ok+'&state=localOnly',ok.replace('localOnly','wrong'),ok.replace('48831','8888'),ok.replace('127.0.0.1','localhost'),ok.replace('/callback','/a/../callback')])assert.equal(callbackCode(input,ctx),undefined)
 assert.equal(callbackCode(ok,{...ctx,verifier:'b'.repeat(64)}),undefined)
 assert.equal(callbackCode(ctx.callback+'?state=localOnly&error=access_denied',ctx),null)
})
test('hidden reader restores TTY, handles fragmented paste and accepts once',()=>{
 const tty=new PassThrough();tty.isTTY=true;tty.setRawMode=mode=>{tty.isRaw=mode}
 const results=[]
 hiddenCallback(tty,x=>callbackCode(x,ctx),x=>results.push(x))
 assert.equal(tty.isRaw,true)
 tty.write(ok.slice(0,15));tty.write(ok.slice(15)+'\r'+ok+'\n')
 assert.deepEqual(results,['test']);assert.equal(tty.isRaw,false)
})
