import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { check, execute, digest, ids, title, privatePins, archiveProof } from './plan.mjs';

// Only the explicit live entry point uses the network adapters below.
const base = homedir() + '/.config/agentproof/';
const journalPath = base + 'closure-350.json';
const app = 'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b';
const cloud = '97a2e2bd-bab7-41bc-b194-9a856e948667';
const options = {
  encoding: 'utf8',
  timeout: 20000,
  killSignal: 'SIGKILL',
  stdio: 'pipe',
  maxBuffer: 2097152
};
function secure(path) {
  const st = fs.lstatSync(path);
  check(st.isFile() && st.uid === process.getuid() && !(st.mode & 0o077));
}
function read(path) {
  secure(path);
  return JSON.parse(fs.readFileSync(path));
}
export function persist(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(data, null, 2) + '\n');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
  const dir = fs.openSync(file.slice(0, file.lastIndexOf('/')), 'r');
  try {
    fs.fsyncSync(dir);
  } finally {
    fs.closeSync(dir);
  }
}
export function createJournal(start, grant) {
  return {
    start,
    end: start + 1200000,
    grant,
    used: 0,
    attempts: {},
    events: [],
    done: {}
  };
}
export function approval(g, revision, now) {
  check(g.scope === 'CLEAN_350_66417_66418_ONLY' &&
    g.reviewedHead === revision &&
    g.approved === true &&
    g.site === 'one-atlas-vrjv.atlassian.net' &&
    typeof g.archiveReadConfirmed === 'boolean' &&
    Number.isSafeInteger(g.start) &&
    g.start <= now &&
    now < g.start + 1200000);
  const u = g.usage;
  check(Date.parse(u.observedAt) <= g.start &&
    g.start - Date.parse(u.observedAt) <= 900000 &&
    u.actualExtraUSD === 0 &&
    u.forecastUSD === 0 &&
    u.allVisibleChargesUSD === 0 &&
    u.visibleBillingWarnings === false &&
    u.headroomConfirmed === true);
  for (const [k, limit] of Object.entries({
    functionsGBSeconds: 200000,
    kvsReadsGB: .1,
    kvsWritesGB: .1,
    logsGB: 1,
    objectRequests: 5000
  })) {
    const [used, total] = u[k];
    check(total === limit && Number.isFinite(used) && used >= 0 && used < limit * .9);
  }
}
export function route(d) {
  if (d.accountId) return ['permissions/check', {
    accountId: d.accountId,
    projectPermissions: [{
      permissions: d.permissions,
      projects: [10202, 10203]
    }]
  }];
  if (d.p) return ['mypermissions?projectId=' + d.p + '&permissions=' + d.list.join(',')];
  if (d.child || d.parent) return ['issue/' + (d.child || d.parent) + '?fields=project,parent,issuetype,labels,summary,creator,status,subtasks'];
  if (d.comments) return ['issue/66417/comment?maxResults=1'];
  if (d.label) return ['search/jql', {
    jql: 'project = "10202" AND labels = "' + d.label + '"',
    fields: ['key'],
    maxResults: 100
  }];
  if (d.create) return ['issue', {
    fields: {
      project: {
        id: '10202'
      },
      parent: {
        id: '66418'
      },
      issuetype: {
        id: '10003'
      },
      summary: title,
      labels: d.create
    }
  }, 201];
  if (d.move) return ['bulk/issues/move', {
    sendBulkNotification: false,
    targetToSourcesMapping: {
      'APISO,10002': {
        inferClassificationDefaults: true,
        inferFieldDefaults: true,
        inferStatusDefaults: true,
        inferSubtaskTypeDefault: true,
        issueIdsOrKeys: ['66417']
      }
    }
  }, 201];
  return ['myself'];
}
function jira(d) {
  const [path, body, expected = 200] = route(d);
  const raw = execFileSync('curl', ['-qfsS', '--max-time', '18', '--netrc-file', base + 'jira.netrc', '-w', '%{http_code}', ...(body ? ['-H', 'Content-Type: application/json', '--data-binary', '@-'] : []), 'https://api.atlassian.com/ex/jira/' + cloud + '/rest/api/3/' + path], {
    ...options,
    input: body ? JSON.stringify(body) : ''
  });
  check(Number(raw.slice(-3)) === expected);
  return JSON.parse(raw.slice(0, -3));
}
export function logLines(text) {
  return text.split('\n').filter(line => /R1_(ARCHIVE|RESERVED)/.test(line)).map(line => {
    const when = Date.parse(line.match(/2026-12-16T07:0[23]:\d\d(?:\.\d+)?Z/)?.[0]);
    const [a, b] = line.includes('R1_RESERVED') ? [164, 169] : [189, 193];
    check(when >= Date.parse('2026-12-16T07:00:00Z') + a * 1000 && when < Date.parse('2026-12-16T07:00:00Z') + b * 1000);
    return line;
  });
}
export function shutdown(j, save) {
  const stop = () => {
    j.shutdown = 'INTERRUPTED';
    save();
    process.exit(2);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, stop);
  return setTimeout(stop, j.end - Date.now() - 2000);
}
async function main() {
  process.umask(0o077);
  const actors = JSON.parse(fs.readFileSync('evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json')).profiles.map(p => p.accountHash);
  const pins = privatePins(read('dist/closure-private/pins.json'));
  if (process.argv[2] === '--bindings') {
    console.log('Offline private bindings match reviewed inventory');
    return;
  }
  if (process.argv[2] === '--archive') {
    const j = read(journalPath);
    const i = process.argv[3] === 'P' ? 0 : 1;
    check(['P', 'Q'].includes(process.argv[3]) && (i ? j.done.amended : j.done.isolated));
    const proof = archiveProof(read(base + 'closure-archive-' + process.argv[3] + '.json'), j.done['rejected' + i].expectedArchive, actors[0], i);
    console.log(JSON.stringify(proof));
    return;
  }
  check(process.argv[2] === '--authorized' && process.env.CLOSURE_LOCK === 'held');
  const git = (...args) => execFileSync('git', args, options).trim();
  const g = read(base + 'closure-grant.json');
  approval(g, git('rev-parse', 'HEAD'), Date.now());
  check(!git('status', '--porcelain') &&
    !git('diff', '837d7715ffc4cebfb17aa317d48a146da0659f9d', '--', 'src', 'static', 'manifest.yml', 'scripts/oauth', 'reference-runner', 'evidence/r1-final', 'package-lock.json'));
  const j = fs.existsSync(journalPath) ? read(journalPath) : createJournal(g.start, digest(g));
  check(j.grant === digest(g) && !j.done.closed && j.start === g.start && j.end === g.start + 1200000);
  j.archiveReadConfirmed = g.archiveReadConfirmed;
  secure(base + 'jira.netrc');
  for (const p of ['a', 'b']) {
    const s = read(homedir() + '/.agentproof-probe/sdk-' + p + '/session.json');
    check(s.receivedAt + s.tokens.expires_in * 1000 > j.end);
  }
  const clients = [];
  const {
    connect
  } = await import('../oauth/client.mjs');
  const {
    tools
  } = await import('../../reference-runner/run.mjs');
  const forge = (...args) => execFileSync('forge', [...args, '-e', 'development', '--non-interactive'], {
    ...options,
    env: {
      ...process.env,
      AGENTPROOF_PRODUCT_ID: app,
      NO_COLOR: '1'
    }
  });
  const send = async (name, d) => {
    if (name === 'installation') return JSON.parse(forge('install', 'list', '--json'));
    if (name === 'version') return forge('eligibility', '-v', '3');
    if (name === 'logs') return logLines(forge('logs', '--since', '2026-12-16T07:02:44Z', '--limit', '100'));
    if (name.startsWith('identity')) {
      clients[d.b] = await connect(d.b ? 'b' : 'a', tools, undefined, undefined, true, AbortSignal.timeout(j.end - Date.now() - 5000));
      return clients[d.b].call(tools[2], {
        projectKeyOrId: '10202',
        role: d.b ? 'verifier' : 'builder',
        maxIssues: 1
      });
    }
    if (d.tool !== undefined) return clients[d.b].call(tools[d.tool], {
      issueKeyOrId: ids[d.i],
      ...d.args
    });
    return jira(d);
  };
  const save = () => persist(journalPath, j);
  const timer = shutdown(j, save);
  try {
    j.shutdown = 'RUNNING';
    await execute({
      journal: j,
      save,
      send,
      pins,
      actors,
      sleep
    });
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
    clearTimeout(timer);
    j.shutdown = j.done.closed ? 'CLOSED' : 'BLOCKED';
    save();
    console.log(j.shutdown, j.stage, j.used);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(() => {
  console.error('BLOCKED. Inspect the private checkpoint only.');
  process.exitCode = 1;
});
