import { createHash, timingSafeEqual } from 'node:crypto'
import assert from 'node:assert/strict'

export function callbackCode(
  raw,
  { callback, state, issuer, verifier, challenge },
) {
  // Compare the literal redirect before URL parsing can normalize dot segments.
  if (
    typeof raw !== 'string' ||
    raw.length > 8192 ||
    /[\s#\x00-\x1f\x7f]/.test(raw) ||
    !raw.startsWith(callback + '?') ||
    /%(?![\da-f]{2})/i.test(raw)
  )
    return
  const p = new URL(raw).searchParams
  if ([...p.keys()].some((k) => p.getAll(k).length !== 1)) return
  const received = Buffer.from(p.get('state') ?? '')
  const expected = Buffer.from(state)
  if (
    !expected.length ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return
  if (p.has('iss') && p.get('iss') !== issuer) return
  if (
    !/^[\w.~-]{43,128}$/.test(verifier) ||
    createHash('sha256').update(verifier).digest('base64url') !== challenge
  )
    return
  if (p.has('error')) return null
  const code = p.get('code')
  if (code && !/[\s\x00-\x1f\x7f]/.test(code)) return code
}

// No command line, shell history, environment variable or disk use for callbacks.
export function hiddenCallback(input, validate, finish) {
  assert.ok(input.isTTY && input.setRawMode)
  const old = input.isRaw
  let text = ''
  function restore() {
    input.removeListener('data', read)
    input.removeListener('end', cancel)
    input.pause()
    input.setRawMode(!!old)
    text = ''
  }
  function cancel() {
    restore()
    finish(null)
  }
  function read(data) {
    for (const ch of data.toString('utf8')) {
      if (ch === '\x03' || ch === '\x04') return cancel()
      if (ch === '\r' || ch === '\n') {
        const code = validate(text)
        text = ''
        if (code === undefined) {
          console.error(
            'Rejected callback. Paste the complete URL for this login only.',
          )
          continue
        }
        restore()
        finish(code)
        return
      }
      if (ch === '\x7f' || ch === '\b') text = text.slice(0, -1)
      else text += ch
      if (text.length > 8192) return cancel()
    }
  }
  input.setRawMode(true)
  input.on('data', read)
  input.once('end', cancel)
  input.resume()
  return restore
}
