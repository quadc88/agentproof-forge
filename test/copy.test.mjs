// Local browser adapter only. Actual sanitized exports are used without claiming browser acceptance.
import { expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
const invoke = vi.hoisted(() => vi.fn())
vi.mock('@forge/bridge', () => ({ invoke }))
test('copy frame exports the actual watermarked and formal records, never stale content', async () => {
  const button = {},
    output = {},
    textarea = { select: vi.fn() }
  const writeText = vi.fn().mockResolvedValue(undefined)
  const execCommand = vi.fn().mockReturnValue(false)
  vi.stubGlobal('document', {
    querySelector: (k) => ({ button, output, textarea })[k],
    execCommand,
  })
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  try {
    await import('../src/copy')
    const records = ['demo', 'strict'].map((mode) =>
      JSON.parse(
        readFileSync(
          'evidence/live-tests/development/' + mode + '-export.json',
        ),
      ),
    )
    for (const record of records) {
      invoke.mockResolvedValueOnce({ body: record })
      await button.onclick()
      expect(invoke).toHaveBeenLastCalledWith('record', undefined)
      expect(writeText).toHaveBeenLastCalledWith(record.markdown)
      expect(output.value).toBe('Copied')
      expect(button.disabled).toBe(false)
    }
    expect(writeText.mock.calls[0][0]).toMatch(/^# DEMO — NON-AUTHORITATIVE/)
    expect(writeText.mock.calls[1][0]).toContain('E2: Independently Reproduced')
    writeText.mockRejectedValueOnce(new Error('blocked'))
    invoke.mockResolvedValueOnce(records[0])
    await button.onclick()
    expect(textarea.hidden).toBe(false)
    expect(textarea.value).toBe(records[0].markdown)
    expect(textarea.select).toHaveBeenCalled()
    expect(execCommand).toHaveBeenCalledWith('copy')
    invoke.mockResolvedValueOnce({ error: 'RECORD_UNAVAILABLE' })
    await button.onclick()
    expect(textarea.hidden).toBe(true)
    expect(textarea.value).toBe('')
    expect(output.value).toMatch(/unavailable/)
    expect(writeText).toHaveBeenCalledTimes(3)
  } finally {
    vi.unstubAllGlobals()
  }
})
