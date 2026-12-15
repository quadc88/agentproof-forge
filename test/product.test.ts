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
