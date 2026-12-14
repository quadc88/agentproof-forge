// Print only the registered probe ARI. Never copy the template or its runtime.
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { parse } = require('yaml')
const file = resolve(
  __dirname,
  '../../AgentProofProbe-registration/manifest.yml',
)
const { app } = parse(readFileSync(file, 'utf8'))
if (
  app?.id !== 'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
) {
  throw Error(
    'Unexpected registration. Verify AgentProofProbe before continuing.',
  )
}
console.log(app.id)
