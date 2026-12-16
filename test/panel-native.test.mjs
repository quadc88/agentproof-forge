import { test, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

// Real installed reconciler and bridge client. Only the host and resolver reply are simulated.
test('native panel serializes an approved record with open Jira children', async () => {
  const { json } = JSON.parse(readFileSync('evidence/live-tests/development/strict-export.json'))
  const verdicts = json.history.at(-1).verdicts
  const version = json.proof.contractVersion
  const status = {
    contract: { version, requirements: verdicts.map(({reqId}) => ({reqId, description:reqId})) },
    latestRun: {contractVersion:version, requirementProofs:[], verdict:{verdicts}},
    trustLevel:'E2', lifecycleState:'VERIFIED_READY_FOR_DONE', gateStatus:'CLEAR',
    outbox:json.trace, sideEffectOutbox:[],
    jira:Object.fromEntries(json.trace.map(o=>[o.subTaskKey,{name:'Backlog',done:false}])),
  }
  const frames = []
  const errors = []
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('__bridge', {callBridge:async (command, data) => {
    if(command==='invoke' && data.functionKey==='status') return status
    if(command==='reconcile') frames.push(JSON.stringify(data.forgeDoc))
    if(command==='onError') errors.push(data)
  }})
  try {
    await import('../src/issuePanel')
    await vi.waitFor(()=>expect(frames.at(-1)).toContain('Requirement coverage'))
    expect(frames.at(-1)).toContain('Still open')
    expect(frames.at(-1)).toContain('Acceptance record')
    expect(errors).toEqual([])
  } finally {
    vi.unstubAllGlobals()
  }
})
