import { test, expect } from 'vitest'
import {
  chmodSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { controller, live, adjudicate } from '../reference-runner/level2.mjs'
import {
  isolate,
  fixture,
  patch,
  checkout,
} from '../reference-runner/sandbox.mjs'
import { journal } from '../reference-runner/journal.mjs'
import { tools, requirements } from '../reference-runner/run.mjs'
const src = fixture('shipping.ts')
const rationale = 'Corrected boundary behavior for eligible orders.'
test('single-file grammar rejects executable input, unrelated paths and test changes', () => {
  for (const text of [
    'process.env.HOME',
    "import('node:fs')",
    "globalThis.fetch('x')",
    '0; while(true){}',
    '(subtotal=0)',
    'subtotal.constructor',
    '0 // side effect',
    '0\u0000',
    '0; } export function attack(){return 0',
    '9'.repeat(2500),
  ]) {
    expect(() =>
      patch({ source: src.replace(/return .*/, 'return ' + text), rationale }),
    ).toThrow()
  }
  for (const path of [
    '../shipping.ts',
    'shipping.test.ts',
    'package.json',
    '.git/hooks/post-commit',
  ])
    expect(() => patch({ path, source: src, rationale })).toThrow()
  expect(() => checkout([src], 'a'.repeat(40), () => {})).toThrow()
})
test('test and role namespaces cannot inherit secrets, host files, external interfaces or each other', () => {
  const dir = mkdtempSync('/tmp/isolation-')
  process.env.AP_SYNTHETIC = 'test-only'
  try {
    writeFileSync(dir + '/private', 'canary')
    const script = `const fs=require('fs'),assert=require('assert')
 assert(!process.env.AP_SYNTHETIC&&!process.env.SSH_AUTH_SOCK)
 for(const path of ['/home','/root','/tmp/other','${dir}/private','/usr/bin/git','/tmp/.git'])assert(!fs.existsSync(path))
 assert(Object.keys(require('os').networkInterfaces()).every(k=>k==='lo'))
 fs.writeFileSync('/tmp/other','local')
 assert.throws(()=>fs.writeFileSync('/tmp/test.ts','overwrite'))`
    for (const model of [false, true])
      expect(
        isolate(
          [[dir + '/private', '/tmp/test.ts']],
          ['node', '-e', script],
          '',
          3000,
          model,
        ).status,
      ).toBe(0)
    expect(() =>
      isolate([], ['node', '-e', 'while(true){}'], '', 200),
    ).toThrow()
    expect(() =>
      isolate(
        [],
        ['node', '-e', "process.stdout.write('x'.repeat(900000))"],
        '',
        2000,
      ),
    ).toThrow()
  } finally {
    delete process.env.AP_SYNTHETIC
    rmSync(dir, { recursive: true, force: true })
  }
})
test('verdict coverage and actual failing reproduction override unsupported PASS', () => {
  const rows = requirements.map(({ reqId }) => ({
    reqId,
    status: 'PASS',
    note: rationale,
  }))
  const report = {
    requirementProofsJson: JSON.stringify(
      rows.map((r) => ({
        ...r,
        note: r.reqId === 'REQ-2' ? 'boundary · failed' : 'valid · passed',
      })),
    ),
  }
  for (const v of [rows, rows.slice(1), [rows[0], rows[0], rows[2]]])
    expect(() => adjudicate(v, report)).toThrow()
  rows[1].status = 'FAIL'
  expect(adjudicate(rows, report)).toEqual(rows)
})
test('journal refuses stale writers, mismatched target, loose permissions and corruption', () => {
  const dir = mkdtempSync('/tmp/journal-')
  try {
    const a = journal(dir, 'a'),
      b = journal(dir, 'a')
    a.save()
    expect(() => b.save()).toThrow()
    expect(() => journal(dir, 'b')).toThrow()
    expect(statSync(dir + '/00001').mode & 0o777).toBe(0o600)
    chmodSync(dir, 0o755)
    expect(() => journal(dir, 'a')).toThrow()
    chmodSync(dir, 0o700)
    writeFileSync(dir + '/00001', '{}')
    expect(() => journal(dir, 'a')).toThrow()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test.each([
  'budget',
  'escalated',
  'manual',
  'lease',
  'identity',
  'demo',
  'wrong target',
  'expired',
  'denied',
  'scope change',
])('controller stops on %s without a delivery', async (reason) => {
  const dir = mkdtempSync('/tmp/stop-')
  const target = {
    id: '15',
    key: 'AP-15',
    projectId: '20',
    policyVersion: 1,
    maxAttempts: 5,
  }
  let locked = false,
    count = 0
  const mutations = []
  const clients = ['a', 'b'].map((actorAccountId) => ({
    async call(name) {
      const i = tools.indexOf(name)
      count++
      const meta = {
        statusCode: 200,
        actorAccountId: reason === 'identity' ? 'a' : actorAccountId,
        projectId: '20',
        issueId: '15',
        issueKey: reason === 'wrong target' ? 'AP-16' : 'AP-15',
        policyVersion: 1,
        maxAttempts: 5,
      }
      if (i === 2) return meta
      if (i === 1 && !locked)
        return {
          ...meta,
          statusCode: 404,
          error: 'UNINITIALIZED',
          canBuild: true,
          canVerify: true,
        }
      if (i === 1)
        return {
          ...meta,
          contract: { version: 1, contractHash: 'a'.repeat(64), requirements },
          latestRunNumber: 0,
          protectionMode:
            reason === 'demo' ? 'DEMO_SANDBOX' : 'STRICT_AUTHENTICATED',
          activeLease: reason === 'lease' ? {} : null,
          lifecycleState:
            reason === 'escalated' ? 'ESCALATED' : 'CONTRACT_LOCKED',
          outbox:
            reason === 'manual' ? [{ status: 'MANUAL_RECOVERY_REQUIRED' }] : [],
        }
      mutations.push(i)
      if (i === 0) {
        locked = true
        return {
          ...meta,
          contractVersion: 1,
          contractHash: 'a'.repeat(64),
          statusCode: reason === 'denied' ? 403 : 200,
        }
      }
      throw Error('unexpected mutation')
    },
  }))
  try {
    const result = controller({
      dir,
      target,
      clients,
      verify: () => {
        if (reason === 'scope change') throw Error('scope')
      },
      limits: { calls: reason === 'budget' ? 2 : 20 },
      now: () => Date.now() + (reason === 'expired' ? 2000000 : 0),
    })
    if (reason === 'escalated')
      expect(await result).toEqual({ outcome: 'ESCALATED' })
    else await expect(result).rejects.toThrow()
    expect(mutations.every((i) => i === 0)).toBe(true)
    if (reason === 'budget') expect(count).toBe(2)
    if (
      ['identity', 'wrong target', 'expired', 'scope change'].includes(reason)
    )
      expect(mutations).toHaveLength(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('live entry refuses absent authorization before loading credentials', async () => {
  await expect(live({}, 'APTEST-3')).rejects.toThrow()
})

test('role launcher passes prompts to isolated executable doubles with a fresh home each time', async () => {
  const { agents } = await import('../reference-runner/agents.mjs')
  const { hash } = await import('../reference-runner/sandbox.mjs')
  const dir = mkdtempSync('/tmp/adapters-')
  function double(name, script) {
    const path = dir + '/' + name
    writeFileSync(path, script, { mode: 0o700 })
    return { path, sha256: hash(script) }
  }
  try {
    const runtime = {
      codex: double(
        'script',
        `#!/usr/local/bin/node
 const fs=require('fs'),assert=require('assert'),args=process.argv.slice(2)
 assert(args[0]==='exec'&&args.includes('--ephemeral')&&args.includes('read-only'))
 const prompt=fs.readFileSync(0,'utf8')
 assert(prompt.includes('shippingCents')&&!prompt.includes('leaseId'))
 fs.writeFileSync(process.env.HOME+'/session','private',{flag:'wx'})
 fs.writeFileSync(args[args.indexOf('--output-last-message')+1],JSON.stringify({role:prompt.match(/Role (builder|verifier)/)[1]}))
 `,
      ),
      inference: double(
        'health',
        `#!/usr/local/bin/node
 require('http').createServer((q,r)=>r.end('ready')).listen(8091,'127.0.0.1')
 `,
      ),
      'model.gguf': double('empty', 'dummy'),
    }
    const gates = {
      P0_coreAndLevel1Runner: 'PASS',
      P1_uiAndExports: 'PASS',
      level2NoCostAuthorized: true,
    }
    const roles = agents(gates, runtime)
    for (const role of ['builder', 'verifier'])
      expect(roles[role]({}, 4000)).toEqual({ role })
    runtime.codex.sha256 = 'f'.repeat(64)
    expect(() => agents(gates, runtime)).toThrow()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 10000)
