import { randomUUID } from 'node:crypto'
import { digest } from './checks'
import {
  ProtocolError,
  notice,
  payload,
  requireThat,
  safeText,
} from './core/guards'
import { lock, resolveMove, submit, verdict } from './core/stateMachine'
import { record, gateAllows } from './core/recordBuilder'
import { store, type Reply, type Repository } from './services/entityStore'
import {
  childStatus,
  resolveAccess,
  projectStatus,
  projectAccess,
} from './services/jiraClient'
import { canLock, role, authorizeRemediation } from './services/authzService'
import { lease } from './services/lease'
import { prepare } from './services/idempotencyService'
import { dispatch, expireReservations } from './services/dispatcher'
import type {
  State,
  Run,
  Requirement,
  Mode,
  Role,
  Config,
} from './types/protocol'

import { principal, type Caller as Context } from './principal'
type Input = Record<string, unknown>
export const operations = [
  'register-acceptance-contract',
  'get-verification-status',
  'get-next-agent-action',
  'claim-agent-task',
  'submit-delivery-evidence',
  'record-verification-verdict',
  'reconcile-remediations',
  'export-acceptance-record',
] as const
type Action = (typeof operations)[number]
const [LOCK, STATUS, NEXT, LEASE, SUBMIT, VOTE, RECONCILE, EXPORT] = operations
function str(value: unknown, max = 180000) {
  safeText(value, max)
  return value
}
function integer(value: unknown) {
  requireThat(typeof value === 'number' && Number.isSafeInteger(value))
  return value
}
function parseJson(raw: unknown): unknown {
  const json = str(raw)
  let parsed
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new ProtocolError(400, 'INVALID_INPUT')
  }
  // JSON.parse silently retains only the final duplicate. Scan validated tokens
  // before using the object, decoding escaped property names for comparison.
  const objects: Set<string>[] = []
  for (const [token, key] of json.matchAll(/("(?:[^"\\]|\\.)*")\s*:?|[{}]/g)) {
    if (token === '{') objects.push(new Set())
    else if (token === '}') objects.pop()
    else if (token.endsWith(':')) {
      const name = JSON.parse(key)
      const names = objects.at(-1)
      requireThat(names && !names.has(name))
      names.add(name)
    }
  }
  payload(parsed)
  return parsed
}
function array<T>(raw: unknown): T[] {
  const parsed = parseJson(raw)
  requireThat(Array.isArray(parsed))
  return parsed
}
function asRole(value: unknown): Role {
  requireThat(value === 'builder' || value === 'verifier')
  return value
}
function binding(p: Input) {
  const gitCommitSha = str(p.gitCommitSha),
    contractHash = str(p.contractHash)
  requireThat(
    /^[a-f0-9]{40}$/.test(gitCommitSha) && /^[a-f0-9]{64}$/.test(contractHash),
  )
  return {
    contractVersion: integer(p.contractVersion),
    contractHash,
    gitCommitSha,
    runId: str(p.runId, 128),
  }
}
function proofs(p: Input, vote: boolean) {
  return array<Input>(vote ? p.verdictsJson : p.requirementProofsJson).map(
    (row) => {
      requireThat(row && typeof row === 'object' && !Array.isArray(row))
      const keys = vote ? ['reqId', 'note', 'status'] : ['reqId', 'note']
      requireThat(
        Object.keys(row).length === keys.length &&
          keys.every((k) => Object.hasOwn(row, k)),
      )
      if (vote)
        requireThat(
          row.status === 'PASS' ||
            row.status === 'FAIL' ||
            row.status === 'INCOMPLETE',
        )
      const reqId = str(row.reqId, 16),
        note = str(row.note, 1000)
      requireThat(/^REQ-[1-9]\d*$/.test(reqId))
      return {
        reqId,
        note,
        status: row.status as 'PASS' | 'FAIL' | 'INCOMPLETE',
      }
    },
  )
}
function preview(
  s: State,
  issue: Parameters<typeof gateAllows>[1],
  description: unknown,
) {
  const allowed = gateAllows(s, issue, description, {})
  const blockingReasons: string[] = []
  if (!allowed) {
    if (s.protectionMode === 'DEMO_SANDBOX')
      blockingReasons.push('Demo evidence cannot authorize Done.')
    if (
      s.requiresRelock ||
      (s.contract.derivedFromDescription &&
        digest(description) !== s.contract.sourceDescriptionHash)
    )
      blockingReasons.push('Lock the current requirements and verify again.')
    if (!s.activeApproval)
      blockingReasons.push('Independent E2 approval is missing.')
    if (s.outbox.some((o) => o.status !== 'CREATED' || !o.subTaskKey))
      blockingReasons.push('Remediation creation is unresolved in this cycle.')
    if (!blockingReasons.length)
      blockingReasons.push(
        'Approval or remediation does not match the current issue, contract and delivery.',
      )
  }
  return { gateStatus: allowed ? 'CLEAR' : 'BLOCKED', blockingReasons }
}
function status(
  s: State,
  latest: Run | undefined,
  description: unknown,
  caller: string,
  admin: boolean,
) {
  const drift =
    s.contract.derivedFromDescription &&
    s.contract.sourceDescriptionHash !== digest(description)
  return {
    issueId: s.issueId,
    issueKey: s.issueKey,
    projectId: s.projectId,
    version: s.version,
    protectionMode: s.protectionMode,
    lifecycleState: s.lifecycleState,
    contract: s.requiresRelock
      ? { version: s.contract.version, requirements: [] }
      : s.contract,
    contractDrift: !!s.requiresRelock || drift,
    activeLease: s.activeLease && {
      ...s.activeLease,
      leaseId:
        admin || s.activeLease.holderAccountId === caller
          ? s.activeLease.leaseId
          : undefined,
    },
    latestRunNumber: s.latestRunNumber,
    latestRun: latest,
    trustLevel:
      s.activeApproval && !drift
        ? 'E2'
        : s.demoVerification
          ? 'LOGICAL_SEPARATION_ONLY'
          : latest?.contractVersion === s.contract.version && !drift
            ? 'E1'
            : 'NONE',
    outbox: s.outbox.map(({ dispatchId, dispatchedBy, ...visible }) => visible),
    sideEffectOutbox: s.sideEffectOutbox.map(
      ({ actorAccountId, ...visible }) => visible,
    ),
    remediationAttempts: s.remediationAttempts,
    escalationReport: s.escalationReport,
    untrustedContentNotice: notice,
  }
}
export async function listProject(
  p: Input,
  ctx: Context,
  board: boolean,
  db = store,
) {
  const project = await projectAccess(ctx, str(p.projectKeyOrId, 30))
  const max = integer(p.maxIssues ?? 25)
  requireThat(max >= 1 && max <= 25)
  const requested = board ? undefined : asRole(p.role)
  let cursor: string | undefined
  const items: Reply[] = []
  do {
    const page = await db.page(project.projectId, cursor)
    requireThat(!page.next || page.next !== cursor, 'INVALID_CURSOR', 503)
    for (const id of page.ids) {
      try {
        const { issue, access, description } = await resolveAccess(
          ctx,
          id,
          Date.now(),
          db.config,
        )
        if (issue.projectId !== project.projectId) continue
        const s = await db.state(issue.issueId)
        if (!s || s.projectId !== issue.projectId) continue
        if (requested) {
          if (s.requiresRelock) continue
          if (s.activeLease && access.now <= s.activeLease.expiresAt) continue
          if (
            s.contract.derivedFromDescription &&
            digest(description) !== s.contract.sourceDescriptionHash
          )
            continue
          if (requested === 'builder') {
            if (
              ![
                'CONTRACT_LOCKED',
                'CHANGES_REQUESTED',
                'EVIDENCE_REJECTED_PRECHECK',
              ].includes(s.lifecycleState)
            )
              continue
            role(s, access, requested)
          } else {
            if (s.lifecycleState !== 'AWAITING_INDEPENDENT_VERIFICATION')
              continue
            const run = await db.run(id, s.latestRunNumber)
            if (!run || run.projectId !== project.projectId) continue
            role(s, access, requested, run.submitterAccountId)
          }
        }
        items.push({
          ...issue,
          lifecycleState: s.lifecycleState,
          mode: s.protectionMode,
          leased: !!s.activeLease && s.activeLease.expiresAt >= access.now,
          open: s.outbox.filter((o) => o.status !== 'CREATED' || !o.subTaskKey)
            .length,
          ...(board
            ? {
                ...preview(s, issue, description),
                created: s.outbox.filter(
                  (o) => o.status === 'CREATED' && o.subTaskKey,
                ).length,
                failedEffects: s.sideEffectOutbox.filter(
                  (j) => j.status === 'FAILED_NONBLOCKING',
                ).length,
              }
            : {}),
        })
      } catch (err) {
        if (!(
          err instanceof ProtocolError &&
          err.status === 403 &&
          err.code !== 'FORGE_USER_CONSENT_REQUIRED'
        ))
          throw err
      }
      if (items.length >= max) break
    }
    cursor = page.next
  } while (cursor && items.length < max)
  return {
    items,
    actorAccountId: project.accountId,
    projectId: project.projectId,
    admin: project.admin,
    ...(board && project.admin
      ? { config: await db.config(project.projectId) }
      : {}),
  }
}

export async function configure(
  p: Input,
  ctx: Context,
  db = store,
  replayOnly = false,
): Promise<Reply> {
  const project = await projectAccess(ctx, str(p.projectKeyOrId, 30), true)
  const { accountId, projectId, projectKey } = project
  const version = integer(p.expectedVersion),
    max = integer(p.maxRemediationAttempts)
  requireThat(
    max >= 1 &&
      max <= 10 &&
      version >= 0 &&
      typeof p.demoModeEnabled === 'boolean',
  )
  function accounts(values: unknown) {
    requireThat(
      Array.isArray(values) &&
        values.every(
          (v) => typeof v === 'string' && /^[a-zA-Z0-9:._-]{1,128}$/.test(v),
        ),
    )
    return [...new Set<string>(values)]
  }
  const updatedAt = Date.now()
  const config: Config = {
    projectId,
    projectKey,
    version: version + 1,
    demoModeEnabled: p.demoModeEnabled,
    maxRemediationAttempts: max,
    builderAccountIds: accounts(p.builderAccountIds),
    verifierAccountIds: accounts(p.verifierAccountIds),
    contractAdminAccountIds: accounts(p.contractAdminAccountIds),
    updatedAt,
    updatedByAccountId: accountId,
  }
  const { updatedAt: timestamp, updatedByAccountId, ...body } = config
  const plan = await prepare<Reply>(
    { operation: 'configure', idempotencyKey: str(p.idempotencyKey, 128) },
    body,
    async () => ({ scopeId: projectId, accountId }),
    db.cache,
  )
  if (plan.kind === 'replay') return plan.response
  requireThat(!replayOnly, 'CONCURRENT_STATE_CONFLICT', 409)
  const response = { version: config.version }
  try {
    await db.commit({
      config,
      configVersion: version,
      cache: { key: plan.key, value: plan.entry(200, response, updatedAt) },
    })
  } catch (err) {
    // A simultaneous request may have committed this same receipt. Recheck
    // admin rights and request hash before returning it. Never repeat the write.
    if (
      err instanceof ProtocolError &&
      err.code === 'CONCURRENT_STATE_CONFLICT'
    )
      return configure(p, ctx, db, true)
    throw err
  }
  return response
}

export async function operate(
  op: Action,
  p: Input,
  ctx: Context,
  db: Repository = store,
  panel = false,
  retry = false,
): Promise<Reply> {
  ctx = { accountId: principal(ctx) }
  requireThat(p && typeof p === 'object')
  if (op === NEXT) return listProject(p, ctx, false, db)
  const {
    issue,
    access: x,
    description,
  } = await resolveAccess(ctx, str(p.issueKeyOrId, 64), Date.now(), db.config)
  const { accountId } = x.actor
  let s = await db.state(issue.issueId)
  if (s) {
    const moved = resolveMove(s, issue, x)
    if (s.version !== moved.version) {
      await db.commit({
        before: s,
        state: moved,
        configVersion: x.config.version,
      })
      s = moved
    }
  }
  if (op === STATUS && !s && !panel)
    return {
      statusCode: 404,
      error: 'UNINITIALIZED',
      ...issue,
      actorAccountId: accountId,
      policyVersion: x.config.version,
      maxAttempts: x.config.maxRemediationAttempts,
      canBuild: x.config.builderAccountIds.includes(accountId),
      canVerify: x.config.verifierAccountIds.includes(accountId),
    }
  if (op !== LOCK) requireThat(s, 'UNINITIALIZED', 404)
  const readLatest =
    s && s.latestRunNumber > (s.projectRunFloor ?? 0) ? s.latestRunNumber : 0
  const run = readLatest ? await db.run(issue.issueId, readLatest) : undefined
  if (readLatest)
    requireThat(
      run &&
        run.projectId === issue.projectId &&
        run.issueId === issue.issueId &&
        run.runNumber === readLatest,
      'MISSING_RUN',
      503,
    )
  if (op === STATUS) {
    const history = []
    const jira: Record<string, Awaited<ReturnType<typeof childStatus>>> = {}
    if (panel) {
      for (
        let n = readLatest;
        n > Math.max(s!.projectRunFloor ?? 0, readLatest - 10);
        n--
      ) {
        const r = n === readLatest ? run : await db.run(issue.issueId, n)
        requireThat(
          r &&
            r.issueId === issue.issueId &&
            r.projectId === issue.projectId &&
            r.runNumber === n,
          'MISSING_RUN',
          503,
        )
        history.push({
          number: n,
          version: r.contractVersion,
          sha: r.gitCommitSha,
          failed: r.testsFailed,
          passed: r.testsPassed,
          review: r.verdict?.verdicts.map((v) => v.status),
          findings: r.precheckFindings,
        })
      }
      await Promise.all(
        s!.outbox
          .filter((o) => o.status === 'CREATED' && o.subTaskKey)
          .slice(-6)
          .map(async (o) => {
            jira[o.subTaskKey!] = await childStatus(issue, o.subTaskKey!)
          }),
      )
      requireThat(
        (await db.state(issue.issueId))?.version === s!.version,
        'STALE_STATE',
        409,
      )
    }
    return {
      ...preview(s!, issue, description),
      policyVersion: x.config.version,
      maxAttempts: x.config.maxRemediationAttempts,
      canTransition: x.actor.permissions.TRANSITION_ISSUES === true,
      ...(panel ? { history, jira } : {}),
      ...status(
        s!,
        run,
        description,
        accountId,
        x.actor.permissions.ADMINISTER_PROJECTS === true,
      ),
      actorAccountId: accountId,
      canReview:
        !!run &&
        s!.lifecycleState === 'AWAITING_INDEPENDENT_VERIFICATION' &&
        x.config.verifierAccountIds.includes(accountId) &&
        (s!.protectionMode === 'DEMO_SANDBOX' ||
          run.submitterAccountId !== accountId) &&
        (!s!.activeLease ||
          s!.activeLease.expiresAt < x.now ||
          s!.activeLease.holderAccountId === accountId),
    }
  }
  if (op === EXPORT) {
    const runs: Run[] = []
    for (let n = (s!.projectRunFloor ?? 0) + 1; n <= s!.latestRunNumber; n++) {
      const r = await db.run(issue.issueId, n)
      requireThat(r, 'MISSING_RUN', 503)
      runs.push(r)
    }
    const result = record(s!, x, description, runs)
    requireThat(
      (await db.state(issue.issueId))?.version === s!.version,
      'CONCURRENT_STATE_CONFLICT',
      409,
    )
    return result
  }
  // Role and operation checks precede any idempotency lookup, including retries.
  if (op === LOCK) canLock(issue, x)
  else if (op === LEASE) {
    const r = asRole(p.role)
    if (!(p.action === 'RELEASE' && x.actor.permissions.ADMINISTER_PROJECTS))
      role(s!, x, r, run?.submitterAccountId)
  } else if (op === SUBMIT) role(s!, x, 'builder')
  else if (op === VOTE) {
    requireThat(
      run && run.runNumber === integer(p.runNumber),
      'STALE_RUN_VERDICT',
      409,
    )
    role(s!, x, 'verifier', run.submitterAccountId)
  } else if (op === RECONCILE) authorizeRemediation(s!, x)
  else throw new ProtocolError(400, 'INVALID_INPUT')
  const { context: ignored, issueKeyOrId: alias, ...body } = p
  const plan = await prepare<Reply>(
    { operation: op, idempotencyKey: str(p.idempotencyKey, 128) },
    {
      ...body,
      projectId: issue.projectId,
      panel,
      ...(s?.projectEpoch ? { projectEpoch: s.projectEpoch } : {}),
    },
    async () => ({ scopeId: issue.issueId, accountId }),
    db.cache,
  )
  if (plan.kind === 'replay') return plan.response
  requireThat(!retry, 'CONCURRENT_STATE_CONFLICT', 409)
  if (op === RECONCILE) {
    // A terminal create anomaly must not strand unrelated reserved jobs.
    s = await expireReservations(db, s!, x)
    requireThat(
      !s!.outbox.some((o) => o.status === 'RECONCILIATION_ANOMALY'),
      'OUTBOX_RECONCILIATION_ANOMALY',
      503,
    )
    requireThat(
      !s!.outbox.some((o) => o.status === 'MANUAL_RECOVERY_REQUIRED'),
      'OUTBOX_MANUAL_RECOVERY_REQUIRED',
      503,
    )
  }
  if (
    op === SUBMIT ||
    (op === VOTE && !panel) ||
    (op === LEASE && p.action !== 'CLAIM')
  ) {
    requireThat(
      typeof p.leaseId === 'string' && p.leaseId.trim(),
      'LEASE_MISMATCH',
      409,
    )
  }
  x.now = Date.now()
  const label = str(p.agentLabel ?? '', 128)
  if (
    op !== LOCK &&
    op !== RECONCILE &&
    !(op === LEASE && p.action === 'RELEASE') &&
    s?.contract.derivedFromDescription
  )
    requireThat(
      digest(description) === s.contract.sourceDescriptionHash,
      'STALE_CONTRACT_VERSION',
      409,
    )
  let next: State, written: Run | undefined
  if (op === LOCK) {
    if (p.expectedVersion !== undefined)
      requireThat(
        integer(p.expectedVersion) === (s?.version ?? 0),
        'CONCURRENT_STATE_CONFLICT',
        409,
      )
    const rows =
      p.requirementsJson === undefined
        ? undefined
        : array<Requirement>(p.requirementsJson)
    next = lock(
      issue,
      x,
      description,
      rows,
      s,
      p.requestedMode as Mode | undefined,
    )
  } else if (op === LEASE) {
    const action = p.action
    requireThat(
      action === 'CLAIM' || action === 'RENEW' || action === 'RELEASE',
    )
    next = lease(
      s!,
      x,
      action,
      asRole(p.role),
      action === 'CLAIM' ? randomUUID() : str(p.leaseId, 128),
      run,
      integer(p.leaseTtlSeconds ?? 900),
      label,
    )
  } else if (op === SUBMIT) {
    const logSha256 = str(p.logSha256)
    requireThat(/^[a-f0-9]{64}$/.test(logSha256))
    const mutation = submit(s!, x, str(p.leaseId, 128), {
      ...binding(p),
      logSha256,
      repoId: str(p.repoId),
      changedFiles: array<string>(p.changedFilesJson),
      testCommand: str(p.testCommand),
      exitCode: integer(p.exitCode),
      testsPassed: integer(p.testsPassed),
      testsFailed: integer(p.testsFailed),
      testsSkipped: integer(p.testsSkipped),
      testOutputExcerpt: str(p.testOutputExcerpt, 4000),
      requirementProofs: proofs(p, false).map(({ reqId, note }) => ({
        reqId,
        note,
      })),
    })
    next = mutation.state
    written = mutation.run
  } else if (op === VOTE) {
    const mutation = verdict(
      s!,
      run!,
      x,
      {
        ...binding(p),
        runNumber: integer(p.runNumber),
        reproductionCommand: str(p.reproductionCommand),
        reproductionExitCode: integer(p.reproductionExitCode),
        reproductionSummary: str(p.reproductionSummary),
        verdicts: proofs(p, true),
      },
      panel ? { panel: true } : { leaseId: str(p.leaseId, 128) },
      label,
    )
    next = mutation.state
    written = mutation.run
  } else next = { ...s!, version: s!.version + 1 }
  const response: Reply = {
    issueId: issue.issueId,
    version: next.version,
    lifecycleState: next.lifecycleState,
    contractVersion: next.contract.version,
    ...(next.requiresRelock
      ? {}
      : { contractHash: next.contract.contractHash }),
    runNumber: next.latestRunNumber,
    ...(op === LEASE ? { activeLease: next.activeLease } : {}),
    ...(op === RECONCILE
      ? {
          outbox: next.outbox.map(({ remediationId, status }) => ({
            remediationId,
            status,
          })),
          snapshot: 'before-dispatch',
        }
      : {}),
    ...(written
      ? { runId: written.runId, precheckFindings: written.precheckFindings }
      : {}),
  }
  try {
    await db.commit({
      before: s,
      state: next,
      configVersion: x.config.version,
      run: written,
      cache: { key: plan.key, value: plan.entry(200, response, x.now) },
    })
  } catch (e) {
    if (
      e instanceof ProtocolError &&
      e.status === 409 &&
      (await db.cache(plan.key))
    )
      return operate(op, p, ctx, db, panel, true)
    if (
      e instanceof ProtocolError &&
      e.status === 409 &&
      op === LEASE &&
      p.action === 'CLAIM'
    )
      throw new ProtocolError(409, 'LEASE_CONFLICT')
    throw e
  }
  if (x.actor.permissions.EDIT_ISSUES)
    await projectStatus(issue.issueId, next.lifecycleState, next.version).catch(
      () => undefined,
    )
  if (written || op === RECONCILE) {
    // Return the committed receipt even if a post-commit Jira operation fails.
    try {
      await dispatch(db, next, x)
    } catch {
      console.warn('Outbox requires reconciliation')
    }
  }
  return response
}
export async function boundary(call: () => Promise<Reply>) {
  try {
    return { statusCode: 200, ...(await call()) }
  } catch (err) {
    if (err instanceof ProtocolError)
      return {
        statusCode: err.status,
        error: err.code,
        ...(err.code === 'FORGE_USER_CONSENT_REQUIRED'
          ? { message: 'Open the AgentProof Jira panel once and grant access.' }
          : {}),
      }
    return { statusCode: 503, error: 'SERVICE_UNAVAILABLE' }
  }
}
// Forge actions admit ten top-level inputs. The transport may pack only report fields.
export function unpack(op: Action, p: Input) {
  if (op !== SUBMIT && op !== VOTE) return p
  const { reportJson, ...explicit } = p
  const fields = (
    op === SUBMIT
      ? 'changedFilesJson testCommand exitCode testsPassed testsFailed testsSkipped logSha256 testOutputExcerpt requirementProofsJson'
      : 'reproductionCommand reproductionExitCode reproductionSummary verdictsJson'
  ).split(' ')
  const allowed = [
    'context',
    'issueKeyOrId',
    'leaseId',
    'idempotencyKey',
    'contractVersion',
    'contractHash',
    'gitCommitSha',
    'runId',
    'agentLabel',
    op === SUBMIT ? 'repoId' : 'runNumber',
  ]
  requireThat(Object.keys(explicit).every((key) => allowed.includes(key)))
  const values = parseJson(reportJson)
  requireThat(
    values &&
      typeof values === 'object' &&
      !Array.isArray(values) &&
      Object.keys(values).length === fields.length &&
      fields.every((k) => Object.hasOwn(values, k)),
  )
  const report = values as Input
  for (const key of fields) {
    if (['exitCode', 'reproductionExitCode'].includes(key)) integer(report[key])
    else if (['testsPassed', 'testsFailed', 'testsSkipped'].includes(key))
      requireThat(integer(report[key]) >= 0)
    else str(report[key])
  }
  return { ...explicit, ...values }
}
export async function register(p: Input, ctx: Context) {
  return boundary(() => operate(LOCK, p, ctx))
}
export async function statusAction(p: Input, ctx: Context) {
  return boundary(() => operate(STATUS, p, ctx))
}
export async function discover(p: Input, ctx: Context) {
  return boundary(() => operate(NEXT, p, ctx))
}
export async function claim(p: Input, ctx: Context) {
  return boundary(() => operate(LEASE, p, ctx))
}
export async function deliver(p: Input, ctx: Context) {
  return boundary(() => operate(SUBMIT, unpack(SUBMIT, p), ctx))
}
export async function review(p: Input, ctx: Context) {
  return boundary(() => operate(VOTE, unpack(VOTE, p), ctx))
}
export async function recover(p: Input, ctx: Context) {
  return boundary(() => operate(RECONCILE, p, ctx))
}
export async function exportRecord(p: Input, ctx: Context) {
  return boundary(() => operate(EXPORT, p, ctx))
}
