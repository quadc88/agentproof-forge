import { readFileSync } from 'node:fs'
import { test, expect, vi } from 'vitest'
import renderer, { act } from 'react-test-renderer'
const { render, invoke } = vi.hoisted(() => ({
  render: [],
  invoke: vi.fn(),
}))
vi.mock('@forge/bridge', () => ({ invoke }))
vi.mock('@forge/react', () => ({
  default: { render: (element) => render.push(element) },
  ...Object.fromEntries(
    'Stack Button Text Heading Textfield Label Checkbox Lozenge Frame Inline Link'
      .split(' ')
      .map((k) => [k, k]),
  ),
}))
await import('../src/projectBoard')
await import('../src/issuePanel')
async function mount(index, result) {
  invoke.mockReset().mockResolvedValue({ body: result })
  let view
  await act(async () => {
    view = renderer.create(render[index])
  })
  expect(invoke).toHaveBeenCalledWith(index ? 'status' : 'board', undefined)
  return view
}
test('policy saves versioned IDs and hides editor on loss of administration', async () => {
  const view = await mount(0, { admin: true, items: [] })
  const field = (id) => view.root.findByProps({ id }).props
  await act(async () => {
    field('builderAccountIds').onChange({ target: { value: 'a, b' } })
  })
  await act(async () => {
    field('verifierAccountIds').onChange({ target: { value: 'b' } })
    view.root.findByType('Checkbox').props.onChange()
  })
  invoke
    .mockResolvedValueOnce({})
    .mockResolvedValue({ admin: false, items: [] })
  await act(async () =>
    view.root.findByProps({ appearance: 'primary' }).props.onClick(),
  )
  expect(invoke).toHaveBeenCalledWith('config', {
    builderAccountIds: ['a', 'b'],
    verifierAccountIds: ['b'],
    contractAdminAccountIds: [],
    demoModeEnabled: true,
    maxRemediationAttempts: 5,
    expectedVersion: 0,
    idempotencyKey: expect.stringMatching(/^[a-f0-9-]{36}$/),
  })
  expect(view.root.findAllByType('Textfield')).toHaveLength(0)
})
test('panel distinguishes untracked from failed access', async () => {
  const view = await mount(1, { error: 'UNINITIALIZED' })
  expect(JSON.stringify(view.toJSON())).toContain('No acceptance contract yet.')
  invoke.mockRejectedValueOnce(new Error('private'))
  await act(async () => view.root.findByType('Button').props.onClick())
  expect(JSON.stringify(view.toJSON())).toContain(
    'Unable to verify current access',
  )
  expect(JSON.stringify(view.toJSON())).not.toMatch(/private|No acceptance/)
})
test('demo export shows warning and drift removes copy and review', async () => {
  const state = {
    contract: { version: 1, requirements: [] },
    latestRun: { contractVersion: 1 },
    outbox: [],
    sideEffectOutbox: [],
    protectionMode: 'DEMO_SANDBOX',
    lifecycleState: 'DEMO_LOGICAL_VERIFIED',
  }
  const view = await mount(1, state)
  expect(view.root.findByType('Frame').props.resource).toBe('copy')
  expect(JSON.stringify(view.toJSON())).toContain('cannot unlock Done')
  invoke.mockResolvedValue({ ...state, canReview: true, contractDrift: true })
  await act(async () => view.root.findByType('Button').props.onClick())
  expect(view.root.findAllByType('Frame')).toHaveLength(0)
  expect(JSON.stringify(view.toJSON())).toContain('Requirements changed')
  expect(JSON.stringify(view.toJSON())).not.toContain('Report independent')
})

// Reconstruct panel inputs from archived Git and export data. The bridge and UI Kit are simulated.
test.each(['strict', 'demo'])(
  '%s panel aligns all three requirement rows and review results by ID',
  async (mode) => {
    const dir = 'evidence/live-tests/development/'
    const { json } = JSON.parse(readFileSync(dir + mode + '-export.json'))
    const report = JSON.parse(
      readFileSync(dir + mode + '-git.jsonl', 'utf8').split('\n')[0],
    )
    const fixture = JSON.parse(
      readFileSync(
        'evidence/platform-probe/hg1/agentproof-v121-' +
          (mode === 'demo' ? 'demo' : 'security') +
          '.json',
      ),
    )
    const requirements = fixture.requirements.map((description, index) => ({
      description,
      reqId: 'REQ-' + (index + 1),
    }))
    const proofs = JSON.parse(report.requirementProofsJson)
    const version = json.proof.contractVersion
    expect(report.gitCommitSha).toBe(json.proof.gitCommitSha)
    const view = await mount(1, {
      contract: { version, requirements },
      latestRun: {
        ...report,
        contractVersion: version,
        requirementProofs: [...proofs].reverse(),
        verdict: { verdicts: json.history.at(-1).verdicts },
      },
      protectionMode: mode === 'demo' ? 'DEMO_SANDBOX' : 'STRICT_AUTHENTICATED',
      lifecycleState:
        mode === 'demo' ? 'DEMO_LOGICAL_VERIFIED' : 'VERIFIED_READY_FOR_DONE',
      gateStatus: mode === 'demo' ? 'BLOCKED' : 'CLEAR',
      trustLevel: mode === 'demo' ? 'LOGICAL_SEPARATION_ONLY' : 'E2',
      outbox: json.trace,
      sideEffectOutbox: [],
      canReview: false,
    })
    const labels = view.root
      .findAllByType('Text')
      .map((n) => n.children.join(''))
    for (const { reqId, description } of requirements) {
      const idx = labels.indexOf(reqId + ' · ' + description)
      expect(idx).toBeGreaterThanOrEqual(0)
      expect(labels[idx + 1]).toBe(
        'Builder · ' + proofs.find((p) => p.reqId === reqId).note,
      )
      expect(labels[idx + 2]).toBe('Review · PASS')
    }
    expect(labels.some((t) => t.includes('cannot unlock Done'))).toBe(
      mode === 'demo',
    )
    expect(view.root.findAllByType('Frame')).toHaveLength(1)
    expect(view.root.findAllByType('Textfield')).toHaveLength(0)
  },
)
test('creation, closure, permission and E2 remain distinct', async () => {
  const view = await mount(1, {
    contract: { requirements: [], version: 2 },
    lifecycleState: 'VERIFIED_READY_FOR_DONE',
    trustLevel: 'E2',
    gateStatus: 'BLOCKED',
    blockingReasons: ['Earlier dispatch unresolved'],
    outbox: ['AP-2', 'AP-3'].map((k) => ({
      remediationId: k,
      subTaskKey: k,
      status: 'CREATED',
    })),
    jira: { 'AP-2': { name: 'Backlog', done: false } },
    sideEffectOutbox: [{ kind: 'CLOSE_SUBTASK', status: 'FAILED_NONBLOCKING' }],
  })
  const text = JSON.stringify(view.toJSON())
  for (const phrase of [
    'E2',
    'Earlier dispatch unresolved',
    'Status unavailable',
    'Still open',
    'Check Jira manually',
    'permission not confirmed',
  ])
    expect(text).toContain(phrase)
  expect(view.root.findByType('Link').props.href).toBe('/browse/AP-2')
  expect(view.root.findAllByType('Frame')).toHaveLength(0)
})
test('Control Tower shows a bounded page, creation and side effects with no policy controls for viewers', async () => {
  const view = await mount(0, {
    admin: false,
    items: [
      {
        issueId: '10',
        issueKey: 'AP-1',
        mode: 'DEMO_SANDBOX',
        lifecycleState: 'DEMO_LOGICAL_VERIFIED',
        gateStatus: 'BLOCKED',
        blockingReasons: ['Demo evidence cannot authorize Done.'],
        open: 0,
        created: 3,
        failedEffects: 3,
      },
    ],
  })
  const text = JSON.stringify(view.toJSON())
  for (const phrase of [
    'DEMO',
    'Pending Jira creation',
    'Failed follow-up actions',
    'Demo evidence cannot authorize Done',
    'Creation does not confirm closure',
  ])
    expect(text).toContain(phrase)
  expect(view.root.findAllByType('Textfield')).toHaveLength(0)
})
