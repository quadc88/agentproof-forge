import assert from 'node:assert/strict'
import { lstatSync } from 'node:fs'
import { isolate } from './sandbox.mjs'

// A raw host app-server socket is privileged. Never accept one from a grant.
// The installed CLI has no included-only reservation or restricted role endpoint.
export function subscriptionBoundary() {
  throw Error(
    'SUBSCRIPTION_BLOCKED: no enforceable included-only reservation or isolated role server',
  )
}

// Protocol for a future trusted, single-turn broker. Only synthetic brokers in tests.
// Remote CLI clients cannot set server sandbox policy or ephemeral mode.
export function subscriptionTurn(codex, role, prompt, ms, broker) {
  assert(['builder', 'verifier'].includes(role))
  const start = performance.now()
  const ticket = broker.reserve(role, ms)
  try {
    assert(
      ticket.role === role &&
        ticket.login === 'chatgpt' &&
        ticket.includedOnly === true &&
        ticket.noPurchases === true &&
        ticket.ephemeral === true &&
        ticket.toolsDisabled === true &&
        ticket.singleTurn === true,
    )
    const info = lstatSync(ticket.socket)
    assert(
      info.isSocket() && info.uid === process.getuid() && !(info.mode & 0o077),
    )
    const command =
      'set -eu; mkdir -p "$CODEX_HOME"; /codex exec --remote unix:///session/role.sock --output-last-message /tmp/answer - >/dev/null; cat /tmp/answer'
    return isolate(
      [codex, [ticket.socket, '/session/role.sock']],
      ['/bin/sh', '-c', command],
      prompt,
      Math.floor(ms - (performance.now() - start)),
      true,
    )
  } finally {
    broker.revoke(ticket)
  }
}
