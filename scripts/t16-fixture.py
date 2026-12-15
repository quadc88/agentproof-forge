"""Idempotent APISO-only setup. The admin credential never participates in MCP calls."""
import datetime
import hashlib
import json
from pathlib import Path
import subprocess

if not __debug__:
    raise RuntimeError('Assertions required')
out = Path('evidence/live-tests/t16')
out.mkdir(exist_ok=True)
if (out/'fixture.json').exists():
    raise SystemExit('Fixture already recorded. Use node scripts/check-t16.mjs for offline checks.')
key = 'APISO'
name = 'AgentProof T16 Isolation'
marker = 'AgentProof 1.2.1 isolated T-16 control 61cdba7c'
site = 'one-atlas-vrjv.atlassian.net'
state = json.loads(Path('execution/STATE.json').read_text())
assert state['conditionalProductUpgrade']['site'] == site
assert state['conditionalProductUpgrade']['freeAllowanceTestingAuthorized']
cloud = json.loads(subprocess.check_output(['curl','-qfsS','--max-time','15',
    'https://'+site+'/_edge/tenant_info']))['cloudId']
assert cloud == '97a2e2bd-bab7-41bc-b194-9a856e948667'
base = 'https://api.atlassian.com/ex/jira/'+cloud+'/rest/api/3/'
pins = json.loads(Path('evidence/platform-probe/oauth/permissions-70695987-03a9-42c4-9d79-c29bb1395c86.json').read_text())['profiles']


def log(**data):
    with (out/'jira.jsonl').open('a') as f:
        f.write(json.dumps(dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(), **data))+'\n')


def request(path, body=None, expected=(200,), remove=False):
    args = ['curl','-qsS','--max-time','40','--netrc-file',
            str(Path.home()/'.config/agentproof/jira.netrc'),'-w','\n%{http_code}',base+path]
    if remove:
        assert path.startswith('permissionscheme/10104/permission/') and path.split('/')[-1].isdigit()
        args += ['-X','DELETE']
    if body is not None:
        assert path in ('permissionscheme','project','permissions/check','issue','search/jql')
        args += ['-H','Content-Type: application/json','--data-binary','@-']
    raw, code = subprocess.check_output(args,input=json.dumps(body).encode()).decode().rsplit('\n',1)
    log(method='DELETE' if remove else 'GET' if body is None else 'POST', path=path if not path.startswith('project/') or path.startswith('project/APISO') else 'project/[association check]/permissionscheme', status=int(code))
    if int(code) not in expected:
        errors = json.loads(raw) if raw.startswith('{') else {}
        print(path,code,list(errors.get('errors',{})))
        raise RuntimeError('Unexpected Jira response')
    return None if code in ('404','204') else json.loads(raw)


a = request('myself')['accountId']
assert hashlib.sha256(a.encode()).hexdigest()==pins[0]['accountHash']
assert request('mypermissions?permissions=ADMINISTER')['permissions']['ADMINISTER']['havePermission']
b = request('permissionscheme/10103/permission/14755')['holder']['parameter']
assert hashlib.sha256(b.encode()).hexdigest()==pins[1]['accountHash'] and a!=b
assert request('role/10003')['name']=='atlassian-addons-project-access'
permissions = ['BROWSE_PROJECTS','CREATE_ISSUES','EDIT_ISSUES','ADMINISTER_PROJECTS','TRANSITION_ISSUES']
project = request('project/'+key,expected=(200,404))
existing = [s for s in request('permissionscheme')['permissionSchemes'] if s['name']==name]
assert len(existing)<=1
if not existing:
    assert project is None and not (out/'fixture.json').exists()
    grants = [dict(permission=p, holder=dict(type='projectLead')) for p in permissions]
    scheme = request('permissionscheme',dict(name=name,description=marker,permissions=grants),(200,201))
    log(createdScheme=scheme['id'])
else:
    scheme = existing[0]
sid = int(scheme['id'])
assert sid==10104
scheme = request(f'permissionscheme/{sid}?expand=permissions')
assert scheme['name']==name and scheme['description']==marker
def associations():
    rows=request('project/search?maxResults=100')
    assert rows['isLast'] and len(rows['values'])==rows['total']
    linked=[]
    for item in rows['values']:
        if item.get('style')!='classic':
            assert item.get('simplified') is True
            continue
        assert item['id'].isdigit()
        if int(request('project/'+item['id']+'/permissionscheme')['id'])==sid:
            linked.append(item['id'])
    log(scheme=sid,associations=linked,projectsChecked=rows['total'])
    return linked


# Jira inserts member grants into new schemes. Remove only from our unassigned scheme.
extras=[g for g in scheme['permissions'] if g['holder'].get('type')=='projectRole'
        and g['holder'].get('parameter')=='10186']
if extras:
    assert not project and not associations()
    assert request('role/10186')['name']=='atlassian-member-role'
    for g in extras:
        request(f"permissionscheme/{sid}/permission/{int(g['id'])}",expected=(204,),remove=True)
    scheme=request(f'permissionscheme/{sid}?expand=permissions')
human,system=[],[]
for g in scheme['permissions']:
    h=g['holder']
    if h['type']=='projectRole' and str(h['parameter'])=='10003':
        system.append(g['permission'])
    else:
        assert h['type']=='projectLead', h['type']
        human.append(g['permission'])
assert sorted(human)==sorted(permissions)
log(schemeId=sid,onlyHuman='projectLead',grants=sorted(human),systemGrants=len(system))
print('Verified isolated grants',sid,len(system),flush=True)
assert len(system)==57
if project is None:
    assert not (out/'fixture.json').exists()
    created=request('project',dict(key=key,name=name,description=marker,leadAccountId=a,
        projectTypeKey='software',assigneeType='UNASSIGNED',permissionScheme=sid,
        projectTemplateKey='com.pyxis.greenhopper.jira:gh-simplified-kanban-classic'),(200,201))
    assert created['key']==key
    log(createdProject=created['id'])
    project=request('project/'+key)
assert project['name']==name and project['description']==marker and project['key']==key
assert project['lead']['accountId']==a and project['style']=='classic' and not project['simplified']
pid=int(project['id'])
assert pid!=10202 and int(request('project/APISO/permissionscheme')['id'])==sid
assert associations()==[str(pid)]


def access(issue=None):
    for label,actor in [('A',a),('B',b)]:
        check=dict(permissions=permissions,projects=[pid])
        if issue:
            check['issues']=[int(issue)]
        result=request('permissions/check',dict(accountId=actor,projectPermissions=[check]))
        rows=result['projectPermissions']
        assert {r['permission'] for r in rows}==set(permissions)
        log(profile=label,effective=rows)
        for row in rows:
            assert row['projects']==([pid] if label=='A' else [])
            if issue and row['permission']=='BROWSE_PROJECTS':
                assert row['issues']==([int(issue)] if label=='A' else [])


access()
summary='AgentProof T16 controlled read'
label='agentproof-t16-control'
desc={'type':'doc','version':1,'content':[{'type':'paragraph','content':[
    {'type':'text','text':'REQ-1: Restrict this acceptance contract to authorized project readers.'}]}]}
first=request('issue/APISO-1?fields=project,summary,labels,description',expected=(200,404))
if first is None:
    assert not (out/'fixture.json').exists()
    assert not any('createdIssue' in json.loads(line) for line in (out/'jira.jsonl').read_text().splitlines())
    found=request('search/jql',dict(jql=f'project = {pid}',maxResults=2,fields=['key']))
    assert not found['issues'] and not found.get('nextPageToken')
    task=next(t for t in project['issueTypes'] if t['name']=='Task' and not t['subtask'])
    new=request('issue',dict(fields=dict(project=dict(id=str(pid)),issuetype=dict(id=task['id']),
        summary=summary,labels=[label],description=desc)),(201,))
    log(createdIssue=new['key'])
    assert new['key']=='APISO-1'
    first=request('issue/APISO-1?fields=project,summary,labels,description')
fields=first['fields']
assert first['key']=='APISO-1' and fields['project']['id']==str(pid)
assert fields['summary']==summary and fields['labels']==[label] and fields['description']==desc
access(first['id'])
fixture=dict(site=site,project=key,projectId=str(pid),issue=first['key'],issueId=first['id'],
             schemeId=sid,style=project['style'],lead='A',denied='B',systemGrants=len(system))
dest=out/'fixture.json'
if dest.exists():
    assert json.loads(dest.read_text())==fixture
else:
    dest.write_text(json.dumps(fixture,indent=2)+'\n')
print(fixture)
