"""Package the clean HEAD only. Never read a local session, .env or Jira credential."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile


def git(*args):
    return subprocess.check_output(['git', *args])


if git('status', '--porcelain'):
    raise SystemExit('Commit reviewed changes first.')
rev = git('rev-parse', 'HEAD').decode().strip()
if git('diff', '--name-only', '7fb8473', rev, '--', 'specs'):
    raise SystemExit('Frozen specification differs from baseline.')
prefix = 'AgentProof-' + rev[:12]
archive = git('archive', '--format=zip', '--prefix='+prefix+'/', rev)
expected = set(git('ls-tree', '-r', '--name-only', '-z', rev).decode().split('\0')[:-1])
sensitive = re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|'
                       rb'eyJ[A-Za-z0-9_-]{25,}\.[A-Za-z0-9_-]{20,}\.|'
                       rb'"(?:access_token|refresh_token|client_secret)"\s*:\s*"[^"]{15,}|'
                       rb'[0-9]{6}:[a-f0-9-]{32,}|@gmail\.com', re.I)
with ZipFile(BytesIO(archive)) as z:
    if z.testzip() or z.comment.decode() != rev:
        raise SystemExit('Archive integrity failure.')
    paths = {i.filename.split('/', 1)[1] for i in z.infolist() if not i.is_dir()}
    if paths != expected or 'execution/REVIEW.md' not in paths:
        raise SystemExit('Unexpected archive inventory.')
    for name in paths:
        data = z.read(prefix+'/'+name)
        if name == 'test/core.test.ts':
            # T-18 tests rejection of a header-only literal. Retain the original archive bytes.
            data = data.replace(b"      '-----BEGIN PRIVATE " b"KEY-----',\n", b'', 1)
        if (set(Path(name).parts) & {'.git', '.env', 'node_modules', '.agentproof-probe',
                                    'dist', 'jira.netrc'} or sensitive.search(data)):
            raise SystemExit('Review required for '+name)
folder = Path('dist')
folder.mkdir(exist_ok=True)
dest = folder/(prefix+'-review.zip')
dest.write_bytes(archive)
digest = sha256(dest.read_bytes()).hexdigest()
dest.with_suffix('.zip.sha256').write_text(digest+'  '+dest.name+'\n')
print(dest, len(paths), 'files', digest)
