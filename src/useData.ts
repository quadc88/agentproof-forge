import { useState, useEffect } from 'react'
import { invoke } from './bridge'
export function useData<T extends object>(method: string) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(''),
    [busy, loading] = useState(true)
  async function refresh(change?: string, body?: Record<string, unknown>) {
    loading(true)
    fail('')
    try {
      if (change) {
        const result = await invoke<{ error?: string }>(change, {
          ...body,
          idempotencyKey: crypto.randomUUID(),
        })
        if (result.error) {
          set(undefined)
          fail(result.error)
          return
        }
      }
      const result = await invoke<T & { error?: string }>(method)
      if (result.error) {
        set(undefined)
        fail(result.error)
      } else set(result)
    } catch {
      set(undefined)
      fail('Unable to verify current access. Refresh to retry.')
    } finally {
      loading(false)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  return { data, busy, error, refresh }
}
