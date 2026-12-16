"""Required before the one bound deployment. No network or deployment commands."""
from restore import OUT, ROOT, Restore, clean_digest, fcntl, os, read, require, version_number
from pathlib import Path

def ready(controller):
    out=controller.out
    for name in ['shutdown.json','stop','closeout.json','cost-stop','clean-intent.json','instrumented-intent.json']:
        require(not (out/name).exists(),'window closed or deployment already attempted')
    require(controller.left()>900 and controller.count()<78 and not controller.trigger(),
            'insufficient execution reserve')
    armed=read(out/'armed.json')
    require(armed['cleanDigest']==clean_digest(controller.folder),'clean inventory changed')
    require(version_number(read(out/'baseline-eligibility.json')['output'])==(3,3,0),
            'baseline version changed')
    pid=armed['pid']
    require(type(pid) is int and pid>1,'invalid supervisor')
    proc=Path('/proc')/str(pid)
    require(proc.stat().st_uid==os.getuid() and
            str(Path(__file__).resolve().with_name('restore.py')).encode() in
            (proc/'cmdline').read_bytes().split(b'\0'),'supervisor unavailable')
    with (out/'restore.lock').open('r') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return
        raise RuntimeError('supervisor lock missing')

if __name__=='__main__':
    ready(Restore(ROOT/'dist/r1-5j0hyu1o/clean'))
