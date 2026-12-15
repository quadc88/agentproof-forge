import Resolver from '@forge/resolver'
import {
  boundary,
  configure,
  listProject,
  operate,
  operations,
} from './mcpActions'
import { requireThat } from './core/guards'
import { store } from './services/entityStore'

const resolver = new Resolver()
for (const name of ['status', 'review', 'record', 'board', 'config']) {
  resolver.define(name, ({ context, payload }) =>
    boundary(async () => {
      const { accountId, extension } = context
      if (name === 'board' || name === 'config') {
        const projectKeyOrId = extension.project?.id
        requireThat(projectKeyOrId)
        return name === 'board'
          ? listProject({ projectKeyOrId }, { accountId }, true)
          : configure({ ...payload, projectKeyOrId }, { accountId })
      }
      const issueKeyOrId = extension.issue?.id
      requireThat(issueKeyOrId)
      return operate(
        operations[name === 'review' ? 5 : name === 'record' ? 7 : 1],
        { ...payload, issueKeyOrId },
        { accountId },
        store,
        true,
      )
    }),
  )
}
const resolve = resolver.getDefinitions()

// Reject a missing trusted principal before dispatch, including on cache hits.
export async function handler(...args: Parameters<typeof resolve>) {
  const [request, runtime] = args
  const principal = runtime?.principal as { accountId?: unknown } | undefined
  if (typeof principal?.accountId !== 'string' || !principal.accountId.trim())
    return { statusCode: 403, error: 'UNAUTHORIZED_JIRA_PERMISSION' }
  if (
    !['status', 'review', 'record', 'board', 'config'].includes(
      request.call.functionKey,
    )
  )
    return { statusCode: 400, error: 'INVALID_INPUT' }
  return resolve(...args)
}
