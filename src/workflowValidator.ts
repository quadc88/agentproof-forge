import api, { route } from '@forge/api'
import { store } from './services/entityStore'
import { gateAllows } from './core/recordBuilder'
import { digest } from './checks'
import { requireThat } from './core/guards'

type Event = {
  issue: { id: string | number; projectId?: string | number }
  modifiedFields?: Record<string, unknown>
}
const deny = (
  errorMessage = 'AgentProof could not verify authoritative acceptance state (fail-closed).',
) => ({ result: false, errorMessage })
export async function validate(event: Event) {
  try {
    const raw = event.issue.id
    requireThat(
      (typeof raw === 'string' || Number.isSafeInteger(raw)) &&
        /^[1-9]\d*$/.test(String(raw)),
    )
    const id = String(raw),
      s = await store.state(id)
    if (s === undefined) return { result: true }
    if (
      s.protectionMode === 'DEMO_SANDBOX' ||
      s.lifecycleState === 'DEMO_LOGICAL_VERIFIED'
    )
      return deny(
        'Demo-mode issues cannot unlock an official AgentProof Done Gate.',
      )
    const edits = event.modifiedFields
    requireThat(
      edits &&
        typeof edits === 'object' &&
        !Array.isArray(edits) &&
        !Object.hasOwn(edits, 'project'),
    )
    const res = await api
      .asApp()
      .requestJira(route`/rest/api/3/issue/${id}?fields=project,description`)
    requireThat(res.ok)
    const { fields, id: live } = await res.json()
    requireThat(
      live === id &&
        typeof fields.project.id === 'string' &&
        /^\d+$/.test(fields.project.id),
    )
    if (
      fields.project.id !== s.projectId ||
      (event.issue.projectId !== undefined &&
        String(event.issue.projectId) !== s.projectId)
    )
      return deny(
        "Issue moved across projects after verification. Re-verify under the new project's authorized roles.",
      )
    const c = s.contract
    if (
      c.derivedFromDescription &&
      (digest(fields.description) !== c.sourceDescriptionHash ||
        (Object.hasOwn(edits, 'description') &&
          digest(edits.description) !== c.sourceDescriptionHash))
    )
      return deny(
        'Contract drift detected: Jira requirements changed during or after verification. Re-lock contract and re-verify.',
      )
    if (
      !gateAllows(
        s,
        { ...s, issueId: id, projectId: fields.project.id },
        fields.description,
        edits,
      )
    )
      return deny()
    requireThat((await store.state(id))?.version === s.version)
    return { result: true }
  } catch {
    return deny()
  }
}
