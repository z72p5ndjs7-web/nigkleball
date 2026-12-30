#!/usr/bin/env python3
"""Builds the map on a real server and packs it. usage: build.py <server folder> <out.mcworld> [seconds]
       build.py <server folder> <out.mcworld> pack     (the world is built already: only put the current add-on in and zip it)
Run "design.py builder/scripts" first (it writes data.js there). The world carries the fishing add-on inside; the builder pack is taken out again."""
import json, os, re, shutil, struct, subprocess, sys, threading, time, zipfile
srv, out_file, limit = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), float(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] != 'pack' else 1800; here = os.path.dirname(os.path.abspath(__file__)); addon = os.path.dirname(here); W = f'{srv}/worlds/lake'
def finish():
    """Today's add-on in, builder out, a proper name, and into the zip."""
    stacks = {'behavior_packs': [], 'resource_packs': []}
    for kind, name, src in (('behavior_packs', 'BassFishing_BP', f'{addon}/behavior_pack'), ('resource_packs', 'BassFishing_RP', f'{addon}/resource_pack')):
        shutil.rmtree(f'{W}/{kind}', ignore_errors=True); shutil.copytree(src, f'{W}/{kind}/{name}'); h = json.load(open(f'{src}/manifest.json'))['header']; stacks[kind].append({'pack_id': h['uuid'], 'version': h['version']})
    for k, v in stacks.items(): json.dump(v, open(f'{W}/world_{k}.json', 'w'))
    title = 'ทะเลสาบแบส'; open(f'{W}/levelname.txt', 'w').write(title); d = open(f'{W}/level.dat', 'rb').read(); body = d[8:]; tag = b'\x08\x09\x00LevelName'; i = body.index(tag) + len(tag); n = struct.unpack('<H', body[i:i+2])[0]; t = title.encode()
    body = body[:i] + struct.pack('<H', len(t)) + t + body[i+2+n:]; j = body.index(b'\x03\x08\x00GameType') + 11; print('game type', struct.unpack('<i', body[j:j+4])[0], '(1 is creative)', 'experiments on:', b'\x01\x08\x00gametest\x01' in body)
    open(f'{W}/level.dat', 'wb').write(struct.pack('<II', struct.unpack('<I', d[:4])[0], len(body)) + body)
    with zipfile.ZipFile(out_file, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in sorted(os.path.join(a, c) for a, _, fs in os.walk(W) for c in fs):
            if os.path.basename(f) not in ('LOCK', 'level.dat_old'): z.write(f, os.path.relpath(f, W))
    print(out_file, round(os.path.getsize(out_file)/1e6, 1), 'MB')
if sys.argv[3:] == ['pack']: finish(); sys.exit()
shutil.rmtree(W, ignore_errors=True); os.makedirs(W); stacks = {'behavior_packs': [], 'resource_packs': []}
for kind, name, src in (('behavior_packs', 'BassFishing_BP', f'{addon}/behavior_pack'), ('resource_packs', 'BassFishing_RP', f'{addon}/resource_pack'), ('behavior_packs', 'builder', f'{here}/builder')):
    shutil.copytree(src, f'{W}/{kind}/{name}'); h = json.load(open(f'{src}/manifest.json'))['header']; stacks[kind].append({'pack_id': h['uuid'], 'version': h['version']})
def stack(s): [json.dump(v, open(f'{W}/world_{k}.json', 'w')) for k, v in s.items()]
stack(stacks); p = f'{srv}/server.properties'; old = open(p).read(); safe = f'{srv}/worlds/lake_safe'; t0 = time.time()
new = re.sub(r'level-name=.*', 'level-name=lake', re.sub(r'level-seed=.*', 'level-seed=8', re.sub(r'(?m)^gamemode=survival', 'gamemode=creative', old)))
busy = lambda pid: sum(map(int, open(f'/proc/{pid}/stat').read().rsplit(')', 1)[1].split()[11:13]))
full = open(f'{srv}/build.log', 'w')
def stage(name):
    """One stage in a server run of its own. The server now and then stops dead (no CPU used at all): then False."""
    open(f'{W}/behavior_packs/builder/scripts/stage.js', 'w').write(f"export const STAGE = '{name}';\n"); log = []; open(p, 'w').write(new)
    q = subprocess.Popen(['./bedrock_server'], cwd=srv, env={**os.environ, 'LD_LIBRARY_PATH': '.'}, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    def read():
        for l in q.stdout:
            log.append(l.rstrip()); full.write(l); full.flush()
            if '[B]' in l and ' load ' not in l or 'ERROR' in l: print(re.sub(r'^\[.*?\] *(\[Scripting\])?', '', l.rstrip())[:300], flush=True)
    threading.Thread(target=read, daemon=True).start(); was, idle = -1, 0
    while q.poll() is None and not any('[B] BUILT' in l or '[B] CRASH' in l for l in log):
        time.sleep(2); cpu = busy(q.pid) if q.poll() is None else 0; idle = idle + 1 if cpu - was < 3 else 0; was = cpu
        if idle > 4 or time.time() - t0 > limit: break
    open(p, 'w').write(old); ok = any('[B] BUILT' in l for l in log)
    if not ok: q.kill(); q.wait(); print(name, 'stopped dead', flush=True); return False
    time.sleep(2); q.stdin.write('stop\n'); q.stdin.flush()
    try: q.wait(60)
    except subprocess.TimeoutExpired: q.kill(); q.wait(); print(name, 'would not close', flush=True); return False
    return True
def keep(a, b): shutil.rmtree(b, ignore_errors=True); shutil.copytree(a, b)
keep(W, safe)
for name in ('ground', 'works', 'water', 'green', 'things', 'sweep'):
    for _ in range(5):
        if stage(name): keep(W, safe); print(name, 'done', round(time.time() - t0), 's', flush=True); break
        keep(safe, W)
    else: sys.exit('NOT BUILT')
shutil.rmtree(safe)
finish()
