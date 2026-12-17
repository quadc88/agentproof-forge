"""Verify the archived window without Forge, Git, credentials or a running app."""
import datetime as dt
import hashlib
import json
from pathlib import Path

if not __debug__:
    raise SystemExit('Run with Python assertions enabled')
here = Path(__file__).resolve().parent
root = here.parents[1]

def read(name):
    return json.loads((here / (name + '.json')).read_text())

def rows(name):
    return [json.loads(line) for line in (here / (name + '.jsonl')).read_text().splitlines()]

def timestamp(row):
    return dt.datetime.fromisoformat(row['at'].replace('Z', '+00:00')).timestamp()

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()

ledger = rows('ledger')
results = rows('results')
r = {row['n']: row for row in results}
calls = {row['n']: row for row in ledger}
assert list(calls) == list(range(1, 56)) and len(ledger) == 55
assert len(results) == len(r) and set(r) == set(calls) - {5,6,8,9,14,15,16,23,24,25,26,27,*range(50,56)}
assert all(timestamp(calls[n]) <= timestamp(row) for n,row in r.items())
assert list(map(timestamp,ledger)) == sorted(map(timestamp,ledger))
intent,close,verified = map(read,['intent','closeout','verification'])
start = intent['start']/1000
assert intent['costApproved'] and timestamp({'at':intent['deadline']}) == start + 2700
assert start <= timestamp(calls[1]) < timestamp(verified) <= timestamp(close) < start + 2700
assert close['state']=='RESTORED_VERIFIED' and close['calls']==len(ledger)
assert read('shutdown')['reason']=='idle'
assert 239 <= timestamp(read('shutdown'))-timestamp(calls[49]) < 242
assert start + 2700 - timestamp(read('shutdown')) >= 480 and len(ledger[:49]) <= 78
assert [row['op'] for row in ledger[49:]] == [
    'restore forge '+op for op in ['install','eligibility','deploy','install','eligibility','version']]
assert [c['n'] for c in ledger if c['op'].endswith(' deploy')] == [24,52]
assert [c['n'] for c in ledger if c['op']=='POST issue']==[17,19]
assert not any('move' in c['op'] or c['op']=='reconcile-remediations' for c in ledger)
assert all(r[n]['actorMatches'] for n in [7,10,21,22,31,35,40,47,49])
assert [calls[n]['who'] for n in (7,10,34,38,39,40,41)]==[0,1,0,1,1,0,1]
for n in (17,19):
    parent=read('parent-'+str((n-15)//2))
    assert r[n]['code']==201 and r[n]['id']==parent['id'] and r[n]['key']==parent['issue']
    assert parent['before']['children']==[] and parent['before']['project']=='10202'

# Reconstruct both inventories without exposing the private pin values.
for mode in ('clean','instrumented'):
    inv=read('../r1-candidate/'+mode)
    if mode=='instrumented':
        delta=read('bound-delta')
        assert set(delta)=={'src/services/r1Pins.ts','dist/services/r1Pins.js'}
        inv.update(delta)
    else:
        assert not any('r1Window' in k or 'r1Pins' in k for k in inv)
    for name,sha in inv.items():
        if name.startswith('dist/') or name=='static/copy/bundle.js':
            continue
        if mode=='instrumented' and name in {'src/mcpActions.ts','src/services/dispatcher.ts','src/services/r1Pins.ts'}:
            continue
        path=root/('scripts/r1-window/control.ts' if name=='src/services/r1Window.ts' else name)
        assert hashlib.sha256(path.read_bytes()).hexdigest()==sha, name
    assert digest(inv)==read(mode+'-intent')['digest']==read(mode+'-lint')['inventory']
    assert read(mode+'-lint')['exit']==0
    if mode=='clean':
        assert digest(inv)==verified['cleanInventory']==read('armed')['cleanDigest']==read('clean-deploy')['digest']
    else:
        assert digest(inv)==read('instrumented-deploy')['inventory']==read('instrumented-eligibility')['inventory']
assert timestamp(read('armed')) < timestamp(calls[24]) < timestamp(read('instrumented-deploy'))
assert '[3.4.0]' in read('instrumented-eligibility')['output']
assert verified['activeVersion']==read('clean-deploy')['version']==[3,5,0]
assert verified['environment']=='development' and verified['eligible'] and verified['scopesModulesAndFunctionsMatch']
assert verified['installation']==read('instrumented-install')==read('before-install')==read('../development-validation/upgrade/installed')
assert verified['installation'][0]['status']=='Up-to-date'

# R01 requires the combined observations, not just a generic validator message.
assert r[30]['runNumber']==1 and r[34]['runNumber']==r[38]['runNumber']==2
assert r[30]['contractHash']==r[34]['contractHash']==r[38]['contractHash']
assert r[34]['runId']==r[38]['runId'] and r[30]['runId']!=r[34]['runId']
assert calls[38]['digest']==calls[39]['digest'] and r[38]['receiptDigest']==r[39]['receiptDigest']
assert read('corrected')['gitCommitSha']==read('reproduction')['gitCommitSha']
assert all(read(f)['report']['exitCode']==0 for f in ['corrected','reproduction'])
assert read('failed-66417')['report']['exitCode']==1
assert r[31]['outbox']==r[35]['outbox']==r[40]['outbox']
assert len(r[40]['outbox'])==1 and r[40]['outbox'][0][0]==1 and r[40]['outbox'][0][2:]==['UNKNOWN',None,None]
assert r[40]['latest']==2 and r[40]['trustLevel']=='E2' and r[40]['gateStatus']=='BLOCKED'
assert r[40]['blockingReasons']==['Remediation creation is unresolved in this cycle.']
assert r[41]['statusCode']==409 and r[41]['error']=='RECORD_UNAVAILABLE'
assert calls[42]['op']=='POST issue/66417/transitions'
assert calls[42]['digest']==hashlib.sha256(b'{"transition":{"id":"41"}}').hexdigest()
assert r[42]['code']==400 and r[42]['denial'].startswith('AgentProof')
assert r[43]['code']==200 and read('blocked-jira')==read('no-send')
assert read('blocked-jira')==dict(key='APTEST-17',project='10202',state='Backlog',children=[])
assert r[40]['jobs']==[['AUDIT_COMMENT','DISPATCHING',None,None]]
assert r[48]['statusCode']==409 and r[48]['error']=='CONCURRENT_STATE_CONFLICT'
for key in ['version','contract','latest','remediationAttempts','gateStatus','outbox','jobs']:
    assert r[47][key]==r[49][key]
assert r[49]['issueId']=='66418' and r[49]['version']==5 and r[49]['outbox'][0][2]=='UNKNOWN'
print('55 operations, two parents, two deployments. Idle restoration verified on 3.5.0.')
print('R01 observed gate behavior supported. R02, R03, R04 and R05 remain blocked.')
