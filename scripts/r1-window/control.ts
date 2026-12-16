// Copied only into the instrumented staging tree. No exported Forge handler.
import { getAppContext, route } from '@forge/api'
import { createHash } from 'node:crypto'
import { digest } from '../checks'
import { requireThat } from '../core/guards'
import type { Access, State } from '../types/protocol'
import type { Commit, Repository } from './entityStore'
import { jiraGet } from './jiraClient'
import { remediationId } from './outboxReconciler'
import { windowPins } from './r1Pins'

export type Parent = { id: string; marker: string; dispatch: string }
export type WindowPins = { start: number; end: number; P: Parent; Q: Parent }
const app = '61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
const installation = 'e4732a68-d90b-41c5-be1f-f3e1122fecfc'
const cloud = '97a2e2bd-bab7-41bc-b194-9a856e948667'
const A = '85c4c5df163e8c8843c98f2f9c25d006a0ab1acd605784a95cc83053e7f87ca1'
const B = 'b09b45294927ee02c0e59e5c6c3b66c0e494cf91ed4ad2755e069d8ed907758d'
const hash = (id: string) => createHash('sha256').update(id).digest('hex')
const matches = (id: string, expected: string) => hash(id) === expected
const contractHash = digest({
  version: 1, derivedFromDescription: false,
  requirements: [{ reqId: 'REQ-1', description: 'Free shipping from 5000 cents inclusive.' }],
})
function check(ok: unknown): asserts ok {
  requireThat(ok, 'R1_WINDOW_CLOSED', 409)
}
function active(w: WindowPins) {
  check(Number.isSafeInteger(w.start) && Number.isSafeInteger(w.end) &&
    w.end > w.start && w.end - w.start <= 2700000 &&
    Date.now() >= w.start && Date.now() < w.end)
}
function target(s: State) {
  const w = windowPins
  if (!w || (s.issueId !== w.P.id && s.issueId !== w.Q.id)) return
  return { w, pin: s.issueId === w.P.id ? w.P : w.Q }
}
async function bind(s: State, x: Access, verifier: boolean) {
  const t = target(s)
  check(t)
  const { w, pin } = t
  active(w)
  const c = getAppContext()
  const contexts = c.installation?.contexts
  check(c.environmentType === 'DEVELOPMENT' && c.appAri.appId === app &&
    c.installationAri.installationId === installation &&
    c.installation?.ari.installationId === installation &&
    contexts?.length && contexts.every(v => v.cloudId === cloud))
  check(s.projectId === '10202' && s.projectKey === 'APTEST' &&
    x.actor.issueId === pin.id && x.actor.projectId === s.projectId &&
    x.config.projectId === s.projectId && x.config.version === 3 && x.config.projectKey === s.projectKey &&
    x.actor.permissions.BROWSE_PROJECTS && matches(x.actor.accountId, verifier ? B : A) &&
    x.config.builderAccountIds.length === 2 && x.config.maxRemediationAttempts === 5 &&
    x.config.contractAdminAccountIds.length === 0 && x.config.demoModeEnabled &&
    x.config.builderAccountIds.some(id => matches(id, B)) &&
    x.config.builderAccountIds.some(id => matches(id, A)) &&
    x.config.verifierAccountIds.length === 1 && matches(x.config.verifierAccountIds[0], B) &&
    (verifier ? !x.actor.permissions.CREATE_ISSUES :
      x.actor.permissions.ADMINISTER_PROJECTS && x.actor.permissions.CREATE_ISSUES) &&
    s.protectionMode === 'STRICT_AUTHENTICATED' && !s.requiresRelock && !s.projectEpoch &&
    s.contract.version === 1 && s.contract.contractHash === contractHash &&
    matches(s.contract.lockedByAccountId, A) && s.contract.lockedAt >= w.start)
  const j = await jiraGet(route`/rest/api/3/issue/${pin.id}?fields=project,labels,created,creator,issuetype`)
  const f = j.fields
  check(j.id === pin.id && j.key === s.issueKey && f.project.id === '10202' &&
    f.issuetype.id === '10002' && f.issuetype.subtask === false &&
    matches(f.creator.accountId, A) && Array.isArray(f.labels) &&
    f.labels.length === 1 && f.labels[0] === pin.marker &&
    Date.parse(f.created) >= w.start && Date.parse(f.created) <= s.contract.lockedAt)
  active(w)
  return t
}

// Validate after ordinary authentication, role, lease and mutation checks, before commit.
export async function preflight(s: State, x: Access, panel: boolean) {
  const t = target(s)
  if (!t || s.projectId !== '10202' || s.contract.version !== 1) return
  const first = s.latestRunNumber === 1 && s.outbox.some(o => o.status === 'PENDING')
  const review = !!s.activeApproval
  if (!first && !review) return
  check(!panel)
  await bind(s, x, review)
  if (first) check(s.version === 3 && s.outbox.length === 1 && s.outbox[0].reqId === 'REQ-1')
  else check(t.pin === t.w.P && s.version === 10 && s.latestRunNumber === 2)
}

// Only the CAS winner of v3 -> v4 can reach this simulated lost send.
export async function reservation(s: State, x: Access) {
  const t = target(s)
  if (!t || s.projectId !== '10202' || s.contract.version !== 1) return
  const { w, pin } = await bind(s, x, false)
  const o = s.outbox[0]
  check(s.version === 3 && s.latestRunNumber === 1 && s.outbox.length === 1 &&
    o.status === 'PENDING' && o.projectId === s.projectId && o.contractVersion === 1 &&
    o.runNumber === 1 && o.reqId === 'REQ-1' &&
    o.remediationId === remediationId(s, 1, 'REQ-1'))
  return { dispatch: pin.dispatch, q: pin === w.Q, w }
}

export function collision(s: State, x: Access, w: WindowPins): Commit['cache'] {
  active(w)
  const actor = x.actor.accountId
  check(s.issueId === w.Q.id && s.version === 4 && s.outbox[0].status === 'DISPATCHING' &&
    s.outbox[0].dispatchId === w.Q.dispatch && s.outbox[0].dispatchedBy === actor &&
    matches(actor, A) && !s.archiveHead)
  const responseJson = { fixtureCollision: true }
  return {
    key: ['retire-cycle', s.issueId, actor, '5'].join('#'),
    value: {
      scopeId: s.issueId, accountId: actor, operation: 'r1-collision-only',
      requestHash: digest(responseJson), createdAt: Date.now(), statusCode: 409, responseJson,
    },
  }
}

// Only the v10 -> v11 CAS winner interrupts the audit comment.
export async function stopComment(s: State, x: Access) {
  const t = target(s)
  if (!t || s.projectId !== '10202' || s.contract.version !== 1) return false
  const { w, pin } = await bind(s, x, true)
  const j = s.sideEffectOutbox[0]
  check(pin === w.P && s.version === 10 && s.latestRunNumber === 2 &&
    s.activeApproval && matches(s.activeApproval.builderAccountId, A) &&
    s.activeApproval.verifierAccountId === x.actor.accountId &&
    s.outbox.length === 1 && s.outbox[0].status === 'UNKNOWN' &&
    s.outbox[0].dispatchId === pin.dispatch && s.sideEffectOutbox.length === 1 &&
    j.kind === 'AUDIT_COMMENT' && j.status === 'PENDING' && j.runNumber === 2 &&
    j.actorAccountId === x.actor.accountId && j.projectId === s.projectId && j.contractVersion === 1)
  return true
}

// Evidence only. No response changes or raw identifiers in logs.
export async function audit(db: Repository, before: State, after: State, x: Access, committed: boolean, receiptKey: string) {
  const t = target(before)
  if (!t || t.pin !== t.w.Q || ![5, 7].includes(before.version) ||
      after.contract.version !== 2 || !after.archiveHead) return
  await bind(before, x, false)
  const actor = x.actor.accountId
  check(after.archiveHead === ['retire-cycle', before.issueId, actor, before.version].join('#'))
  active(t.w)
  const [row, state, receipt] = await Promise.all([
    db.cache(after.archiveHead), db.state(before.issueId), db.cache(receiptKey),
  ])
  active(t.w)
  check(row && state)
  const expected = JSON.parse(JSON.stringify({
    reason: 'CONTRACT_AMENDED', projectId: before.projectId,
    contractVersion: 1, contractHash, throughRun: before.latestRunNumber,
    previous: before.archiveHead, outbox: before.outbox, sideEffectOutbox: before.sideEffectOutbox,
    escalationReport: before.escalationReport,
  }))
  console.info('R1_ARCHIVE', JSON.stringify({
    version: before.version, committed, receiptPresent: !!receipt, unchanged: digest(before) === digest(state),
    marker: row.operation === 'r1-collision-only' && row.responseJson.fixtureCollision === true,
    expected: digest(expected), stored: digest(row.responseJson),
    linked: state.archiveHead === after.archiveHead && row.operation === 'retire-cycle' &&
      row.requestHash === digest(row.responseJson),
  }))
}
