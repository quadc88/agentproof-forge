"""Verify Jira results for the APTEST-4 fail/reconcile control with read-only calls."""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess

if not __debug__:
    raise RuntimeError('Assertions required')

out = Path('evidence/live-tests/development')
state = json.loads((out / 'security.jsonl').read_text().splitlines()[-1])
assert state['issueKeyOrId'] == '66403' and state['version'] == 16
assert len(state['outbox']) == 3
cloud = json.loads(subprocess.check_output([
    'curl', '-fsS', '--max-time', '15',
    'https://one-atlas-vrjv.atlassian.net/_edge/tenant_info'
]))['cloudId']
assert cloud == '97a2e2bd-bab7-41bc-b194-9a856e948667'


def read(key, fields):
    return json.loads(subprocess.check_output([
        'curl', '-fsS', '--max-time', '20', '--netrc-file',
        str(Path.home() / '.config/agentproof/jira.netrc'),
        f'https://api.atlassian.com/ex/jira/{cloud}/rest/api/3/issue/{key}?fields={fields}'
    ]))


parent = read('66403', 'project,subtasks,status')
assert parent['key'] == 'APTEST-4' and parent['fields']['project']['id'] == '10202'
keys = sorted(item['key'] for item in parent['fields']['subtasks'])
assert keys == ['APTEST-6','APTEST-7','APTEST-8']
rows = []
for index, key in enumerate(keys, 1):
    req = 'REQ-' + str(index)
    assert state['outbox'][index-1] == dict(key=key, req=req, status='CREATED')
    issue = read(key, 'project,parent,issuetype,labels,status')
    f = issue['fields']
    assert issue['key'] == key and f['project']['id'] == '10202'
    assert f['parent']['id'] == '66403' and f['issuetype']['subtask'] is True
    label = 'ap-rem-' + hashlib.sha256(f'66403|v2|run2|{req}'.encode()).hexdigest()[:16]
    assert f['labels'] == [label]
    rows.append(dict(key=key, parent=f['parent']['id'], label=label, req=req,
                     subtask=f['issuetype']['subtask'], status=f['status']['name']))
with (out / 'remediation.json').open('x') as file:
    json.dump(dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                   keys=keys, verified=rows), file, indent=2)
    file.write('\n')
print('Confirmed three distinct Jira sub-tasks and remediation labels on APTEST-4.')
