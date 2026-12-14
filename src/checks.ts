import { createHash } from 'node:crypto'

export type Fixture = {
  version: number
  projectId: string
  descriptionHash: string
  allowFixture: boolean
  winner: string
  samples: string[]
  details: { nested: { enabled: boolean } }
  optional?: string
}

export function digest(description: unknown) {
  if (description === undefined) throw Error('MISSING_DESCRIPTION')
  const json = JSON.stringify(description, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )
  return createHash('sha256').update(json).digest('hex')
}

export function bounded<T>(value: T) {
  if (Buffer.byteLength(JSON.stringify(value)) > 180000)
    throw Error('ENTITY_SIZE_LIMIT_EXCEEDED')
  return value
}

export function matches(
  state: Fixture,
  projectId: string,
  live: unknown,
  edits: Record<string, unknown>,
) {
  return (
    state.allowFixture === true &&
    state.projectId === projectId &&
    digest(live) === state.descriptionHash &&
    (!Object.hasOwn(edits, 'description') ||
      digest(edits.description) === state.descriptionHash)
  )
}
