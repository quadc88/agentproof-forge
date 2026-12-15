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
export const handler = resolver.getDefinitions()
