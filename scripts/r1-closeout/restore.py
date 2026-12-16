"""Single-window clean restoration. No instrumented deploy command or caller-selected target."""
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/r1-window'))
from stage import git, inventory

REV = 'c6351095d9a7addd74f3092d5cf0c808c78abfd2'
APP = 'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b'
CLOUD = '97a2e2bd-bab7-41bc-b194-9a856e948667'
SITE = 'one-atlas-vrjv.atlassian.net'
ACTOR = '85c4c5df163e8c8843c98f2f9c25d006a0ab1acd605784a95cc83053e7f87ca1'
OUT = ROOT/'evidence/r1-final'
BASE = 'evidence/development-validation/upgrade/'
COMMANDS = {
    'install': ['install','list','--json'],
    'eligibility': ['eligibility','-v','3'],
    'version': ['version','details','-v','3','--json'],
    'deploy': ['deploy'],
    'lint': ['lint'],
}

def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)

def pinned(path):
    return json.loads(git('show', REV+':'+path))

def read(p):
    return json.loads(p.read_text())

def now():
    return int(time.time()*1000)

def iso():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def once(p, data):
    with p.open('x') as f:
        json.dump(data, f, sort_keys=True)
        f.write('\n')
        f.flush()
        os.fsync(f.fileno())

def clean_digest(folder):
    require(folder.parent.parent == ROOT/'dist' and folder.name=='clean' and
            folder.resolve()==folder, 'unexpected clean path')
    require((folder/'node_modules').resolve()==ROOT/'node_modules' and
            not any(p.is_symlink() and p!=folder/'node_modules' for p in folder.rglob('*')),
            'unexpected build link')
    files=inventory(folder)
    require(files==pinned('evidence/r1-candidate/clean.json'), 'clean inventory mismatch')
    return hashlib.sha256(json.dumps(files,sort_keys=True).encode()).hexdigest()

def check_cost(u,start):
    seen=int(dt.datetime.fromisoformat(u['observedAt']).timestamp()*1000)
    require(0<=start-seen<=3600000 and u['actualExtraUSD']==u['forecastUSD']==0 and
            u['allVisibleChargesUSD']==0 and u['headroomConfirmed'] is True,
            'fresh cost evidence required')
    for name in ['functionsGBSeconds','kvsReadsGB','kvsWritesGB','logsGB']:
        used,limit=u[name]
        require(0<=used<limit,'insufficient allowance')

def version_number(output):
    match=re.search(r'\[(3\.\d+\.\d+)\].*\[development\] is eligible for the Runs on Atlassian',output)
    require(match,'development version or eligibility unverified')
    return tuple(map(int,match[1].split('.')))

def check_version(actual):
    prior=pinned(BASE+'version.json')
    def normalized(data):
        return re.sub(r'/[a-f0-9-]{36}/icons/proof.svg','/DEPLOYMENT/icons/proof.svg',
                      json.dumps(data,sort_keys=True))
    for field in ('scopes','egresses','remotes','services','analytics','environmentType',
                  'environment','requiresLicense','appVersion','functions','modules','policies'):
        require(normalized(actual[field])==normalized(prior[field]),'unexpected '+field)

class Restore:
    def __init__(self, folder, out=OUT):
        self.out=out
        self.folder=folder
        self.ledger=out/'ledger.jsonl'
        intent=read(out/'intent.json')
        require(intent['review']==REV and intent['costApproved'] is True,'authorization missing')
        self.start=intent['start']
        check_cost(read(out/'usage.json'), self.start)
        self.end=self.start+2700000
        self.until=time.monotonic()+(self.end-now())/1000
        self.stop=False

    def left(self):
        require(now()>=self.start,'clock reversed')
        return min((self.end-now())/1000,self.until-time.monotonic())

    def count(self):
        entries=[json.loads(line)['n'] for line in self.ledger.read_text().splitlines()]
        require(entries==list(range(1,len(entries)+1)), 'ledger discontinuity')
        return len(entries)

    def reserve(self, name, limit):
        n=self.count()+1
        require(n<=90 and self.left()>limit+2,'closeout budget exhausted')
        with self.ledger.open('a') as f:
            f.write(json.dumps(dict(n=n,op=name,at=iso()))+'\n')
            f.flush()
            os.fsync(f.fileno())

    def forge(self, op):
        timeout=210 if op=='deploy' else 28
        require(not (self.out/'cost-stop').exists(),'cost stop')
        self.reserve('restore forge '+op,timeout)
        env={**os.environ,'AGENTPROOF_PRODUCT_ID':APP}
        result=subprocess.run([str(Path.home()/'.local/bin/forge'),*COMMANDS[op],
                               '-e','development','--non-interactive'],
                              stdin=subprocess.DEVNULL,capture_output=True,text=True,
                              timeout=timeout,cwd=self.folder,env=env)
        require(result.returncode==0,'forge '+op+' unsuccessful')
        return result.stdout

    def markers(self):
        # Only still-armed APTEST parents. Never follow a move or touch children.
        def jira(path,body=None):
            require(not (self.out/'cost-stop').exists(),'cost stop')
            self.reserve('restore '+('PUT' if body else 'GET')+' '+path.split('?')[0],10)
            cmd=['curl','-qfsS','--max-time','8','--netrc-file',
                 str(Path.home()/'.config/agentproof/jira.netrc')]
            if body:
                cmd+=['-X','PUT','-H','Content-Type: application/json','--data-binary','@-']
            cmd+=['https://api.atlassian.com/ex/jira/'+CLOUD+'/rest/api/3/'+path]
            response=subprocess.run(cmd,input=json.dumps(body) if body else '',text=True,
                                    capture_output=True,timeout=10,check=True)
            return json.loads(response.stdout or '{}')
        results=[json.loads(l) for l in (self.out/'results.jsonl').read_text().splitlines()]
        pending=[]
        for i,final in [(1,11),(2,5)]:
            receipt=read(self.out/f'parent-{i}.json')
            id=receipt['id']
            require(re.fullmatch('[1-9][0-9]{4,19}',id) and int(id)>66416,'invalid fixture')
            if any(row.get('issueId')==id and row.get('version',0)>=final for row in results):
                continue
            pending.append(receipt)
        if not pending:
            return
        require(hashlib.sha256(jira('myself')['accountId'].encode()).hexdigest()==ACTOR,'wrong actor')
        for receipt in pending:
            path='issue/'+receipt['id']
            j=jira(path+'?fields=labels,creator,project,created,issuetype')
            f=j['fields']
            if j['key']!=receipt['issue'] or f['project']['id']!='10202':
                continue
            require(j['id']==receipt['id'] and f['issuetype']['id']=='10002' and
                    hashlib.sha256(f['creator']['accountId'].encode()).hexdigest()==ACTOR and
                    self.start<=dt.datetime.fromisoformat(f['created']).timestamp()*1000<=self.end,
                    'fixture mismatch')
            if len(f['labels'])==1 and hashlib.sha256(f['labels'][0].encode()).hexdigest()==receipt['markerHash']:
                jira(path,{'update':{'labels':[{'remove':f['labels'][0]}]}})

    def trigger(self):
        if self.stop or (self.out/'cost-stop').exists() or (self.out/'stop').exists() or (self.out/'shutdown.json').exists():
            return 'operator or signal'
        if self.left()<=540 or self.count()>=78:
            return 'reserve'
        if now()-int(self.ledger.stat().st_mtime*1000)>=240000:
            return 'idle'
        return None

    def close(self,reason):
        if not (self.out/'shutdown.json').exists():
            once(self.out/'shutdown.json',dict(at=iso(),reason=reason))
        if not (self.out/'instrumented-intent.json').exists():
            return 'NO_DEPLOYMENT_ATTEMPT'
        require(not (self.out/'cost-stop').exists(),'cost stop')
        # Verify immutable local inputs and the actual development installation before writes.
        digest=clean_digest(self.folder)
        lint=read(self.out/'clean-lint.json')
        require(lint['exit']==0 and lint['inventory']==digest,'clean lint mismatch')
        expected=pinned(BASE+'installed.json')
        require(expected[0]['site']==SITE and json.loads(self.forge('install'))==expected,
                'target mismatch')
        live=version_number(self.forge('eligibility'))
        bound=self.out/'instrumented-deploy.json'
        if bound.exists():
            require(live==version_number(read(bound)['output']),'unrecognized deployment')
        else:
            # Lost acknowledgment: do not race a pending or unrelated deployment.
            require(live==(3,4,0) and version_number(read(self.out/'baseline-eligibility.json')['output'])==(3,3,0),
                    'instrumented deployment ambiguous')
        if self.count()<=81 and self.left()>385 and not (self.out/'clean-intent.json').exists():
            try:
                self.markers()
            except Exception as e:
                once(self.out/'marker-warning.json',dict(at=iso(),error=type(e).__name__))
        require(self.count()<=86 and self.left()>310 and not (self.out/'cost-stop').exists(),
                'restoration budget or cost stop')
        require(clean_digest(self.folder)==digest,'build changed')
        once(self.out/'clean-intent.json',dict(at=iso(),digest=digest,environment='development'))
        restored=version_number(self.forge('deploy'))
        require(restored>live,'clean version did not advance')
        once(self.out/'clean-deploy.json',dict(version=restored,at=iso(),digest=digest))
        require(json.loads(self.forge('install'))==expected,'installation mismatch')
        require(version_number(self.forge('eligibility'))==restored,'active version mismatch')
        check_version(json.loads(self.forge('version')))
        require(clean_digest(self.folder)==digest,'inventory changed')
        once(self.out/'verification.json',dict(at=iso(),activeVersion=restored,
            cleanInventory=digest,installation=expected,scopesModulesAndFunctionsMatch=True,
            eligible=True,environment='development'))
        return 'RESTORED_VERIFIED'

    def run(self):
        with (self.out/'restore.lock').open('a') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            if (self.out/'closeout.json').exists():
                return
            if not (self.out/'armed.json').exists():
                require(self.left()>540 and self.count()<78,'reserve reached')
                digest=clean_digest(self.folder)
                lint=read(self.out/'clean-lint.json')
                require(lint['exit']==0 and lint['inventory']==digest,
                        'clean lint missing')
                once(self.out/'armed.json',dict(at=iso(),cleanDigest=digest,pid=os.getpid()))
            while not (reason:=self.trigger()):
                time.sleep(1)
            try:
                state=self.close(reason)
                once(self.out/'closeout.json',dict(at=iso(),state=state,calls=self.count()))
            except Exception as error:
                once(self.out/'closeout.json',dict(at=iso(),state='BLOCKED',error=type(error).__name__,
                     detail=str(error) if isinstance(error,RuntimeError) else 'Inspect local failure'))
                raise

if __name__=='__main__':
    os.umask(0o077)
    controller=Restore(ROOT/'dist/r1-5j0hyu1o/clean')
    def stop(*_):
        controller.stop=True
    for sig in [signal.SIGTERM,signal.SIGINT,signal.SIGHUP]:
        signal.signal(sig,stop)
    controller.run()
