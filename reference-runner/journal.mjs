import assert from 'node:assert/strict'
import {
  realpathSync,
  lstatSync,
  openSync,
  closeSync,
  fsyncSync,
  writeFileSync,
  readFileSync,
  linkSync,
  unlinkSync,
  readdirSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { hash } from './sandbox.mjs'

// Private, append-only snapshots. link(2) makes each sequence number single-writer.
export function journal(dir, binding) {
  function check(path, isDir) {
    const s = lstatSync(path)
    assert(
      (isDir ? s.isDirectory() : s.isFile()) &&
        s.uid === process.getuid() &&
        !(s.mode & 0o077),
    )
  }
  assert(realpathSync(dir) === dir)
  check(dir, true)
  let seq = 0,
    prev = '',
    data = {
      binding,
      calls: 0,
      started: Date.now(),
      rounds: [],
      polls: 0,
      agents: 0,
    }
  const files = readdirSync(dir)
    .filter((n) => !n.startsWith('.tmp-'))
    .sort()
  for (const file of files) {
    assert(file === String(++seq).padStart(5, '0'))
    check(dir + '/' + file, false)
    const raw = readFileSync(dir + '/' + file, 'utf8'),
      entry = JSON.parse(raw)
    assert(
      entry.prev === prev &&
        entry.checksum === hash(JSON.stringify(entry.data)),
    )
    assert.deepEqual(entry.data.binding, binding)
    prev = hash(raw)
    data = entry.data
  }
  function save() {
    const raw = JSON.stringify({
        prev,
        data,
        checksum: hash(JSON.stringify(data)),
      }),
      tmp = dir + '/.tmp-' + randomUUID()
    const fd = openSync(tmp, 'wx', 0o600)
    try {
      writeFileSync(fd, raw)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    try {
      linkSync(tmp, dir + '/' + String(++seq).padStart(5, '0'))
    } finally {
      unlinkSync(tmp)
    }
    const folder = openSync(dir, 'r')
    try {
      fsyncSync(folder)
    } finally {
      closeSync(folder)
    }
    prev = hash(raw)
  }
  if (!seq) save()
  return { data, save }
}
