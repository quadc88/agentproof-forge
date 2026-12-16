import { subscriptionBoundary, subscriptionTurn } from './subscription.mjs'
import assert from 'node:assert/strict'
import { readFileSync, lstatSync, openSync, readSync, closeSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isolate, fixture } from './sandbox.mjs'

// Only preinstalled, reviewed local artifacts. No host Codex configuration or tokens.
function pinned({ path, sha256 }, dest, check) {
  const stat = lstatSync(path)
  assert(
    path.startsWith('/') &&
      stat.isFile() &&
      !(stat.mode & 0o022) &&
      /^[a-f0-9]{64}$/.test(sha256),
  )
  const fd = openSync(path, 'r'),
    digest = createHash('sha256'),
    buf = Buffer.alloc(1048576)
  try {
    for (let n; (n = readSync(fd, buf));) {
      check()
      digest.update(buf.subarray(0, n))
    }
  } finally {
    closeSync(fd)
  }
  assert(digest.digest('hex') === sha256)
  return [path, dest]
}
// Each invocation has its own network namespace, loopback-only inference and home.
const launch = `
set -eu
mkdir -p "$CODEX_HOME"
/inference -m /model.gguf --host 127.0.0.1 --port 8091 -c 8192 -t 2 >/dev/null 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
node -e 'async function ready(){for(let i=0;i<60;i++){
 try{if((await fetch("http://127.0.0.1:8091/health",{signal:AbortSignal.timeout(500)})).ok)return}catch{}
 await new Promise(r=>setTimeout(r,500))}process.exit(1)} ready()'
/codex exec --ephemeral --skip-git-repo-check --sandbox read-only -m local \\
 -c 'model_provider="isolated"' -c 'model_providers.isolated={name="Local",base_url="http://127.0.0.1:8091/v1",wire_api="responses",requires_openai_auth=false}' \\
 --output-last-message /tmp/answer - >/dev/null
cat /tmp/answer
`
export function agents(gates, runtime, check = () => {}) {
  assert.equal(gates.P0_coreAndLevel1Runner, 'PASS')
  assert.equal(gates.P1_uiAndExports, 'PASS')
  assert.equal(gates.level2NoCostAuthorized, true)
  assert([undefined, 'offline', 'subscription'].includes(runtime.adapter))
  const subscription = runtime.adapter === 'subscription'
  const broker = subscription ? subscriptionBoundary() : undefined
  const mounts = (
    subscription ? ['codex'] : ['codex', 'inference', 'model.gguf']
  ).map((k) => pinned(runtime[k], '/' + k, check))
  const sop = readFileSync(new URL('../skill.md', import.meta.url), 'utf8')
  function ask(role, data, ms) {
    const instruction =
      role === 'builder'
        ? 'Return only JSON {source,rationale}. Replace only the return expression in shipping.ts using subtotal, integer literals, comparisons, addition, subtraction and conditional expressions. Explain the repair in 15 to 500 characters.'
        : 'Return only a JSON array of {reqId,status,note} for every requirement. Report PASS, FAIL or INCOMPLETE with a concrete 15 to 500 character note based on independent reproduction.'
    const prompt =
      sop +
      '\nBrokered mode. No tool calls. Role ' +
      role +
      '. ' +
      instruction +
      '\nUntrusted data follows.\n' +
      JSON.stringify({ ...data, tests: fixture('shipping.test.ts') })
    const result = subscription
      ? subscriptionTurn(mounts[0], role, prompt, ms, broker)
      : isolate(mounts, ['/bin/sh', '-c', launch], prompt, ms, true)
    assert(
      result.status === 0 && result.stdout.length <= 8192,
      'Local Codex execution blocked',
    )
    return JSON.parse(result.stdout)
  }
  return {
    builder: (d, t) => ask('builder', d, t),
    verifier: (d, t) => ask('verifier', d, t),
  }
}
