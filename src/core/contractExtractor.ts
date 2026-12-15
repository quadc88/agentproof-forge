import { digest } from '../checks'
import type { Requirement, Contract } from '../types/protocol'
import { payload, requireThat, limit, safeText } from './guards'
import { adfText } from './adfParser'

export function extract(
  description: unknown,
  explicit?: Requirement[],
): Requirement[] {
  const rows: Requirement[] = []
  if (explicit !== undefined) {
    requireThat(Array.isArray(explicit))
    limit(explicit.length <= 25)
    payload(explicit)
    for (const r of explicit) {
      requireThat(!!r)
      rows.push({ reqId: r.reqId, description: r.description })
    }
  } else {
    for (const line of adfText(description).split('\n')) {
      const text = line.trim().replace(/^(?:[-*•]|\d+\.)\s+/, '')
      if (!/^REQ-/i.test(text)) continue
      const match = /^(REQ-[1-9]\d*)\s*(?:[:.\-–—]\s*|\s+)(.+)$/.exec(text)
      requireThat(match)
      rows.push({ reqId: match[1], description: match[2] })
    }
  }
  limit(rows.length <= 25)
  requireThat(rows.length > 0)
  return rows.map(({ reqId, description }, index) => {
    safeText(description, 500)
    requireThat(reqId === 'REQ-' + (index + 1) && description.trim())
    return { reqId, description: description.trim() }
  })
}
export function contract(
  description: unknown,
  explicit: Requirement[] | undefined,
  version: number,
  actor: string,
  now: number,
): Contract {
  payload(description)
  const requirements = extract(description, explicit)
  const sourceDescriptionHash = digest(description)
  const derivedFromDescription = explicit === undefined
  return {
    version,
    requirements,
    sourceDescriptionHash,
    derivedFromDescription,
    lockedByAccountId: actor,
    lockedAt: now,
    contractHash: digest({
      version,
      requirements,
      derivedFromDescription,
      ...(derivedFromDescription ? { sourceDescriptionHash } : {}),
    }),
  }
}
