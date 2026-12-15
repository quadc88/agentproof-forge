"""Bounded transition checks for verified APTEST exports only."""
import datetime
import hashlib
import json
from pathlib import Path
import subprocess
import sys

if not __debug__:
    raise RuntimeError('Assertions required')
out = Path('evidence/live-tests/development')
mode = sys.argv[1]
key, issue_id = {'formal': ('APTEST-3','66402'), 'strict': ('APTEST-4','66403'),
                 'demo': ('APTEST-5','66404')}[mode]
record, = list(out.parent.glob('APTEST-3-*.json')) if mode=='formal' else [out/(mode+'-export.json')]
data = json.loads(record.read_text())['json']
assert (data['issueId'],data['issueKey']) == (issue_id,key)
assert data['proof']['projectId']=='10202' if mode!='demo' else 'NON-AUTHORITATIVE' in data['title']
assert data['trust']==('LOGICAL_SEPARATION_ONLY' if mode=='demo' else 'E2: Independently Reproduced')
log = out/(mode+'-gate.jsonl')
assert not log.exists(), 'Inspect existing evidence before any retry'
cloud = json.loads(subprocess.check_output(['curl','-fsS','--max-time','15',
    'https://one-atlas-vrjv.atlassian.net/_edge/tenant_info']))['cloudId']
assert cloud=='97a2e2bd-bab7-41bc-b194-9a856e948667'
url='https://api.atlassian.com/ex/jira/'+cloud+'/rest/api/3/issue/'+issue_id


def request(step,method='GET',body=None,expect=200):
    path={'GET':'?fields=project,status,description,subtasks','PUT':'','POST':'/transitions'}[method]
    cmd=['curl','-sS','--netrc-file',str(Path.home()/'.config/agentproof/jira.netrc'),
         '-X',method,'--max-time','35','-w','\n%{http_code}',url+path]
    if body:
        cmd += ['-H','Content-Type: application/json','--data-binary','@-']
    raw,status=subprocess.check_output(cmd,input=json.dumps(body).encode()).decode().rsplit('\n',1)
    row=dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),step=step,
             key=key,method=method,status=int(status))
    result=json.loads(raw) if raw else {}
    if method=='GET' and status=='200':
        assert (result['id'],result['key'])==(issue_id,key)
        result=result['fields']
        assert result['project']['id']=='10202'
        row.update(state=result['status']['name'],children=[s['key'] for s in result['subtasks']],
                   digest=hashlib.sha256(json.dumps(result['description'],sort_keys=True,separators=(',',':')).encode()).hexdigest())
    if status=='400':
        row['errors']=[m for m in result.get('errorMessages',[]) if m.startswith(('AgentProof','Demo-mode','Contract drift'))]
    with log.open('a') as f:
        f.write(json.dumps(row)+'\n')
    print(step,status,row.get('state',''),flush=True)
    assert int(status)==expect
    return result


def done(step,deny=None,edit=None):
    body={'transition':{'id':'41'}}
    if edit:
        body['fields']={'description':edit}
    result=request(step,'POST',body,400 if deny else 204)
    if deny:
        assert any(m.startswith(deny) for m in result['errorMessages'])


initial=request('baseline')
assert initial['status']['name']=='Backlog'
assert sorted(i['key'] for i in initial['subtasks'])==sorted(t['subTaskKey'] for t in data['trace'])
original=initial['description']
if mode=='demo':
    done('demo denied','Demo-mode issues cannot unlock')
if mode=='strict':
    changed=json.loads(json.dumps(original))
    changed['content'].append({'type':'paragraph','content':[{'type':'text','text':'APTEST-4 post-E2 drift check'}]})
    done('screen drift','Contract drift detected',changed)
    assert request('screen unchanged')['description']==original
    try:
        request('persist drift','PUT',{'fields':{'description':changed}},204)
        assert request('changed')['description']==changed
        done('persisted drift','Contract drift detected')
    finally:
        current=request('before restore')['description']
        if current!=original:
            assert current==changed
            request('restore','PUT',{'fields':{'description':original}},204)
        assert request('restored')['description']==original
if mode!='demo':
    done('verified Done')
last=request('final')
assert last['description']==original
assert last['status']['name']==('Backlog' if mode=='demo' else 'Done')
