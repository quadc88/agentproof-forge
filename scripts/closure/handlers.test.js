// Actual clean handlers. Synthetic data, Jira and KVS. No platform acceptance credit.
import { test, expect, vi } from 'vitest';
import { fixture, pins, actors, reservation } from './simulation.mjs';
import { digest, archiveProof, contractHash, ids, keys, sha, rem, title, execute } from './plan.mjs';
import { operate, operations, boundary } from '../../src/mcpActions';
const {
  http,
  rows
} = vi.hoisted(() => ({
  http: vi.fn(),
  rows: new Map()
}));
vi.mock('@forge/api', () => ({
  default: {
    asUser: () => ({
      requestJira: http
    }),
    asApp: () => ({
      requestJira: http
    })
  },
  route: (strings, ...args) => String.raw(strings, ...args)
}));
vi.mock('@forge/kvs', async original => ({
  ...(await original()),
  kvs: {
    entity: name => ({
      get: async key => rows.get(name + key)
    }),
    transact() {
      const batch = [];
      return {
        set: (k, v, o) => batch.push([o.entityName + k, v]),
        check() {},
        execute: async () => {
          for (const [k, v] of batch) rows.set(k, structuredClone(v));
        }
      };
    }
  }
}));
test('stored UNKNOWN pair through production handlers and private archive verification', async () => {
  vi.useFakeTimers({
    toFake: ['Date']
  });
  const s = fixture();
  vi.setSystemTime(s.now);
  const config = {
    projectId: '10202',
    projectKey: 'APTEST',
    version: 3,
    builderAccountIds: actors,
    verifierAccountIds: [actors[1]],
    contractAdminAccountIds: [],
    maxRemediationAttempts: 5,
    demoModeEnabled: true
  };
  const put = (k, v) => rows.set(k, {
    ...v,
    data: JSON.stringify(v)
  });
  put('ap-project-config10202', config);
  for (const i of [0, 1]) {
    const issueId = ids[i],
      projectId = '10202',
      runNumber = i ? 1 : 2;
    const item = {
      title,
      remediationId: rem[i],
      projectId,
      contractVersion: 1,
      runNumber: 1,
      reqId: 'REQ-1',
      status: 'UNKNOWN',
      dispatchId: pins[i].dispatch,
      dispatchedBy: actors[0],
      reconcilePollCount: i ? 0 : 1,
      maxReconcilePolls: 3
    };
    const state = {
      issueId,
      issueKey: keys[i],
      projectId,
      projectKey: 'APTEST',
      version: i ? 5 : 11,
      protectionMode: 'STRICT_AUTHENTICATED',
      contract: {
        version: 1,
        contractHash,
        requirements: [{
          reqId: 'REQ-1',
          description: 'example'
        }],
        derivedFromDescription: false
      },
      latestRunNumber: runNumber,
      activeLease: null,
      activeApproval: i ? null : {
        verifierAccountId: actors[1],
        trustLevel: 'E2'
      },
      historicalApprovals: [],
      remediationAttempts: 1,
      escalationReport: null,
      outbox: [item],
      lifecycleState: i ? 'EVIDENCE_REJECTED_PRECHECK' : 'VERIFIED_READY_FOR_DONE',
      sideEffectOutbox: i ? [] : [{
        kind: 'AUDIT_COMMENT',
        actorAccountId: actors[1],
        reservedAt: reservation,
        projectId,
        contractVersion: 1,
        runNumber,
        status: 'DISPATCHING'
      }]
    };
    put('ap-issue-state' + issueId, state);
    put('ap-evidence-run' + issueId + '#run#' + runNumber, {
      projectId,
      issueId,
      runNumber,
      contractVersion: 1,
      runId: 'synthetic',
      finalized: !i,
      submitterAccountId: actors[0],
      verdict: i ? undefined : {
        verifierAccountId: actors[1]
      }
    });
  }
  let who;
  const unexpected = [];
  http.mockImplementation(async (path, opt = {}) => {
    const id = path.match(/issue\/(\d+)/)?.[1];
    let data = {},
      status = 200;
    if (path.includes('mypermissions?')) data.permissions = Object.fromEntries(path.split('permissions=')[1].split(',').map(k => [k, {
      havePermission: true
    }]));else if (path.endsWith('/search/jql')) {
      const jql = JSON.parse(opt.body).jql;
      data.issues = s.children.filter(c => jql.includes(c.fields.labels[0]));
    } else if (opt.method === 'PUT' && path.includes('properties/')) {} else if (ids.includes(id)) {
      data = s.respond('', {
        parent: id
      });
      data.fields.project.key = s.moved && id === ids[0] ? 'APISO' : 'APTEST';
      data.fields.description = 'test';
      if (who && data.fields.project.key === 'APISO') status = 404;
    } else if (s.children.some(c => c.id === id)) data = s.respond('', {
      child: id
    });else unexpected.push(path);
    return {
      status,
      ok: status === 200,
      json: async () => data
    };
  });
  try {
    await execute({
      journal: s.j,
      save: () => {},
      pins,
      actors: actors.map(sha),
      sleep: async () => {},
      send: async (name, d) => {
        if (name === 'logs') {
          const q = JSON.parse(rows.get('ap-issue-state66418').data);
          const lines = s.respond(name, d);
          const expected = digest({
            reason: 'CONTRACT_AMENDED',
            projectId: q.projectId,
            contractVersion: 1,
            contractHash,
            throughRun: 1,
            outbox: q.outbox,
            sideEffectOutbox: [],
            escalationReport: null
          });
          lines[1] = lines[1].replace(/"expected":"[^"]+"/, '"expected":"' + expected + '"');
          return lines;
        }
        if (d.tool === undefined) return s.respond(name, d);
        who = d.b;
        const result = await boundary(() => operate(operations[d.tool], {
          issueKeyOrId: ids[d.i],
          ...d.args
        }, {
          accountId: actors[who]
        }));
        return JSON.parse(JSON.stringify(result));
      }
    });
    expect(unexpected).toEqual([]);
    const key = 'retire-cycle#66418#' + actors[0] + '#7';
    expect(archiveProof({
      state: rows.get('ap-issue-state66418'),
      row: rows.get('ap-idempotency' + key),
      key
    }, s.j.done.rejected1.expectedArchive, sha(actors[0])).linked).toBe(true);
    const movedKey = 'retire-cycle#66417#' + actors[0] + '#14';
    expect(archiveProof({
      state: rows.get('ap-issue-state66417'),
      row: rows.get('ap-idempotency' + movedKey),
      key: movedKey
    }, s.j.done.rejected0.expectedArchive, sha(actors[0]), 0).linked).toBe(true);
    const prior = JSON.parse(rows.get('ap-idempotencyretire-cycle#66417#' + actors[0] + '#14').data);
    expect(prior.responseJson.sideEffectOutbox[0].actorAccountId).toBe(actors[1]);
  } catch (err) {
    throw Error(s.j.stage, {
      cause: err
    });
  } finally {
    vi.useRealTimers();
  }
});
