import { createHash } from 'node:crypto'
import type { Remediation, State } from '../types/protocol'
import { limit, requireThat } from '../core/guards'
export function queue(
  s: State,
  ids: string[],
  now: number,
  reason: string,
): Remediation[] {
  const groups =
    ids.length > 10 ? [...ids.slice(0, 9), ids.slice(9).join(',')] : ids
  limit(s.outbox.length + groups.length <= 50)
  return groups.map((reqId) => {
    const seed = [
      s.issueId,
      'v' + s.contract.version,
      'run' + s.latestRunNumber,
      reqId,
    ].join('|')
    return {
      reqId,
      remediationId: createHash('sha256')
        .update(seed)
        .digest('hex')
        .slice(0, 16),
      runNumber: s.latestRunNumber,
      title: 'Reproduce and fix ' + reqId,
      failureReason: reason,
      passCriteria: 'Supply passing independent verification for ' + reqId,
      status: 'PENDING',
      dispatchTimeoutSeconds: 120,
      reconcilePollCount: 0,
      maxReconcilePolls: 3,
      updatedAt: now,
    }
  })
}
type Event =
  | { kind: 'dispatch' | 'expire' | 'uncertain' }
  | { kind: 'rejected'; http: number }
  | { kind: 'created'; key: string }
  | { kind: 'poll'; keys: string[] }
// Emit a state change only. Persist DISPATCHING conditionally before the caller sends Jira a create request.
export function reconcile(
  item: Remediation,
  event: Event,
  now: number,
): Remediation {
  const change = (
    status: Remediation['status'],
    extra: Partial<Remediation> = {},
  ): Remediation => ({ ...item, status, updatedAt: now, ...extra })
  const check = (ok: boolean) =>
    requireThat(ok, 'INVALID_OUTBOX_TRANSITION', 409)
  if (event.kind === 'dispatch') {
    check(item.status === 'PENDING' || item.status === 'FAILED_RECOVERABLE')
    return change('DISPATCHING', { dispatchedAt: now })
  }
  if (event.kind === 'poll') {
    check(item.status === 'UNKNOWN')
    const keys = [...new Set(event.keys)]
    if (keys.length === 1) return change('CREATED', { subTaskKey: keys[0] })
    if (keys.length > 1)
      return change('RECONCILIATION_ANOMALY', { matchedKeys: keys })
    const count = item.reconcilePollCount + 1
    return change(
      count >= item.maxReconcilePolls ? 'MANUAL_RECOVERY_REQUIRED' : 'UNKNOWN',
      { reconcilePollCount: count },
    )
  }
  check(item.status === 'DISPATCHING')
  if (event.kind === 'expire') {
    if (
      item.dispatchedAt !== undefined &&
      now < item.dispatchedAt + item.dispatchTimeoutSeconds * 1000
    )
      return item
    return change('UNKNOWN')
  }
  if (event.kind === 'created')
    return change('CREATED', { subTaskKey: event.key })
  if (
    event.kind === 'rejected' &&
    event.http >= 400 &&
    event.http < 500 &&
    event.http !== 408
  )
    return change('FAILED_RECOVERABLE', { lastError: String(event.http) })
  return change('UNKNOWN')
}
