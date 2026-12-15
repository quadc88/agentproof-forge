import type { Contract, Delivery, Proof, Verdict } from '../types/protocol'
import { payload, requireThat, limit, safeText } from './guards'

const stub =
  /\b(?:TODO|FIXME|not implemented|placeholder|mocked only|skipped for now|left as future work|unable to verify)\b/i
const meaningful = (s: string) => s.match(/[\p{L}\p{N}]/gu)?.length ?? 0
function coverage(rows: Proof[], c: Contract) {
  requireThat(Array.isArray(rows))
  limit(rows.length <= 25)
  const seen = new Set<string>()
  for (const row of rows) {
    requireThat(row && typeof row.reqId === 'string')
    safeText(row.note, 1000)
    seen.add(row.reqId)
  }
  return (
    rows.length === c.requirements.length &&
    seen.size === rows.length &&
    c.requirements.every((r) => seen.has(r.reqId))
  )
}
export function precheck(d: Delivery, c: Contract) {
  payload(d)
  requireThat(
    d.contractVersion === c.version && d.contractHash === c.contractHash,
    'STALE_CONTRACT_VERSION',
    409,
  )
  requireThat(Array.isArray(d.changedFiles))
  limit(d.changedFiles.length <= 100)
  for (const path of d.changedFiles) safeText(path, 260)
  safeText(d.testOutputExcerpt, 4000)
  for (const text of [
    d.repoId,
    d.runId,
    d.gitCommitSha,
    d.logSha256,
    d.testCommand,
  ])
    safeText(text)
  const findings: string[] = []
  if (
    !d.repoId.trim() ||
    !/^[-\w.:]{1,128}$/.test(d.runId) ||
    !/^[0-9a-f]{40}$/.test(d.gitCommitSha) ||
    !/^[0-9a-f]{64}$/.test(d.logSha256) ||
    !d.changedFiles.length ||
    d.changedFiles.some((s) => !s.trim()) ||
    !d.testOutputExcerpt.trim()
  )
    findings.push('INVALID_ARTIFACT')
  if (!coverage(d.requirementProofs, c))
    findings.push('MISSING_REQUIREMENT_COVERAGE')
  if (
    !d.testCommand.trim() ||
    d.exitCode !== 0 ||
    !Number.isSafeInteger(d.testsPassed) ||
    d.testsPassed < 1 ||
    d.testsFailed !== 0 ||
    d.testsSkipped !== 0
  )
    findings.push('INVALID_TEST_EVIDENCE')
  if (
    stub.test(d.testOutputExcerpt) ||
    d.requirementProofs.some(
      (p) => stub.test(p.note) || meaningful(p.note) < 25,
    )
  )
    findings.push('PREMATURE_STOP_DETECTED')
  return findings
}
export function evaluate(v: Verdict, c: Contract) {
  payload(v)
  const covered = coverage(v.verdicts, c)
  for (const row of v.verdicts)
    requireThat(['PASS', 'FAIL', 'INCOMPLETE'].includes(row.status))
  const failing = v.verdicts.filter((x) => x.status !== 'PASS')
  if (failing.length) {
    requireThat(covered, 'INCOMPLETE_E2_VERDICT', 422)
    return failing.map((x) => x.reqId)
  }
  requireThat(
    covered &&
      v.verdicts.every((x) => x.note.trim().length >= 15) &&
      typeof v.reproductionCommand === 'string' &&
      v.reproductionCommand.trim() &&
      v.reproductionExitCode === 0 &&
      typeof v.reproductionSummary === 'string' &&
      v.reproductionSummary.trim().length >= 20,
    'INCOMPLETE_E2_VERDICT',
    422,
  )
  return []
}
