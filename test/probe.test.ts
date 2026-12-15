import { readFileSync, readdirSync } from 'node:fs'
import { parse } from 'yaml'
import { expect, test, vi } from 'vitest'
import { bounded, digest, matches } from '../src/checks'

const mocks = vi.hoisted(() => ({ requestJira: vi.fn(), entity: vi.fn() }))
vi.mock('@forge/api', () => ({
  default: { asUser: () => mocks },
  getAppContext: () => ({ environmentType: 'DEVELOPMENT' }),
  route: String.raw,
}))
vi.mock('@forge/kvs', () => ({ kvs: { entity: mocks.entity } }))
import * as handlers from '../src/index'

const doc = { type: 'doc', content: [{ text: 'test' }] }
const fixture = {
  projectId: '12',
  descriptionHash: digest(doc),
  allowFixture: true,
  version: 1,
  winner: 'left',
  samples: [],
  details: { nested: { enabled: true } },
}

test('description key order is stable, live and transition drift each deny', () => {
  expect(
    matches(fixture, '12', { content: doc.content, type: 'doc' }, {}),
  ).toBe(true)
  expect(matches(fixture, '12', null, {})).toBe(false)
  expect(matches(fixture, '12', doc, { description: null })).toBe(false)
  expect(
    matches(fixture, '12', doc, { description: { ...doc, content: [] } }),
  ).toBe(false)
  expect(matches(fixture, '13', doc, {})).toBe(false)
  expect(matches({ ...fixture, allowFixture: false }, '12', doc, {})).toBe(
    false,
  )
})
test('UTF-8 ceiling includes JSON quotes', () => {
  expect(bounded('a'.repeat(179998))).toHaveLength(179998)
  expect(() => bounded('é'.repeat(90000))).toThrow('ENTITY_SIZE_LIMIT_EXCEEDED')
})
test('missing identity cannot reach Jira', async () => {
  await expect(
    handlers.permissions({ issueKeyOrId: 'AP-1' }, {}),
  ).rejects.toThrow('FORBIDDEN')
  expect(mocks.requestJira).not.toHaveBeenCalled()
})
test('browse-only permission flags stop the race before storage', async () => {
  const reply = (value: unknown) => ({
    ok: true,
    status: 200,
    json: async () => value,
  })
  const permissions = Object.fromEntries(
    [
      'BROWSE_PROJECTS',
      'EDIT_ISSUES',
      'TRANSITION_ISSUES',
      'CREATE_ISSUES',
      'ADMINISTER_PROJECTS',
    ].map((k) => [k, { havePermission: k === 'BROWSE_PROJECTS' }]),
  )
  mocks.requestJira
    .mockResolvedValueOnce(
      reply({ id: '1', fields: { project: { id: '12' }, description: doc } }),
    )
    .mockResolvedValue(reply({ permissions }))
  await expect(
    handlers.race(
      { issueKeyOrId: 'AP-1', mode: 'BASELINE' },
      { accountId: 'B' },
    ),
  ).rejects.toThrow('ADMINISTER_PROJECTS')
  expect(mocks.entity).not.toHaveBeenCalled()
})
test('validator denies read failure', async () => {
  mocks.entity.mockReturnValue({
    get: async () => {
      throw Error('storage')
    },
  })
  expect(
    (await handlers.gate({ issue: { id: '1' }, modifiedFields: {} })).result,
  ).toBe(false)
})

const manifest = parse(readFileSync('probe/manifest.yml', 'utf8'))
function audit(m: typeof manifest) {
  expect(Object.keys(m).sort()).toEqual([
    'app',
    'environment',
    'modules',
    'permissions',
  ])
  expect(m.permissions).toEqual({ scopes: ['read:jira-work', 'storage:app'] })
  expect(m.app).not.toHaveProperty('licensing')
  expect(m.app.compatibility).toEqual({ jira: { required: true } })
  expect(m.app.rovo.tag).toBe('apforge')
  expect(m.app.rovo.description.length).toBeGreaterThan(0)
  expect(m.app.rovo.description.length).toBeLessThanOrEqual(100)
  expect(m.app.rovo.keywords.join('').length).toBeLessThanOrEqual(50)
  const modules = m.modules
  const tools = ['probe-permissions', 'probe-race']
  expect(modules['rovo:mcp']).toEqual([
    { key: 'agentproof-mcp', name: expect.any(String), tools },
  ])
  expect(modules.action.map((a: { key: string }) => a.key)).toEqual(tools)
  for (const action of modules.action) {
    const words = action.description.trim().split(/\s+/).length
    expect(words).toBeGreaterThanOrEqual(40)
    expect(words).toBeLessThanOrEqual(85)
    expect(action.description.length).toBeLessThanOrEqual(255)
  }
  for (const mod of [...modules.action, ...modules['jira:workflowValidator']]) {
    const fn = modules.function.find(
      (f: { key: string }) => f.key === mod.function,
    )
    expect(fn.handler).toBe('index.' + mod.function)
    expect(handlers).toHaveProperty(mod.function, expect.any(Function))
  }
}
test('T-19 probe subset only: approved tag, two actions, wiring and egress', () =>
  audit(manifest))
test('reject injected external access, licensing, remotes and providers', () => {
  for (const patch of [
    { remotes: [] },
    { providers: {} },
    { permissions: { ...manifest.permissions, external: { fetch: {} } } },
    { app: { ...manifest.app, licensing: { enabled: true } } },
  ])
    expect(() => audit({ ...manifest, ...patch })).toThrow()
})
test('no Forge LLM imports or dependencies', () => {
  for (const path of [
    'package.json',
    ...readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.[cm]?[jt]sx?$/.test(f))
      .map((f) => 'src/' + f),
  ])
    expect(readFileSync(path, 'utf8')).not.toMatch(/@forge\/llm/i)
})

test('development manifest differs only by the temporary metadata omission', () => {
  const expected = structuredClone(manifest)
  delete expected.app.rovo
  expect(parse(readFileSync('probe/manifest.dev.yml', 'utf8'))).toEqual(
    expected,
  )
})

test('the probe keeps the frozen runtime and interpolates the registered identity', () => {
  expect(manifest.app.runtime.name).toBe('nodejs22.x')
  expect(manifest.app.id).toBe('${FORGE_APP_ID}')
  expect(manifest.environment.variables).toContain('FORGE_APP_ID')
})

test('validator normalizes numeric Jira IDs and rejects unsafe numbers', async () => {
  const get = vi.fn().mockResolvedValue(undefined)
  mocks.entity.mockReturnValue({ get })
  expect((await handlers.gate({ issue: { id: 66400 } })).result).toBe(true)
  expect(get).toHaveBeenCalledWith('66400')
  for (const id of [-1, 1.25, Number.MAX_SAFE_INTEGER + 1]) {
    expect((await handlers.gate({ issue: { id } })).result).toBe(false)
  }
  expect(get).toHaveBeenCalledTimes(1)
})
test('backend principal only, conflicting identities rejected', async () => {
  const { principal } = await import('../src/principal')
  expect(principal({ principal: { accountId: 'A' } })).toBe('A')
  expect(
    principal({ accountId: 'B', principal: { accountId: 'A' } }),
  ).toBeUndefined()
  expect(principal({ principal: { accountId: ' ' } })).toBeUndefined()
})
