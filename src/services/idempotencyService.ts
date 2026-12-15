import { digest } from '../checks'
import { payload, requireThat, entity } from '../core/guards'
type Identity = {
  operation: string
  scopeId: string
  accountId: string
  idempotencyKey: string
}
export type Entry<T> = Omit<Identity, 'idempotencyKey'> & {
  requestHash: string
  statusCode: number
  responseJson: T
  createdAt: number
}
// Produce a write proposal. Only the storage adapter can commit it alongside a versioned mutation.
export async function prepare<T>(
  identity: Pick<Identity, 'operation' | 'idempotencyKey'>,
  body: unknown,
  authorize: () => Promise<Pick<Identity, 'accountId' | 'scopeId'>>,
  read: (key: string) => Promise<Entry<T> | undefined>,
) {
  const { operation, idempotencyKey } = identity
  const { accountId, scopeId } = await authorize()
  for (const part of [operation, scopeId, accountId, idempotencyKey])
    requireThat(typeof part === 'string' && /^[a-zA-Z0-9:._-]+$/.test(part))
  const key = [operation, scopeId, accountId, idempotencyKey].join('#')
  requireThat(key.length <= 500)
  payload(body)
  const requestHash = digest(body)
  const old = await read(key)
  if (old) {
    requireThat(
      old.accountId === accountId &&
        old.operation === operation &&
        old.scopeId === scopeId &&
        old.requestHash === requestHash,
      'IDEMPOTENCY_KEY_CONFLICT',
      409,
    )
    return {
      kind: 'replay' as const,
      statusCode: old.statusCode,
      response: structuredClone(old.responseJson),
    }
  }
  return {
    kind: 'new' as const,
    key,
    entry: (statusCode: number, responseJson: T, createdAt: number) =>
      entity({
        operation,
        scopeId,
        accountId,
        requestHash,
        statusCode,
        responseJson: structuredClone(responseJson),
        createdAt,
      }),
  }
}
