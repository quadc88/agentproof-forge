import { fixtureControls } from './r1-controls'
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
    if (path.includes('/issue/AP-2?'))
      return {
        ok: true,
        json: async () => ({
          key: 'AP-2',
          fields: { project: { id: '20' }, issuetype: { subtask: false } },
        }),
      }
    if (path.endsWith('/issueLink')) return { ok: false }
    return original(path, opts)
  })
  await call(4, { ...delivery, testsFailed: 1 })
  const s = await call(1)
  expect(s.outbox[0].status).toBe('CREATED')
  expect(
    request.mock.calls.filter(([path]) => path.endsWith('/issueLink')),
  ).toHaveLength(1)
  expect(s.sideEffectOutbox[0]).toMatchObject({
    kind: 'RELATES',
    status: 'FAILED_NONBLOCKING',
  })
})

test('T-19 every declared action maps to a product handler', async () => {
  const handlers = await import('../src/mcpActions')
  const { app, modules } = parse(readFileSync('manifest.yml', 'utf8'))
  expect(app.rovo.keywords.join('').length).toBeLessThanOrEqual(50)
  expect(app.compatibility).toEqual({ jira: { required: true } })
  for (const item of modules.action) {
    const target = modules.function.find(
      (f: any) => f.key === item.function,
    ).handler
    expect(target.startsWith('mcpActions.')).toBe(true)
    expect(handlers).toHaveProperty(target.slice(11), expect.any(Function))
    expect(Object.keys(item.inputs).length).toBeLessThanOrEqual(10)
  }
})
test('local protocol loop runs Git, failing test, fix, independent checkout and eight handlers', async () => {
  const { loop } = await import('../reference-runner/run.mjs')
  const handlers = await import('../src/mcpActions')
  const ordered = [
    handlers.register,
    handlers.statusAction,
    handlers.discover,
    handlers.claim,
    handlers.deliver,
    handlers.review,
    handlers.recover,
    handlers.exportRecord,
  ]
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) => {
    if (path.endsWith('/issue'))
      return {
        ok: true,
        json: async () => ({ key: 'AP-' + (++createCount + 1) }),
      }
    return original(path, opts)
  })
  const snapshots = JSON.parse(
    readFileSync(
      'evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json',
      'utf8',
    ),
  ).profiles
  const used = new Set<string>()
  const actions = parse(readFileSync('manifest.yml', 'utf8')).modules.action
  const result = await loop(
    'AP-1',
    [A, B].map((ctx) => ({
      async call(name: string, p: Record<string, unknown>) {
        // Replay only the five measured grants. All services in this test remain simulated.
        denied = Object.entries(snapshots[ctx === A ? 0 : 1].flags)
          .filter(([, granted]) => !granted)
          .map(([key]) => key)
        used.add(name)
        const index = operations.findIndex((op) => op === name)
        const schema = actions[index].inputs
        for (const key of Object.keys(p)) expect(schema).toHaveProperty(key)
        for (const key of Object.keys(schema))
          if (schema[key].required) expect(p).toHaveProperty(key)
        if (index === 5)
          expect(
            await handlers.review({ ...p, gitCommitSha: 'e'.repeat(40) }, ctx),
          ).toMatchObject({ error: 'STALE_RUN_VERDICT' })
        return ordered[index](p, ctx)
      },
    })),
  )
  expect(used.size).toBe(8)
  expect(createCount).toBe(3)
  const jobs = (await store.state('10'))!.sideEffectOutbox
  expect(jobs.filter((j) => j.kind === 'CLOSE_SUBTASK')).toHaveLength(3)
  expect(jobs.every((j) => j.status === 'FAILED_NONBLOCKING')).toBe(true)
  expect(
    request.mock.calls.some(([path]) => path.endsWith('/transitions')),
  ).toBe(false)
  expect(result?.json.trust).toContain('E2')
  expect((await validate(event)).result).toBe(true)
}, 30000)
test('T-05 demo UI never clears gate', async () => {
  await configure(
    {
      ...config,
      idempotencyKey: 'demo',
      expectedVersion: 1,
      demoModeEnabled: true,
    },
    A,
  )
  await call(0, { requestedMode: 'DEMO_SANDBOX', idempotencyKey: 'demo-lock' })
  const { delivery, vote } = await evidence()
  await call(4, delivery)
  await call(5, vote, A, true)
  expect((await call(7)).markdown).toContain('NON-AUTHORITATIVE')
  expect((await validate(event)).result).toBe(false)
})
test('T-04/08/13 deny missing lease, invalid reproduction and downgrade', async () => {
  const { delivery, vote } = await evidence()
  await expect(
    call(0, { requestedMode: 'DEMO_SANDBOX', idempotencyKey: 'downgrade' }),
  ).rejects.toThrow('DEMO_DOWNGRADE_FORBIDDEN')
  const { leaseId, ...partial } = delivery
  await expect(call(4, partial)).rejects.toThrow('LEASE_MISMATCH')
  await call(4, delivery)
  expect((await call(1)).trustLevel).toBe('E1')
  for (const override of [{ reproductionExitCode: 1 }, { verdictsJson: '[]' }])
    await expect(call(5, { ...vote, ...override }, B, true)).rejects.toThrow(
      'INCOMPLETE_E2_VERDICT',
    )
  expect((await validate(event)).result).toBe(false)
})
test('T-17 fifth failed submission closes the lease and blocks discovery', async () => {
  const { delivery } = await evidence()
  for (let i = 1; i <= 5; i++) {
    const leaseId =
      i === 1
        ? delivery.leaseId
        : (
            await call(3, {
              idempotencyKey: 'l' + i,
              role: 'builder',
              action: 'CLAIM',
            })
          ).activeLease.leaseId
    await call(4, {
      ...delivery,
      idempotencyKey: 'f' + i,
      runId: 'f' + i,
      leaseId,
      testsFailed: 1,
    })
  }
  expect(await call(1)).toMatchObject({
    lifecycleState: 'ESCALATED',
    activeLease: null,
    remediationAttempts: 5,
  })
  await expect(
    call(3, { idempotencyKey: 'last', role: 'builder', action: 'CLAIM' }),
  ).rejects.toThrow('RETRY_LIMIT_ESCALATED')
  expect(
    (await call(2, { projectKeyOrId: 'AP', role: 'builder' })).items,
  ).toEqual([])
})
test('missing or corrupt storage metadata cannot authorize a protected issue', async () => {
  await lock()
  rows.set('ap-issue-state10', { data: 'null' })
  expect((await validate(event)).result).toBe(false)
  rows.set('ap-issue-state10', null)
  expect((await validate(event)).result).toBe(false)
})
test('UI resolver ignores payload principal and target, rejects self and respects another verifier lease', async () => {
  const { handler } = await import('../src/ui')
  const { delivery, vote } = await evidence()
  await call(4, delivery)
  const invoke = (accountId: string, functionKey: string, payload: object) =>
    handler(
      {
        call: { functionKey, payload },
        context: {
          accountId: 'forged',
          extension: { issue: { id: '10' }, project: { id: '20' } },
        } as any,
      },
      { principal: { accountId } },
    )
  expect(
    await invoke('a', 'review', {
      ...vote,
      accountId: 'b',
      context: B,
      issueKeyOrId: '999',
    }),
  ).toMatchObject({ error: 'SELF_CERTIFICATION_FORBIDDEN' })
  expect(await invoke('b', 'status', { issueKeyOrId: '999' })).toMatchObject({
    issueId: '10',
    canReview: true,
  })
  await configure(
    {
      ...config,
      idempotencyKey: 'c',
      expectedVersion: 1,
      verifierAccountIds: ['b', 'c'],
    },
    A,
  )
  await claim('verifier', B)
  expect(await invoke('c', 'review', vote)).toMatchObject({
    error: 'LEASE_CONFLICT',
  })
  expect(await invoke('b', 'review', vote)).toMatchObject({
    lifecycleState: 'VERIFIED_READY_FOR_DONE',
  })
  expect((await call(1)).activeLease).toBeNull()
  denied = ['ADMINISTER_PROJECTS']
  expect(await invoke('b', 'config', config)).toMatchObject({ statusCode: 403 })
})
test('T-14 duplicate JQL matches stop reconciliation and never retry creation', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, testsFailed: 1 })
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) =>
    path.includes('/search/jql')
      ? {
          ok: true,
          json: async () => ({ issues: [{ key: 'AP-2' }, { key: 'AP-3' }] }),
        }
      : original(path, opts),
  )
  await call(6, { idempotencyKey: 'poll' })
  await expect(call(6, { idempotencyKey: 'another' })).rejects.toThrow(
    'OUTBOX_RECONCILIATION_ANOMALY',
  )
  expect(createCount).toBe(1)
})
test('T-03/15 missing creation permission is recoverable and never calls Jira create', async () => {
  const { delivery } = await evidence()
  denied = ['CREATE_ISSUES']
  await call(4, { ...delivery, testsFailed: 1 })
  expect((await call(1)).outbox[0].status).toBe('FAILED_RECOVERABLE')
  expect(createCount).toBe(0)
})

test('UI requires a trusted runtime principal and a registered method', async () => {
  const { handler } = await import('../src/ui')
  const request = {
    call: { functionKey: 'status' },
    context: { accountId: 'forged' } as any,
  }
  expect(await handler(request)).toMatchObject({ statusCode: 403 })
  request.call.functionKey = 'constructor'
  expect(await handler(request, { principal: A })).toMatchObject({
    statusCode: 400,
  })
})
test('Forge entry points cannot bundle local runners, OAuth or host process and filesystem APIs', async () => {
  const { build } = await import('esbuild')
  const { modules, resources } = parse(readFileSync('manifest.yml', 'utf8'))
  const entries = [
    ...new Set<string>(
      modules.function.map(
        (f: any) => 'src/' + f.handler.split('.')[0] + '.ts',
      ),
    ),
    ...resources
      .map((r: any) => r.path)
      .filter((p: string) => p.startsWith('src/')),
    'src/copy.ts',
  ]
  const graph = await build({
    entryPoints: entries,
    bundle: true,
    packages: 'external',
    platform: 'node',
    metafile: true,
    write: false,
    outdir: 'dist/check',
  })
  for (const [file, info] of Object.entries(graph.metafile.inputs)) {
    expect(file.startsWith('src/')).toBe(true)
    for (const dep of info.imports)
      if (dep.external)
        expect(dep.path).toMatch(
          /^(node:crypto|@forge\/(api|kvs|bridge|react|resolver)|react(\/jsx-runtime)?)$/,
        )
  }
})

test('existing installation keeps its gate and all entity fields, never a fixture approval', async () => {
  const probe = parse(readFileSync('probe/manifest.yml', 'utf8'))
  const product = parse(readFileSync('manifest.yml', 'utf8'))
  const gate = product.modules['jira:workflowValidator'][0]
  expect(gate.key).toBe(probe.modules['jira:workflowValidator'][0].key)
  expect(
    product.modules.function.find((f: any) => f.key === gate.function).handler,
  ).toBe('workflowValidator.validate')
  for (const entity of probe.app.storage.entities) {
    const target = product.app.storage.entities.find(
      (e: any) => e.name === entity.name,
    )
    expect(target.attributes).toMatchObject(entity.attributes)
  }
  rows.set('ap-issue-state10', {
    version: 2,
    projectId: '20',
    winner: 'left',
    allowFixture: true,
    descriptionHash: 'f'.repeat(64),
  })
  expect((await validate(event)).result).toBe(false)
  await expect(lock()).rejects.toThrow('CORRUPT_STATE')
})
test('live runtime principal shape accepted on MCP, conflicts fail before storage', async () => {
  const { register, statusAction } = await import('../src/mcpActions')
  expect(
    await register(
      { issueKeyOrId: '10', idempotencyKey: 'new' },
      { principal: A },
    ),
  ).toMatchObject({ statusCode: 200 })
  expect(
    await statusAction(
      { issueKeyOrId: '10', accountId: 'a' },
      { accountId: 'a', principal: B },
    ),
  ).toMatchObject({ statusCode: 403 })
})

test('actual Forge HTTP 400 conflict code maps to a version conflict, never generic validation errors', async () => {
  const { ForgeKvsAPIError, kvs } = await import('@forge/kvs')
  const tx = kvs.transact()
  const spy = vi.spyOn(kvs, 'transact').mockReturnValue(tx)
  try {
    const execute = vi.spyOn(tx, 'execute')
    const error = (code: string) =>
      new ForgeKvsAPIError(
        { status: 400, statusText: 'Bad Request' },
        { code, message: code },
      )
    execute.mockRejectedValueOnce(error('CONDITIONAL_CHECK_FAILED'))
    await expect(lock()).rejects.toMatchObject({
      status: 409,
      code: 'CONCURRENT_STATE_CONFLICT',
    })
    execute.mockRejectedValueOnce(error('INVALID_ENTITY'))
    await expect(lock()).rejects.toThrow('INVALID_ENTITY')
  } finally {
    spy.mockRestore()
  }
})

test('MCP-10 rejects missing, extra, duplicate, disguised or mistyped fields without consuming the lease', async () => {
  const { deliver, review } = await import('../src/mcpActions')
  const { delivery, vote } = await evidence()
  const {
    changedFilesJson,
    testCommand,
    exitCode,
    testsPassed,
    testsFailed,
    testsSkipped,
    logSha256,
    testOutputExcerpt,
    requirementProofsJson,
    ...top
  } = delivery
  const body = {
    changedFilesJson,
    testCommand,
    exitCode,
    testsPassed,
    testsFailed,
    testsSkipped,
    logSha256,
    testOutputExcerpt,
    requirementProofsJson,
  }
  const send = (reportJson: string, extra = {}) =>
    deliver({ issueKeyOrId: '10', ...top, reportJson, ...extra }, A)
  const raw = JSON.stringify(body)
  const before = await store.state('10')
  const bad = [
    raw.replace('{', '{"exitCode":1,'),
    raw.replace('{', '{"exit\\u0043ode":1,'),
    'null',
    '[]',
    ...[
      { testsSkipped: undefined },
      { testsSkipped: -1 },
      { testsFailed: 0.25 },
      { exitCode: '0' },
      { testCommand: null },
      { changedFilesJson: [1] },
      { leaseId: 'override' },
      {
        requirementProofsJson: '[{"reqId":"REQ-1","note":"one","note":"two"}]',
      },
      {
        requirementProofsJson: JSON.stringify([
          { ...proof, accountId: 'fake' },
        ]),
      },
    ].map((patch) => JSON.stringify({ ...body, ...patch })),
  ]
  for (const invalid of bad)
    expect(await send(invalid)).toMatchObject({ statusCode: 400 })
  for (const name of [
    'accountId',
    'principal',
    'panel',
    'exitCode',
    'testCommand',
  ])
    expect(await send(raw, { [name]: 'forged' })).toMatchObject({
      statusCode: 400,
    })
  expect(await store.state('10')).toEqual(before)
  expect(await send(raw, { context: { accountId: 'fake' } })).toMatchObject({
    statusCode: 200,
  })
  expect((await store.run('10', 1))?.submitterAccountId).toBe('a')
  const { activeLease } = await claim('verifier', B)
  const {
    reproductionCommand,
    reproductionExitCode,
    reproductionSummary,
    verdictsJson,
    ...binding
  } = vote
  const verdict = {
    reproductionCommand,
    reproductionExitCode,
    reproductionSummary,
    verdictsJson,
  }
  const submit = (patch: object) =>
    review(
      {
        issueKeyOrId: '10',
        ...binding,
        leaseId: activeLease.leaseId,
        reportJson: JSON.stringify({ ...verdict, ...patch }),
      },
      B,
    )
  for (const patch of [
    { reproductionExitCode: false },
    {
      verdictsJson: JSON.stringify([
        { ...proof, status: 'PASS', extra: 'ignored' },
      ]),
    },
    {
      verdictsJson:
        '[{"reqId":"REQ-1","status":"FAIL","status":"PASS","note":"a sufficiently long note"}]',
    },
  ])
    expect(await submit(patch)).toMatchObject({ statusCode: 400 })
  expect((await store.state('10'))?.activeLease?.leaseId).toBe(
    activeLease.leaseId,
  )
  expect(await submit({})).toMatchObject({
    lifecycleState: 'VERIFIED_READY_FOR_DONE',
  })
})

test('T-09 simultaneous project policy saves replay once, conflicting updates and revoked access fail', async () => {
  const next = {
    ...config,
    expectedVersion: 1,
    idempotencyKey: 'policy-2',
    maxRemediationAttempts: 3,
  }
  expect(await Promise.all([configure(next, A), configure(next, A)])).toEqual([
    { version: 2 },
    { version: 2 },
  ])
  expect(await store.config('20')).toMatchObject({
    version: 2,
    maxRemediationAttempts: 3,
  })
  await expect(
    configure({ ...next, maxRemediationAttempts: 4 }, A),
  ).rejects.toThrow('IDEMPOTENCY_KEY_CONFLICT')
  await expect(
    configure({ ...next, idempotencyKey: 'stale' }, A),
  ).rejects.toThrow('CONCURRENT_STATE_CONFLICT')
  denied = ['ADMINISTER_PROJECTS']
  await expect(configure(next, A)).rejects.toThrow('ADMINISTER_PROJECTS')
})

test('UI project board hides policy and rejects forged project or policy changes from browse-only user', async () => {
  const { handler } = await import('../src/ui')
  await lock()
  const invoke = (functionKey: string, payload: object, principal: typeof A) =>
    handler(
      {
        call: { functionKey, payload },
        context: { extension: { project: { id: '20' } } } as any,
      },
      { principal },
    )
  expect(await invoke('board', {}, A)).toMatchObject({
    admin: true,
    projectId: '20',
    config: { version: 1 },
  })
  denied = [
    'ADMINISTER_PROJECTS',
    'CREATE_ISSUES',
    'EDIT_ISSUES',
    'TRANSITION_ISSUES',
  ]
  const view = await invoke('board', { projectKeyOrId: '999' }, B)
  expect(view).toMatchObject({
    admin: false,
    projectId: '20',
    items: [{ issueId: '10' }],
  })
  expect(view).not.toHaveProperty('config')
  expect(
    await invoke(
      'config',
      { ...config, expectedVersion: 1, projectKeyOrId: '999' },
      B,
    ),
  ).toMatchObject({ statusCode: 403 })
  expect(await store.config('20')).toMatchObject({ version: 1 })
  expect(request.mock.calls.some(([path]) => path.includes('999'))).toBe(false)
})

// R1 reproductions run against the unchanged 4227e9a application first.
test('AP-R01 an earlier UNKNOWN blocks Done after a later independent PASS', async () => {
  const { delivery, vote } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const { activeLease } = await call(3, {
    action: 'CLAIM',
    role: 'builder',
    idempotencyKey: 'second',
  })
  await call(4, {
    ...delivery,
    runId: 'run2',
    leaseId: activeLease.leaseId,
    idempotencyKey: 'second-submit',
  })
  await call(5, { ...vote, runNumber: 2, runId: 'run2' }, B, true)
  const s = await call(1)
  expect(s.lifecycleState).toBe('VERIFIED_READY_FOR_DONE')
  expect(s.outbox[0]).toMatchObject({ status: 'UNKNOWN', runNumber: 1 })
  expect((await validate(event)).result).toBe(false)
  await expect(call(7)).rejects.toThrow('RECORD_UNAVAILABLE')
})
test('AP-R02 unrelated label hit cannot become CREATED', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) =>
    path.includes('/search/jql')
      ? {
          ok: true,
          json: async () => ({
            issues: [
              { key: 'AP-9', id: '99', fields: { parent: { id: '88' } } },
            ],
          }),
        }
      : original(path, opts),
  )
  await call(6, { idempotencyKey: 'poll' })
  expect((await call(1)).outbox[0].status).not.toBe('CREATED')
  expect(createCount).toBe(1)
})
test('AP-R03 move isolates prior work and evidence from destination', async () => {
  const { delivery } = await evidence()
  denied = ['CREATE_ISSUES']
  await call(4, { ...delivery, exitCode: 1 })
  denied = []
  project = '21'
  await configure({ ...config, idempotencyKey: 'dest' }, A)
  const s = await call(1)
  expect.soft(s.latestRun).toBeUndefined()
  expect.soft(s.outbox).toHaveLength(0)
  await call(6, { idempotencyKey: 'new-project' })
  expect(createCount).toBe(0)
})
test('AP-R04 repeated amendments release active outbox capacity', async () => {
  const { lock, submit } = await import('../src/core/stateMachine')
  const { lease } = await import('../src/services/lease')
  const { delivery } = await evidence()
  const issue = {
    issueId: '10',
    issueKey: 'AP-1',
    projectId: '20',
    projectKey: 'AP',
  }
  const x = {
    actor: {
      ...issue,
      accountId: 'a',
      permissions: {
        BROWSE_PROJECTS: true,
        EDIT_ISSUES: true,
        ADMINISTER_PROJECTS: true,
      },
    },
    config: (await store.config('20'))!,
    now: 100,
  }
  let state = await store.state('10')
  for (let n = 0; n < 6; n++) {
    const s = lock(
      issue,
      x,
      description,
      Array.from({ length: 10 }, (_, i) => ({
        reqId: 'REQ-' + (i + 1),
        description: 'Reject negatives',
      })),
      state,
    )
    const l = lease(s, x, 'CLAIM', 'builder', 'lease')
    state = submit(l, x, 'lease', {
      ...delivery,
      runId: 'r' + n,
      contractHash: s.contract.contractHash,
      contractVersion: s.contract.version,
      changedFiles: ['file'],
      requirementProofs: [],
      exitCode: 1,
    }).state
  }
  expect(state?.outbox).toHaveLength(10)
})
test('AP-R05 interrupted side effect reaches an explicit outcome without replay', async () => {
  const { dispatch } = await import('../src/services/dispatcher')
  await lock()
  const s = (await store.state('10'))!
  s.sideEffectOutbox = [
    { kind: 'AUDIT_COMMENT', status: 'DISPATCHING', runNumber: 1 },
  ]
  const x = {
    actor: {
      accountId: 'a',
      issueId: '10',
      projectId: '20',
      permissions: { BROWSE_PROJECTS: true },
    },
    config: (await store.config('20'))!,
    now: Date.now(),
  }
  const after = await dispatch(store, s, x)
  expect(after.sideEffectOutbox[0].status).toBe('FAILED_NONBLOCKING')
  expect(request.mock.calls.some(([p]) => p.endsWith('/comment'))).toBe(false)
})

test.each([
  'parent',
  'project',
  'type',
  'creator',
  'summary',
  'marker',
  'label',
  'key',
  'id',
  'valid',
])('AP-R02 validate canonical candidate %s', async (field) => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, testsFailed: 1 })
  const item = (await store.state('10'))!.outbox[0]
  const original = request.getMockImplementation()!
  const labels = JSON.parse(
    request.mock.calls.find(([path]) => path.endsWith('/issue'))![1].body,
  ).fields.labels
  expect(labels).toContain('ap-rem-' + item.remediationId)
  expect(labels).toContain('ap-dispatch-' + item.dispatchId)
  const data = {
    id: field === 'id' ? '100' : '99',
    key: field === 'key' ? 'AP-8' : 'AP-9',
    fields: {
      project: { id: field === 'project' ? '21' : '20' },
      parent: { id: field === 'parent' ? '88' : '10' },
      summary: field === 'summary' ? 'unrelated' : item.title,
      creator: { accountId: field === 'creator' ? 'b' : 'a' },
      issuetype: { subtask: field !== 'type' },
      labels:
        field === 'marker'
          ? labels.slice(0, 1)
          : field === 'label'
            ? labels.slice(1)
            : labels,
    },
  }
  request.mockImplementation(async (path, opts) => {
    if (path.includes('/search/jql'))
      return {
        ok: true,
        json: async () => ({ issues: [{ key: 'AP-9', id: '99' }] }),
      }
    if (path.includes('/issue/99?')) return { ok: true, json: async () => data }
    return original(path, opts)
  })
  await call(6, { idempotencyKey: 'recheck' })
  const [result] = (await call(1)).outbox
  expect(result.status).toBe(
    field === 'valid' ? 'CREATED' : 'MANUAL_RECOVERY_REQUIRED',
  )
  expect(result.subTaskKey).toBe(field === 'valid' ? 'AP-9' : undefined)
  expect(result.dispatchId).toBeUndefined()
  expect(createCount).toBe(1)
})
test('AP-R03 new project requires a fresh contract, and only destination evidence is exported', async () => {
  const { delivery, vote } = await evidence()
  await call(4, { ...delivery, testsFailed: 1 })
  project = '21'
  await configure({ ...config, idempotencyKey: 'dest' }, A)
  const moved = await call(1)
  expect(moved.contract.requirements).toEqual([])
  expect(moved.outbox).toEqual([])
  expect(moved.latestRun).toBeUndefined()
  await expect(
    call(3, {
      role: 'builder',
      action: 'CLAIM',
      idempotencyKey: 'destbuilder',
    }),
  ).rejects.toThrow('STALE_CONTRACT_VERSION')
  const fresh = await call(0, { idempotencyKey: 'newLock' })
  const { activeLease } = await call(3, {
    role: 'builder',
    action: 'CLAIM',
    idempotencyKey: 'afterRelock',
  })
  const binding = {
    runId: 'dest',
    contractVersion: fresh.contractVersion,
    contractHash: fresh.contractHash,
  }
  await call(4, {
    ...delivery,
    ...binding,
    leaseId: activeLease.leaseId,
    idempotencyKey: 'newDelivery',
  })
  await call(
    5,
    { ...vote, ...binding, runNumber: 2, idempotencyKey: 'newVote' },
    B,
    true,
  )
  const record = await call(7)
  expect(record.json.history.map((r: any) => r.runId)).toEqual(['dest'])
  expect(record.json.trace).toEqual([])
  expect((await validate(event)).result).toBe(true)
  project = '20'
  await expect(lock()).rejects.toThrow('IDEMPOTENCY_KEY_CONFLICT')
  expect((await call(1)).latestRun).toBeUndefined()
  expect((await validate(event)).result).toBe(false)
})
test('AP-R04 retirement is atomic, chained, isolated from responses and never replayed as work', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const before = (await store.state('10'))!
  const archive = 'retire-cycle#10#a#' + before.version
  const conflict = 'ap-idempotency' + archive
  rows.set(conflict, { requestHash: 'exists' })
  await expect(call(0, { idempotencyKey: 'amend' })).rejects.toThrow(
    'CONCURRENT_STATE_CONFLICT',
  )
  expect(await store.state('10')).toEqual(before)
  rows.delete(conflict)
  const receipt = await call(0, { idempotencyKey: 'amend' })
  expect(await call(0, { idempotencyKey: 'amend' })).toEqual(receipt)
  const after = (await store.state('10'))!
  expect(after.archiveHead).toBe(archive)
  expect(after.outbox).toEqual([])
  const entry = (await store.cache(archive))!
  expect(entry.responseJson).toMatchObject({
    reason: 'CONTRACT_AMENDED',
    outbox: before.outbox,
    projectId: '20',
  })
  await call(0, { idempotencyKey: 'amend-again' })
  const key = (await store.state('10'))!.archiveHead!
  expect((await store.cache(key))!.responseJson.previous).toBe(archive)
  expect(await call(1)).not.toHaveProperty('archiveHead')
  expect(createCount).toBe(1)
})

test.each(['AUDIT_COMMENT', 'CLOSE_SUBTASK', 'RELATES'] as const)(
  'AP-R05 %s result lost after Jira write, stale reservation cannot duplicate or change identity',
  async (kind) => {
    const { dispatch, jiraEffects } = await import('../src/services/dispatcher')
    const { delivery, vote } = await evidence()
    await call(4, delivery)
    await call(5, vote, B, true)
    const state = (await store.state('10'))!
    const config = (await store.config('20'))!
    const actor = (accountId: string) => ({
      actor: {
        accountId,
        projectId: '20',
        issueId: '10',
        permissions: {
          BROWSE_PROJECTS: true,
          CREATE_ISSUES: true,
          TRANSITION_ISSUES: true,
        },
      },
      config,
      now: Date.now(),
    })
    const post = vi.fn(async () => {})
    const effects = { ...jiraEffects, comment: post, link: post, close: post }
    const job = {
      kind,
      status: 'PENDING' as const,
      projectId: '20',
      contractVersion: 1,
      actorAccountId: 'b',
      runNumber: 1,
      ...(kind === 'AUDIT_COMMENT' ? {} : { subTaskKey: 'AP-2' }),
    }
    const initial = {
      ...state,
      version: state.version + 1,
      sideEffectOutbox: [job],
    }
    await store.commit({ before: state, state: initial })
    await dispatch(store, initial, actor('a'), effects)
    expect(post).not.toHaveBeenCalled()
    const interrupted = {
      ...store,
      commit: vi
        .fn(store.commit)
        .mockImplementationOnce(store.commit)
        .mockRejectedValueOnce(new Error('interrupted')),
    }
    await expect(
      dispatch(interrupted, initial, actor('b'), effects),
    ).rejects.toThrow('interrupted')
    expect(post).toHaveBeenCalledTimes(1)
    const reserved = (await store.state('10'))!
    expect(reserved.sideEffectOutbox[0]).toMatchObject({
      status: 'DISPATCHING',
      actorAccountId: 'b',
      reservedAt: expect.any(Number),
    })
    await dispatch(store, reserved, actor('b'), effects)
    expect((await store.state('10'))!.version).toBe(reserved.version)
    const clock = vi
      .spyOn(Date, 'now')
      .mockReturnValue(reserved.sideEffectOutbox[0].reservedAt! + 120000)
    try {
      const recovered = await dispatch(store, reserved, actor('a'), effects)
      expect(recovered.sideEffectOutbox[0]).toMatchObject({
        status: 'FAILED_NONBLOCKING',
        lastError: 'UNKNOWN_AFTER_INTERRUPTION',
        actorAccountId: 'b',
      })
      await dispatch(store, recovered, actor('b'), effects)
      expect(post).toHaveBeenCalledTimes(1)
      expect((await validate(event)).result).toBe(true)
    } finally {
      clock.mockRestore()
    }
  },
)
test('AP-R05 duplicate pending jobs and concurrent dispatchers perform one write', async () => {
  const { dispatch, jiraEffects } = await import('../src/services/dispatcher')
  const { delivery, vote } = await evidence()
  await call(4, delivery)
  await call(5, vote, B, true)
  const prior = (await store.state('10'))!
  const job = { ...prior.sideEffectOutbox[0], status: 'PENDING' as const }
  const state = {
    ...prior,
    version: prior.version + 1,
    sideEffectOutbox: [job, { ...job }],
  }
  await store.commit({ before: prior, state })
  const x = {
    actor: {
      accountId: 'b',
      projectId: '20',
      issueId: '10',
      permissions: { BROWSE_PROJECTS: true },
    },
    config: (await store.config('20'))!,
    now: Date.now(),
  }
  const comment = vi.fn(async () => {})
  const results = await Promise.allSettled(
    [1, 2].map(() => dispatch(store, state, x, { ...jiraEffects, comment })),
  )
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(comment).toHaveBeenCalledTimes(1)
  expect(
    (await store.state('10'))!.sideEffectOutbox.map((j) => j.status),
  ).toEqual(['DONE', 'FAILED_NONBLOCKING'])
})
test('AP-R01/02 definitive recovery unblocks a later approval without a second create', async () => {
  const { delivery, vote } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const { activeLease } = await call(3, {
    action: 'CLAIM',
    role: 'builder',
    idempotencyKey: 'newLease',
  })
  await call(4, {
    ...delivery,
    runId: 'second',
    leaseId: activeLease.leaseId,
    idempotencyKey: 'newRun',
  })
  await call(5, { ...vote, runNumber: 2, runId: 'second' }, B, true)
  expect((await validate(event)).result).toBe(false)
  const item = (await store.state('10'))!.outbox[0]
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) => {
    if (path.includes('/search/jql'))
      return {
        ok: true,
        json: async () => ({ issues: [{ key: 'AP-9', id: '99' }] }),
      }
    if (path.includes('/issue/99?'))
      return {
        ok: true,
        json: async () => ({
          id: '99',
          key: 'AP-9',
          fields: {
            project: { id: '20' },
            parent: { id: '10' },
            issuetype: { subtask: true },
            creator: { accountId: 'a' },
            summary: item.title,
            labels: [
              'ap-rem-' + item.remediationId,
              'ap-dispatch-' + item.dispatchId,
            ],
          },
        }),
      }
    return original(path, opts)
  })
  await call(6, { idempotencyKey: 'confirm' })
  expect(createCount).toBe(1)
  expect((await validate(event)).result).toBe(true)
  expect((await call(7)).json.trace[0].subTaskKey).toBe('AP-9')
})
test('AP-R03/04 move retires mixed jobs atomically, source jobs never execute as destination admin', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const state = (await store.state('10'))!
  const work = {
    ...state,
    version: state.version + 1,
    sideEffectOutbox: [
      {
        kind: 'RELATES' as const,
        runNumber: 1,
        subTaskKey: 'AP-7',
        status: 'PENDING' as const,
        actorAccountId: 'a',
        projectId: '20',
        contractVersion: 1,
      },
    ],
  }
  await store.commit({ before: state, state: work })
  project = '21'
  await configure({ ...config, idempotencyKey: 'dest' }, A)
  request.mockClear()
  await call(6, { idempotencyKey: 'recover' })
  const current = (await store.state('10'))!
  const archive = (await store.cache(current.archiveHead!))!.responseJson
  expect(archive).toMatchObject({
    reason: 'PROJECT_MOVED',
    projectId: '20',
    outbox: work.outbox,
    sideEffectOutbox: work.sideEffectOutbox,
  })
  expect(current.outbox).toEqual([])
  expect(current.sideEffectOutbox).toEqual([])
  expect(
    request.mock.calls.filter(
      ([path, opts]) => opts?.method === 'POST' || path.includes('search/jql'),
    ),
  ).toEqual([])
})

test('AP-R05 stale side effects expire even when manual remediation halts polling', async () => {
  const { delivery } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  const prior = (await store.state('10'))!
  const state = {
    ...prior,
    version: prior.version + 1,
    outbox: prior.outbox.map((o) => ({
      ...o,
      status: 'MANUAL_RECOVERY_REQUIRED' as const,
    })),
    sideEffectOutbox: [
      {
        kind: 'RELATES' as const,
        status: 'DISPATCHING' as const,
        runNumber: 1,
        reservedAt: 1,
        actorAccountId: 'b',
      },
    ],
  }
  await store.commit({ before: prior, state })
  await expect(call(6, { idempotencyKey: 'recover' })).rejects.toThrow(
    'OUTBOX_MANUAL_RECOVERY_REQUIRED',
  )
  expect((await store.state('10'))!.sideEffectOutbox[0]).toMatchObject({
    status: 'FAILED_NONBLOCKING',
    actorAccountId: 'b',
    lastError: 'UNKNOWN_AFTER_INTERRUPTION',
  })
  expect(createCount).toBe(1)
})

test('AP-R03 Jira move after reservation prevents a stale create before storage observes the move', async () => {
  const { delivery } = await evidence()
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) => {
    if (path.endsWith('/issue/10?fields=project'))
      return {
        ok: true,
        json: async () => ({ id: '10', fields: { project: { id: '21' } } }),
      }
    return original(path, opts)
  })
  await call(4, { ...delivery, exitCode: 1 })
  expect(createCount).toBe(0)
  expect((await store.state('10'))!.outbox[0].status).toBe('UNKNOWN')
  project = '21'
  const next = await call(1)
  expect(next.outbox).toEqual([])
  expect(next.latestRun).toBeUndefined()
})
test('AP-R01/04 manual and ambiguous work stay archived across a new verified cycle', async () => {
  const { delivery, vote } = await evidence()
  await call(4, { ...delivery, exitCode: 1 })
  for (let i = 0; i < 3; i++) await call(6, { idempotencyKey: 'poll-' + i })
  const prior = (await store.state('10'))!
  expect(prior.outbox[0].status).toBe('MANUAL_RECOVERY_REQUIRED')
  const revised = await call(0, {
    idempotencyKey: 'revise',
    expectedVersion: prior.version,
  })
  const { activeLease } = await call(3, {
    role: 'builder',
    action: 'CLAIM',
    idempotencyKey: 'reviseClaim',
  })
  const binding = {
    runId: 'fresh',
    contractVersion: revised.contractVersion,
    contractHash: revised.contractHash,
  }
  await call(4, {
    ...delivery,
    ...binding,
    leaseId: activeLease.leaseId,
    idempotencyKey: 'freshSubmit',
  })
  await call(
    5,
    { ...vote, ...binding, runNumber: 2, idempotencyKey: 'freshVote' },
    B,
    true,
  )
  expect((await validate(event)).result).toBe(true)
  const end = (await store.state('10'))!
  expect(end.outbox).toEqual([])
  expect((await store.cache(end.archiveHead!))!.responseJson.outbox).toEqual(
    prior.outbox,
  )
  expect(createCount).toBe(1)
})
test('panel separates gate, current issue permission and contract drift', async () => {
  const { delivery, vote } = await evidence()
  await call(4, delivery)
  expect(await call(1, {}, B, true)).toMatchObject({
    gateStatus: 'BLOCKED',
    history: [{ number: 1 }],
  })
  await call(5, vote, B, true)
  denied = ['TRANSITION_ISSUES']
  expect(await call(1, {}, B, true)).toMatchObject({
    trustLevel: 'E2',
    gateStatus: 'CLEAR',
    blockingReasons: [],
    canTransition: false,
  })
  description = 'changed'
  expect(await call(1, {}, B, true)).toMatchObject({
    gateStatus: 'BLOCKED',
    contractDrift: true,
  })
  expect((await validate(event)).result).toBe(false)
})
test('child status requires matching visible Jira parent and project', async () => {
  const { childStatus } = await import('../src/services/jiraClient')
  const issue = {
    issueId: '10',
    issueKey: 'AP-1',
    projectId: '20',
    projectKey: 'AP',
  }
  for (const [project, parent] of [
    ['20', '10'],
    ['30', '10'],
    ['20', '11'],
  ]) {
    request.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        key: 'AP-2',
        fields: {
          project: { id: project },
          parent: { id: parent },
          issuetype: { subtask: true },
          status: { name: 'Backlog', statusCategory: { key: 'new' } },
        },
      }),
    })
    expect(await childStatus(issue, 'AP-2')).toEqual(
      project === '20' && parent === '10'
        ? { name: 'Backlog', done: false }
        : undefined,
    )
  }
  request.mockResolvedValueOnce({ status: 403 })
  expect(await childStatus(issue, 'AP-2')).toBeUndefined()
})

test('Level 2 broker resumes an ambiguous delivery, repairs repeated failure and handles verifier rejection', async () => {
  const { controller } = await import('../reference-runner/level2.mjs')
  const { mkdtempSync, rmSync } = await import('node:fs')
  const dir = mkdtempSync('/tmp/ap-journal-')
  const h = await import('../src/mcpActions')
  const handlers = [
    h.register,
    h.statusAction,
    h.discover,
    h.claim,
    h.deliver,
    h.review,
    h.recover,
    h.exportRecord,
  ]
  const original = request.getMockImplementation()!
  request.mockImplementation(async (path, opts) =>
    path.endsWith('/issue')
      ? { ok: true, json: async () => ({ key: 'AP-' + (++createCount + 1) }) }
      : original(path, opts),
  )
  let lost = true,
    stale = false,
    repairs = 0,
    reviews = 0
  let shorten = true
  const renewals: string[] = []
  const votes: string[] = []
  const submissions: string[] = []
  const used = new Set<number>()
  const options = {
    dir,
    target: {
      id: '10',
      key: 'AP-1',
      projectId: '20',
      policyVersion: 1,
      maxAttempts: 5,
    },
    verify: () => {},
    clients: [A, B].map((ctx) => ({
      async call(name: string, p: any) {
        denied =
          ctx === B
            ? ['ADMINISTER_PROJECTS', 'CREATE_ISSUES', 'EDIT_ISSUES']
            : []
        const i = operations.indexOf(name as any)
        used.add(i)
        if (i === 4) submissions.push(JSON.stringify(p))
        const reply: any = await handlers[i](p, ctx)
        if (reply.error && reply.error !== 'UNINITIALIZED')
          throw Error(reply.error)
        if (i === 1 && reply.activeLease && shorten)
          return {
            ...reply,
            activeLease: {
              ...reply.activeLease,
              expiresAt: Date.now() + 100000,
            },
          }
        if (i === 3 && p.action === 'RENEW') {
          shorten = false
          renewals.push(JSON.stringify(p))
          if (renewals.length === 1) throw Error('renew response lost')
        }
        if (i === 5) {
          votes.push(JSON.stringify(p))
          if (votes.length === 1) throw Error('vote lost')
        }
        if (i === 4 && lost) {
          lost = false
          throw Error('response lost')
        }
        if (i === 1 && stale) return { ...reply, contractDrift: true }
        return reply
      },
    })),
    rolesApi: {
      builder: ({ source, review, failedTests }: any) => {
        repairs++
        if (repairs === 3) expect(review[1].status).toBe('FAIL')
        else expect(failedTests).toContain('failed')
        return {
          source: source.replace(
            /return .*/,
            [
              'return subtotal >= 5001 ? 0 : 500',
              'return subtotal >= 5000 ? 0 : 500',
              'return subtotal < 5000 ? 500 : 0',
            ][repairs - 1],
          ),
          rationale:
            'Re-evaluate shipping boundaries from independent findings.',
        }
      },
      verifier: ({ reproduction, ...data }: any) => {
        expect(JSON.stringify(data)).not.toMatch(
          /leaseId|actorAccountId|review|rationale/,
        )
        reviews++
        return JSON.parse(reproduction.requirementProofsJson).map(
          (r: any, i: number) => ({
            ...r,
            note: 'Checked shipping calculation at specified boundary.',
            status: reviews === 1 && i === 1 ? 'FAIL' : 'PASS',
          }),
        )
      },
    },
  }
  try {
    await expect(controller(options)).rejects.toThrow('renew response lost')
    await expect(controller(options)).rejects.toThrow('response lost')
    expect(renewals).toHaveLength(2)
    expect(renewals[0]).toEqual(renewals[1])
    stale = true
    await expect(controller(options)).rejects.toThrow('Stale contract')
    expect(submissions).toHaveLength(1)
    stale = false
    await expect(controller(options)).rejects.toThrow('vote lost')
    expect(await controller(options)).toMatchObject({
      outcome: 'VERIFIED_READY_FOR_DONE',
      rounds: 4,
    })
    expect(votes[0]).toEqual(votes[1])
    expect(submissions[0]).toEqual(submissions[1])
    expect(submissions).toHaveLength(5)
    expect(used.size).toBe(8)
    expect(reviews).toBe(2)
    expect((await validate(event)).result).toBe(true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 60000)

test('the Jira projection makes no Done claim even at E2', async () => {
  const { projectStatus } = await import('../src/services/jiraClient')
  await projectStatus('10', 'VERIFIED_READY_FOR_DONE', 19)
  const [path, opts] = request.mock.calls.at(-1)!
  expect(path).toContain('agentproof_projection')
  expect(JSON.parse(opts.body)).toEqual({
    version: 19,
    snapshotOnly: true,
    evidenceState: 'E2_RECORDED',
  })
})

test('Level 2 validates the escalated run after a lost response before accepting the terminal state', async () => {
  const { controller } = await import('../reference-runner/level2.mjs')
  const { mkdtempSync, rmSync } = await import('node:fs')
  const dir = mkdtempSync('/tmp/ap-terminal-')
  await configure(
    {
      ...config,
      maxRemediationAttempts: 1,
      expectedVersion: 1,
      idempotencyKey: 'single-round',
    },
    A,
  )
  const h = await import('../src/mcpActions')
  const handlers = [h.register, h.statusAction, h.discover, h.claim, h.deliver]
  let wrong = true,
    deliveries = 0
  const options = {
    dir,
    target: {
      id: '10',
      key: 'AP-1',
      projectId: '20',
      policyVersion: 2,
      maxAttempts: 1,
    },
    verify: () => {},
    clients: [A, B].map((ctx) => ({
      async call(name: string, p: any) {
        const i = operations.indexOf(name as any)
        const result: any = await handlers[i](p, ctx)
        if (i === 4) {
          deliveries++
          throw Error('lost escalation response')
        }
        if (i === 1 && wrong && result.latestRun)
          return {
            ...result,
            latestRun: { ...result.latestRun, gitCommitSha: '0'.repeat(40) },
          }
        return result
      },
    })),
    rolesApi: {
      builder(): never {
        throw Error('No repair permitted')
      },
      verifier(): never {
        throw Error('No verification permitted')
      },
    },
  }
  try {
    await expect(controller(options)).rejects.toThrow(
      'lost escalation response',
    )
    await expect(controller(options)).rejects.toThrow('Run mismatch')
    wrong = false
    expect(await controller(options)).toMatchObject({
      outcome: 'ESCALATED',
      rounds: 1,
    })
    expect(deliveries).toBe(1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 15000)

// Local rehearsal of the APTEST role split. No production-only test hooks.
test.each(['recover', 'amend', 'move'])(
  'R1 local rehearsal · browse-only builder leaves recoverable work before %s',
  async (action) => {
    await configure(
      {
        ...config,
        expectedVersion: 1,
        idempotencyKey: 'role-split',
        verifierAccountIds: ['b'],
      },
      A,
    )
    const { contractVersion, contractHash } = await lock()
    denied = [
      'EDIT_ISSUES',
      'TRANSITION_ISSUES',
      'ADMINISTER_PROJECTS',
      'CREATE_ISSUES',
    ]
    const { activeLease } = await claim('builder', B)
    const failed = {
      contractVersion,
      contractHash,
      leaseId: activeLease.leaseId,
      idempotencyKey: 'b-failure',
      repoId: 'local',
      runId: 'b-run',
      changedFilesJson: '["shipping.ts"]',
      testCommand: 'npm test',
      gitCommitSha: 'a'.repeat(40),
      exitCode: 1,
      testsPassed: 0,
      testsFailed: 1,
      testsSkipped: 0,
      logSha256: '1'.repeat(64),
      testOutputExcerpt: '1 failed',
      requirementProofsJson: JSON.stringify([
        {
          reqId: 'REQ-1',
          note: 'Negative price did not produce the expected error.',
        },
      ]),
    }
    const first = await call(4, failed, B)
    expect(await call(4, failed, B)).toEqual(first)
    const status = await call(1, {}, B)
    expect(status).toMatchObject({
      gateStatus: 'BLOCKED',
      remediationAttempts: 1,
      outbox: [{ status: 'FAILED_RECOVERABLE', lastError: 'CREATE_ISSUES' }],
    })
    await expect(call(6, { idempotencyKey: 'b-recover' }, B)).rejects.toThrow(
      'CREATE_ISSUES',
    )
    expect(createCount).toBe(0)
    denied = []
    if (action === 'recover') {
      const original = request.getMockImplementation()!
      request.mockImplementation(async (path, opts) =>
        path.endsWith('/issue')
          ? {
              ok: true,
              json: async () => ({ key: 'AP-' + (++createCount + 1) }),
            }
          : original(path, opts),
      )
      const key = { idempotencyKey: 'a-recover' }
      const receipt = await call(6, key)
      expect(await call(6, key)).toEqual(receipt)
      expect((await call(1)).outbox).toMatchObject([
        { status: 'CREATED', subTaskKey: 'AP-2' },
      ])
      expect(createCount).toBe(1)
      expect((await validate(event)).result).toBe(false)
      return
    }
    if (action === 'amend') {
      const race = await Promise.allSettled(
        ['first', 'second'].map((idempotencyKey) =>
          call(0, { idempotencyKey, expectedVersion: status.version }),
        ),
      )
      expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const losing = race.find((r) => r.status === 'rejected')
      expect(losing?.reason.code).toBe('CONCURRENT_STATE_CONFLICT')
      const winner = race.findIndex((r) => r.status === 'fulfilled')
      const replay = await call(0, {
        idempotencyKey: winner ? 'second' : 'first',
        expectedVersion: status.version,
      })
      expect(replay.contractVersion).toBe(2)
      expect(await call(1)).toMatchObject({
        outbox: [],
        remediationAttempts: 0,
        gateStatus: 'BLOCKED',
      })
      const state = await store.state('10')
      expect(
        (await store.cache(state!.archiveHead!))?.responseJson,
      ).toMatchObject({ outbox: [{ status: 'FAILED_RECOVERABLE' }] })
    } else {
      await call(3, {
        action: 'CLAIM',
        role: 'builder',
        idempotencyKey: 'before-move',
      })
      project = '30'
      const moved = await call(1)
      expect(moved).toMatchObject({
        projectId: '30',
        outbox: [],
        contractDrift: true,
        contract: { requirements: [] },
        gateStatus: 'BLOCKED',
      })
      expect(moved.activeLease).toBeFalsy()
      expect(moved.latestRun).toBeUndefined()
      await call(6, { idempotencyKey: 'after-move' })
    }
    expect(createCount).toBe(0)
  },
)

const rehearsal = (contractHash: string) =>
  fixtureControls({
    issue: '10', project: '20', contractHash, builder: 'a', verifier: 'b',
    start: Date.now() - 1000, end: Date.now() + 300000,
  })

test.each(['parent', 'dispatch'])(
  'R1 consolidation · E2, wrong %s, interrupted comment and approved move', async (fault) => {
  const { delivery, vote } = await evidence()
  const controls = rehearsal(delivery.contractHash)
  const original = request.getMockImplementation()!
  let candidate: any
  let searched = false
  request.mockImplementation(async (path, opts) => {
    if (path.endsWith('/issue')) {
      const state = (await store.state('10'))!
      if (controls.suppressCreate(state, Date.now())) {
        const fields = JSON.parse(opts.body).fields
        candidate = {
          id: '99', key: 'AP-9',
          fields: { ...fields, parent: { id: fault === 'parent' ? '88' : '10' }, creator: A, issuetype: { subtask: true } },
        }
        if (fault === 'dispatch') candidate.fields.labels[1] = 'ap-dispatch-unrelated'
        throw Error('Fixture suppressed before send')
      }
    }
    if (searched && path.includes('/search/jql'))
      return { ok: true, json: async () => ({ issues: [{ id: '99', key: 'AP-9' }] }) }
    if (searched && path.includes('/issue/99?'))
      return { ok: true, json: async () => candidate }
    return original(path, opts)
  })
  await call(4, { ...delivery, exitCode: 1 })
  expect(candidate.fields.labels).toHaveLength(2)
  const { activeLease } = await call(3, {
    action: 'CLAIM', role: 'builder', idempotencyKey: 'next',
  })
  await call(4, {
    ...delivery, leaseId: activeLease.leaseId, runId: 'second', idempotencyKey: 'fixed',
  })
  denied = ['CREATE_ISSUES', 'ADMINISTER_PROJECTS', 'EDIT_ISSUES', 'TRANSITION_ISSUES']
  const verifier = await claim('verifier', B)
  const params = { ...vote, runNumber: 2, runId: 'second', leaseId: verifier.activeLease.leaseId }
  const wrapped = {
    ...store,
    async commit(change: Parameters<typeof store.commit>[0]) {
      await store.commit(change)
      if (change.state && controls.interruptComment(change.state, Date.now()))
        throw Error('Fixture interrupted after commit')
    },
  }
  const receipt = await operate(operations[5], { ...params, issueKeyOrId: '10' }, B, wrapped)
  expect(await call(5, params, B)).toEqual(receipt)
  denied = []
  const reserved = (await store.state('10'))!
  expect(controls.interruptComment(reserved, Date.now())).toBe(true)
  for (const override of [{ issueId: '11' }, { projectId: '21' }, { requiresRelock: true }])
    expect(controls.interruptComment({ ...reserved, ...override }, Date.now())).toBe(false)
  expect(controls.interruptComment(reserved, Date.now() + 3600000)).toBe(false)
  expect(await call(1)).toMatchObject({
    trustLevel: 'E2', gateStatus: 'BLOCKED', outbox: [{ status: 'UNKNOWN', runNumber: 1 }],
  })
  expect((await validate(event)).result).toBe(false)
  await expect(call(7)).rejects.toThrow('RECORD_UNAVAILABLE')
  searched = true
  const clock = vi.spyOn(Date, 'now').mockReturnValue(reserved.sideEffectOutbox[0].reservedAt! + 121000)
  try {
    await call(6, { idempotencyKey: 'expire-and-check' })
    const recovered = (await store.state('10'))!
    expect(recovered.outbox[0]).toMatchObject({
      status: 'MANUAL_RECOVERY_REQUIRED', lastError: 'UNVERIFIED_CANDIDATE', matchedKeys: ['AP-9'],
    })
    expect(recovered.sideEffectOutbox[0]).toMatchObject({
      actorAccountId: 'b', status: 'FAILED_NONBLOCKING', lastError: 'UNKNOWN_AFTER_INTERRUPTION',
    })
    expect(recovered.activeApproval?.verifierAccountId).toBe('b')
    project = '21'
    expect(await call(1)).toMatchObject({ trustLevel: 'NONE', contractDrift: true, outbox: [] })
    expect((await store.state('10'))!.activeApproval).toBeNull()
    expect((await validate(event)).result).toBe(false)
    await call(6, { idempotencyKey: 'destination' })
    expect(request.mock.calls.filter(([p]) => p.endsWith('/comment'))).toHaveLength(0)
    expect(request.mock.calls.filter(([p]) => p.endsWith('/issue'))).toHaveLength(1)
  } finally {
    clock.mockRestore()
  }
})

test('R1 consolidation · occupied retirement slot survives rollback and version advance', async () => {
  const { delivery } = await evidence()
  const original = request.getMockImplementation()!
  const controls = rehearsal(delivery.contractHash)
  let fields: any
  request.mockImplementation(async (path, opts) => {
    if (path.endsWith('/issue') && controls.suppressCreate((await store.state('10'))!, Date.now())) {
      fields = JSON.parse(opts.body).fields
      fields.creator = A
      fields.issuetype = { subtask: true }
      fields.labels[1] = 'ap-dispatch-unrelated'
      throw Error('Fixture suppressed before send')
    }
    if (path.includes('/search/jql'))
      return { ok: true, json: async () => ({ issues: [{ id: '98', key: 'AP-8' }] }) }
    if (path.includes('/issue/98?'))
      return { ok: true, json: async () => ({ id: '98', key: 'AP-8', fields }) }
    return original(path, opts)
  })
  await call(4, { ...delivery, exitCode: 1 })
  const before = (await store.state('10'))!
  expect(before.outbox[0].status).toBe('UNKNOWN')
  const key = controls.collisionKey(before, Date.now(), before.version)
  expect(() => controls.collisionKey(before, Date.now(), before.version + 1)).toThrow()
  expect(() => controls.collisionKey({ ...before, issueId: '11' }, Date.now(), before.version)).toThrow()
  const marker = { requestHash: 'occupied' }
  rows.set('ap-idempotency' + key, marker)
  const snapshot = structuredClone(rows)
  await expect(call(0, { expectedVersion: before.version, idempotencyKey: 'conflict' }))
    .rejects.toThrow('CONCURRENT_STATE_CONFLICT')
  expect(rows).toEqual(snapshot)
  await call(6, { idempotencyKey: 'advance' })
  const advanced = (await store.state('10'))!
  expect(advanced.outbox[0].lastError).toBe('UNVERIFIED_CANDIDATE')
  await call(0, { expectedVersion: advanced.version, idempotencyKey: 'amended' })
  const after = (await store.state('10'))!
  expect(after.archiveHead).not.toBe(key)
  expect(rows.get('ap-idempotency' + key)).toEqual(marker)
  expect((await store.cache(after.archiveHead!))!.responseJson.outbox).toEqual(advanced.outbox)
  expect(after.outbox).toEqual([])
})
