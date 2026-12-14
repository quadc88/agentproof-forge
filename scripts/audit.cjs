const { validate } = require('@forge/manifest')
const fs = require('node:fs')
const { parse } = require('yaml')

async function audit() {
  const file = process.argv[2] || 'manifest.yml'
  const manifest = parse(fs.readFileSync(file, 'utf8'))
  if (file === 'manifest.yml' && manifest.app.rovo?.tag !== 'apforge') {
    throw Error('Canonical app.rovo.tag must be apforge')
  }
  // Invalid on purpose so that missing registration never gives a green audit.
  process.env.FORGE_APP_ID ||= 'UNREGISTERED'
  const result = await validate(false, file)
  console.log(file, 'SDK validation success:', result.success)
  for (const error of result.errors || []) console.error(error.message)
  if (!result.success) process.exitCode = 1
}
audit().catch(error => {
  console.error(error)
  process.exitCode = 1
})
