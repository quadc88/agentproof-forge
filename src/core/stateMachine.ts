import type {
  Access,
  Delivery,
  Issue,
  Mode,
  Requirement,
  Run,
  State,
  Verdict,
} from '../types/protocol'
import { authorize, canLock, role } from '../services/authzService'
import { held, latest } from '../services/lease'
import { queue } from '../services/outboxReconciler'
import { contract } from './contractExtractor'
import { precheck, evaluate } from './antiGamingEngine'
import { entity, requireThat, safeText } from './guards'

function invalidate(
  s: State,
  reason: 'CONTRACT_AMENDED' | 'PROJECT_MOVED' | 'NEW_EVIDENCE_RUN',
) {
  if (s.activeApproval)
    s.historicalApprovals = [
      ...s.historicalApprovals,
      { ...s.activeApproval, invalidatedReason: reason },
    ].slice(-20)
  s.activeApproval = null
  s.activeLease = null
  s.demoVerification = null
}
// Unique internal receipt key. The repository writes its snapshot in the same
// conditional transaction as the version bump. Never expose this pointer via MCP.
function retirement(prior: State, x: Access) {
  return [
    'retire-cycle',
    prior.issueId,
    x.actor.accountId,
    String(prior.version),
  ].join('#')
}
export function lock(
  i: Issue,
  x: Access,
  description: unknown,
  rows?: Requirement[],
  prior?: State,
  mode: Mode = prior?.protectionMode ?? 'STRICT_AUTHENTICATED',
): State {
  canLock(i, x)
  requireThat(mode === 'STRICT_AUTHENTICATED' || mode === 'DEMO_SANDBOX')
  if (prior) {
    requireThat(
      prior.issueId === i.issueId && prior.projectId === i.projectId,
      'CONCURRENT_STATE_CONFLICT',
      409,
    )
    requireThat(mode === prior.protectionMode, 'DEMO_DOWNGRADE_FORBIDDEN', 403)
  } else if (mode === 'DEMO_SANDBOX')
    requireThat(
      x.config.demoModeEnabled === true,
      'DEMO_DOWNGRADE_FORBIDDEN',
      403,
    )
  const s: State = {
    issueId: i.issueId,
    issueKey: i.issueKey,
    projectId: i.projectId,
    projectKey: i.projectKey,
    lifecycleState: 'CONTRACT_LOCKED',
    protectionMode: mode,
    contract: contract(
      description,
      rows,
      (prior?.contract.version ?? 0) + 1,
      x.actor.accountId,
      x.now,
    ),
    latestRunNumber: prior?.latestRunNumber ?? 0,
    version: (prior?.version ?? 0) + 1,
    remediationAttempts: 0,
    activeLease: null,
    activeApproval: prior?.activeApproval ?? null,
    demoVerification: null,
    escalationReport: null,
    historicalApprovals: prior?.historicalApprovals ?? [],
    outbox: [],
    sideEffectOutbox: [],
    ...(prior
      ? {
          archiveHead: retirement(prior, x),
          projectRunFloor: prior.projectRunFloor ?? 0,
          projectEpoch: prior.projectEpoch,
        }
      : {}),
  }
  invalidate(s, 'CONTRACT_AMENDED')
  return entity(s)
}
export function resolveMove(state: State, i: Issue, x: Access): State {
  authorize(i, x)
  requireThat(i.issueId === state.issueId)
  const s = {
    ...state,
    projectId: i.projectId,
    projectKey: i.projectKey,
    issueKey: i.issueKey,
  }
  if (i.projectId !== state.projectId) {
    invalidate(s, 'PROJECT_MOVED')
    s.archiveHead = retirement(state, x)
    s.projectRunFloor = state.latestRunNumber
    s.projectEpoch = state.version + 1
    s.requiresRelock = true
    s.outbox = []
    s.sideEffectOutbox = []
    s.escalationReport = null
    s.remediationAttempts = 0
    if (s.lifecycleState !== 'ESCALATED') s.lifecycleState = 'CONTRACT_LOCKED'
  }
  if (
    i.projectId !== state.projectId ||
    i.projectKey !== state.projectKey ||
    i.issueKey !== state.issueKey
  )
    s.version++
  return entity(s)
}
function reject(s: State, x: Access, ids: string[], reason: string) {
  const max = x.config.maxRemediationAttempts
  requireThat(Number.isInteger(max) && max >= 1 && max <= 10)
  s.remediationAttempts++
  if (s.remediationAttempts >= max) {
    s.lifecycleState = 'ESCALATED'
    s.escalationReport = { reason, unresolvedReqs: ids, escalatedAt: x.now }
  } else s.outbox = [...s.outbox, ...queue(s, ids, x.now, reason)]
}
export function submit(
  state: State,
  x: Access,
  id: string,
  d: Delivery,
): { state: State; run: Run } {
  role(state, x, 'builder')
  const l = held(state, x, 'builder', id)
  requireThat(
    [
      'CONTRACT_LOCKED',
      'EVIDENCE_REJECTED_PRECHECK',
      'CHANGES_REQUESTED',
    ].includes(state.lifecycleState),
    'CONCURRENT_STATE_CONFLICT',
    409,
  )
  const findings = precheck(d, state.contract)
  const s = {
    ...state,
    version: state.version + 1,
    latestRunNumber: state.latestRunNumber + 1,
  }
  invalidate(s, 'NEW_EVIDENCE_RUN')
  const run: Run = {
    ...structuredClone(d),
    issueId: s.issueId,
    projectId: s.projectId,
    runNumber: s.latestRunNumber,
    submitterAccountId: x.actor.accountId,
    builderAgentLabel: l.holderAgentLabel,
    precheckFindings: findings,
  }
  requireThat(!Object.hasOwn(run, 'verdict'))
  if (findings.length) {
    s.lifecycleState = 'EVIDENCE_REJECTED_PRECHECK'
    reject(
      s,
      x,
      s.contract.requirements.map((r) => r.reqId),
      findings.join(','),
    )
  } else s.lifecycleState = 'AWAITING_INDEPENDENT_VERIFICATION'
  return { state: entity(s), run: entity(run) }
}
export function verdict(
  state: State,
  run: Run,
  x: Access,
  input: Verdict,
  source: { leaseId: string } | { panel: true },
  label = '',
): { state: State; run: Run } {
  role(state, x, 'verifier', run.submitterAccountId)
  latest(state, run)
  requireThat(
    state.lifecycleState === 'AWAITING_INDEPENDENT_VERIFICATION' &&
      run.precheckFindings.length === 0,
    'CONCURRENT_STATE_CONFLICT',
    409,
  )
  requireThat(
    input.runId === run.runId &&
      input.runNumber === run.runNumber &&
      input.gitCommitSha === run.gitCommitSha &&
      input.contractVersion === run.contractVersion &&
      input.contractHash === run.contractHash,
    'STALE_RUN_VERDICT',
    409,
  )
  if ('leaseId' in source) held(state, x, 'verifier', source.leaseId)
  else {
    const l = state.activeLease
    requireThat(
      source.panel === true &&
        (!l ||
          x.now > l.expiresAt ||
          (l.role === 'verifier' && l.holderAccountId === x.actor.accountId)),
      'LEASE_CONFLICT',
      409,
    )
  }
  safeText(label)
  const failed = evaluate(input, state.contract)
  const s = { ...state, version: state.version + 1, activeLease: null }
  const actor = x.actor.accountId
  const saved = {
    ...run,
    verdict: {
      ...structuredClone(input),
      verifierAccountId: actor,
      verifierAgentLabel: label,
      recordedAt: x.now,
    },
  }
  const binding = {
    contractVersion: run.contractVersion,
    contractHash: run.contractHash,
    runNumber: run.runNumber,
    runId: run.runId,
    repoId: run.repoId,
    gitCommitSha: run.gitCommitSha,
  }
  const key = s.issueId + '#run#' + run.runNumber
  if (failed.length) {
    s.lifecycleState = 'CHANGES_REQUESTED'
    reject(s, x, failed, 'REPRODUCTION_FAILED')
  } else if (s.protectionMode === 'DEMO_SANDBOX') {
    s.lifecycleState = 'DEMO_LOGICAL_VERIFIED'
    s.activeApproval = null
    s.demoVerification = {
      ...binding,
      demoRecordId: key,
      actorAccountId: actor,
      verifiedAt: x.now,
    }
  } else {
    requireThat(s.protectionMode === 'STRICT_AUTHENTICATED')
    s.lifecycleState = 'VERIFIED_READY_FOR_DONE'
    s.activeApproval = {
      ...binding,
      approvalId: key,
      projectId: s.projectId,
      trustLevel: 'E2',
      builderAccountId: run.submitterAccountId,
      verifierAccountId: actor,
      approvedAt: x.now,
    }
    s.sideEffectOutbox = [
      ...s.sideEffectOutbox,
      {
        kind: 'AUDIT_COMMENT',
        status: 'PENDING',
        runNumber: run.runNumber,
        actorAccountId: actor,
        projectId: s.projectId,
        contractVersion: s.contract.version,
      },
    ]
    for (const item of s.outbox)
      if (
        item.status === 'CREATED' &&
        item.subTaskKey &&
        !s.sideEffectOutbox.some(
          (effect) =>
            (effect.kind === 'CLOSE_SUBTASK' || effect.kind === 'RELATES') &&
            effect.subTaskKey === item.subTaskKey,
        )
      )
        s.sideEffectOutbox.push({
          kind: 'CLOSE_SUBTASK',
          actorAccountId: actor,
          projectId: s.projectId,
          contractVersion: s.contract.version,
          status: 'PENDING',
          runNumber: run.runNumber,
          subTaskKey: item.subTaskKey,
        })
  }
  return { state: entity(s), run: entity(saved) }
}
