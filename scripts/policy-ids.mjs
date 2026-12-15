// Display only IDs whose hashes were verified independently through Stage 1 MCP.
// Read-only Jira setup assistance. It cannot configure roles or stand in for user consent.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
const check = process.argv[2] === '--check'
function setup() {
  assert.ok(check || process.stdout.isTTY)
  const curl = (args) =>
    JSON.parse(
      execFileSync('curl', ['-fsS', '--max-time', '20', ...args], {
        encoding: 'utf8',
      }),
    )
  const { cloudId } = curl([
    'https://one-atlas-vrjv.atlassian.net/_edge/tenant_info',
  ])
  assert.ok(cloudId === '97a2e2bd-bab7-41bc-b194-9a856e948667')
  const read = (path) =>
    curl([
      '--netrc-file',
      homedir() + '/.config/agentproof/jira.netrc',
      'https://api.atlassian.com/ex/jira/' + cloudId + '/rest/api/3/' + path,
    ])
  const { profiles } = JSON.parse(
    readFileSync(
      new URL(
        '../evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json',
        import.meta.url,
      ),
    ),
  )
  const role = read('project/10202/role/10002')
  const grant = read('permissionscheme/10103/permission/14755')
  assert.ok(
    grant.permission === 'BROWSE_PROJECTS' && grant.holder.type === 'user',
  )
  const ids = role.actors
    .map((a) => a.actorUser?.accountId)
    .concat([
      grant.holder.parameter,
      grant.holder.user?.accountId,
      grant.holder.value,
    ])
  const [a, b] = profiles.map((p) =>
    ids.find(
      (id) =>
        typeof id === 'string' &&
        createHash('sha256').update(id).digest('hex') === p.accountHash,
    ),
  )
  assert.ok(a && b && a !== b)
  if (check)
    console.log(
      'Policy IDs matched both previously authenticated account hashes.',
    )
  else
    console.log(
      'Builders\n' +
        a +
        ', ' +
        b +
        '\nVerifiers\n' +
        b +
        '\nContract administrators: leave empty. Project admin A retains contract access.',
    )
}
try {
  setup()
} catch {
  console.error('Unable to confirm both pinned IDs. No policy changes made.')
  process.exitCode = 1
}
