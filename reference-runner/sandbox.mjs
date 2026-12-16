import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  lstatSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { requirements } from './run.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
export const hash = (x) => createHash('sha256').update(x).digest('hex')
const pins = {
  'shipping.ts':
    '38a501d157f0f96085538deba9bf789b434c3a1484e2ad6ecd43d51d6c6f5e36',
  'shipping.test.ts':
    '5db23c28e9e22d624b52b91c9ab32364727f3b786fcbf84fdf1f63e814432588',
  'package.json':
    'e43a0f5c77af5df4235580d8acc280dd85fdde1dc25684f1be2ebd7fc037c116',
}
export function fixture(name) {
  const path = root + 'demo-target-repo/' + name
  assert(Object.hasOwn(pins, name) && lstatSync(path).isFile())
  const body = readFileSync(path, 'utf8')
  assert(hash(body) === pins[name])
  return body
}
// A single replacement expression in the existing pure numeric function.
// Print only the allowed grammar so no trivia, directives or hidden code survive.
export function patch(answer) {
  assert.deepEqual(Object.keys(answer).sort(), ['rationale', 'source'])
  const { source, rationale } = answer
  assert(
    typeof rationale === 'string' &&
      rationale.trim().length >= 15 &&
      rationale.length <= 500,
  )
  assert(
    typeof source === 'string' &&
      source.length <= 2048 &&
      !/[^\x20-\x7e\n\r\t]|\/|\*/.test(source),
  )
  const base = fixture('shipping.ts'),
    prefix = base.slice(0, base.indexOf('return ') + 7)
  assert(source.startsWith(prefix))
  const tree = ts.createSourceFile(
    'shipping.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  )
  assert(!tree.parseDiagnostics.length && tree.statements.length === 1)
  const body = tree.statements[0].body.statements
  assert(body.length === 2 && ts.isReturnStatement(body[1]))
  function check(x, d = 0) {
    assert(x && d < 20)
    if (ts.isNumericLiteral(x)) return assert(/^\d{1,8}$/.test(x.text))
    if (ts.isIdentifier(x)) return assert(x.text === 'subtotal')
    if (ts.isParenthesizedExpression(x)) return check(x.expression, d + 1)
    if (ts.isConditionalExpression(x))
      return [x.condition, x.whenTrue, x.whenFalse].forEach((y) =>
        check(y, d + 1),
      )
    assert(
      ts.isBinaryExpression(x) &&
        ['<', '>', '<=', '>=', '===', '!==', '+', '-'].includes(
          x.operatorToken.getText(),
        ),
    )
    check(x.left, d + 1)
    check(x.right, d + 1)
  }
  const expr = body[1].expression
  check(expr)
  return (
    prefix +
    ts
      .createPrinter({ removeComments: true })
      .printNode(ts.EmitHint.Expression, expr, tree) +
    '\n}\n'
  )
}

export function isolate(mounts, command, input, ms, model = false) {
  assert(Number.isInteger(ms) && ms > 0 && ms <= (model ? 180000 : 60000))
  const args = [
    '--die-with-parent',
    '--new-session',
    '--unshare-all',
    '--unshare-user',
    '--disable-userns',
    '--clearenv',
    ...[
      '/usr/local/bin/node',
      '/usr/bin/sh',
      '/usr/bin/mkdir',
      '/usr/bin/cat',
      '/usr/bin/prlimit',
      '/usr/lib',
    ].flatMap((p) => ['--ro-bind', p, p]),
    '--ro-bind',
    '/lib',
    '/lib',
    '--ro-bind',
    '/lib64',
    '/lib64',
    '--symlink',
    'usr/bin',
    '/bin',
    '--size',
    '16777216',
    '--tmpfs',
    '/session',
    '--dev',
    '/dev',
    '--proc',
    '/proc',
    '--size',
    '67108864',
    '--tmpfs',
    '/tmp',
    '--dir',
    '/tmp/home',
    '--setenv',
    'HOME',
    '/tmp/home',
    '--setenv',
    'CODEX_HOME',
    '/session/codex',
    '--setenv',
    'PATH',
    '/usr/local/bin:/usr/bin',
    '--setenv',
    'CI',
    '1',
    '--setenv',
    'RAYON_NUM_THREADS',
    '2',
    ...mounts.flatMap(([a, b]) => ['--ro-bind', a, b]),
    '--chdir',
    '/tmp',
    '/usr/bin/prlimit',
    '--cpu=' + Math.ceil(ms / 1000),
    '--as=' + (model ? 17179869184 : 8589934592),
    '--fsize=2097152',
    '--nofile=256',
    '--nproc=256',
    '--',
    ...command,
  ]
  const r = spawnSync('/usr/bin/bwrap', args, {
    input,
    encoding: 'utf8',
    timeout: ms,
    killSignal: 'SIGKILL',
    maxBuffer: 262144,
    env: {},
  })
  assert(
    !r.error && !r.signal && [0, 1].includes(r.status),
    'Isolation, timeout or output limit',
  )
  return r
}

function runGit(left, cwd, ...args) {
  const stamp = '2026-01-01T00:00:00Z'
  const r = spawnSync(
    '/usr/bin/git',
    [
      '-c',
      'user.name=AgentProof Demo',
      '-c',
      'user.email=demo@example.invalid',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    {
      cwd,
      timeout: Math.min(5000, left()),
      killSignal: 'SIGKILL',
      encoding: 'utf8',
      maxBuffer: 65536,
      env: {
        HOME: cwd,
        PATH: '/usr/bin:/bin',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_ALLOW_PROTOCOL: 'file',
        GIT_AUTHOR_DATE: stamp,
        GIT_COMMITTER_DATE: stamp,
      },
    },
  )
  assert(r.status === 0 && !r.error, 'Local Git blocked')
  return r.stdout.trim()
}
// Rebuild the entire short history deterministically. A verifier only sees a detached clone.
export function checkout(sources, expected, work, left = () => 5000) {
  const git = (...args) => runGit(left, ...args)
  const dir = mkdtempSync('/tmp/ap-git-'),
    clone = dir + '/review'
  try {
    git(dir, 'init', '-q')
    for (const name of Object.keys(pins))
      writeFileSync(dir + '/' + name, fixture(name))
    for (const [i, source] of sources.entries()) {
      assert(
        i
          ? patch({ source, rationale: 'Revalidate stored patch' }) === source
          : source === fixture('shipping.ts'),
      )
      writeFileSync(dir + '/shipping.ts', source)
      git(dir, 'add', '--', ...Object.keys(pins))
      git(dir, 'commit', '-qm', 'Delivery ' + (i + 1))
    }
    const sha = git(dir, 'rev-parse', 'HEAD')
    if (expected) {
      assert(sha === expected)
      git(dir, 'clone', '--no-local', '-q', dir, clone)
      git(clone, 'checkout', '-q', '--detach', sha)
      assert(git(clone, 'rev-parse', 'HEAD') === sha)
    }
    const cwd = expected ? clone : dir
    for (const name of Object.keys(pins)) {
      const path = cwd + '/' + name
      assert(
        lstatSync(path).isFile() &&
          readFileSync(path, 'utf8') ===
            (name === 'shipping.ts' ? sources.at(-1) : fixture(name)),
      )
    }
    return work(
      cwd,
      sha,
      git(
        cwd,
        'diff-tree',
        '--root',
        '--no-commit-id',
        '--name-only',
        '-r',
        'HEAD',
      ).split('\n'),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
export function measure(sources, expected, ms) {
  const deadline = performance.now() + ms
  function left() {
    const t = Math.floor(deadline - performance.now())
    assert(t > 0, 'Git and test budget exhausted')
    return t
  }
  return checkout(
    sources,
    expected,
    (dir, gitCommitSha, changed) => {
      const mounts = Object.keys(pins).map((name) => [
        dir + '/' + name,
        '/tmp/' + name,
      ])
      mounts.push([root + 'node_modules', '/tmp/node_modules'])
      const testCommand =
        'node --disable-wasm-trap-handler node_modules/vitest/vitest.mjs run --reporter=json --maxWorkers=1 --no-cache --outputFile=report.json'
      const { stdout, status } = isolate(
        mounts,
        [
          '/bin/sh',
          '-c',
          testCommand + ' >/dev/null; code=$?; cat report.json; exit $code',
        ],
        '',
        left(),
      )
      const rows = JSON.parse(stdout).testResults.flatMap(
        (t) => t.assertionResults,
      )
      assert(rows.length === requirements.length)
      const proofs = requirements.map(({ reqId }) => {
        const row = rows.find((t) => t.title.startsWith(reqId + ' '))
        assert(row && ['passed', 'failed'].includes(row.status))
        return { reqId, note: row.title + ' · ' + row.status }
      })
      const failed = rows.filter((r) => r.status === 'failed').length
      assert(status === Number(failed > 0))
      return {
        gitCommitSha,
        report: {
          testCommand,
          exitCode: status,
          testsPassed: rows.length - failed,
          testsFailed: failed,
          testsSkipped: 0,
          changedFilesJson: JSON.stringify(changed),
          logSha256: hash(stdout),
          testOutputExcerpt: proofs.map((p) => p.note).join('\n'),
          requirementProofsJson: JSON.stringify(proofs),
        },
      }
    },
    left,
  )
}
