import React, { useState } from 'react'
import ForgeReconciler, {
  Stack,
  Link,
  Button,
  Text,
  Heading,
  Lozenge,
  Textfield,
  Frame,
  Inline,
  Label,
} from '@forge/react'
import { lifecycle, words } from './display'
import type { State, Run } from './types/protocol'
import { useData } from './useData'
type Status = State & {
  latestRun?: Run
  history?: {
    number: number
    version: number
    sha: string
    failed: number
    passed: number
    review?: string[]
    findings: string[]
  }[]
  jira?: Record<string, { name: string; done: boolean }>
  gateStatus: string
  blockingReasons: string[]
  maxAttempts: number
  canTransition: boolean
  canReview: boolean
  trustLevel: string
  contractDrift: boolean
  untrustedContentNotice: string
}
function Review({
  data,
  send,
  busy,
}: {
  data: Status
  send: (body: Record<string, unknown>) => void
  busy: boolean
}) {
  const [notes, set] = useState<Record<string, string>>({}),
    [choices, choose] = useState<Record<string, string>>({})
  const [cmd, command] = useState(''),
    [summary, describe] = useState(''),
    [code, exit] = useState('')
  const { runNumber, runId, contractVersion, contractHash, gitCommitSha } =
    data.latestRun!
  const rows = data.contract.requirements.map(({ reqId }) => ({
    reqId,
    note: notes[reqId] ?? '',
    status: choices[reqId],
  }))
  return (
    <Stack space="space.100">
      <Heading size="small">Report independent reproduction</Heading>
      {rows.map(({ reqId, note, status }) => (
        <Stack key={reqId}>
          <Inline space="space.100">
            <Text>{reqId}</Text>
            {['PASS', 'FAIL', 'INCOMPLETE'].map((v) => (
              <Button
                key={v}
                isSelected={v === status}
                onClick={() => choose({ ...choices, [reqId]: v })}
              >
                {v}
              </Button>
            ))}
          </Inline>
          <Label labelFor={reqId}>Observed result for {reqId}</Label>
          <Textfield
            id={reqId}
            value={note}
            onChange={(e) => set({ ...notes, [reqId]: e.target.value })}
          />
        </Stack>
      ))}
      <Label labelFor="cmd">Reproduction command</Label>
      <Textfield
        id="cmd"
        value={cmd}
        onChange={(e) => command(e.target.value)}
      />
      <Label labelFor="code">Exit code</Label>
      <Textfield
        id="code"
        value={code}
        onChange={(e) => exit(e.target.value)}
      />
      <Label labelFor="summary">Independent findings</Label>
      <Textfield
        id="summary"
        value={summary}
        onChange={(e) => describe(e.target.value)}
      />
      <Button
        appearance="primary"
        isDisabled={
          busy ||
          !cmd.trim() ||
          !/^\d+$/.test(code) ||
          summary.trim().length < 20 ||
          rows.some((r) => !r.status || r.note.trim().length < 15)
        }
        onClick={() =>
          send({
            runNumber,
            runId,
            contractVersion,
            contractHash,
            gitCommitSha,
            reproductionCommand: cmd,
            reproductionSummary: summary,
            reproductionExitCode: Number(code),
            verdictsJson: JSON.stringify(rows),
          })
        }
      >
        Submit verdict for run {runNumber}
      </Button>
    </Stack>
  )
}
function Panel() {
  const { data: s, busy, error, refresh } = useData<Status>('status')
  const run =
    s?.latestRun?.contractVersion === s?.contract.version
      ? s?.latestRun
      : undefined
  const demo = s?.protectionMode === 'DEMO_SANDBOX'
  const created =
    s?.outbox.filter((o) => o.status === 'CREATED' && o.subTaskKey).length ?? 0
  const requirements = s?.contract.requirements ?? []
  const covered = requirements.filter((r) =>
    run?.requirementProofs?.some((p) => p.reqId === r.reqId),
  ).length
  const passed = requirements.filter((r) =>
    run?.verdict?.verdicts.some(
      (v) => v.reqId === r.reqId && v.status === 'PASS',
    ),
  ).length
  return (
    <Stack space="space.150">
      <Button isDisabled={busy} onClick={() => refresh()}>
        {busy ? 'Checking access and evidence…' : 'Refresh evidence'}
      </Button>
      {error && (
        <Text>
          {error === 'UNINITIALIZED'
            ? 'No acceptance contract yet.'
            : words(error)}
        </Text>
      )}
      {s && (
        <Stack space="space.150">
          <Inline space="space.100">
            <Lozenge
              appearance={
                s.contractDrift
                  ? 'removed'
                  : s.trustLevel === 'E2'
                    ? 'success'
                    : 'inprogress'
              }
            >
              {s.contractDrift
                ? 'Requirements changed'
                : lifecycle(s.lifecycleState)}
            </Lozenge>
            <Text>
              {demo
                ? 'DEMO · Non-authoritative'
                : s.trustLevel === 'E2'
                  ? 'E2 · Independently reproduced'
                  : s.trustLevel === 'E1'
                    ? 'E1 · Builder reported'
                    : 'No current evidence'}
            </Text>
          </Inline>
          {s.protectionMode === 'DEMO_SANDBOX' && (
            <Text>Demo only. This issue cannot unlock Done.</Text>
          )}
          {s.contractDrift && (
            <Text>
              Requirements changed. Lock a new contract before review.
            </Text>
          )}
          <Heading size="small">
            Done gate ·{' '}
            {s.gateStatus === 'CLEAR'
              ? 'Clear at last check'
              : s.gateStatus === 'BLOCKED'
                ? 'Blocked'
                : 'Unavailable'}
          </Heading>
          {s.blockingReasons?.map((reason) => (
            <Text key={reason}>{reason}</Text>
          ))}
          <Text>
            {s.canTransition
              ? 'Jira transition permission present.'
              : 'Jira transition permission not confirmed.'}{' '}
            E2 is evidence only. Jira checks permissions, edits and workflow
            rules again at transition.
          </Text>
          <Text>{s.untrustedContentNotice}</Text>
          <Heading size="small">
            Contract v{s.contract.version} ·{' '}
            {run ? 'Run ' + run.runNumber : 'Awaiting delivery'}
          </Heading>
          {run && (
            <Text>
              {run.repoId} · {run.gitCommitSha} · {run.testsPassed} passed ·{' '}
              {run.testsFailed} failed · {run.testsSkipped} skipped
            </Text>
          )}
          <Heading size="small">Requirement coverage</Heading>
          <Text>
            {covered} of {requirements.length} reported · {passed} of{' '}
            {requirements.length} passed{' '}
            {demo ? 'demo review' : 'independent review'}
          </Text>
          {requirements.map((r) => (
            <Stack key={r.reqId}>
              <Text>
                {r.reqId} · {r.description}
              </Text>
              <Text>
                Builder ·{' '}
                {(run?.contractVersion === s.contract.version &&
                  run.requirementProofs.find((p) => p.reqId === r.reqId)
                    ?.note) ||
                  'No current evidence'}
              </Text>
              <Text>
                Review ·{' '}
                {(run?.contractVersion === s.contract.version &&
                  run.verdict?.verdicts.find((p) => p.reqId === r.reqId)
                    ?.status) ||
                  'Pending'}
              </Text>
              <Text>
                {run?.verdict?.verdicts.find((v) => v.reqId === r.reqId)?.note}
              </Text>
            </Stack>
          ))}
          <Text>
            Lease ·{' '}
            {s.activeLease
              ? s.activeLease.role +
                ' until ' +
                new Date(s.activeLease.expiresAt).toISOString()
              : 'None'}
          </Text>
          <Heading size="small">
            Recent attempts · latest 10 in this project
          </Heading>
          {!s.history?.length && (
            <Text>No recorded attempts in this project.</Text>
          )}
          {s.maxAttempts && (
            <Text>
              Remediation attempts · {s.remediationAttempts} of {s.maxAttempts}
            </Text>
          )}
          {s.escalationReport && (
            <Text>
              Human review required · {words(s.escalationReport.reason)} ·{' '}
              {s.escalationReport.unresolvedReqs.join(', ')}
            </Text>
          )}
          {s.history?.map((h) => (
            <Stack key={h.number}>
              <Text>
                Run {h.number} · v{h.version} · {h.sha.slice(0, 10)} ·{' '}
                {h.passed} passed · {h.failed} failed
              </Text>
              <Text>
                {h.review?.join(' · ') || 'No verdict'} {h.findings.join(' · ')}
              </Text>
            </Stack>
          ))}
          <Heading size="small">Remediation</Heading>
          <Text>
            Pending Jira creation · {s.outbox.length - created} · Created ·{' '}
            {created}
          </Text>
          {created > 0 && (
            <Text>
              Creation does not mean closure. Status checked for up to six
              recent subtasks.
            </Text>
          )}
          {s.outbox.map((o) => {
            const key = o.subTaskKey,
              j = key ? s.jira?.[key] : undefined
            return (
              <Stack key={o.remediationId}>
                <Text>
                  {o.reqId} · {words(o.status)} {o.lastError}
                </Text>
                {key && (
                  <Inline space="space.100">
                    {j ? (
                      <Link href={'/browse/' + key}>{key}</Link>
                    ) : (
                      <Text>{key}</Text>
                    )}
                    <Text>
                      {j
                        ? j.name +
                          (j.done ? ' · Done category' : ' · Still open')
                        : 'Status unavailable'}
                    </Text>
                  </Inline>
                )}
              </Stack>
            )
          })}
          {s.sideEffectOutbox.map((j, i) => (
            <Text key={i}>
              Run {j.runNumber} · {j.subTaskKey}{' '}
              {j.kind === 'CLOSE_SUBTASK'
                ? 'Close Jira subtask'
                : words(j.kind)}{' '}
              ·{' '}
              {j.status === 'FAILED_NONBLOCKING'
                ? 'Failed. Check Jira manually. This does not revoke approval.'
                : words(j.status)}
            </Text>
          ))}
          {s.canReview && !s.contractDrift && run && (
            <Review
              key={run.runNumber}
              data={s}
              busy={busy}
              send={(p) => refresh('review', p)}
            />
          )}
          {!s.contractDrift &&
            ['VERIFIED_READY_FOR_DONE', 'DEMO_LOGICAL_VERIFIED'].includes(
              s.lifecycleState,
            ) &&
            (demo || s.gateStatus === 'CLEAR') && (
              <Stack>
                <Heading size="small">
                  {demo
                    ? 'Demo record · Non-authoritative'
                    : 'Acceptance record'}
                </Heading>
                <Text>
                  Markdown with JSON · Commit, review history and remediation
                  trace. Access is checked again before copying.
                </Text>
                <Frame resource="copy" />
              </Stack>
            )}
        </Stack>
      )}
    </Stack>
  )
}
ForgeReconciler.render(<Panel />)
