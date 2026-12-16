import type { Access, Role, Run, State } from '../types/protocol'
import { requireThat, entity, safeText } from '../core/guards'
import { authorize, role } from './authzService'

export function latest(s: State, run?: Run): asserts run is Run {
  requireThat(
    run &&
      run.issueId === s.issueId &&
      run.projectId === s.projectId &&
      run.runNumber === s.latestRunNumber &&
      run.contractVersion === s.contract.version &&
      run.contractHash === s.contract.contractHash &&
      !run.verdict,
    'STALE_RUN_VERDICT',
    409,
  )
}
export function held(s: State, x: Access, r: Role, id: string) {
  const l = s.activeLease
  requireThat(
    l &&
      l.leaseId === id &&
      l.role === r &&
      l.holderAccountId === x.actor.accountId,
    'LEASE_MISMATCH',
    409,
  )
  requireThat(x.now <= l.expiresAt, 'LEASE_EXPIRED', 409)
  return l
}
// The adapter generates a fresh random ID for CLAIM. RENEW/RELEASE use the caller's presented ID.
export function lease(
  s: State,
  x: Access,
  action: 'CLAIM' | 'RENEW' | 'RELEASE',
  r: Role,
  id: string,
  run?: Run,
  ttl = 900,
  label = '',
) {
  authorize(s, x)
  requireThat(!s.requiresRelock, 'STALE_CONTRACT_VERSION', 409)
  requireThat(typeof id === 'string' && id.trim())
  const l = s.activeLease
  if (action === 'RELEASE') {
    requireThat(
      l &&
        l.leaseId === id &&
        l.role === r &&
        (l.holderAccountId === x.actor.accountId ||
          x.actor.permissions.ADMINISTER_PROJECTS === true),
      'LEASE_MISMATCH',
      409,
    )
    if (!x.actor.permissions.ADMINISTER_PROJECTS)
      role(s, x, r, run?.submitterAccountId)
    return entity({ ...s, version: s.version + 1, activeLease: null })
  }
  requireThat(action === 'CLAIM' || action === 'RENEW')
  requireThat(s.lifecycleState !== 'ESCALATED', 'RETRY_LIMIT_ESCALATED', 409)
  if (r === 'verifier') latest(s, run)
  role(s, x, r, run?.submitterAccountId)
  requireThat(Number.isInteger(ttl) && ttl >= 60 && ttl <= 3600)
  requireThat(
    r === 'builder'
      ? [
          'CONTRACT_LOCKED',
          'EVIDENCE_REJECTED_PRECHECK',
          'CHANGES_REQUESTED',
        ].includes(s.lifecycleState)
      : s.lifecycleState === 'AWAITING_INDEPENDENT_VERIFICATION',
    'LEASE_CONFLICT',
    409,
  )
  const expiresAt = x.now + ttl * 1000
  if (action === 'RENEW')
    return entity({
      ...s,
      version: s.version + 1,
      activeLease: { ...held(s, x, r, id), expiresAt },
    })
  requireThat(!l || x.now > l.expiresAt, 'LEASE_CONFLICT', 409)
  safeText(label)
  return entity({
    ...s,
    version: s.version + 1,
    activeLease: {
      role: r,
      leaseId: id,
      holderAccountId: x.actor.accountId,
      holderAgentLabel: label,
      acquiredAt: x.now,
      expiresAt,
    },
  })
}
