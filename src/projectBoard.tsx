import React, { useState } from 'react'
import ForgeReconciler, {
  Stack,
  Link,
  Lozenge,
  Inline,
  Button,
  Text,
  Heading,
  Textfield,
  Label,
  Checkbox,
} from '@forge/react'
import { lifecycle, words } from './display'
import type { Config } from './types/protocol'
import { useData } from './useData'
type Board = {
  admin: boolean
  config?: Config
  items: {
    issueId: string
    issueKey: string
    lifecycleState: string
    mode: string
    leased: boolean
    open: number
    created: number
    failedEffects: number
    gateStatus: string
    blockingReasons: string[]
  }[]
}
const keys = [
  'builderAccountIds',
  'verifierAccountIds',
  'contractAdminAccountIds',
] as const
function Policy({
  config: c,
  save,
  busy,
}: {
  config?: Config
  save: (p: Record<string, unknown>) => void
  busy: boolean
}) {
  const [ids, set] = useState<Record<string, string>>({}),
    [demo, toggle] = useState(!!c?.demoModeEnabled),
    [max, limit] = useState(String(c?.maxRemediationAttempts ?? 5))
  const value = (k: (typeof keys)[number]) => ids[k] ?? c?.[k].join(', ') ?? ''
  return (
    <Stack space="space.100">
      <Heading size="medium">Project policy · v{c?.version ?? 0}</Heading>
      <Text>
        Enter comma-separated Atlassian account IDs. Separate builders and
        verifiers for independent review. Project administrators retain policy
        access.
      </Text>
      {keys.map((k, i) => (
        <Stack key={k}>
          <Label labelFor={k}>
            {['Builders', 'Verifiers', 'Contract administrators'][i]}
          </Label>
          <Textfield
            id={k}
            value={value(k)}
            onChange={(e) => set({ ...ids, [k]: e.target.value })}
          />
        </Stack>
      ))}
      <Label labelFor="max">Maximum remediation attempts (1–10)</Label>
      <Textfield id="max" value={max} onChange={(e) => limit(e.target.value)} />
      {!/^([1-9]|10)$/.test(max) && (
        <Text>Enter a whole number from 1 to 10.</Text>
      )}
      <Checkbox
        label="Allow new demo contracts (never unlocks Done)"
        isChecked={demo}
        onChange={() => toggle(!demo)}
      />
      <Button
        appearance="primary"
        isDisabled={busy || !/^([1-9]|10)$/.test(max)}
        onClick={() =>
          save({
            ...Object.fromEntries(
              keys.map((k) => [
                k,
                value(k)
                  .split(/[\s,]+/)
                  .filter(Boolean),
              ]),
            ),
            demoModeEnabled: demo,
            maxRemediationAttempts: Number(max),
            expectedVersion: c?.version ?? 0,
          })
        }
      >
        Save policy
      </Button>
    </Stack>
  )
}
function BoardPage() {
  const { data, busy, error, refresh } = useData<Board>('board')
  return (
    <Stack space="space.200">
      <Heading size="large">AgentProof Control Tower</Heading>
      <Button isDisabled={busy} onClick={() => refresh()}>
        {busy ? 'Checking project access…' : 'Refresh project'}
      </Button>
      {error && <Text>{words(error)}</Text>}
      {data && (
        <Stack space="space.150">
          <Text>
            Up to 25 visible issues · {data.items.length} tracked ·{' '}
            {data.items.filter((i) => i.leased).length} leased ·{' '}
            {data.items.reduce((n, i) => n + i.open, 0)} pending Jira creations
          </Text>
          {!data.items.length && <Text>No tracked issues in this page.</Text>}
          {data.items.map((i) => (
            <Stack key={i.issueId} space="space.050">
              <Inline space="space.100">
                <Link href={'/browse/' + i.issueKey}>{i.issueKey}</Link>
                <Lozenge
                  appearance={i.gateStatus === 'CLEAR' ? 'success' : 'default'}
                >
                  {lifecycle(i.lifecycleState)}
                </Lozenge>
                <Text>
                  {i.mode === 'DEMO_SANDBOX'
                    ? 'DEMO · Non-authoritative'
                    : i.gateStatus === 'CLEAR'
                      ? 'E2 · Gate clear at last check'
                      : 'Formal · Gate blocked'}{' '}
                  · {i.leased ? 'Leased' : 'No lease'}
                </Text>
              </Inline>
              {i.blockingReasons.map((r) => (
                <Text key={r}>{r}</Text>
              ))}
              <Text>
                Pending Jira creation · {i.open} · Created · {i.created} ·
                Failed follow-up actions · {i.failedEffects}
              </Text>
            </Stack>
          ))}
          <Text>
            Open an issue for current subtask status and evidence. Creation does
            not confirm closure.
          </Text>
          {data.admin && (
            <Policy
              key={data.config?.version ?? 0}
              config={data.config}
              busy={busy}
              save={(p) => refresh('config', p)}
            />
          )}
        </Stack>
      )}
    </Stack>
  )
}
ForgeReconciler.render(<BoardPage />)
