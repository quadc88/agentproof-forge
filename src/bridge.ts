import { invoke as call } from '@forge/bridge'
export async function invoke<T extends object>(
  method: string,
  input?: Record<string, unknown>,
): Promise<T> {
  const response = await call<T>(method, input)
  return 'body' in response ? response.body : response
}
