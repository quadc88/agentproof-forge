import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execute, sha, ids, keys, rem, labels, contractHash, title, digest } from './plan.mjs';
import { createJournal, route, logLines } from './runner.mjs';
const actors = ['synthetic-builder', 'synthetic-verifier'];
const pins = [0, 1].map(i => ({
  dispatch: 'synthetic-dispatch-' + i,
  marker: 'private-marker-' + i
}));
const start = Date.parse('2026-12-17T01:00:00Z');
const reservation = Date.parse('2026-12-16T07:02:46Z');
const archive = {
  version: 5,
  committed: false,
  receiptPresent: false,
  unchanged: true,
  marker: true,
  expected: digest({
    reason: 'CONTRACT_AMENDED',
    projectId: '10202',
    contractVersion: 1,
    contractHash,
    throughRun: 1,
    outbox: [{
      title,
      remediationId: rem[1],
      runNumber: 1,
      reconcilePollCount: 0,
      status: 'UNKNOWN',
      dispatchedBy: actors[0],
      dispatchId: pins[1].dispatch
    }],
    sideEffectOutbox: [],
    escalationReport: null
  }),
  stored: digest({
    fixtureCollision: true
  }),
  linked: false
};
const logs = () => logLines('INFO 2026-12-16T07:02:47.000Z abc R1_RESERVED ' + JSON.stringify({
  version: 11,
  reservedAt: reservation,
  actorMatches: true
}) + '\nINFO 2026-12-16T07:03:10Z abc R1_ARCHIVE ' + JSON.stringify(archive));
const fixture = () => {
  const j = createJournal(start, 'synthetic');
  j.archiveReadConfirmed = true;
  const state = {
    j,
    now: start,
    children: [],
    writes: [],
    cache: {},
    seen: [false, false],
    moved: false,
    amended: false
  };
  function respond(name, d) {
    if (name === 'installation') return JSON.parse(fs.readFileSync('evidence/r1-final/verification.json')).installation;
    if (name === 'version') return '[3.5.0] deployed to [development] is eligible for the Runs on Atlassian';
    if (name === 'logs') return logs();
    if (name.startsWith('identity')) return {
      statusCode: 200,
      actorAccountId: actors[d.b],
      admin: !d.b,
      projectId: '10202'
    };
    if (name === 'myself') return {
      accountId: actors[0]
    };
    if (d.p) return {
      permissions: Object.fromEntries(d.list.map(k => [k, {
        havePermission: true
      }]))
    };
    if (d.accountId) return {
      projectPermissions: [{
        permission: 'BROWSE_PROJECTS',
        projects: [10202]
      }]
    };
    if (d.comments) return {
      total: 0
    };
    if (d.parent) {
      const i = ids.indexOf(d.parent),
        m = !i && state.moved;
      return {
        id: d.parent,
        key: m ? 'APISO-99' : keys[i],
        fields: {
          labels: [pins[i].marker],
          issuetype: {
            id: '10002',
            subtask: false
          },
          creator: {
            accountId: actors[0]
          },
          status: {
            name: 'Backlog'
          },
          project: {
            id: m ? '10203' : '10202'
          },
          subtasks: i ? state.children : []
        }
      };
    }
    if (d.label) return {
      issues: state.children.filter(c => c.fields.labels.includes(d.label))
    };
    if (d.create) {
      const fields = route(d)[1].fields;
      const i = state.children.length;
      assert.deepEqual(fields.labels, labels(pins, i));
      const c = {
        id: String(99000 + i),
        key: 'APTEST-' + (90 + i),
        fields: {
          ...fields,
          creator: {
            accountId: actors[0]
          },
          issuetype: {
            id: '10003',
            subtask: true
          }
        }
      };
      state.children.push(c);
      return c;
    }
    if (d.child) return state.children.find(c => c.id === d.child);
    if (d.move) {
      state.moved = true;
      return {
        taskId: 42
      };
    }
    const i = d.i;
    if (d.b) return {
      statusCode: 403,
      error: 'UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS'
    };
    if (d.tool === 7) return {
      statusCode: 409,
      error: 'RECORD_UNAVAILABLE'
    };
    if (d.tool !== 1) {
      const hash = digest(d);
      if (state.cache[hash]) return state.cache[hash];
      state.writes.push(name);
      const resp = {
        statusCode: 200,
        issueId: ids[i],
        version: i ? 6 : 13,
        snapshot: 'before-dispatch',
        outbox: [{
          remediationId: rem[i],
          status: 'UNKNOWN'
        }]
      };
      if (d.tool === 0) {
        assert.equal(d.args.expectedVersion, 7);
        state.amended = true;
        resp.version = 8;
        resp.contractVersion = 2;
        resp.contractHash = sha('new');
      } else if (state.moved) {
        state.destination = true;
        resp.version = 16;
        resp.outbox = [];
      } else state.seen[i] = true;
      return state.cache[hash] = resp;
    }
    const after = state.seen[i],
      moved = !i && state.moved,
      reset = moved || i && state.amended;
    const item = {
      runNumber: 1,
      title,
      remediationId: rem[i],
      reconcilePollCount: i ? 0 : 1,
      status: 'UNKNOWN'
    };
    if (after) Object.assign(item, {
      status: 'MANUAL_RECOVERY_REQUIRED',
      lastError: 'UNVERIFIED_CANDIDATE',
      matchedKeys: [state.children[i].key]
    });
    const version = moved ? state.destination ? 16 : 15 : i ? state.amended ? 8 : after ? 7 : 5 : after ? 14 : 11;
    return {
      statusCode: 200,
      actorAccountId: actors[0],
      issueId: ids[i],
      issueKey: moved ? 'APISO-99' : keys[i],
      projectId: moved ? '10203' : '10202',
      version,
      gateStatus: 'BLOCKED',
      policyVersion: moved ? 0 : 3,
      contract: {
        version: i && state.amended ? 2 : 1,
        contractHash: i && state.amended ? sha('new') : contractHash,
        requirements: moved ? [] : [{}]
      },
      contractDrift: moved,
      remediationAttempts: reset ? 0 : 1,
      latestRunNumber: i ? 1 : 2,
      lifecycleState: reset ? 'CONTRACT_LOCKED' : i ? 'EVIDENCE_REJECTED_PRECHECK' : 'VERIFIED_READY_FOR_DONE',
      latestRun: moved ? undefined : {
        runNumber: i ? 1 : 2,
        submitterAccountId: actors[0],
        verdict: {
          verifierAccountId: actors[1]
        }
      },
      trustLevel: reset ? 'NONE' : i ? 'E1' : 'E2',
      outbox: reset ? [] : [item],
      sideEffectOutbox: i || reset ? [] : [{
        kind: 'AUDIT_COMMENT',
        reservedAt: reservation,
        status: after ? 'FAILED_NONBLOCKING' : 'DISPATCHING',
        lastError: after ? 'UNKNOWN_AFTER_INTERRUPTION' : undefined
      }]
    };
  }
  state.respond = respond;
  state.run = (intercept = (_, r) => r) => execute({
    journal: state.j,
    now: () => state.now,
    sleep: async ms => {
      state.now += ms;
    },
    pins,
    actors: actors.map(sha),
    save: data => {
      state.saved = JSON.stringify(data);
    },
    send: async (name, d) => intercept(name, structuredClone(respond(name, d)))
  });
  return state;
};
export { actors, pins, start, reservation, fixture };
