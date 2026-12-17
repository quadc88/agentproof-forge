import { createHash } from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
export const sha = text => createHash('sha256').update(text).digest('hex');
export const digest = x => sha(JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
const read = name => JSON.parse(fs.readFileSync('evidence/r1-final/' + name + '.json'));
const saved = fs.readFileSync('evidence/r1-final/results.jsonl', 'utf8').trim().split('\n').map(x => JSON.parse(x));
const at = n => saved.find(x => x.n === n);
export const contractHash = at(28).contractHash;
export const ids = ['66417', '66418'];
export const rem = [40, 49].map(n => at(n).outbox[0][1]);
export const keys = ['APTEST-17', 'APTEST-18'];
export const markerDigest = [1, 2].map(n => read('parent-' + n).markerHash);
export const check = value => {
  if (!value) throw Error('ASSERTION');
};
export function privatePins(p) {
  const sorted = v => typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ': ' + sorted(v[k])).join(', ') + '}' : JSON.stringify(v);
  const source = "import type { WindowPins } from './r1Window'\nexport const windowPins: WindowPins | null = " + sorted(p) + '\n';
  check(sha(source) === read('bound-delta')['src/services/r1Pins.ts']);
  check(p.start === read('intent').start && p.end === p.start + 2700000);
  return [p.P, p.Q].map((f, i) => {
    check(f.id === ids[i] && sha(f.marker) === markerDigest[i]);
    return f;
  });
}
export function labels(pins, i) {
  const d = pins[i].dispatch;
  return ['ap-rem-' + rem[i], 'ap-dispatch-' + (i ? (d[0] === '0' ? '1' : '0') + d.slice(1) : d)];
}
export const title = 'Reproduce and fix REQ-1';
export const manual = 'MANUAL_RECOVERY_REQUIRED';
export const failure = 'UNKNOWN_AFTER_INTERRUPTION';
export function logProof(lines) {
  const one = tag => {
    const matches = lines.filter(s => s.includes(tag));
    check(matches.length === 1);
    return JSON.parse(matches[0].split(tag)[1].trim());
  };
  const r = one('R1_RESERVED'),
    a = one('R1_ARCHIVE');
  check(r.version === 11 &&
    r.actorMatches === true &&
    Number.isSafeInteger(r.reservedAt) &&
    r.reservedAt >= Date.parse(at(37).at) &&
    r.reservedAt <= Date.parse(at(38).at));
  check(a.version === 5 &&
    a.committed === false &&
    a.receiptPresent === false &&
    a.unchanged === true &&
    a.marker === true &&
    a.linked === false &&
    a.stored === digest({
    fixtureCollision: true
  }) && a.expected !== a.stored && [a.expected, a.stored].every(s => /^[0-9a-f]{64}$/.test(s)));
  return {
    reservedAt: r.reservedAt,
    boundB: true,
    collision: true,
    unchanged: true,
    receiptAbsent: true,
    expected: a.expected,
    stored: a.stored
  };
}
export function archiveProof({
  state,
  row,
  key
}, expected, actorHash, i = 1) {
  const s = JSON.parse(state.data),
    r = JSON.parse(row.data);
  const version = i ? 8 : 16,
    id = ids[i];
  check(s.issueId === id &&
    s.projectId === (i ? '10202' : '10203') &&
    s.version === version &&
    s.contract.version === (i ? 2 : 1) &&
    s.archiveHead === key &&
    key === ['retire-cycle', id, r.accountId, i ? 7 : 14].join('#') &&
    sha(r.accountId) === actorHash &&
    r.operation === 'retire-cycle' &&
    r.scopeId === id &&
    r.statusCode === 200 &&
    expected === digest(r.responseJson) &&
    r.requestHash === expected &&
    row.requestHash === expected);
  return {
    version,
    linked: true,
    digest: expected
  };
}
const equal = assert.deepStrictEqual;
export async function execute({
  journal: j,
  save,
  send,
  pins,
  actors,
  now = Date.now,
  sleep
}) {
  const done = j.done;
  const record = (k, v) => {
    done[k] = v;
    save(j);
    return v;
  };
  async function op(name, data = {}, cap = 2, cost = 1) {
    j.stage = name;
    check(now() >= j.start && now() + 30000 < j.end && j.used + cost <= 84);
    const count = (j.attempts[name] || 0) + 1;
    check(count <= cap);
    j.attempts[name] = count;
    j.used += cost;
    const entry = {
      name,
      count,
      used: j.used,
      at: now(),
      request: digest(data)
    };
    j.events.push(entry);
    save(j);
    const value = await send(name, data);
    entry.returned = true;
    entry.response = digest(value);
    save(j);
    return value;
  }
  if (done.closed) return;
  const cli = await op('installation');
  equal(cli, read('verification').installation);
  check(/\[3\.5\.0\].*\[development\] is eligible for the Runs on Atlassian/.test(await op('version')));
  if (!done.logs) record('logs', logProof(await op('logs')));
  check(now() - done.logs.reservedAt >= 121000);
  const actor = [];
  for (const b of [0, 1]) {
    const a = await op('identity' + b, {
      b
    }, 2, 3);
    check(a.statusCode === 200 && a.projectId === '10202' && a.admin === !b && sha(a.actorAccountId) === actors[b]);
    actor.push(a.actorAccountId);
  }
  check(actor[0] !== actor[1] && sha((await op('myself')).accountId) === actors[0]);
  const permissions = ['ADMINISTER_PROJECTS', 'CREATE_ISSUES', 'BROWSE_PROJECTS', 'EDIT_ISSUES', 'TRANSITION_ISSUES', 'MOVE_ISSUES', 'BULK_CHANGE'];
  for (const p of ['10202', '10203']) {
    const list = p === '10202' ? permissions : permissions.slice(0, 3);
    const a = await op('permission' + p, {
      p,
      list
    });
    check(list.every(k => a.permissions[k].havePermission === true));
  }
  const grants = (await op('isolation', {
    accountId: actor[1],
    permissions: permissions.slice(0, 6)
  })).projectPermissions.filter(g => g.projects.length);
  check(grants.length === 1 && grants[0].permission === 'BROWSE_PROJECTS' && String(grants[0].projects) === '10202');
  record('binding', {
    version: '3.5.0',
    actors,
    isolated: true
  });
  const parent = async (tag, i, moved = false, children = []) => {
    const r = await op(tag, {
      parent: ids[i]
    }, moved ? 5 : 2);
    const f = r.fields;
    check(r.id === ids[i] &&
      f.labels.includes(pins[i].marker) &&
      f.issuetype.id === '10002' &&
      f.issuetype.subtask === false &&
      f.creator.accountId === actor[0]);
    if (moved && f.project.id === '10202' && r.key === keys[i]) return false;
    check(moved ? f.project.id === '10203' &&
      /^APISO-\d+$/.test(r.key) : f.project.id === '10202' &&
      r.key === keys[i] &&
      f.status.name === 'Backlog');
    equal(f.subtasks.map(x => x.id).sort(), [...children].sort());
    return record(tag, {
      id: r.id,
      key: r.key,
      children,
      project: f.project.id
    });
  };
  const comments = async tag => {
    const r = await op(tag, {
      comments: true
    });
    check(r.total === 0);
    record(tag, {
      total: 0
    });
  };
  const mcp = (tag, i, tool = 1, args = {}, b = 0) => op(tag, {
    i,
    tool,
    args,
    b
  });
  const status = async (tag, i, version) => {
    const r = await mcp(tag, i);
    check(r.statusCode === 200 &&
      r.actorAccountId === actor[0] &&
      r.issueId === ids[i] &&
      r.version === version &&
      !r.activeLease &&
      r.gateStatus === 'BLOCKED');
    return r;
  };
  const source = async (tag, i, after) => {
    const v = (i ? 5 : 11) + (after ? i ? 2 : 3 : 0);
    const r = await status(tag, i, v),
      o = r.outbox[0],
      job = r.sideEffectOutbox[0];
    check(r.lifecycleState === (i ? 'EVIDENCE_REJECTED_PRECHECK' : 'VERIFIED_READY_FOR_DONE') &&
      r.projectId === '10202' &&
      r.issueKey === keys[i] &&
      r.policyVersion === 3 &&
      r.contract.version === 1 &&
      r.contract.contractHash === contractHash &&
      !r.contractDrift &&
      r.remediationAttempts === 1 &&
      r.latestRun.runNumber === (i ? 1 : 2) &&
      r.latestRun.submitterAccountId === actor[0] &&
      r.trustLevel === (i ? 'E1' : 'E2') &&
      r.outbox.length === 1 &&
      o.runNumber === 1 &&
      o.title === title &&
      o.remediationId === rem[i] &&
      o.status === (after ? manual : 'UNKNOWN') &&
      !o.subTaskKey &&
      o.reconcilePollCount === (i ? 0 : 1) &&
      r.sideEffectOutbox.length === (i ? 0 : 1));
    if (after) {
      check(o.lastError === 'UNVERIFIED_CANDIDATE');
      equal(o.matchedKeys, [done['child' + i].key]);
    }
    if (!i) check(r.latestRun.verdict.verifierAccountId === actor[1] && job.kind === 'AUDIT_COMMENT' && job.reservedAt === done.logs.reservedAt && job.status === (after ? 'FAILED_NONBLOCKING' : 'DISPATCHING') && (!after || job.lastError === failure));
    const expectedArchive = digest({
      reason: i ? 'CONTRACT_AMENDED' : 'PROJECT_MOVED',
      projectId: '10202',
      contractVersion: 1,
      contractHash,
      throughRun: i ? 1 : 2,
      outbox: [{
        ...o,
        dispatchId: pins[i].dispatch,
        dispatchedBy: actor[0]
      }],
      sideEffectOutbox: i ? [] : [{
        ...job,
        actorAccountId: actor[1]
      }],
      escalationReport: null
    });
    if (i && !after) check(expectedArchive === done.logs.expected);
    if (after && done['rejected' + i]) check(expectedArchive === done['rejected' + i].expectedArchive);
    return record(tag, {
      version: v,
      trust: r.trustLevel,
      gate: r.gateStatus,
      status: o.status,
      adopted: false,
      error: after ? o.lastError : null,
      matched: after ? o.matchedKeys : [],
      job: job?.status,
      reason: after && job ? failure : undefined,
      expectedArchive
    });
  };
  if (done.started && !j.attempts.move) {
    // Never advance an interrupted pre-move run on a stale actor or fixture.
    for (const i of [0, 1]) {
      if (j.attempts['poll' + i] && !done['rejected' + i]) continue;
      if (i && j.attempts.amend) continue;
      await source('resume' + i, i, !!done['rejected' + i]);
    }
  }
  if (!done.started) {
    await parent('beforeP', 0);
    await parent('beforeQ', 1);
    await source('initialP', 0, false);
    await source('initialQ', 1, false);
    await comments('initialComments');
    record('started', true);
  }
  const search = async (tag, i, empty = false) => {
    for (;;) {
      const r = await op(tag, {
        label: labels(pins, i)[0]
      }, 4);
      check(!r.nextPageToken && r.isLast !== false && r.issues.length <= 1);
      if (empty) {
        check(!r.issues.length);
        return;
      }
      if (r.issues.length === 1) return r.issues[0];
      check(j.attempts[tag] < 4);
      await sleep(2500);
    }
  };
  const candidate = async (tag, i) => {
    const hit = await search(tag + 'Index', i);
    check(/^\d+$/.test(hit.id) && /^APTEST-\d+$/.test(hit.key));
    const child = await op(tag, {
        child: hit.id
      }),
      f = child.fields;
    equal([child.id, child.key], [hit.id, hit.key]);
    check(f.parent.id === ids[1] &&
      f.project.id === '10202' &&
      f.issuetype.id === '10003' &&
      f.issuetype.subtask === true &&
      f.creator.accountId === actor[0] &&
      f.summary === title);
    equal([...f.labels].sort(), labels(pins, i).sort());
    const proof = {
      id: child.id,
      key: child.key,
      parent: ids[1],
      creatorA: true,
      indexCount: 1,
      dispatchMatches: !i
    };
    if (done['created' + i]) equal([child.id, child.key], done['created' + i]);
    if (done['child' + i]) equal(proof, done['child' + i]);
    return record(tag, proof);
  };
  for (const i of [0, 1]) {
    if (done['child' + i]) {
      if (!done.rejected && !j.attempts['poll' + i]) await candidate('resumeChild' + i, i);
      continue;
    }
    // An attempt without a receipt may already have succeeded. Rediscover only.
    if (!j.attempts['create' + i]) {
      await search('empty' + i, i, true);
      const r = await op('create' + i, {
        create: labels(pins, i)
      }, 1);
      check(/^\d+$/.test(r.id) && /^APTEST-\d+$/.test(r.key));
      record('created' + i, [r.id, r.key]);
    }
    await candidate('child' + i, i);
  }
  const children = [done.child0.id, done.child1.id];
  check(children[0] !== children[1]);
  const mutate = async (tag, i, version, tool = 6, extra = {}, key = tag) => {
    if (done[tag]) return;
    const args = {
      ...extra,
      idempotencyKey: sha('closure-350-' + ids[i] + '-' + key).slice(0, 32)
    };
    const r = await mcp(tag, i, tool, args);
    check(r.statusCode === 200 && r.issueId === ids[i] && r.version === version);
    if (tool === 6) {
      check(r.snapshot === 'before-dispatch');
      equal(r.outbox, tag === 'destinationPoll' ? [] : [{
        remediationId: rem[i],
        status: 'UNKNOWN'
      }]);
    }
    if (tool === 0) check(r.contractVersion === 2 && /^[0-9a-f]{64}$/.test(r.contractHash) && r.contractHash !== contractHash);
    if (tag !== key) check(done[key].receipt === digest(r));
    record(tag, {
      version,
      receipt: digest(r),
      contract: tool === 0 ? r.contractHash : undefined
    });
  };
  if (!done.rejected) {
    await parent('candidatesQ', 1, false, children);
    await parent('candidatesP', 0);
    for (const i of [0, 1]) {
      if (done['rejected' + i]) continue;
      if (!j.attempts['poll' + i]) await source('check' + i, i, false);
      await mutate('poll' + i, i, i ? 6 : 13);
      await source('rejected' + i, i, true);
    }
    await comments('expiredComments');
    await mutate('replay', 0, 13, 6, {}, 'poll0');
    await source('stable', 0, true);
    await comments('replayedComments');
    for (const i of [0, 1]) await candidate('verified' + i, i);
    await parent('afterQ', 1, false, children);
    await parent('afterP', 0);
    record('rejected', true);
  }
  if (!done.amended && j.archiveReadConfirmed) {
    const amendment = {
      requestedMode: 'STRICT_AUTHENTICATED',
      expectedVersion: 7,
      requirementsJson: JSON.stringify([{
        reqId: 'REQ-1',
        description: 'Free shipping from 5000 cents inclusive. Retain proof.'
      }])
    };
    await mutate('amend', 1, 8, 0, amendment);
    await mutate('amendReceipt', 1, 8, 0, amendment, 'amend');
    const q = await status('newCycle', 1, 8);
    check(q.issueKey === keys[1] &&
      q.projectId === '10202' &&
      q.contract.version === 2 &&
      q.contract.contractHash === done.amend.contract &&
      q.remediationAttempts === 0 &&
      q.latestRunNumber === 1 &&
      !q.outbox.length &&
      !q.sideEffectOutbox.length &&
      q.lifecycleState === 'CONTRACT_LOCKED' &&
      q.trustLevel === 'NONE');
    record('amended', {
      version: 8,
      cycle: 2,
      attempts: 0,
      queues: 0
    });
  }
  // Never resend the bulk task. The first destination status retires the source cycle.
  if (!j.attempts.move) {
    await source('approved', 0, true);
    await parent('movable', 0);
    const r = await op('move', {
      move: true
    }, 1);
    check(r.taskId);
    record('submitted', true);
  }
  while (!done.moved && !(await parent('moved', 0, true))) {
    check(j.attempts.moved < 5);
    await sleep(4000);
  }
  async function destination(tag, v) {
    const r = await status(tag, 0, v);
    check(r.issueKey === done.moved.key &&
      r.projectId === '10203' &&
      r.policyVersion === 0 &&
      r.trustLevel === 'NONE' &&
      r.contractDrift === true &&
      !r.contract.requirements.length &&
      !r.latestRun &&
      !r.outbox.length &&
      !r.sideEffectOutbox.length &&
      r.remediationAttempts === 0 &&
      r.lifecycleState === 'CONTRACT_LOCKED');
    record(tag, {
      version: v,
      trust: r.trustLevel,
      drift: true,
      queues: 0,
      history: false,
      gate: r.gateStatus
    });
  }
  if (!done.destination) await destination('destination', 15);
  if (!done.denied) {
    const a = await mcp('export', 0, 7);
    check(a.statusCode === 409 && a.error === 'RECORD_UNAVAILABLE');
    const b = await mcp('denial', 0, 1, {}, 1);
    check(b.statusCode === 403 && b.error === 'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS');
    for (const r of [a, b]) check(Object.keys(r).every(k => ['statusCode', 'error'].includes(k)));
    record('denied', {
      A: a.error,
      B: b.error
    });
  }
  await mutate('destinationPoll', 0, 16);
  await destination('isolated', 16);
  await parent('finalP', 0, true);
  check(done.finalP);
  await parent('finalQ', 1, false, children);
  await comments('destinationComments');
  record('closed', 'OBSERVATIONS_ONLY_ARCHIVE_READ_REQUIRED');
}
