import api, { route } from '@forge/api'
import { randomUUID } from 'node:crypto'
import { authorize } from './authzService'
import { reconcile, remediationId } from './outboxReconciler'
import { checkSubtask, jiraGet } from './jiraClient'
import type { Access, Remediation, State } from '../types/protocol'
import type { Repository } from './entityStore'
import { requireThat } from '../core/guards'

const adf = (text: string) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})
const post = (path: ReturnType<typeof route>, body: unknown) =>
  api.asUser().requestJira(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const label = (item: Remediation) => 'ap-rem-' + item.remediationId
const validKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(key)

// A searchable label is a hint. Only the canonical issue read can confirm the
// immutable parent and the dispatch recorded before the create request.
async function confirm(s: State, item: Remediation, id: unknown, key: string) {
  if (
    typeof id !== 'string' ||
    !/^\d+$/.test(id) ||
    id === s.issueId ||
    !item.dispatchId ||
    !item.dispatchedBy
  )
    return false
  const candidate = await jiraGet(
    route`/rest/api/3/issue/${id}?fields=project,parent,issuetype,labels,summary,creator`,
  ).catch(() => undefined)
  if (!candidate) return false
  const f = candidate.fields
  return (
    candidate.id === id &&
    candidate.key === key &&
    f?.project?.id === s.projectId &&
    f.parent?.id === s.issueId &&
    f.issuetype?.subtask === true &&
    f.creator?.accountId === item.dispatchedBy &&
    f.summary === item.title &&
    Array.isArray(f.labels) &&
    f.labels.includes(label(item)) &&
    f.labels.includes('ap-dispatch-' + item.dispatchId)
  )
}
async function checkProject(s: State) {
  const p = await jiraGet(route`/rest/api/3/issue/${s.issueId}?fields=project`)
  requireThat(
    p.id === s.issueId && p.fields?.project?.id === s.projectId,
    'STALE_PROJECT',
    409,
  )
}
export async function search(s: State, item: Remediation) {
  requireThat(
    /^\d+$/.test(s.projectId) && /^[a-f0-9]{16}$/.test(item.remediationId),
  )
  const resp = await post(route`/rest/api/3/search/jql`, {
    jql: 'project = "' + s.projectId + '" AND labels = "' + label(item) + '"',
    fields: ['key'],
    maxResults: 100,
  })
  requireThat(resp.ok, 'JIRA_REQUEST_FAILED', 503)
  const data = await resp.json()
  requireThat(
    Array.isArray(data.issues) && !data.nextPageToken && data.isLast !== false,
    'INCOMPLETE_SEARCH',
    503,
  )
  const keys = data.issues.map((i: { key: string }) => i.key)
  requireThat(keys.every(validKey))
  const confirmedKey =
    keys.length === 1 && (await confirm(s, item, data.issues[0].id, keys[0]))
      ? keys[0]
      : undefined
  return { keys, confirmedKey }
}

async function create(s: State, item: Remediation) {
  let types
  try {
    types = await jiraGet(
      route`/rest/api/3/issue/createmeta/${s.projectId}/issuetypes?maxResults=100`,
    )
  } catch {
    return {
      ...item,
      status: 'FAILED_RECOVERABLE' as const,
      lastError: 'CREATE_METADATA',
      updatedAt: Date.now(),
    }
  }
  const options: { id: string; name: string; subtask: boolean }[] =
    types.issueTypes ?? types.values ?? []
  const type =
    options.find((t) => t.subtask) ?? options.find((t) => t.name === 'Task')
  if (!type || !/^\d+$/.test(type.id))
    return {
      ...item,
      status: 'FAILED_RECOVERABLE' as const,
      lastError: 'NO_REMEDIATION_TYPE',
      updatedAt: Date.now(),
    }
  const fields = {
    project: { id: s.projectId },
    issuetype: { id: type.id },
    summary: item.title,
    labels: [label(item), 'ap-dispatch-' + item.dispatchId],
    description: adf(item.failureReason + ' — ' + item.passCriteria),
    ...(type.subtask ? { parent: { id: s.issueId } } : {}),
  }
  // No create request was sent if metadata resolution failed.
  await checkProject(s)
  const response = await post(route`/rest/api/3/issue`, { fields })
  if (!response.ok)
    return reconcile(
      item,
      { kind: 'rejected', http: response.status },
      Date.now(),
    )
  const { key } = await response.json()
  requireThat(validKey(key))
  const created = reconcile(item, { kind: 'created', key }, Date.now())
  return { created, fallback: !type.subtask }
}
export const jiraEffects = {
  create,
  search,
  async link(s: State, key: string) {
    const task = await jiraGet(
      route`/rest/api/3/issue/${key}?fields=project,issuetype`,
    )
    requireThat(
      task.key === key &&
        task.fields?.project?.id === s.projectId &&
        task.fields?.issuetype?.subtask === false,
    )
    const link = await post(route`/rest/api/3/issueLink`, {
      type: { name: 'Relates' },
      inwardIssue: { id: s.issueId },
      outwardIssue: { key },
    })
    requireThat(link.ok)
  },
  async comment(s: State, n: number) {
    const res = await post(route`/rest/api/3/issue/${s.issueId}/comment`, {
      body: adf(
        'AgentProof E2 independent review accepted run ' +
          n +
          '. External execution is reported, not cryptographically proven.',
      ),
    })
    requireThat(res.ok)
  },
  async close(s: State, key: string) {
    const id = await checkSubtask(key, s.projectId, s.issueId)
    const transitions = await jiraGet(
      route`/rest/api/3/issue/${id}/transitions`,
    )
    const done = transitions.transitions.find(
      (t: { to: { statusCategory: { key: string } } }) =>
        t.to.statusCategory.key === 'done',
    )
    requireThat(done?.id)
    requireThat(
      (
        await post(route`/rest/api/3/issue/${id}/transitions`, {
          transition: { id: done.id },
        })
      ).ok,
    )
  },
}

// No Jira writes here. A missing timestamp is a legacy reservation with
// unknown outcome. Keep the original identity, even if another user reconciles.
export async function expireReservations(db: Repository, s: State, x: Access) {
  authorize(s, x)
  const now = Date.now()
  let changed = false
  const jobs = s.sideEffectOutbox.map((job) => {
    if (
      job.status !== 'DISPATCHING' ||
      (typeof job.reservedAt === 'number' &&
        Number.isSafeInteger(job.reservedAt) &&
        now < job.reservedAt + 120000)
    )
      return job
    changed = true
    return {
      ...job,
      status: 'FAILED_NONBLOCKING' as const,
      lastError: 'UNKNOWN_AFTER_INTERRUPTION',
    }
  })
  if (!changed) return s
  const next = { ...s, sideEffectOutbox: jobs, version: s.version + 1 }
  await db.commit({ before: s, state: next, configVersion: x.config.version })
  return next
}

// Called only after the authoritative mutation and its idempotency entry commit.
// A failed result write leaves DISPATCHING for expiry. Never retry an ambiguous create.
export async function dispatch(
  db: Repository,
  initial: State,
  x: Access,
  effects = jiraEffects,
) {
  let current = await expireReservations(db, initial, x)
  const persist = async (next: State) => {
    next.version = current.version + 1
    await db.commit({
      before: current,
      state: next,
      configVersion: x.config.version,
    })
    current = next
  }
  const replace = async (index: number, item: Remediation) => {
    const outbox = current.outbox.slice()
    outbox[index] = item
    await persist({ ...current, outbox })
  }
  const { accountId, permissions } = x.actor
  const canCreate =
    permissions.CREATE_ISSUES === true &&
    (permissions.ADMINISTER_PROJECTS === true ||
      x.config.builderAccountIds.includes(accountId) ||
      x.config.verifierAccountIds.includes(accountId))
  for (let index = 0; index < current.outbox.length; index++) {
    const item = current.outbox[index],
      now = Date.now()
    if (item.status === 'CREATED') continue
    if (
      item.projectId !== current.projectId ||
      item.contractVersion !== current.contract.version ||
      item.remediationId !== remediationId(current, item.runNumber, item.reqId)
    ) {
      if (
        item.status !== 'MANUAL_RECOVERY_REQUIRED' &&
        item.status !== 'RECONCILIATION_ANOMALY'
      )
        await replace(index, {
          ...item,
          status: 'MANUAL_RECOVERY_REQUIRED',
          lastError: 'UNPROVEN_ORIGIN',
          updatedAt: now,
        })
      continue
    }
    if (item.status === 'DISPATCHING') {
      const next = reconcile(item, { kind: 'expire' }, now)
      if (next !== item) await replace(index, next)
    } else if (item.status === 'UNKNOWN' && canCreate) {
      const result = await effects.search(current, item)
      await replace(index, reconcile(item, { kind: 'poll', ...result }, now))
    } else if (['PENDING', 'FAILED_RECOVERABLE'].includes(item.status)) {
      if (!canCreate) {
        if (item.status === 'PENDING')
          await replace(index, {
            ...item,
            status: 'FAILED_RECOVERABLE',
            lastError: 'CREATE_ISSUES',
            updatedAt: now,
          })
        continue
      }
      const sent = {
        ...reconcile(item, { kind: 'dispatch' }, now),
        dispatchId: randomUUID(),
        dispatchedBy: accountId,
      }
      await replace(index, sent)
      let result: Remediation
      let fallback = false
      try {
        const response = await effects.create(current, sent)
        if ('created' in response) {
          result = response.created
          fallback = response.fallback
        } else result = response
      } catch {
        result = reconcile(sent, { kind: 'uncertain' }, Date.now())
      }
      if (fallback) {
        const outbox = current.outbox.slice()
        outbox[index] = result
        await persist({
          ...current,
          outbox,
          sideEffectOutbox: [
            ...current.sideEffectOutbox,
            {
              kind: 'RELATES',
              actorAccountId: accountId,
              projectId: current.projectId,
              contractVersion: current.contract.version,
              status: 'PENDING',
              subTaskKey: result.subTaskKey,
              runNumber: item.runNumber,
            },
          ],
        })
        continue
      }
      await replace(index, result)
    }
  }

  for (const [index, job] of current.sideEffectOutbox.entries()) {
    const fail = async (lastError: string) => {
      const jobs = current.sideEffectOutbox.slice()
      jobs[index] = { ...job, status: 'FAILED_NONBLOCKING', lastError }
      await persist({ ...current, sideEffectOutbox: jobs })
    }
    if (job.status !== 'PENDING') continue
    if (
      job.projectId !== current.projectId ||
      job.contractVersion !== current.contract.version ||
      !job.actorAccountId
    ) {
      await fail('UNPROVEN_ORIGIN')
      continue
    }
    if (job.actorAccountId !== accountId) continue
    if (job.kind === 'RELATES') {
      if (!canCreate) continue
    } else if (
      job.runNumber !== current.latestRunNumber ||
      current.activeApproval?.verifierAccountId !== accountId ||
      !x.config.verifierAccountIds.includes(accountId)
    )
      continue
    const duplicate = current.sideEffectOutbox.some(
      (other, j) =>
        j !== index &&
        other.kind === job.kind &&
        other.runNumber === job.runNumber &&
        other.subTaskKey === job.subTaskKey &&
        other.status !== 'PENDING',
    )
    if (duplicate) {
      await fail('DUPLICATE_SUPPRESSED')
      continue
    }
    const reserved = current.sideEffectOutbox.slice()
    reserved[index] = { ...job, status: 'DISPATCHING', reservedAt: Date.now() }
    await persist({ ...current, sideEffectOutbox: reserved })
    try {
      await checkProject(current)
      if (job.kind === 'AUDIT_COMMENT')
        await effects.comment(current, job.runNumber)
      else if (job.kind === 'RELATES') {
        requireThat(job.subTaskKey)
        await effects.link(current, job.subTaskKey)
      } else {
        requireThat(job.subTaskKey && permissions.TRANSITION_ISSUES)
        await effects.close(current, job.subTaskKey)
      }
    } catch {
      await fail('JIRA_WRITE_UNCONFIRMED')
      continue
    }
    const jobs = current.sideEffectOutbox.slice()
    jobs[index] = { ...reserved[index], status: 'DONE' }
    await persist({ ...current, sideEffectOutbox: jobs })
  }
  return current
}
