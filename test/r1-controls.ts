// Offline only. No live bindings, environment switches, Jira calls or KVS writes.
import type { State } from '../src/types/protocol'

export function fixtureControls(pin: {
  issue: string
  project: string
  contractHash: string
  builder: string
  verifier: string
  start: number
  end: number
}) {
  const p = Object.freeze({ ...pin })
  if (!/^\d+$/.test(p.issue) || !/^\d+$/.test(p.project) ||
      !/^[a-f0-9]{64}$/.test(p.contractHash) ||
      !p.builder.trim() || !p.verifier.trim() || p.builder === p.verifier ||
      !Number.isSafeInteger(p.start) || !Number.isSafeInteger(p.end) ||
      p.end <= p.start || p.end - p.start > 3600000)
    throw Error('Invalid fixture')
  function matches(s: State, now: number) {
    return now >= p.start && now < p.end && s.issueId === p.issue &&
      s.projectId === p.project && s.contract.version === 1 &&
      s.contract.contractHash === p.contractHash && !s.requiresRelock &&
      s.protectionMode === 'STRICT_AUTHENTICATED'
  }
  return {
    // After durable reservation, before sending the one permitted create.
    suppressCreate(s: State, now: number) {
      const [o] = s.outbox
      return matches(s, now) && s.latestRunNumber === 1 && s.outbox.length === 1 &&
        o.status === 'DISPATCHING' && o.dispatchedBy === p.builder &&
        o.runNumber === 1 && o.contractVersion === 1 && o.projectId === p.project &&
        o.reqId === 'REQ-1' && !!o.dispatchId
    },
    // Stop immediately after durable reservation, before Jira receives a comment.
    interruptComment(s: State, now: number) {
      const [j] = s.sideEffectOutbox
      return matches(s, now) && s.latestRunNumber === 2 &&
        s.activeApproval?.builderAccountId === p.builder &&
        s.activeApproval?.verifierAccountId === p.verifier &&
        s.sideEffectOutbox.length === 1 && j.kind === 'AUDIT_COMMENT' &&
        j.runNumber === 2 && j.status === 'DISPATCHING' &&
        j.projectId === p.project && j.contractVersion === 1 &&
        j.actorAccountId === p.verifier
    },
    // Occupy only this version's retirement slot in the local transaction model.
    collisionKey(s: State, now: number, expectedVersion: number) {
      if (!matches(s, now) || s.version !== expectedVersion || !s.outbox.length ||
          s.archiveHead || p.builder.includes('#')) throw Error('Outside fixture')
      return ['retire-cycle', p.issue, p.builder, expectedVersion].join('#')
    },
  }
}
