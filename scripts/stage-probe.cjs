// Prepare an isolated CLI working directory. Do not modify the canonical app.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { parse } = require('yaml')
function stageProbe() {
  const source = fs.readFileSync('probe/manifest.dev.yml', 'utf8')
  const canonical = parse(fs.readFileSync('probe/manifest.yml', 'utf8'))
  assert.equal(canonical.app.rovo.tag, 'apforge')
  delete canonical.app.rovo
  assert.deepEqual(parse(source), canonical)
  if (Date.now() >= Date.parse('2027-01-05T00:00:00Z')) {
    throw Error(
      'Metadata omission expired. Use a validated canonical manifest.',
    )
  }
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'agentproof-dev-'))
  for (const file of [
    'src',
    'tsconfig.json',
    'package.json',
    'package-lock.json',
  ]) {
    fs.cpSync(file, path.join(target, file), { recursive: true })
  }
  fs.writeFileSync(path.join(target, 'manifest.yml'), source)
  return target
}
module.exports = stageProbe
if (require.main === module) console.log(stageProbe())
