"""No Forge or Jira calls. Run as a transient user service to check host independence."""
import json
import os
import signal
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from restore import *

CLEAN=ROOT/'dist/r1-5j0hyu1o/clean'
ELIGIBLE='The version [3.4.0] deployed to [development] is eligible for the Runs on Atlassian program.'
class Tests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.d=Path(temp.name)
        once(self.d/'usage.json',dict(observedAt=iso(),actualExtraUSD=0,forecastUSD=0,
             allVisibleChargesUSD=0,headroomConfirmed=True,functionsGBSeconds=[1,2],
             kvsReadsGB=[0,1],kvsWritesGB=[0,1],logsGB=[0,1]))
        once(self.d/'intent.json',dict(review=REV,costApproved=True,start=now()))
        once(self.d/'clean-lint.json',dict(exit=0,inventory=clean_digest(CLEAN)))
        once(self.d/'instrumented-intent.json',{})
        once(self.d/'instrumented-deploy.json',dict(output=ELIGIBLE))
        self.ctl=Restore(CLEAN,self.d)
        self.ctl.ledger.write_text(''.join(json.dumps({'n':n})+'\n' for n in range(1,78)))
        (self.d/'stop').touch()
        self.ops=[]
        self.wrong=False
        self.attemptFail=False
        self.installed=json.dumps(pinned(BASE+'installed.json'))
        self.version=json.dumps(pinned(BASE+'version.json'))
        self.ctl.markers=lambda:None
        original=subprocess.run
        def fake(cmd,**kw):
            if cmd[0]=='git':
                self.assertEqual(cmd[1],'show')
                return original(cmd,**kw)
            self.assertEqual(Path(cmd[0]).name,'forge')
            self.assertEqual(cmd[-3:],['-e','development','--non-interactive'])
            self.assertEqual(kw['cwd'],CLEAN)
            self.assertEqual(kw['env']['AGENTPROOF_PRODUCT_ID'],APP)
            op=cmd[1]
            self.ops.append(op)
            if op=='deploy' and self.attemptFail:
                raise subprocess.TimeoutExpired('simulation',210)
            output={'install':'[]' if self.wrong else self.installed,'version':self.version,
                    'deploy':ELIGIBLE.replace('3.4','3.5'),'eligibility':
                    ELIGIBLE.replace('3.4','3.5') if 'deploy' in self.ops else ELIGIBLE}[op]
            return subprocess.CompletedProcess(cmd,0,stdout=output)
        mock=patch('subprocess.run',side_effect=fake)
        mock.start()
        self.addCleanup(mock.stop)

    def test_ledger_limit_and_duplicate(self):
        (self.d/'stop').unlink()
        once(self.d/'armed.json',{})
        with self.ctl.ledger.open('a') as f: f.write(json.dumps(dict(n=78))+'\n')
        self.assertEqual(self.ctl.trigger(),'reserve')
        self.ctl.run()
        self.ctl.run()
        self.assertEqual(self.ops.count('deploy'),1)
        self.assertEqual(self.ctl.count(),84)
        self.assertEqual(read(self.d/'closeout.json')['state'],'RESTORED_VERIFIED')

    def test_time_idle_and_stop(self):
        (self.d/'stop').unlink()
        self.ctl.ledger.write_text('')
        self.assertIsNone(self.ctl.trigger())
        os.utime(self.ctl.ledger,(1,1))
        self.assertEqual(self.ctl.trigger(),'idle')
        once(self.d/'armed.json',{})
        self.ctl.until=time.monotonic()+539
        self.assertEqual(self.ctl.trigger(),'reserve')
        self.ctl.stop=True
        self.ctl.run()
        self.assertEqual(self.ops.count('deploy'),1)

    def test_no_activation(self):
        (self.d/'instrumented-intent.json').unlink()
        self.ctl.run()
        self.assertEqual(self.ops,[])

    def test_wrong_installation(self):
        self.wrong=True
        with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertNotIn('deploy',self.ops)

    def test_ambiguous_write_never_replayed(self):
        self.attemptFail=True
        with self.assertRaises(subprocess.TimeoutExpired): self.ctl.run()
        self.ctl.run()
        self.assertEqual(self.ops.count('deploy'),1)
        self.assertEqual(read(self.d/'closeout.json')['state'],'BLOCKED')

    def test_unknown_version(self):
        (self.d/'instrumented-deploy.json').write_text(json.dumps(dict(output=ELIGIBLE.replace('3.4','3.6'))))
        with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertNotIn('deploy',self.ops)

    def test_cost_stop(self):
        (self.d/'cost-stop').touch()
        with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertEqual(self.ops,[])

    def test_unbound_or_tampered(self):
        with self.assertRaises(RuntimeError): clean_digest(CLEAN.parent/'instrumented')
        with patch('restore.inventory',return_value={}):
            with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertEqual(self.ops,[])

    def test_exhaustion(self):
        self.ctl.until=time.monotonic()+1
        with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertEqual(self.ops,[])

    def test_wrong_scopes(self):
        self.version=self.version.replace('storage:app','unexpected')
        with self.assertRaises(RuntimeError): self.ctl.run()
        self.assertEqual(read(self.d/'closeout.json')['state'],'BLOCKED')

    def test_marker_isolation(self):
        (self.d/'results.jsonl').write_text('')
        for i in (1,2):
            once(self.d/f'parent-{i}.json',dict(id=str(70000+i),issue=f'APTEST-{i+20}',
                 markerHash=hashlib.sha256(b'fixture').hexdigest()))
        writes=[]
        def jira(cmd,**kw):
            self.assertIn(CLOUD,cmd[-1])
            if 'PUT' in cmd:
                writes.append((cmd[-1],json.loads(kw['input'])))
                result={}
            elif cmd[-1].endswith('myself'):result={'accountId':'demo'}
            else:
                p='70001?' in cmd[-1]
                result=dict(id='70001' if p else '70002',key='APTEST-21' if p else 'APISO-3',
                    fields=dict(project=dict(id='10202' if p else '10203'),creator=dict(accountId='demo'),
                        created=iso(),labels=['fixture'],issuetype=dict(id='10002')))
            return subprocess.CompletedProcess(cmd,0,stdout=json.dumps(result))
        with patch('restore.ACTOR',hashlib.sha256(b'demo').hexdigest()),patch('subprocess.run',side_effect=jira):
            Restore.markers(self.ctl)
        self.assertEqual(len(writes),1)
        self.assertTrue(writes[0][0].endswith('/issue/70001'))
        self.assertEqual(writes[0][1],dict(update=dict(labels=[dict(remove='fixture')])))

    def test_dead_watchdog_rejected(self):
        from interlock import ready
        (self.d/'stop').unlink()
        (self.d/'instrumented-intent.json').unlink()
        once(self.d/'baseline-eligibility.json',dict(output=ELIGIBLE.replace('3.4','3.3')))
        once(self.d/'armed.json',dict(pid=os.getpid(),cleanDigest=clean_digest(CLEAN)))
        with self.assertRaisesRegex(RuntimeError,'supervisor unavailable'):
            ready(self.ctl)

    def test_lost_ack_requires_exact_baseline(self):
        (self.d/'instrumented-deploy.json').unlink()
        once(self.d/'baseline-eligibility.json',dict(output=ELIGIBLE.replace('3.4','3.3')))
        self.ctl.run()
        self.assertEqual(read(self.d/'closeout.json')['state'],'RESTORED_VERIFIED')

    def test_stale_cost_refused(self):
        data=read(self.d/'usage.json')
        with self.assertRaises(RuntimeError):
            check_cost(data,now()+3601000)

if __name__=='__main__':
    unittest.main(verbosity=2)
