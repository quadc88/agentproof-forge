"""APTEST-4 only. Run after live E1 submission and before independent review."""
import datetime, hashlib, json, subprocess, time
from pathlib import Path
if not __debug__:
    raise RuntimeError('Assertions required')
out = Path('evidence/live-tests/development')
assert not list(out.glob('security-workflow-*.jsonl')), 'Already attempted. Inspect archived results.'
row=json.loads((out/'security.jsonl').read_text().splitlines()[-1])
assert row['issueKeyOrId']=='66403' and row['trustLevel']=='E1' and not row['contractDrift']
cloud = json.loads(subprocess.check_output(['curl', '-fsS', '--max-time', '12', 'https://one-atlas-vrjv.atlassian.net/_edge/tenant_info']))['cloudId']
assert cloud == '97a2e2bd-bab7-41bc-b194-9a856e948667'
url = 'https://api.atlassian.com/ex/jira/' + cloud + '/rest/api/3/issue/APTEST-4'
log = out / f'security-workflow-{time.time_ns()}.jsonl'
prop = '/properties/agentproof_projection'
tamper = {'readyForDone': True}

def digest(value):
    return hashlib.sha256(json.dumps(value, separators=(',', ':'), sort_keys=True, ensure_ascii=False).encode()).hexdigest()

def call(step, path='', method='GET', body=None, expected=200):
    cmd = ['curl', '-sS', '--max-time', '45', '--netrc-file', str(Path.home() / '.config/agentproof/jira.netrc'), '-X', method, '-w', '\n%{http_code}', url + path]
    if body is not None:
        cmd += ['-H', 'Content-Type: application/json', '--data-binary', '@-']
    start = time.monotonic()
    raw, status = subprocess.check_output(cmd, input=json.dumps(body).encode()).decode().rsplit('\n', 1)
    result = json.loads(raw) if raw else None
    rec = dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(), step=step, method=method, status=int(status), ms=round((time.monotonic() - start) * 1000))
    if path.startswith('?fields') and status == '200':
        f = result['fields']
        assert result['id'] == '66403' and result['key'] == 'APTEST-4' and (f['project']['id'] == '10202')
        result = f
        rec.update(state=f['status']['name'], descriptionHash=digest(f['description']))
    elif path.startswith('/transitions?') and status == '200':
        rec['transitions'] = [[t['id'], t['to']['name'], list(t['fields'])] for t in result['transitions']]
    elif method == 'POST' or status == '404' or (path == prop and result and (result.get('value') == tamper)):
        rec['response'] = result
    print(rec, flush=True)
    with log.open('a') as file:
        file.write(json.dumps(rec) + '\n')
    if int(status) not in (expected if isinstance(expected, tuple) else [expected]):
        raise RuntimeError(step)
    return result

def issue(label):
    return call(label, '?fields=project,status,description')

def deny(label, text, edit=None):
    body = {'transition': {'id':'41'}}
    if edit:
        body['fields']={'description':edit}
    result=call(label,'/transitions','POST',body,400)
    assert text in json.dumps(result)

initial=issue('before')
assert initial['status']['name']=='Backlog'
original=initial['description']
drift=json.loads(json.dumps(original))
drift['content'].append({'type':'paragraph','content':[{'type':'text','text':'APTEST-4 reversible drift control'}]})
closed='AgentProof could not verify authoritative acceptance state'
before=call('initial projection',prop,expected=(200,404))
prior=before.get('value')
if prior is not None:
    assert prior['readyForDone'] is False and prior['version']==row['version']
try:
    call('forge display',prop,'PUT',tamper,(200,201))
    assert call('confirm forged',prop)['value']==tamper
    deny('tampered',closed)
    call('delete display',prop,'DELETE',expected=204)
    call('absent',prop,expected=404)
    deny('deleted',closed)
finally:
    current=call('check display',prop,expected=(200,404)).get('value')
    assert current in (None,prior,tamper)
    if prior is not None and current!=prior:
        call('restore display',prop,'PUT',prior,(200,201))
        assert call('restored display',prop)['value']==prior
    elif current==tamper:
        call('remove display',prop,'DELETE',expected=204)
assert issue('before drift')['description']==original
deny('transition edit','Contract drift detected',drift)
assert issue('rejected edit')['description']==original
try:
    call('edit','','PUT',{'fields':{'description':drift}},204)
    assert issue('changed')['description']==drift
    subprocess.run(['node','scripts/oauth/security-live.mjs','status'],check=True)
    check=json.loads((out/'security.jsonl').read_text().splitlines()[-1])
    assert check['contractDrift'] and check['version']==row['version']
    deny('persisted drift','Contract drift detected')
finally:
    current=issue('cleanup')['description']
    if current!=original:
        assert current==drift
        call('restore','','PUT',{'fields':{'description':original}},204)
    final=issue('restored')
    assert final['status']['name']=='Backlog' and final['description']==original
