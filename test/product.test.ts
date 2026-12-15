import { beforeEach, expect, test, vi } from 'vitest'
import { parse } from 'yaml'
import { readFileSync } from 'node:fs'
import { operations, operate, configure } from '../src/mcpActions'
import { validate } from '../src/workflowValidator'
import { ProtocolError } from '../src/core/guards'
import { store } from '../src/services/entityStore'
const { request, rows } = vi.hoisted(() => ({
  request: vi.fn(),
  rows: new Map<string, any>(),
}))
vi.mock('@forge/api', () => ({
  default: {
    asUser: () => ({ requestJira: request }),
    asApp: () => ({ requestJira: request }),
  },
  route: (s: any, ...args: string[]) => String.raw(s, ...args),
}))
// Local model of only the predicates used by the adapter. Use the SDK's real filter builders.
vi.mock('@forge/kvs', async (original) => ({
  ...(await original<typeof import('@forge/kvs')>()),
  kvs: {
    entity: (name: string) => ({
      get: async (key: string) => rows.get(name + key),
      query: () => ({
        index: () => ({
          limit: () => ({
            getMany: async () => ({ results: [{ key: '10' }] }),
          }),
        }),
      }),
    }),
    transact() {
      const batch: any[] = []
      return {
        set: (k: string, v: any, o: any) => batch.push([k, v, o]),
        check: (k: string, o: any) => batch.push([k, null, o]),
        execute: async () => {
          for (const [k, , o] of batch)
            for (const { property, condition, values } of o.conditions.items) {
              const value = rows.get(o.entityName + k)?.[property]
              if (
                !(condition === 'NOT_EXISTS'
                  ? value === undefined
                  : condition === 'EQUAL_TO' && value === values[0])
              )
                throw new ProtocolError(409, 'CONCURRENT_STATE_CONFLICT')
            }
          for (const [k, v, o] of batch)
            if (v) rows.set(o.entityName + k, structuredClone(v))
        },
      }
    },
  },
}))
let denied: string[], description: string, project: string, createCount: number
const A = { accountId: 'a' },
  B = { accountId: 'b' }
const event = { issue: { id: 10 }, modifiedFields: {} }
const call = (n: number, p: any = {}, user = A, panel = false): Promise<any> =>
  operate(operations[n], { issueKeyOrId: '10', ...p }, user, store, panel)
const claim = (role = 'builder', user = A) =>
  call(3, { action: 'CLAIM', role, idempotencyKey: 'claim-' + role }, user)
const config = {
  projectKeyOrId: 'AP',
  builderAccountIds: ['a', 'b'],
  verifierAccountIds: ['a', 'b'],
  contractAdminAccountIds: [],
  demoModeEnabled: true,
  maxRemediationAttempts: 5,
  idempotencyKey: 'setup',
  expectedVersion: 0,
}
const proof = {
  reqId: 'REQ-1',
  note: 'Reproduced successful rejection of a negative price.',
}
beforeEach(async () => {
  rows.clear()
  request.mockReset()
  denied = []
  description = 'REQ-1: Reject negative prices'
  project = '20'
  createCount = 0
  request.mockImplementation(async (path: string, opt: any = {}) => {
    let data: any = {},
      status = 200
    if (path.includes('/mypermissions'))
      data = {
        permissions: Object.fromEntries(
          path
            .split('permissions=')[1]
            .split(',')
            .map((k) => [k, { havePermission: !denied.includes(k) }]),
        ),
      }
    else if (path.includes('/project/')) data = { id: project, key: 'AP' }
    else if (path.includes('/createmeta/'))
      data = { issueTypes: [{ id: '1', subtask: true }] }
    else if (path.endsWith('/issue')) {
      createCount++
      status = 500
    } else if (path.endsWith('/comment')) status = 403
    else if (path.includes('/search/jql')) data = { issues: [] }
    else if (!opt.method)
      data = {
        id: '10',
        key: 'AP-1',
        fields: { project: { id: project, key: 'AP' }, description },
        properties: { agentproof_projection: { readyForDone: true } },
      }
    return { ok: status === 200, status, json: async () => data }
  })
  await configure(config, A)
})
const lock = () => call(0, { idempotencyKey: 'lock' })
async function evidence() {
  const { contractVersion, contractHash } = await lock()
  const { activeLease } = await claim()
  const binding = {
    gitCommitSha: 'a'.repeat(40),
    contractVersion,
    contractHash,
    runId: 'run',
  }
  const delivery = {
    ...binding,
    idempotencyKey: 'submit',
    leaseId: activeLease.leaseId,
    repoId: 'local',
    changedFilesJson: '["src.ts"]',
    testCommand: 'npm test',
    exitCode: 0,
    testsPassed: 1,
    testsFailed: 0,
    testsSkipped: 0,
    logSha256: '0'.repeat(64),
    testOutputExcerpt: '1 passed',
    requirementProofsJson: JSON.stringify([proof]),
  }
  const vote = {
    ...binding,
    idempotencyKey: 'review',
    runNumber: 1,
    reproductionCommand: 'npm test',
    reproductionExitCode: 0,
    reproductionSummary: proof.note,
    verdictsJson: JSON.stringify([{ ...proof, status: 'PASS' }]),
  }
  return { delivery, vote }
}
test('T-01/02/06/09/11/12/15 authenticated flow, property ignored, gate fail closed', async () => {
  expect(await validate(event)).toEqual({ result: true })
  const { delivery, vote } = await evidence()
  expect((await validate(event)).result).toBe(false)
  const result = await call(4, delivery)
  expect(await call(4, delivery)).toEqual(result)
  await expect(call(4, { ...delivery, exitCode: 1 })).rejects.toThrow(
    'IDEMPOTENCY_KEY_CONFLICT',
  )
  await expect(call(4, delivery, B)).rejects.toThrow('LEASE_MISMATCH')
  await expect(call(5, vote, A, true)).rejects.toThrow(
    'SELF_CERTIFICATION_FORBIDDEN',
  )
  await expect(call(5, vote, { accountId: 'c' }, true)).rejects.toThrow(
    'UNAUTHORIZED_AGENTPROOF_ROLE',
  )
  expect(
    (await call(2, { projectKeyOrId: 'AP', role: 'verifier' }, B)).items,
  ).toHaveLength(1)
  const { activeLease } = await claim('verifier', B)
  await call(5, { ...vote, leaseId: activeLease.leaseId }, B)
  expect((await call(1)).sideEffectOutbox[0].status).toBe('FAILED_NONBLOCKING')
  expect((await call(7)).markdown).toContain('E2')
  expect((await validate(event)).result).toBe(true)
  expect((await validate({ issue: event.issue })).result).toBe(false)
  expect(
    (await validate({ ...event, modifiedFields: { description: 'changed' } }))
      .result,
  ).toBe(false)
  description += ' changed'
  expect((await validate(event)).result).toBe(false)
  project = '21'
  expect((await validate(event)).result).toBe(false)
  expect((await call(1)).lifecycleState).toBe('CONTRACT_LOCKED')
  expect((await store.state('10'))?.activeApproval).toBeNull()
})
test('T-03/16 permission revocation before cache or state read', async () => {
  await lock()
  denied = ['EDIT_ISSUES', 'ADMINISTER_PROJECTS', 'CREATE_ISSUES']
  await expect(lock()).rejects.toThrow('EDIT_ISSUES')
  await expect(configure(config, A)).rejects.toThrow('ADMINISTER_PROJECTS')
  await expect(call(6, { idempotencyKey: 'r' })).rejects.toThrow(
    'CREATE_ISSUES',
  )
  denied = ['BROWSE_PROJECTS']
  const read = vi.spyOn(store, 'state')
  await expect(call(1)).rejects.toThrow('BROWSE_PROJECTS')
  expect(read).not.toHaveBeenCalled()
  read.mockRestore()
})
test('T-07 local competing conditional writes', async () => {
  await lock()
  const results = await Promise.allSettled([claim(), claim('builder', B)])
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find((r) => r.status === 'rejected')?.reason.message).toBe(
    'LEASE_CONFLICT',
  )
})
test('T-14/15 ambiguous dispatch, bounded polls, no repeat create', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  expect((await call(1)).outbox[0].status).toBe('UNKNOWN')
  for (let n = 0; n < 3; n++) await call(6, { idempotencyKey: 'poll' + n })
  expect((await call(1)).outbox[0].status).toBe('MANUAL_RECOVERY_REQUIRED')
  expect(createCount).toBe(1)
})
test('T-19 product manifest is Jira only with eight concise actions', () => {
  const m = parse(readFileSync('manifest.yml', 'utf8'))
  expect(m.permissions).toEqual({
    scopes: ['read:jira-work', 'storage:app', 'write:jira-work'],
  })
  expect(m.remotes ?? m.providers ?? m.app.licensing).toBeUndefined()
  expect(m.app.rovo.tag).toBe('apforge')
  expect(m.modules['rovo:mcp'][0].tools).toEqual(operations)
  expect(m.modules.action.map((a: any) => a.key)).toEqual(operations)
  expect(m.modules.action.map((a: any) => a.actionVerb)).toEqual([
    'CREATE',
    'GET',
    'GET',
    'UPDATE',
    'CREATE',
    'UPDATE',
    'UPDATE',
    'GET',
  ])
  for (const a of m.modules.action) {
    expect(a.description.trim().split(/\s+/).length).toBeGreaterThanOrEqual(40)
    expect(a.description.trim().split(/\s+/).length).toBeLessThanOrEqual(85)
    expect(!!a.inputs.idempotencyKey?.required).toBe(a.actionVerb !== 'GET')
  }
})

test('transport preserves frozen report fields and rejects identity or lease overrides', async () => {
  const { unpack } = await import('../src/mcpActions')
  const { delivery, vote } = await evidence()
  for (const [op, input, keys] of [
    [
      operations[4],
      delivery,
      'changedFilesJson testCommand exitCode testsPassed testsFailed testsSkipped logSha256 testOutputExcerpt requirementProofsJson',
    ],
    [
      operations[5],
      vote,
      'reproductionCommand reproductionExitCode reproductionSummary verdictsJson',
    ],
  ] as const) {
    const report = Object.fromEntries(
      Object.entries(input).filter(([k]) => keys.split(' ').includes(k)),
    )
    const explicit = Object.fromEntries(
      Object.entries(input).filter(([k]) => !Object.hasOwn(report, k)),
    )
    expect(
      unpack(op, { ...explicit, reportJson: JSON.stringify(report) }),
    ).toEqual(input)
    for (const extra of ['accountId', 'leaseId', 'contractHash', 'context'])
      expect(() =>
        unpack(op, {
          ...explicit,
          reportJson: JSON.stringify({ ...report, [extra]: 'fake' }),
        }),
      ).toThrow('INVALID_INPUT')
  }
})

test('identical concurrent requests receive one lease receipt', async () => {
  await lock()
  const [one, two] = await Promise.all([claim(), claim()])
  expect(one).toEqual(two)
  expect((await store.state('10'))?.version).toBe(2)
})
test('T-15 fallback link fails separately from confirmed creation', async () => {
  const { delivery } = await evidence()
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) => {
    if (path.includes('createmeta'))
      return {
        ok: true,
        json: async () => ({
          issueTypes: [{ id: '2', name: 'Task', subtask: false }],
        }),
      }
    if (path.endsWith('/issue'))
      return { ok: true, json: async () => ({ key: 'AP-2' }) }
    if (path.endsWith('/issueLink')) return { ok: false }
    return original(path, opts)
  })
  await call(4, { ...delivery, testsFailed: 1 })
  const s = await call(1)
  expect(s.outbox[0].status).toBe('CREATED')
  expect(s.sideEffectOutbox[0]).toMatchObject({
    kind: 'RELATES',
    status: 'FAILED_NONBLOCKING',
  })
})
