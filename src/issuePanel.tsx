import React, { useState } from 'react'
import ForgeReconciler, {
  Stack,
  Button,
  Text,
  Heading,
  Lozenge,
  Textfield,
  Frame,
  Inline,
  Label,
} from '@forge/react'
import type { State, Run } from './types/protocol'
import { useData } from './useData'
type Status = State & {
  latestRun?: Run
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
  const run = s?.latestRun
  return (
    <Stack space="space.150">
      <Button isDisabled={busy} onClick={() => refresh()}>
        Refresh evidence
      </Button>
      {error && (
        <Text>
          {error === 'UNINITIALIZED' ? 'No acceptance contract yet.' : error}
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
              {s.lifecycleState}
            </Lozenge>
            <Text>{s.trustLevel}</Text>
          </Inline>
          {s.protectionMode === 'DEMO_SANDBOX' && (
            <Text>Demo only. This issue cannot unlock Done.</Text>
          )}
          {s.contractDrift && (
            <Text>
              Requirements changed. Lock a new contract before review.
            </Text>
          )}
          <Text>{s.untrustedContentNotice}</Text>
          <Heading size="small">
            Contract v{s.contract.version} · Run {s.latestRunNumber}
          </Heading>
          {run && (
            <Text>
              {run.repoId} · {run.gitCommitSha} · {run.testsPassed} passed ·{' '}
              {run.testsFailed} failed · {run.testsSkipped} skipped
            </Text>
          )}
          {s.contract.requirements.map((r) => (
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
          <Text>Remediations · {s.outbox.length}</Text>
          {s.outbox.map((o) => (
            <Text key={o.remediationId}>
              {o.reqId} · {o.status} {o.subTaskKey} {o.lastError}
            </Text>
          ))}
          {s.sideEffectOutbox.map((j, i) => (
            <Text key={i}>
              {j.kind} · {j.status}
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
            ) && <Frame resource="copy" />}
        </Stack>
      )}
    </Stack>
  )
}
ForgeReconciler.render(<Panel />)
