import { describe, expect, test, vi } from 'vitest'
import { digest } from '../src/checks'
import { extract } from '../src/core/contractExtractor'
import { gateAllows, record } from '../src/core/recordBuilder'
import { entity, payload } from '../src/core/guards'
import { lock, resolveMove, submit, verdict } from '../src/core/stateMachine'
import { lease } from '../src/services/lease'
import { reconcile } from '../src/services/outboxReconciler'
import { prepare } from '../src/services/idempotencyService'
import type {
  Access,
  State,
  Delivery,
  Run,
  Verdict,
  Issue,
} from '../src/types/protocol'

const issue: Issue = {
  issueId: '123',
  issueKey: 'AP-1',
  projectId: '42',
  projectKey: 'AP',
}
const description = 'REQ-1: Reject duplicate items\nREQ-2: Preserve order'
function access(accountId = 'A', now = 100): Access {
  return {
    actor: {
      ...issue,
      accountId,
      permissions: {
        BROWSE_PROJECTS: true,
        EDIT_ISSUES: true,
        ADMINISTER_PROJECTS: true,
      },
    },
    config: {
      projectId: '42',
      projectKey: 'AP',
      builderAccountIds: ['A'],
      verifierAccountIds: ['A', 'B', 'C'],
      contractAdminAccountIds: [],
      demoModeEnabled: true,
      maxRemediationAttempts: 5,
      version: 1,
    },
    now,
  }
}
const a = access(),
  b = access('B')
function initial(demo = false) {
  return lock(
    issue,
    a,
    description,
    undefined,
    undefined,
    demo ? 'DEMO_SANDBOX' : 'STRICT_AUTHENTICATED',
  )
}
function build(s = initial()) {
  return lease(s, a, 'CLAIM', 'builder', 'lease-b', undefined, 60, 'coder')
}
function delivery(s: State): Delivery {
  return {
    contractVersion: s.contract.version,
    contractHash: s.contract.contractHash,
    runId: 'run-' + (s.latestRunNumber + 1),
    repoId: 'target',
    gitCommitSha: 'a'.repeat(40),
    changedFiles: ['src/order.ts'],
    testCommand: 'npm test',
    exitCode: 0,
    testsPassed: 2,
    testsFailed: 0,
    testsSkipped: 0,
    logSha256: 'f'.repeat(64),
    testOutputExcerpt: 'All checks passed in 71 ms',
    requirementProofs: s.contract.requirements.map(({ reqId }) => ({
      reqId,
      note: 'Ordering and duplicate checks passed in two independent runs.',
    })),
  }
}
function sent(s = build(), d = delivery(s)) {
  return submit(s, a, 'lease-b', d)
}
function result(r: Run): Verdict {
  return {
    contractHash: r.contractHash,
    contractVersion: r.contractVersion,
    runNumber: r.runNumber,
    runId: r.runId,
    gitCommitSha: r.gitCommitSha,
    reproductionCommand: 'npm test',
    reproductionExitCode: 0,
    reproductionSummary:
      'Reproduced both assertions in an independent checkout.',
    verdicts: r.requirementProofs.map(({ reqId, note }) => ({
      reqId,
      note,
      status: 'PASS',
    })),
  }
}
function passed() {
  const { state, run } = sent()
  const claimed = lease(state, b, 'CLAIM', 'verifier', 'lease-v', run)
  return verdict(claimed, run, b, result(run), { leaseId: 'lease-v' })
}

describe('contract and payload boundaries', () => {
  test('ADF marks, lists and breaks preserve requirement text', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'REQ-' },
                    { type: 'text', text: '1: Parse text' },
                    { type: 'hardBreak' },
                    { type: 'text', text: 'REQ-2 Continue' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }
    expect(extract(doc).map((r) => r.description)).toEqual([
      'Parse text',
      'Continue',
    ])
    expect(() => extract('REQ-1 One\nREQ-1 Other')).toThrow('INVALID_INPUT')
    expect(() => extract('REQ-2 Missing first')).toThrow('INVALID_INPUT')
    expect(() => extract('REQ-1 ' + 'x'.repeat(501))).toThrow(
      'PAYLOAD_LIMIT_EXCEEDED',
    )
    expect(() =>
      extract(
        Array.from({ length: 26 }, (_, i) => 'REQ-' + (i + 1) + ' text').join(
          '\n',
        ),
      ),
    ).toThrow('PAYLOAD_LIMIT_EXCEEDED')
  })
  test('T-18 secret values cannot reach a record or an error message', () => {
    for (const text of [
      'ghp_' + 'a'.repeat(32),
      'AKIA' + 'A'.repeat(16),
      '-----BEGIN PRIVATE KEY-----',
      'sk-ant-' + 'a'.repeat(36),
      'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ123456789',
    ]) {
      expect(() => payload({ text })).toThrow(/^SECRET_LEAK_BLOCKED$/)
      expect(() =>
        sent(build(), { ...delivery(build()), testOutputExcerpt: text }),
      ).toThrow('SECRET_LEAK_BLOCKED')
    }
  })
  test('T-18 nesting, UTF-8 and collection limits', () => {
    expect(() =>
      payload(JSON.parse('['.repeat(32) + '0' + ']'.repeat(32))),
    ).toThrow('PAYLOAD_LIMIT_EXCEEDED')
    expect(() => entity('é'.repeat(90000))).toThrow(
      'ENTITY_SIZE_LIMIT_EXCEEDED',
    )
    const s = build()
    for (const patch of [
      { changedFiles: ['p'.repeat(261)] },
      { changedFiles: Array(101).fill('a') },
      { testOutputExcerpt: 'x'.repeat(4001) },
      { requirementProofs: [{ reqId: 'REQ-1', note: 'x'.repeat(1001) }] },
    ]) {
      expect(() => sent(s, { ...delivery(s), ...patch })).toThrow(
        'PAYLOAD_LIMIT_EXCEEDED',
      )
    }
  })
})

describe('identity and leases', () => {
  test('T-01 both transports reject self-certification regardless of label', () => {
    const { state, run } = sent()
    for (const source of [{ panel: true } as const, { leaseId: 'fake' }])
      expect(() =>
        verdict(state, run, a, result(run), source, 'other agent'),
      ).toThrow('SELF_CERTIFICATION_FORBIDDEN')
    expect(() => lease(state, a, 'CLAIM', 'verifier', 'id', run)).toThrow(
      'SELF_CERTIFICATION_FORBIDDEN',
    )
  })
  test('T-02 admin without the verifier role cannot vote', () => {
    const { state, run } = sent()
    expect(() =>
      verdict(state, run, access('D'), result(run), { panel: true }),
    ).toThrow('UNAUTHORIZED_AGENTPROOF_ROLE')
    const empty = access('B')
    empty.config.verifierAccountIds = []
    expect(() =>
      verdict(state, run, empty, result(run), { panel: true }),
    ).toThrow('ROLE_NOT_CONFIGURED')
  })
  test('T-03 and T-16 resolve access before exposing records', () => {
    const x = access()
    x.actor.permissions = { BROWSE_PROJECTS: true }
    expect(() => lock(issue, x, description)).toThrow('EDIT_ISSUES')
    x.actor.permissions.BROWSE_PROJECTS = false
    expect(() => record(passed().state, x, description, [])).toThrow(
      'BROWSE_PROJECTS',
    )
  })
  test('T-07 local second claim denied even for same account', () => {
    expect(() => build(build())).toThrow('LEASE_CONFLICT')
  })
  test('T-08 lease boundaries, renewal and release', () => {
    const s = build()
    for (const op of ['RENEW', 'RELEASE'] as const)
      expect(() => lease(s, a, op, 'builder', 'other')).toThrow(
        'LEASE_MISMATCH',
      )
    expect(() => submit(s, a, 'other', delivery(s))).toThrow('LEASE_MISMATCH')
    expect(() => submit(s, access('A', 60101), 'lease-b', delivery(s))).toThrow(
      'LEASE_EXPIRED',
    )
    const renewed = lease(s, access('A', 60100), 'RENEW', 'builder', 'lease-b')
    expect(renewed.activeLease?.expiresAt).toBe(960100)
    expect(lease(s, b, 'RELEASE', 'builder', 'lease-b').activeLease).toBeNull()
    expect(lock(issue, a, description, undefined, s).activeLease).toBeNull()
    const { state, run } = sent(s)
    expect(state.activeLease).toBeNull()
    const claimed = lease(state, b, 'CLAIM', 'verifier', 'lease-v', run)
    expect(() =>
      verdict(claimed, run, access('C'), result(run), { panel: true }),
    ).toThrow('LEASE_CONFLICT')
    expect(
      verdict(claimed, run, b, result(run), { panel: true }).state.activeLease,
    ).toBeNull()
  })
  test('T-09 permission recheck precedes replay, account isolation and payload binding', async () => {
    const id = { operation: 'submit', idempotencyKey: 'one' }
    const authorized = async () => ({ accountId: 'A', scopeId: '123' })
    const entry = await prepare(
      id,
      { a: 1, b: 2 },
      authorized,
      async () => undefined,
    )
    if (entry.kind !== 'new') throw Error()
    const row = entry.entry(201, { version: 1 }, 1)
    const read = vi.fn(async (key: string) =>
      key === entry.key ? row : undefined,
    )
    expect(await prepare(id, { b: 2, a: 1 }, authorized, read)).toEqual({
      kind: 'replay',
      statusCode: 201,
      response: { version: 1 },
    })
    await expect(prepare(id, { a: 2 }, authorized, read)).rejects.toThrow(
      'IDEMPOTENCY_KEY_CONFLICT',
    )
    expect(
      (
        await prepare(
          id,
          { a: 1 },
          async () => ({ accountId: 'B', scopeId: '123' }),
          read,
        )
      ).kind,
    ).toBe('new')
    read.mockClear()
    await expect(
      prepare(
        id,
        { a: 1 },
        () => {
          throw Error('forbidden')
        },
        read,
      ),
    ).rejects.toThrow('forbidden')
    expect(read).not.toHaveBeenCalled()
  })
})

describe('formal and demo outcomes', () => {
  test('T-04 strict cannot downgrade', () => {
    expect(() =>
      lock(issue, a, description, undefined, initial(), 'DEMO_SANDBOX'),
    ).toThrow('DEMO_DOWNGRADE_FORBIDDEN')
    const x = access()
    x.config.demoModeEnabled = false
    expect(() =>
      lock(issue, x, description, undefined, undefined, 'DEMO_SANDBOX'),
    ).toThrow('DEMO_DOWNGRADE_FORBIDDEN')
  })
  test('T-05 demo stays watermarked and cannot pass Done', () => {
    const { state, run } = sent(build(initial(true)))
    const pass = verdict(state, run, a, result(run), { panel: true })
    expect(pass.state.lifecycleState).toBe('DEMO_LOGICAL_VERIFIED')
    expect(pass.state.activeApproval).toBeNull()
    expect(gateAllows(pass.state, issue, description, {})).toBe(false)
    expect(record(pass.state, a, description, [pass.run]).markdown).toContain(
      'NON-AUTHORITATIVE',
    )
  })
  test('T-06, T-11 authoritative gate checks both live and transition edits', () => {
    const { state, run } = passed()
    expect(gateAllows(state, issue, description, {})).toBe(true)
    expect(gateAllows(state, issue, description, { description: null })).toBe(
      false,
    )
    expect(gateAllows(state, issue, 'changed', {})).toBe(false)
    expect(
      gateAllows(initial(), issue, description, {
        agentproof_projection: { readyForDone: true },
      }),
    ).toBe(false)
    expect(
      gateAllows({ ...state, activeApproval: null }, issue, description, {}),
    ).toBe(false)
    expect(record(state, b, description, [run]).markdown).toContain(
      'E2: Independently Reproduced',
    )
    expect(() => record(state, b, 'changed', [run])).toThrow(
      'RECORD_UNAVAILABLE',
    )
    const amended = lock(issue, a, description, undefined, state)
    expect(amended.historicalApprovals[0].invalidatedReason).toBe(
      'CONTRACT_AMENDED',
    )
    expect(amended.activeApproval).toBeNull()
  })
  test('T-10 stale run, hash, version, or commit cannot count', () => {
    const { state, run } = sent()
    for (const changed of [
      { runId: 'old' },
      { runNumber: 2 },
      { contractHash: digest('old') },
      { contractVersion: 0 },
      { gitCommitSha: 'b'.repeat(40) },
    ]) {
      expect(() =>
        verdict(state, run, b, { ...result(run), ...changed }, { panel: true }),
      ).toThrow('STALE_RUN_VERDICT')
    }
  })
  test('T-12 move requires destination access and invalidates approval', () => {
    const s = passed().state,
      i = { ...issue, projectId: '99', projectKey: 'NEW', issueKey: 'NEW-2' }
    expect(() => resolveMove(s, i, a)).toThrow('UNAUTHORIZED_JIRA_PERMISSION')
    const x = access()
    x.actor.projectId = x.config.projectId = i.projectId
    const moved = resolveMove(s, i, x)
    expect(moved.lifecycleState).toBe('CONTRACT_LOCKED')
    expect(moved.activeApproval).toBeNull()
    expect(moved.historicalApprovals[0].invalidatedReason).toBe('PROJECT_MOVED')
    expect(gateAllows(s, i, description, {})).toBe(false)
  })
  test('T-13 fabricated digest is E1 only, malformed PASS fails', () => {
    const { state, run } = sent()
    expect(state.lifecycleState).toBe('AWAITING_INDEPENDENT_VERIFICATION')
    expect(gateAllows(state, issue, description, {})).toBe(false)
    const v = result(run)
    for (const patch of [
      { verdicts: [] },
      { verdicts: [v.verdicts[0], v.verdicts[0]] },
      { reproductionExitCode: 1 },
      { reproductionSummary: 'short' },
    ])
      expect(() =>
        verdict(state, run, b, { ...v, ...patch }, { panel: true }),
      ).toThrow('INCOMPLETE_E2_VERDICT')
    v.verdicts[0].status = 'FAIL'
    const failed = verdict(state, run, b, v, { panel: true })
    expect(failed.state.lifecycleState).toBe('CHANGES_REQUESTED')
    expect(failed.state.outbox[0].reqId).toBe('REQ-1')
  })
  test('T-17 five failed attempts escalate and close leases', () => {
    let s = initial()
    for (let n = 1; n <= 5; n++) {
      const claim = build(s)
      const failed = sent(claim, {
        ...delivery(claim),
        testsSkipped: 1,
        testOutputExcerpt: 'TODO',
      })
      expect(failed.run.precheckFindings).toEqual([
        'INVALID_TEST_EVIDENCE',
        'PREMATURE_STOP_DETECTED',
      ])
      s = failed.state
      expect(s.remediationAttempts).toBe(n)
      expect(s.activeLease).toBeNull()
    }
    expect(s.escalationReport?.unresolvedReqs).toHaveLength(2)
    expect(() => build(s)).toThrow('RETRY_LIMIT_ESCALATED')
  })
})

test('T-14 and T-15 ambiguous dispatch cannot become a blind retry', () => {
  const s = build()
  const item = sent(s, { ...delivery(s), exitCode: 1 }).state.outbox[0]
  const dispatch = reconcile(item, { kind: 'dispatch' }, 100)
  expect(reconcile(dispatch, { kind: 'rejected', http: 403 }, 101).status).toBe(
    'FAILED_RECOVERABLE',
  )
  expect(reconcile(dispatch, { kind: 'rejected', http: 503 }, 101).status).toBe(
    'UNKNOWN',
  )
  expect(reconcile(dispatch, { kind: 'expire' }, 120099)).toBe(dispatch)
  const unknown = reconcile(dispatch, { kind: 'expire' }, 120100)
  const empty = (keys: string[] = []) => ({ kind: 'poll' as const, keys })
  const first = reconcile(unknown, empty(), 120101)
  expect(() => reconcile(first, { kind: 'dispatch' }, 120102)).toThrow(
    'INVALID_OUTBOX_TRANSITION',
  )
  expect(
    reconcile(first, { ...empty(['FIX-101']), confirmedKey: 'FIX-101' }, 120102)
      .subTaskKey,
  ).toBe('FIX-101')
  expect(reconcile(first, empty(['FIX-101', 'FIX-102']), 120102).status).toBe(
    'RECONCILIATION_ANOMALY',
  )
  expect(
    reconcile(reconcile(first, empty(), 120102), empty(), 120103).status,
  ).toBe('MANUAL_RECOVERY_REQUIRED')
})

import {
  authorizeRemediation,
  authorizeConfig,
} from '../src/services/authzService'
test('T-03 browse cannot change project policy or dispatch remediation', () => {
  const x = access('B')
  x.actor.permissions = { BROWSE_PROJECTS: true }
  expect(() => authorizeRemediation(initial(), x)).toThrow('CREATE_ISSUES')
  expect(() => authorizeConfig(x, 1)).toThrow('ADMINISTER_PROJECTS')
  expect(() => authorizeConfig(a, 0)).toThrow('CONCURRENT_STATE_CONFLICT')
})
test('records reject a verdict whose binding differs from stored E1', () => {
  const { state, run } = passed()
  const wrong = { ...run, verdict: { ...run.verdict!, runNumber: 42 } }
  expect(() => record(state, b, description, [wrong])).toThrow(
    'STALE_RUN_VERDICT',
  )
  const fail = { ...run, verdict: { ...run.verdict!, reproductionExitCode: 1 } }
  expect(() => record(state, b, description, [fail])).toThrow(
    'INCOMPLETE_E2_VERDICT',
  )
})
test('duplicate requirements and nonzero test runs are not evidence of complete delivery', () => {
  const state = build()
  const d = delivery(state)
  d.requirementProofs[1] = d.requirementProofs[0]
  d.exitCode = 2
  const rejected = sent(state, d)
  expect(rejected.run.precheckFindings).toEqual([
    'MISSING_REQUIREMENT_COVERAGE',
    'INVALID_TEST_EVIDENCE',
  ])
  expect(state.latestRunNumber).toBe(0)
  expect(state.activeLease).not.toBeNull()
})
test('outbox grouping and historical approval bounds', () => {
  const req = Array.from({ length: 25 }, (_, i) => ({
    reqId: 'REQ-' + (i + 1),
    description: 'Validate case ' + i,
  }))
  const state = build(lock(issue, a, description, req))
  const fail = sent(state, { ...delivery(state), exitCode: 1 })
  expect(fail.state.outbox).toHaveLength(10)
  expect(fail.state.outbox[9].reqId).toContain('REQ-25')
  const { state: verified } = passed()
  verified.historicalApprovals = Array.from({ length: 20 }, (_, i) => ({
    ...verified.activeApproval!,
    runNumber: i + 10,
    invalidatedReason: 'CONTRACT_AMENDED',
  }))
  const updated = lock(issue, a, description, undefined, verified)
  expect(updated.historicalApprovals).toHaveLength(20)
  expect(updated.historicalApprovals[0].runNumber).toBe(11)
})

test('AP-R01 all nonterminal and manual earlier dispatch states veto the active approval', () => {
  const { state } = passed()
  const rejected = sent(build(), { ...delivery(build()), exitCode: 1 })
  state.latestRunNumber = state.activeApproval!.runNumber = 2
  for (const status of [
    'PENDING',
    'DISPATCHING',
    'UNKNOWN',
    'FAILED_RECOVERABLE',
    'RECONCILIATION_ANOMALY',
    'MANUAL_RECOVERY_REQUIRED',
  ] as const) {
    state.outbox = [{ ...rejected.state.outbox[0], status }]
    expect(gateAllows(state, issue, description, {}), status).toBe(false)
  }
  state.outbox = [
    { ...rejected.state.outbox[0], status: 'CREATED', subTaskKey: 'AP-2' },
  ]
  expect(gateAllows(state, issue, description, {})).toBe(true)
  state.outbox[0].projectId = '99'
  expect(gateAllows(state, issue, description, {})).toBe(false)
})
test('AP-R04 maximum policy retains every failed requirement within fifty dispatches', () => {
  const x = access()
  x.config.maxRemediationAttempts = 10
  const rows = Array.from({ length: 25 }, (_, i) => ({
    reqId: 'REQ-' + (i + 1),
    description: 'case ' + i,
  }))
  let s = lock(issue, x, description, rows)
  for (let n = 1; n <= 10; n++) {
    const claimed = build(s)
    s = submit(claimed, x, 'lease-b', {
      ...delivery(claimed),
      exitCode: 1,
    }).state
    if (n < 10)
      expect(
        s.outbox
          .filter((o) => o.runNumber === n)
          .flatMap((o) => o.reqId.split(',')),
      ).toEqual(rows.map((r) => r.reqId))
    expect(s.outbox.length).toBeLessThanOrEqual(50)
  }
  expect(s.lifecycleState).toBe('ESCALATED')
  expect(lock(issue, x, description, rows, s).outbox).toEqual([])
})
