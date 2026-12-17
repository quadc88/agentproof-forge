import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { sha, keys, rem, contractHash, title, archiveProof, privatePins } from './plan.mjs';
import { createJournal, persist, route, approval, logLines } from './runner.mjs';
import { actors, pins, start, fixture } from './simulation.mjs';
test('clean path and independent receipt proof, no secret fields in checkpoints', async () => {
  const s = fixture();
  await s.run();
  console.log('Simulated clean path operations', s.j.used);
  assert.equal(s.j.done.isolated.version, 16);
  assert.equal(s.children.length, 2);
  assert.deepEqual(s.writes, ['poll0', 'poll1', 'amend', 'destinationPoll']);
  assert.doesNotMatch(s.saved, /synthetic-builder|synthetic-verifier|synthetic-dispatch|private-marker/);
  const key = 'retire-cycle#66418#' + actors[0] + '#7';
  const expected = s.j.done.rejected1.expectedArchive;
  const responseJson = {
    reason: 'CONTRACT_AMENDED',
    projectId: '10202',
    contractVersion: 1,
    contractHash,
    throughRun: 1,
    sideEffectOutbox: [],
    escalationReport: null,
    outbox: [{
      title,
      remediationId: rem[1],
      runNumber: 1,
      reconcilePollCount: 0,
      status: 'MANUAL_RECOVERY_REQUIRED',
      lastError: 'UNVERIFIED_CANDIDATE',
      matchedKeys: ['APTEST-91'],
      dispatchedBy: actors[0],
      dispatchId: pins[1].dispatch
    }]
  };
  const obj = {
    key,
    state: {
      data: JSON.stringify({
        issueId: '66418',
        projectId: '10202',
        version: 8,
        contract: {
          version: 2
        },
        archiveHead: key
      })
    },
    row: {
      requestHash: expected,
      data: JSON.stringify({
        scopeId: '66418',
        operation: 'retire-cycle',
        accountId: actors[0],
        statusCode: 200,
        requestHash: expected,
        responseJson
      })
    }
  };
  assert.ok(archiveProof(obj, expected, sha(actors[0])).linked);
  for (const tamper of [{
    key: key + '0'
  }, {
    row: {
      ...obj.row,
      data: obj.row.data.replace('UNVERIFIED', 'TAMPERED')
    }
  }]) assert.throws(() => archiveProof({
    ...obj,
    ...tamper
  }, expected, sha(actors[0])));
  const used = s.j.used;
  await s.run();
  assert.equal(s.j.used, used);
});
test('no direct archive read available preserves Q at v7', async () => {
  const s = fixture();
  s.j.archiveReadConfirmed = false;
  await s.run();
  assert.equal(s.amended, false);
  assert.ok(s.j.done.closed);
});
for (const stage of ['create0', 'create1', 'poll0', 'poll1', 'amend', 'move', 'destinationPoll']) {
  test('lost acknowledgement at ' + stage, async () => {
    const s = fixture();
    await assert.rejects(s.run((tag, r) => {
      if (tag === stage) throw Error('lost');
      return r;
    }), /lost/);
    s.j = JSON.parse(s.saved);
    await s.run();
    assert.ok(s.j.done.closed);
    assert.equal(s.children.length, 2);
    assert.equal(s.j.attempts.move, 1);
    assert.equal(s.writes.length, 4);
  });
}
for (const [tag, alter] of Object.entries({
  installation: r => r[0].site = 'another',
  identity1: r => r.actorAccountId = actors[0],
  logs: r => r.pop(),
  initialP: r => r.version++,
  initialQ: r => r.outbox[0].status = 'PENDING',
  isolation: r => r.projectPermissions[0].projects.push(10203),
  child0Index: r => r.issues.push(r.issues[0]),
  child1: r => r.fields.parent.id = '66417',
  rejected0: r => r.outbox[0].subTaskKey = 'APTEST-1',
  rejected1: r => r.outbox[0].matchedKeys = [],
  expiredComments: r => r.total++,
  stable: r => r.sideEffectOutbox[0].lastError = 'OTHER',
  replay: r => r.changed = true,
  newCycle: r => r.remediationAttempts++,
  destination: r => r.trustLevel = 'E2',
  denial: r => r.outbox = [],
  isolated: r => r.latestRun = {},
  finalP: r => r.fields.subtasks = [{
    id: '999'
  }],
  destinationComments: r => r.total++
})) {
  test('fail closed at ' + tag, async () => {
    const s = fixture();
    await assert.rejects(s.run((n, r) => {
      if (n === tag) alter(r);
      return r;
    }));
    assert.equal(s.j.stage, tag);
    assert.ok(!s.j.done.closed);
  });
}
test('delayed search and asynchronous move are bounded', async () => {
  const s = fixture();
  await s.run((n, r) => {
    if (n === 'child0Index' && s.j.attempts[n] < 3) return {
      issues: []
    };
    if (n === 'moved' && s.j.attempts[n] < 4) {
      r.fields.project.id = '10202';
      r.key = keys[0];
    }
    return r;
  });
  assert.equal(s.j.attempts.moved, 4);
  const t = fixture();
  await assert.rejects(t.run((n, r) => n === 'child0Index' ? {
    issues: []
  } : r));
  assert.equal(t.j.attempts.child0Index, 4);
  assert.equal(t.children.length, 1);
});
test('cutoffs and private disk persistence', async () => {
  for (const k of ['time', 'ops']) {
    const s = fixture();
    if (k === 'time') s.now = s.j.end;else s.j.used = 84;
    await assert.rejects(s.run());
    assert.equal(s.j.events.length, 0);
  }
  const dir = fs.mkdtempSync(os.tmpdir() + '/ap-closure-');
  const f = dir + '/state';
  persist(f, {
    one: 1
  });
  persist(f, {
    one: 2
  });
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(fs.readFileSync(f)), {
    one: 2
  });
  fs.unlinkSync(f);
  fs.rmdirSync(dir);
});
test('approval scope, cost, inventory and transport guards', () => {
  const usage = JSON.parse(fs.readFileSync('evidence/r1-final/usage.json'));
  const g = {
    start,
    reviewedHead: 'fixture',
    site: 'one-atlas-vrjv.atlassian.net',
    archiveReadConfirmed: false,
    approved: true,
    scope: 'CLEAN_350_66417_66418_ONLY',
    usage: {
      ...usage,
      observedAt: new Date(start).toISOString()
    }
  };
  approval(g, 'fixture', start);
  for (const delta of [{
    approved: false
  }, {
    usage
  }, {
    usage: {
      ...g.usage,
      actualExtraUSD: 1
    }
  }, {
    reviewedHead: 'other'
  }]) assert.throws(() => approval({
    ...g,
    ...delta
  }, 'fixture', start));
  assert.throws(() => privatePins({}));
  assert.throws(() => logLines('2026-12-16T07:02:00Z R1_RESERVED {}'));
  assert.deepEqual(route({
    move: true
  })[1].targetToSourcesMapping['APISO,10002'].issueIdsOrKeys, ['66417']);
  assert.equal(route({
    create: []
  })[1].fields.parent.id, '66418');
});
test('crash and restore the persisted journal at every nominal operation boundary', async () => {
  const baseline = fixture();
  await baseline.run();
  for (const {
    name
  } of baseline.j.events) {
    const s = fixture();
    await assert.rejects(s.run((n, r) => {
      if (n === name) throw Error('interruption');
      return r;
    }), /interruption/);
    s.j = JSON.parse(s.saved);
    try {
      await s.run();
    } catch (err) {
      throw Error(name + ' stopped at ' + s.j.stage, {
        cause: err
      });
    }
    assert.ok(s.j.done.closed && s.j.used <= 84);
    assert.equal(s.children.length, 2);
    assert.equal(s.j.attempts.move, 1);
    assert.deepEqual(s.writes, ['poll0', 'poll1', 'amend', 'destinationPoll']);
  }
  console.log('Interruption points verified', baseline.j.events.length);
});
test('missing acknowledgement with no visible create never repeats the POST', async () => {
  const s = fixture();
  await assert.rejects(s.run((n, r) => {
    if (n === 'create0') throw Error('interrupted');
    return r;
  }));
  s.children.length = 0;
  s.j = JSON.parse(s.saved);
  await assert.rejects(s.run());
  assert.equal(s.j.attempts.create0, 1);
  assert.equal(s.children.length, 0);
  assert.equal(s.writes.length, 0);
});
test('deadline ends a stalled child independently and saves the pending attempt', async () => {
  const {
    spawnSync
  } = await import('node:child_process');
  const dir = fs.mkdtempSync(os.tmpdir() + '/ap-shutdown-');
  const file = dir + '/pending';
  const result = spawnSync(process.execPath, ['-r', './scripts/offline.cjs', '--input-type=module', '-e', `
    import {shutdown,persist} from './scripts/closure/runner.mjs'
    const j={end:Date.now()+2020,attempts:{move:1},used:52}
    shutdown(j,()=>persist(process.argv[1],j))
    setInterval(()=>{},5000)
  `, file], {
    timeout: 3000
  });
  assert.equal(result.status, 2);
  const saved = JSON.parse(fs.readFileSync(file));
  assert.equal(saved.shutdown, 'INTERRUPTED');
  assert.equal(saved.attempts.move, 1);
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
});
