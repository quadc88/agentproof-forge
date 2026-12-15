import api, { route, type Response } from '@forge/api'
import { ProtocolError, requireThat } from '../core/guards'
import type {
  Access,
  Actor,
  Config,
  Issue,
  Permission,
} from '../types/protocol'
import { authorize } from './authzService'

async function get(path: ReturnType<typeof route>) {
  let response: Response
  try {
    response = await api.asUser().requestJira(path)
  } catch (error) {
    if (
      error instanceof Error &&
      ['NEEDS_AUTHENTICATION_ERR', 'AuthenticationError'].includes(error.name)
    )
      throw new ProtocolError(403, 'FORGE_USER_CONSENT_REQUIRED')
    throw new ProtocolError(503, 'JIRA_REQUEST_FAILED')
  }
  if (response.status === 401 || response.status === 403)
    throw new ProtocolError(403, 'FORGE_USER_CONSENT_REQUIRED')
  if (response.status === 404)
    throw new ProtocolError(403, 'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS')
  requireThat(response.ok, 'JIRA_REQUEST_FAILED', 503)
  return response.json()
}
const id = (s: unknown): s is string =>
  typeof s === 'string' && /^[1-9][0-9]{0,29}$/.test(s)
function flags(data: unknown, keys: Permission[]) {
  const result: Actor['permissions'] = {}
  const raw = data as {
    permissions?: Record<string, { havePermission?: boolean }>
  }
  for (const key of keys) {
    const grant = raw?.permissions?.[key]?.havePermission
    requireThat(
      typeof grant === 'boolean',
      'UNAUTHORIZED_JIRA_PERMISSION ' + key,
      403,
    )
    result[key] = grant
  }
  return result
}

// The caller supplies the Forge function context separately from the action payload.
// Even a replay or a read of project configuration must follow this resolution.
export async function resolveAccess(
  context: { accountId?: string },
  key: string,
  now: number,
  loadConfig: (projectId: string) => Promise<Config | undefined>,
) {
  const accountId = context?.accountId
  requireThat(
    accountId && typeof accountId === 'string' && accountId.trim(),
    'UNAUTHORIZED_JIRA_PERMISSION',
    403,
  )
  requireThat(
    typeof key === 'string' &&
      /^(?:[A-Z][A-Z0-9_]{0,29}-)?[1-9][0-9]{0,29}$/.test(key),
  )
  const data = await get(
    route`/rest/api/3/issue/${key}?fields=project,summary,description,status,issuetype`,
  )
  const project = data?.fields?.project
  requireThat(
    id(data?.id) &&
      id(project?.id) &&
      typeof data.key === 'string' &&
      typeof project.key === 'string',
    'JIRA_REQUEST_FAILED',
    503,
  )
  const issue: Issue = {
    issueId: data.id,
    issueKey: data.key,
    projectId: project.id,
    projectKey: project.key,
  }
  const { issueId, projectId, projectKey } = issue
  const perIssue = flags(
    await get(
      route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=BROWSE_PROJECTS,EDIT_ISSUES,TRANSITION_ISSUES`,
    ),
    ['BROWSE_PROJECTS', 'EDIT_ISSUES', 'TRANSITION_ISSUES'],
  )
  requireThat(
    perIssue.BROWSE_PROJECTS,
    'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS',
    403,
  )
  const perProject = flags(
    await get(
      route`/rest/api/3/mypermissions?projectId=${projectId}&permissions=CREATE_ISSUES,ADMINISTER_PROJECTS`,
    ),
    ['CREATE_ISSUES', 'ADMINISTER_PROJECTS'],
  )
  const config = (await loadConfig(projectId)) ?? {
    projectId,
    projectKey,
    builderAccountIds: [],
    verifierAccountIds: [],
    contractAdminAccountIds: [],
    demoModeEnabled: false,
    maxRemediationAttempts: 5,
    version: 0,
  }
  const access: Access = {
    actor: {
      accountId,
      issueId,
      projectId,
      permissions: { ...perIssue, ...perProject },
    },
    config,
    now,
  }
  authorize(issue, access)
  return { issue, access, description: data.fields.description as unknown }
}
