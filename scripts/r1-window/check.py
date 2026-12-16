"""Offline integration of the staged source. No live config, users or requests."""
from pathlib import Path
from stage import root, validate, ensure, git, base
import hashlib, shutil, subprocess, sys, tempfile, time, uuid
now=int(time.time()*1000)
def parent(n):
    return dict(id=str(n),marker='ap-r1-'+str(uuid.uuid4()),dispatch=str(uuid.uuid4()))
w=dict(P=parent(99001),Q=parent(99002),start=now-5000,end=now+2000000)
validate(w)
for bad in [dict(end=now-1),dict(start=now+100),dict(end=now+2700000),
            dict(Q=w['P']),dict(flag=True),dict(P=parent(66416)),
            dict(Q={**w['Q'],'dispatch':w['P']['dispatch']})]:
    try: validate({**w,**bad})
    except ValueError: continue
    raise AssertionError('Accepted invalid binding')
candidate=Path(sys.argv[1]).resolve()/'instrumented'
with tempfile.TemporaryDirectory(dir=root/'dist') as path:
    d=Path(path)
    shutil.copytree(candidate/'src', d/'src')
    for name in ['package.json','tsconfig.json','manifest.yml']:
        shutil.copyfile(candidate/name,d/name)
    (d/'node_modules').symlink_to(root/'node_modules', target_is_directory=True)
    (d/'test').mkdir()
    template=git('show',base+':test/product.test.ts').decode()
    (d/'test/product.test.ts').write_text(template)
    (d/'test/r1-controls.ts').write_bytes(git('show',base+':test/r1-controls.ts'))
    (d/'reference-runner').symlink_to(root/'reference-runner',target_is_directory=True)
    # Reuse the exact reviewed local KVS predicate model and request stubs.
    h=template[:template.index("test('T-01")].replace("import { fixtureControls } from './r1-controls'",'')
    h=h.replace("default: {","getAppContext: () => runtime, default: {",1)
    h=h.replace("'10'",'issue').replace("'20'","'10202'").replace("'AP'","'APTEST'").replace("'AP-1'","'APTEST-999'")
    h=h.replace("const lock = () => call(0, {","const lock = () => call(0, { requirementsJson: JSON.stringify([{reqId:'REQ-1',description:'Free shipping from 5000 cents inclusive.'}]),")
    h=h.replace('verifierAccountIds: [\'a\', \'b\']',"verifierAccountIds: ['b']")
    # Only synthetic principals are used. Substitute the two digest constants in this disposable copy.
    pins=d/'src/services/r1Window.ts'
    text=pins.read_text()
    for profile,actor in zip(('A','B'),('a','b')):
        import re
        text,n=re.subn("const "+profile+" = '[a-f0-9]{64}'","const "+profile+" = '"+hashlib.sha256(actor.encode()).hexdigest()+"'",text)
        ensure(n==1)
    pins.write_text(text)
    (d/'test/window.test.ts').write_text(h+Path(__file__).with_name('integration.ts').read_text())
    subprocess.run(['npm','run','typecheck'],cwd=d,check=True)
    subprocess.run(['npm','test','--','-t','AP-R0[1-5]|R1 consolidation|R1 local rehearsal|fails closed before commit|unbound issue|P one durable|Q exact collision|Q occupied marker'],cwd=d,check=True)
