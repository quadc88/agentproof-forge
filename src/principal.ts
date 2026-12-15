// Only the second argument supplied by the Forge runtime is trusted.
// Never read identity from an action input or its embedded context.
export type Caller = { accountId?: string; principal?: { accountId?: string } }
export function principal(context?: Caller) {
  const direct = context?.accountId
  const nested = context?.principal?.accountId
  if (direct !== undefined && nested !== undefined && direct !== nested)
    return undefined
  const id = nested ?? direct
  return typeof id === 'string' && id.trim() ? id : undefined
}
