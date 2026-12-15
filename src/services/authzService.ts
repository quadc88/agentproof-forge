import type { Access, Issue, Permission, Role, State } from '../types/protocol'
import { requireThat } from '../core/guards'

export function authorize(i: Issue, x: Access, ...required: Permission[]) {
  const { actor: a, config: c } = x
  requireThat(
    a.accountId?.trim() &&
      a.issueId === i.issueId &&
      a.projectId === i.projectId &&
      c.projectId === i.projectId,
    'UNAUTHORIZED_JIRA_PERMISSION',
    403,
  )
  requireThat(Number.isSafeInteger(x.now) && x.now >= 0)
  for (const key of ['BROWSE_PROJECTS' as const, ...required])
    requireThat(
      a.permissions[key] === true,
      'UNAUTHORIZED_JIRA_PERMISSION ' + key,
      403,
    )
}
export function canLock(i: Issue, x: Access) {
  authorize(i, x, 'EDIT_ISSUES')
  requireThat(
    x.actor.permissions.ADMINISTER_PROJECTS === true ||
      x.config.contractAdminAccountIds.includes(x.actor.accountId),
    'UNAUTHORIZED_AGENTPROOF_ROLE',
    403,
  )
}
export function role(s: State, x: Access, r: Role, submitter?: string) {
  authorize(s, x)
  requireThat(r === 'builder' || r === 'verifier')
  const allowed =
    r === 'builder' ? x.config.builderAccountIds : x.config.verifierAccountIds
  requireThat(allowed.length, 'ROLE_NOT_CONFIGURED', 403)
  if (r === 'verifier' && s.protectionMode === 'STRICT_AUTHENTICATED') {
    requireThat(
      submitter && submitter !== x.actor.accountId,
      'SELF_CERTIFICATION_FORBIDDEN',
      403,
    )
  }
  requireThat(
    allowed.includes(x.actor.accountId),
    'UNAUTHORIZED_AGENTPROOF_ROLE',
    403,
  )
}

export function authorizeRemediation(s: State, x: Access) {
  authorize(s, x, 'CREATE_ISSUES')
  const { actor, config } = x
  requireThat(
    actor.permissions.ADMINISTER_PROJECTS === true ||
      config.builderAccountIds.includes(actor.accountId) ||
      config.verifierAccountIds.includes(actor.accountId),
    'UNAUTHORIZED_AGENTPROOF_ROLE',
    403,
  )
}

export function authorizeConfig(x: Access, expectedVersion: number) {
  const { actor, config } = x
  requireThat(
    actor.accountId?.trim() &&
      actor.projectId === config.projectId &&
      actor.permissions.ADMINISTER_PROJECTS === true,
    'UNAUTHORIZED_JIRA_PERMISSION ADMINISTER_PROJECTS',
    403,
  )
  requireThat(
    expectedVersion === config.version,
    'CONCURRENT_STATE_CONFLICT',
    409,
  )
}
