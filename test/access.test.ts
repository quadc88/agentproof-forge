import { expect, test, vi, beforeEach } from 'vitest'
const user = vi.hoisted(() => ({ requestJira: vi.fn() }))
vi.mock('@forge/api', () => ({
  default: { asUser: () => user },
  route: String.raw,
}))
import { resolveAccess } from '../src/services/jiraClient'
import { canLock } from '../src/services/authzService'
const actor = { accountId: 'caller' }
const load = vi.fn(async (_projectId: string) => undefined)
const ok = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => data,
})
const issue = ok({
  id: '111',
  key: 'NEW-9',
  fields: { description: null, project: { id: '222', key: 'NEW' } },
})
const reply = (key: string) => ({ havePermission: key === 'BROWSE_PROJECTS' })
const perms = ok({
  permissions: Object.fromEntries(
    [
      'BROWSE_PROJECTS',
      'EDIT_ISSUES',
      'TRANSITION_ISSUES',
      'CREATE_ISSUES',
      'ADMINISTER_PROJECTS',
    ].map((k) => [k, reply(k)]),
  ),
})
beforeEach(() => {
  user.requestJira.mockReset()
  load.mockClear()
})
test('T-16 blocked Jira access prevents every storage read', async () => {
  user.requestJira
    .mockResolvedValueOnce(issue)
    .mockResolvedValueOnce(
      ok({
        permissions: {
          BROWSE_PROJECTS: { havePermission: false },
          EDIT_ISSUES: { havePermission: true },
          TRANSITION_ISSUES: { havePermission: true },
        },
      }),
    )
  await expect(resolveAccess(actor, 'APTEST-1', 1, load)).rejects.toThrow(
    'BROWSE_PROJECTS',
  )
  expect(load).not.toHaveBeenCalled()
})
test.each([401, 403])(
  'consent error %i never retries as app',
  async (status) => {
    user.requestJira.mockResolvedValueOnce({ status, ok: false })
    await expect(resolveAccess(actor, 'APTEST-2', 1, load)).rejects.toThrow(
      'FORGE_USER_CONSENT_REQUIRED',
    )
    expect(user.requestJira).toHaveBeenCalledTimes(1)
    expect(load).not.toHaveBeenCalled()
  },
)
test('T-03 uses immutable IDs and empty default roles after Jira resolution', async () => {
  user.requestJira.mockResolvedValueOnce(issue).mockResolvedValue(perms)
  const resolved = await resolveAccess(actor, 'OLD-1', 1, load)
  expect(user.requestJira.mock.calls[1][0]).toContain('issueId=111')
  expect(user.requestJira.mock.calls[2][0]).toContain('projectId=222')
  expect(load).toHaveBeenCalledWith('222')
  expect(resolved.access.actor.accountId).toBe('caller')
  expect(resolved.access.config.verifierAccountIds).toEqual([])
  expect(() => canLock(resolved.issue, resolved.access)).toThrow('EDIT_ISSUES')
})
