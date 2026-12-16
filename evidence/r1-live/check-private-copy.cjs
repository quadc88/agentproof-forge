// Exercise the local comparison logic only. No actual clipboard, browser, login or Jira call.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict')
const { webcrypto, createHash } = require('node:crypto')
const source = fs
  .readFileSync(__dirname + '/private-copy-check.html', 'utf8')
  .split('<script>')[1]
  .split('</script>')[0]
const output = {}
let paste
const context = vm.createContext({
  crypto: webcrypto,
  TextEncoder,
  document: {
    querySelector: (k) =>
      k === 'output'
        ? output
        : {
            addEventListener: (e, f) => {
              assert.equal(e, 'paste')
              paste = f
            },
          },
  },
})
vm.runInContext(source, context)
const profiles =
  require('../platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json').profiles
const expected = vm.runInContext('expected', context)
for (const [i, key] of ['A', 'B'].entries()) {
  assert.equal(expected[key], profiles[i].accountHash)
  expected[key] = createHash('sha256')
    .update('synthetic-' + key)
    .digest('hex')
}
async function test() {
  for (const { json, markdown } of [
    require('../live-tests/APTEST-3-1f81a666-5a30-4c8f-8a34-8dd686f411cc.json'),
    require('../live-tests/development/demo-export.json'),
  ]) {
    const raw = markdown
      .replaceAll('[A]', 'synthetic-A')
      .replaceAll('[B]', 'synthetic-B')
    const send = async (text) => {
      await paste({
        preventDefault() {},
        clipboardData: { getData: () => text },
      })
      return output.textContent
    }
    for (const text of [raw, raw.replaceAll('\n', '\r\n')])
      assert.equal(await send(text), json.issueKey + ' · Match')
    for (const text of [
      markdown,
      raw.slice(1),
      raw.replace('synthetic-B', 'synthetic-A'),
      raw.replace('PASS', 'FAIL'),
      raw.slice(0, -2),
      '{}',
    ])
      assert.match(await send(text), /^Unable/)
    console.log(
      json.issueKey,
      'comparison logic verified with synthetic identities, LF and CRLF, and six negative controls.',
    )
  }
}
test().catch(() => {
  console.error('Comparison logic check failed')
  process.exitCode = 1
})
