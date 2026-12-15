import React, { useState } from 'react'
import ForgeReconciler, {
  Stack,
  Button,
  Text,
  Heading,
  Textfield,
  Label,
  Checkbox,
} from '@forge/react'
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
        Enter comma-separated Atlassian account IDs. Empty roles block access.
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
      <Checkbox
        label="Allow new demo contracts (never unlocks Done)"
        isChecked={demo}
        onChange={() => toggle(!demo)}
      />
      <Button
        appearance="primary"
        isDisabled={busy}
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
        Refresh project
      </Button>
      {error && <Text>{error}</Text>}
      {data && (
        <Stack space="space.150">
          <Text>
            First 25 visible issues · {data.items.length} tracked ·{' '}
            {data.items.filter((i) => i.leased).length} leased ·{' '}
            {data.items.reduce((n, i) => n + i.open, 0)} open fixes
          </Text>
          {data.items.map((i) => (
            <Text key={i.issueId}>
              {i.issueKey} · {i.lifecycleState} · {i.mode} ·{' '}
              {i.leased ? 'Leased' : 'No lease'} · {i.open} open fixes
            </Text>
          ))}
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
