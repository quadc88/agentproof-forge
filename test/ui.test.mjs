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
    'Stack Button Text Heading Textfield Label Checkbox Lozenge Frame Inline'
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
