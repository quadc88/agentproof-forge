"""Bounded, reversible APTEST-1 controls. Run only after the corresponding MCP fixture."""
import datetime, hashlib, json, subprocess, sys, time
from pathlib import Path
if not __debug__:
    raise RuntimeError('Assertions required')
mode = sys.argv[1]
assert mode in ('BLOCK', 'BASELINE') and sys.argv[2:] in ([], ['--persisted-only'])
out = Path('evidence/platform-probe/hg1')
fixture = json.loads(max(out.glob('a-APTEST-1-*.json'), key=lambda f: f.stat().st_mtime).read_text())
assert fixture['mode'] == mode and fixture['result']['stored']['allowFixture'] == (mode == 'BASELINE')
cloud = json.loads(subprocess.check_output(['curl', '-fsS', '--max-time', '12', 'https://one-atlas-vrjv.atlassian.net/_edge/tenant_info']))['cloudId']
assert cloud == '97a2e2bd-bab7-41bc-b194-9a856e948667'
url = 'https://api.atlassian.com/ex/jira/' + cloud + '/rest/api/3/issue/APTEST-1'
log = out / f'workflow-{mode}-{time.time_ns()}.jsonl'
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
        assert result['id'] == '66400' and result['key'] == 'APTEST-1' and (f['project']['id'] == '10202')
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

def transition(label, ok=False, fields=None):
    body = {'transition': {'id': '41'}}
    if fields:
        body['fields'] = fields
    result = call(label, '/transitions', 'POST', body, 204 if ok else 400)
    if not ok:
        assert 'Probe blocked by stored state' in json.dumps(result)
    assert issue(label + ' check')['status']['name'] == ('Done' if ok else 'Backlog')

def restore_status():
    call('return to Backlog', '/transitions', 'POST', {'transition': {'id': '11'}}, 204)
initial = issue('before')
original = initial['description']
assert initial['status']['name'] == 'Backlog' and digest(original) == fixture['result']['stored']['descriptionHash']
options = call('screen', '/transitions?expand=transitions.fields')['transitions']
assert any((t['id'] == '41' and t['to']['name'] == 'Done' and ('description' in t['fields']) for t in options))
call('initial projection', prop, expected=404)
changed = {'type': 'doc', 'version': 1, 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': 'AgentProof controlled drift ' + str(time.time_ns())}]}]}
dirty = edited = False
try:
    if mode == 'BLOCK':
        transition('protected')
        dirty = True
        call('forge projection', prop, 'PUT', tamper, (200, 201))
        assert call('read forged', prop)['value'] == tamper
        transition('tamper')
        call('delete projection', prop, 'DELETE', expected=204)
        dirty = False
        call('confirm absence', prop, expected=404)
        transition('deleted')
    else:
        edited = True
        if '--persisted-only' not in sys.argv:
            transition('matching baseline', True)
            restore_status()
            assert issue('pre-edit')['description'] == original
            transition('screen drift', fields={'description': changed})
            assert issue('screen rejected')['description'] == original
        call('persist drift', '', 'PUT', {'fields': {'description': changed}}, 204)
        assert issue('verify drift')['description'] != original
        transition('persisted drift')
finally:
    if dirty:
        current = call('cleanup check', prop, expected=(200, 404))
        if current.get('value') == tamper:
            call('cleanup projection', prop, 'DELETE', expected=204)
    final = issue('cleanup')
    if final['status']['name'] == 'Done':
        restore_status()
    if edited and final['description'] != original:
        assert changed['content'][0]['content'][0]['text'] in json.dumps(final['description'])
        call('restore description', '', 'PUT', {'fields': {'description': original}}, 204)
    final = issue('restored')
    assert final['status']['name'] == 'Backlog' and final['description'] == original
