// Report all deployment blockers together, even before registration.
const fs = require('node:fs')
const yaml = require('yaml')
const { validate } = require('@forge/manifest')
const manifest = yaml.parse(fs.readFileSync('manifest.yml', 'utf8'))
const { tag } = manifest.app.rovo
if (!tag || tag.length > 8) {
  console.error('Invalid app.rovo.tag length:', tag.length, '(maximum 8)')
  process.exitCode = 1
}
process.env.FORGE_APP_ID ||= 'UNREGISTERED'
validate().then(({ errors }) => {
  for (const error of errors) {
    console.error(error.message)
    process.exitCode = 1
  }
})
