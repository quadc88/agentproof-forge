
// Appended to the baseline's test-only request and storage model in a temporary copy.
import type { WindowPins } from '../src/services/r1Window'
const { pins } = vi.hoisted(() => ({ pins: {} as WindowPins }))
vi.mock('../src/services/r1Pins', () => ({ windowPins: pins }))
const installationId = 'e4732a68-d90b-41c5-be1f-f3e1122fecfc'
const cloudId = '97a2e2bd-bab7-41bc-b194-9a856e948667'
let runtime: any, issue: string, label: string, created: string
beforeEach(async () => {
  const start = Date.now() - 10000
  Object.assign(pins, {
    P: { id:'99001', marker:'fresh-p', dispatch:'dispatch-p' },
    Q: { id:'99002', marker:'fresh-q', dispatch:'dispatch-q' },
    start, end:start + 2700000,
  })
  issue = pins.P.id
  label = pins.P.marker
  created = new Date(start + 1000).toISOString()
  runtime = {
    installationAri:{installationId}, installation:{ari:{installationId},contexts:[{cloudId}]},
    appAri:{appId:'61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'}, environmentType:'DEVELOPMENT',
  }
  for (const expectedVersion of [1,2])
    await configure({...config,expectedVersion,idempotencyKey:'v'+expectedVersion},A)
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) => {
    if (path.includes('fields=project,labels,created'))
      return { ok:true,json:async()=>({id:issue,key:'APTEST-999',fields:{
        project:{id:project},labels:[label],created,creator:A,issuetype:{id:'10002',subtask:false},
      }}) }
    return original(path,opts)
  })
})
test.each(['production','site','installation','app','missing','expired','too-long','marker','old','role','state','contract'])(
  'fails closed before commit for %s', async fault => {
    const {delivery} = await evidence()
    if(fault==='production') runtime.environmentType='PRODUCTION'
    if(fault==='site') runtime.installation.contexts.push({cloudId:'foreign'})
    if(fault==='installation') runtime.installationAri.installationId='other'
    if(fault==='app') runtime.appAri.appId='other'
    if(fault==='missing') delete runtime.installation
    if(fault==='expired') pins.end=Date.now()
    if(fault==='too-long') pins.end++
    if(fault==='marker') label='removed'
    if(fault==='old') created='2025-01-01T00:00:00Z'
    if(fault==='role') denied=['ADMINISTER_PROJECTS']
    if(fault==='state'||fault==='contract') {
      const before=(await store.state(issue))!
      const state=structuredClone(before)
      state.version++
      if(fault==='contract') state.contract.contractHash=delivery.contractHash='b'.repeat(64)
      await store.commit({before,state})
    }
    const snapshot=structuredClone(rows)
    await expect(call(4,{...delivery,exitCode:1,context:{accountId:'a'}})).rejects.toThrow('R1_WINDOW_CLOSED')
    expect(rows).toEqual(snapshot)
    expect(createCount).toBe(0)
  })
test('unbound issue follows normal create despite forged payload context',async()=>{
  issue='66412'
  runtime=undefined
  const {delivery}=await evidence()
  await call(4,{...delivery,exitCode:1,context:{issueId:pins.P.id,windowPins:pins}})
  expect(createCount).toBe(1)
})
test('P one durable lost send and interruption, no duplicate after timeout, move clears approval',async()=>{
  const {delivery,vote}=await evidence()
  const submit={...delivery,exitCode:1}
  const receipts=await Promise.all([call(4,submit),call(4,submit)])
  expect(receipts[0]).toEqual(receipts[1])
  const first=(await store.state(issue))!
  expect(first).toMatchObject({version:5,outbox:[{status:'UNKNOWN',dispatchId:pins.P.dispatch}]})
  const {activeLease}=await call(3,{action:'CLAIM',role:'builder',idempotencyKey:'second'})
  await call(4,{...delivery,leaseId:activeLease.leaseId,runId:'two',idempotencyKey:'fix'})
  denied=['CREATE_ISSUES','ADMINISTER_PROJECTS','EDIT_ISSUES','TRANSITION_ISSUES']
  const verifier=await claim('verifier',B)
  const params={...vote,runNumber:2,runId:'two',leaseId:verifier.activeLease.leaseId}
  const ack=await call(5,params,B)
  expect(await call(5,params,B)).toEqual(ack)
  const s=(await store.state(issue))!
  expect(s).toMatchObject({version:11,activeApproval:{verifierAccountId:'b'},
    sideEffectOutbox:[{status:'DISPATCHING',actorAccountId:'b'}]})
  expect(await call(1,{},B)).toMatchObject({gateStatus:'BLOCKED',trustLevel:'E2'})
  expect((await validate({issue:{id:issue},modifiedFields:{}})).result).toBe(false)
  await expect(call(7,{},B)).rejects.toThrow('RECORD_UNAVAILABLE')
  const baseRequest=request.getMockImplementation()!
  request.mockImplementation(async (path,opts)=>{
    if(path.includes('/search/jql')) return {ok:true,json:async()=>({issues:[{id:'99999',key:'APTEST-1000'}]})}
    if(path.includes('/issue/99999?')) return {ok:true,json:async()=>({
      id:'99999',key:'APTEST-1000',fields:{
        project:{id:project},parent:{id:pins.Q.id},issuetype:{subtask:true},creator:A,
        summary:first.outbox[0].title,labels:['ap-rem-'+first.outbox[0].remediationId,'ap-dispatch-'+pins.P.dispatch],
      },
    })}
    return baseRequest(path,opts)
  })
  const clock=vi.spyOn(Date,'now').mockReturnValue(s.sideEffectOutbox[0].reservedAt!+121000)
  try {
    denied=[]
    await call(6,{idempotencyKey:'expire'})
    expect((await store.state(issue))!.outbox[0].lastError).toBe('UNVERIFIED_CANDIDATE')
    expect((await store.state(issue))!.sideEffectOutbox[0]).toMatchObject({
      lastError:'UNKNOWN_AFTER_INTERRUPTION',status:'FAILED_NONBLOCKING',actorAccountId:'b',
    })
    expect(await call(5,params,B)).toEqual(ack)
    project='10203'
    expect(await call(1)).toMatchObject({trustLevel:'NONE',outbox:[],contractDrift:true})
    expect((await store.state(issue))!.activeApproval).toBeNull()
    expect(createCount).toBe(0)
    expect(request.mock.calls.some(([path])=>path.endsWith('/comment'))).toBe(false)
  } finally {clock.mockRestore()}
})
test('Q exact collision is atomic, archive digest matches after recovery',async()=>{
  issue=pins.Q.id
  label=pins.Q.marker
  const {delivery}=await evidence()
  await call(4,{...delivery,exitCode:1})
  const key='retire-cycle#'+issue+'#a#5'
  const marker=await store.cache(key)
  expect(marker).toMatchObject({operation:'r1-collision-only',statusCode:409})
  const before=structuredClone(rows)
  const log=vi.spyOn(console,'info').mockImplementation(()=>{})
  try {
    await expect(call(0,{expectedVersion:5,idempotencyKey:'collision'})).rejects.toThrow('CONCURRENT_STATE_CONFLICT')
    expect(rows).toEqual(before)
    await call(6,{idempotencyKey:'advance'})
    await call(0,{expectedVersion:7,idempotencyKey:'archive'})
    expect(await store.cache(key)).toEqual(marker)
    const checks=log.mock.calls.filter(([name])=>name==='R1_ARCHIVE').map(([,value])=>JSON.parse(value))
    expect(checks).toMatchObject([{marker:true,unchanged:true,committed:false,receiptPresent:false},{linked:true,committed:true,receiptPresent:true}])
    expect(checks[1].stored).toBe(checks[1].expected)
    expect(createCount).toBe(0)
  } finally {log.mockRestore()}
})

test('Q occupied marker cannot be overwritten even on simultaneous state write',async()=>{
  issue=pins.Q.id
  label=pins.Q.marker
  const {delivery}=await evidence()
  const key='ap-idempotencyretire-cycle#'+issue+'#a#5'
  const occupied={requestHash:'preexisting'}
  rows.set(key,occupied)
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{})
  try {
    const params={...delivery,exitCode:1}
    const receipt=await call(4,params)
    expect(await call(4,params)).toEqual(receipt)
    expect(rows.get(key)).toEqual(occupied)
    expect(await store.state(issue)).toMatchObject({version:4,outbox:[{status:'DISPATCHING'}]})
    expect(createCount).toBe(0)
  } finally {warn.mockRestore()}
})
