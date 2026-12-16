import { evaluate } from './antiGamingEngine'
import { digest } from '../checks'
import { authorize } from '../services/authzService'
import { notice, requireThat } from './guards'
import type { Access, Issue, Run, State } from '../types/protocol'

export function gateAllows(
  s: State | undefined,
  i: Issue,
  description: unknown,
  edits: Record<string, unknown>,
) {
  if (s === undefined) return true
  try {
    const a = s.activeApproval,
      c = s.contract
    if (
      s.requiresRelock ||
      s.issueId !== i.issueId ||
      s.projectId !== i.projectId ||
      s.protectionMode !== 'STRICT_AUTHENTICATED' ||
      s.lifecycleState !== 'VERIFIED_READY_FOR_DONE' ||
      !a ||
      a.trustLevel !== 'E2' ||
      a.projectId !== i.projectId ||
      a.runNumber !== s.latestRunNumber ||
      a.contractVersion !== c.version ||
      a.contractHash !== c.contractHash ||
      !a.runId ||
      !a.repoId ||
      !/^[a-f0-9]{40}$/.test(a.gitCommitSha) ||
      !Number.isSafeInteger(a.runNumber) ||
      a.runNumber < 1 ||
      !/^[a-f0-9]{64}$/.test(c.contractHash) ||
      !a.builderAccountId ||
      !a.verifierAccountId ||
      a.builderAccountId === a.verifierAccountId
    )
      return false
    if (
      s.outbox.some(
        (o) =>
          o.status !== 'CREATED' ||
          !o.subTaskKey ||
          (o.projectId !== undefined && o.projectId !== s.projectId) ||
          (o.contractVersion !== undefined && o.contractVersion !== c.version),
      )
    )
      return false
    return (
      c.derivedFromDescription === false ||
      (c.derivedFromDescription === true &&
        !!edits &&
        typeof edits === 'object' &&
        !Array.isArray(edits) &&
        digest(description) === c.sourceDescriptionHash &&
        (!Object.hasOwn(edits, 'description') ||
          digest(edits.description) === c.sourceDescriptionHash))
    )
  } catch {
    return false
  }
}

export function record(s: State, x: Access, description: unknown, runs: Run[]) {
  authorize(s, x)
  requireThat(
    !s.contract.derivedFromDescription ||
      digest(description) === s.contract.sourceDescriptionHash,
    'RECORD_UNAVAILABLE',
    409,
  )
  const demo = s.protectionMode === 'DEMO_SANDBOX'
  const proof = demo ? s.demoVerification : s.activeApproval
  requireThat(
    proof &&
      (demo
        ? s.lifecycleState === 'DEMO_LOGICAL_VERIFIED' && !s.activeApproval
        : gateAllows(s, s, description, {})),
    'RECORD_UNAVAILABLE',
    409,
  )
  requireThat(
    runs.length === s.latestRunNumber - (s.projectRunFloor ?? 0) &&
      runs.every(
        (r, index) =>
          r.issueId === s.issueId &&
          r.projectId === s.projectId &&
          r.runNumber === (s.projectRunFloor ?? 0) + index + 1,
      ),
    'STALE_RUN_VERDICT',
    409,
  )
  const run = runs.at(-1)
  requireThat(
    run &&
      run.projectId === s.projectId &&
      run.runId === proof.runId &&
      run.gitCommitSha === proof.gitCommitSha &&
      run.repoId === proof.repoId &&
      run.contractHash === s.contract.contractHash &&
      run.contractVersion === s.contract.version &&
      run.verdict &&
      run.verdict.verifierAccountId ===
        (demo
          ? s.demoVerification?.actorAccountId
          : s.activeApproval?.verifierAccountId) &&
      (demo || run.submitterAccountId === s.activeApproval?.builderAccountId),
    'STALE_RUN_VERDICT',
    409,
  )
  const v = run.verdict
  requireThat(
    run.precheckFindings.length === 0 &&
      proof.runNumber === run.runNumber &&
      proof.contractHash === run.contractHash &&
      proof.contractVersion === run.contractVersion &&
      v.runId === run.runId &&
      v.runNumber === run.runNumber &&
      v.gitCommitSha === run.gitCommitSha &&
      v.contractVersion === run.contractVersion &&
      v.contractHash === run.contractHash,
    'STALE_RUN_VERDICT',
    409,
  )
  requireThat(
    evaluate(
      {
        contractHash: v.contractHash,
        contractVersion: v.contractVersion,
        runId: v.runId,
        runNumber: v.runNumber,
        gitCommitSha: v.gitCommitSha,
        reproductionCommand: v.reproductionCommand,
        reproductionSummary: v.reproductionSummary,
        reproductionExitCode: v.reproductionExitCode,
        verdicts: v.verdicts,
      },
      s.contract,
    ).length === 0,
    'INCOMPLETE_E2_VERDICT',
    422,
  )
  const title = demo
    ? 'DEMO — NON-AUTHORITATIVE — LOGICAL_SEPARATION_ONLY'
    : 'AgentProof Acceptance Record'
  const trust = demo
    ? 'LOGICAL_SEPARATION_ONLY'
    : 'E2: Independently Reproduced'
  const boundary =
    'E1: Builder-Reported. E2 requires an independent authenticated report. Forge cannot prove external execution cryptographically.'
  const history = runs.map((r) => ({
    runNumber: r.runNumber,
    runId: r.runId,
    commit: r.gitCommitSha,
    contractHash: r.contractHash,
    findings: r.precheckFindings,
    verdicts: r.verdict?.verdicts.map(({ reqId, status }) => ({
      reqId,
      status,
    })),
  }))
  const trace = s.outbox.map(({ remediationId, status, subTaskKey }) => ({
    remediationId,
    status,
    subTaskKey,
  }))
  const json = {
    title,
    trust,
    boundary,
    issueId: s.issueId,
    issueKey: s.issueKey,
    proof,
    history,
    trace,
    untrustedContentNotice: notice,
  }
  const markdown = [
    '# ' + title,
    trust,
    boundary,
    notice,
    '~~~json',
    JSON.stringify(json, null, 2).replace(/~/g, '\\u007e'),
    '~~~',
  ].join('\n\n')
  return { json, markdown }
}
