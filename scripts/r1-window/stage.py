"""Offline staging only. No Forge CLI, credentials, network or deployment."""
from pathlib import Path
import json, hashlib, re, subprocess, sys, tempfile, time, uuid

root = Path(__file__).resolve().parents[2]
base = '659e3ad61105807db98a3b98cfad536e5232f04f'
def git(*args):
    return subprocess.check_output(['git', *args], cwd=root)

def ensure(value):
    if not value:
        raise ValueError('Staging invariant failed')

def validate(w):
    ensure(set(w) == {'start', 'end', 'P', 'Q'})
    now = int(time.time()*1000)
    ensure(type(w['start']) is type(w['end']) is int and
           w['start'] <= now < w['end'] <= w['start'] + 2700000)
    for pin in [w['P'], w['Q']]:
        ensure(set(pin) == {'id', 'marker', 'dispatch'})
        ensure(re.fullmatch('[1-9][0-9]{4,19}', pin['id']) and int(pin['id']) > 66416)
        ensure(pin['marker'].startswith('ap-r1-'))
        for value in (pin['dispatch'], pin['marker'][6:]):
            u = uuid.UUID(value)
            ensure(str(u) == value and u.version == 4)
    ensure(w['P']['id'] != w['Q']['id'])
    ensure(len({v for k in ('P','Q') for v in (w[k]['dispatch'], w[k]['marker'][6:])}) == 4)
    return w

def edit(path, old, new):
    s = path.read_text()
    ensure(s.count(old) == 1)
    path.write_text(s.replace(old, new))

def instrument(d, pins):
    svc = d/'src/services'
    (svc/'r1Window.ts').write_bytes(Path(__file__).with_name('control.ts').read_bytes())
    (svc/'r1Pins.ts').write_text("import type { WindowPins } from './r1Window'\n" +
        "export const windowPins: WindowPins | null = " + json.dumps(pins, sort_keys=True) + "\n")
    f = svc/'dispatcher.ts'
    edit(f, 'import api,', "import { reservation, collision, stopComment } from './r1Window'\nimport api,")
    edit(f, 'import type { Repository }', 'import type { Repository, Commit }')
    edit(f, 'const persist = async (next: State)', "const persist = async (next: State, cache?: Commit['cache'])")
    edit(f, 'before: current,', 'before: current, cache,')
    edit(f, '      const sent = {', '      const fault = await reservation(current, x)\n      const sent = {')
    edit(f, 'dispatchId: randomUUID(),', 'dispatchId: fault?.dispatch ?? randomUUID(),')
    edit(f, '        const response = await effects.create', """        if (fault) throw Error('R1_NO_SEND')
        const response = await effects.create""")
    edit(f, '      await replace(index, result)', """      if (fault?.q && result.status === 'UNKNOWN') {
        await persist({ ...current, outbox: [result] }, collision(current, x, fault.w))
      } else await replace(index, result)""")
    edit(f, '    await persist({ ...current, sideEffectOutbox: reserved })', """    const interrupted = await stopComment(current, x)
    await persist({ ...current, sideEffectOutbox: reserved })
    if (interrupted) {
      console.info('R1_RESERVED', JSON.stringify({
        version: current.version, actorMatches: reserved[index].actorAccountId === accountId,
        reservedAt: reserved[index].reservedAt,
      }))
      return current
    }""")
    f = d/'src/mcpActions.ts'
    edit(f, 'import { randomUUID }', "import { preflight, audit } from './services/r1Window'\nimport { randomUUID }")
    edit(f, '  try {\n    await db.commit({\n      before: s,', """  if (written) await preflight(next, x, panel)
  try {
    await db.commit({
      before: s,""")
    edit(f, '  } catch (e) {\n    if (\n      e instanceof ProtocolError &&\n      e.status === 409 &&\n      (await db.cache(plan.key))', """  } catch (e) {
    if (op === LOCK && s) await audit(db, s, next, x, false, plan.key).catch(() => undefined)
    if (
      e instanceof ProtocolError &&
      e.status === 409 &&
      (await db.cache(plan.key))""")
    edit(f, '  if (x.actor.permissions.EDIT_ISSUES)\n    await projectStatus', """  if (op === LOCK && s) await audit(db, s, next, x, true, plan.key).catch(() => undefined)
  if (x.actor.permissions.EDIT_ISSUES)
    await projectStatus""")

def inventory(d):
    return {str(p.relative_to(d)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(d.rglob('*')) if p.is_file() and 'node_modules' not in p.parts}

def stage(pins=None):
    if pins is not None: validate(pins)
    files = git('ls-tree','-r','--name-only',base,'--','src','static','manifest.yml',
                'package.json','package-lock.json','tsconfig.json').decode().splitlines()
    out = root/'dist'
    out.mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(dir=out, prefix='r1-'))
    for mode in ('clean','instrumented'):
        d = folder/mode
        for name in files:
            dest = d/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(git('show',base+':'+name))
        if mode == 'instrumented':
            instrument(d, pins)
        (d/'node_modules').symlink_to(root/'node_modules', target_is_directory=True)
        subprocess.run(['npm','run','build'], cwd=d, check=True)
        if mode == 'clean':
            for name in files:
                ensure((d/name).read_bytes()==git('show',base+':'+name))
            for p in d.rglob('*'):
                if p.is_file():
                    ensure(not re.search(rb'r1Window|r1Pins|R1_NO_SEND|R1_WINDOW_CLOSED|fixtureCollision|R1_ARCHIVE', p.read_bytes()))
        data=inventory(d)
        (folder/(mode+'.json')).write_text(json.dumps(data,indent=2)+'\n')
    a,b=[json.loads((folder/(m+'.json')).read_text()) for m in ('clean','instrumented')]
    delta={k for k in a.keys()|b.keys() if a.get(k)!=b.get(k)}
    ensure(delta=={prefix+name+ext for prefix,ext in [('src/','.ts'),('dist/','.js')]
                   for name in ('mcpActions','services/dispatcher','services/r1Window','services/r1Pins')})
    if pins is not None:
        validate(pins)
        for mode, data in [('clean', a), ('instrumented', b)]:
            approved = json.loads((root/'evidence/r1-candidate'/(mode+'.json')).read_text())
            difference = {k for k in data.keys() | approved.keys() if data.get(k)!=approved.get(k)}
            ensure(difference == (set() if mode=='clean' else {'src/services/r1Pins.ts','dist/services/r1Pins.js'}))
    print('Bound:', bool(pins), 'checked delta:', sorted(delta))
    print(folder)
    return folder

if __name__=='__main__':
    if len(sys.argv)==1:
        stage()
    elif len(sys.argv)==3 and sys.argv[1]=='--receipts':
        stage(validate(json.loads(Path(sys.argv[2]).read_text())))
    else:
        raise SystemExit('Expected no arguments or --receipts <private window file>')
