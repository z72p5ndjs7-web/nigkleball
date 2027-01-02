#!/usr/bin/env python3
"""Runs the add-on on a real Bedrock Dedicated Server with a simulated player.
usage: run.py <unpacked server folder> school|food|light|fry|shy|bag|ponds|net [seconds] [port] [other add-on]     (get the server from minecraft.net; it must match the game version)
The net suite needs the folder of the Bass Fishing add-on as the last argument.
Suites can run at the same time, each in its own copy of the folder with its own port."""
import json, os, re, shutil, struct, subprocess, sys, threading, time
srv, suite = sys.argv[1], sys.argv[2]; limit = float(sys.argv[3]) if len(sys.argv) > 3 else 150; port = int(sys.argv[4]) if len(sys.argv) > 4 else 19132
here = os.path.dirname(os.path.abspath(__file__)); addon = os.path.join(here, '..', '..'); world = os.path.join(srv, 'worlds', 'koi'); props = os.path.join(srv, 'server.properties'); out = []
s = open(props).read()
for k, v in {'level-name': 'koi', 'server-port': port, 'server-portv6': port + 1000, 'level-type': 'FLAT', 'online-mode': 'false', 'allow-list': 'false', 'allow-cheats': 'true', 'enable-lan-visibility': 'false', 'content-log-console-output-enabled': 'true'}.items(): s = re.sub(rf'(?m)^{k}=.*$', f'{k}={v}', s) if re.search(rf'(?m)^{k}=', s) else s + f'\n{k}={v}\n'
open(props, 'w').write(s)
def start():
    q = subprocess.Popen(['./bedrock_server'], cwd=srv, env={**os.environ, 'LD_LIBRARY_PATH': '.'}, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    def read():
        for line in q.stdout: out.append(line.rstrip())
    threading.Thread(target=read, daemon=True).start(); return q
def stop(q):
    try: q.stdin.write('stop\n'); q.stdin.flush(); q.wait(15)
    except Exception: q.kill()
if not os.path.exists(os.path.join(world, 'level.dat')):                      # a first start, only to make the world
    q = start(); t = time.time()
    while time.time() - t < 40 and q.poll() is None and not any('Server started' in l for l in out): time.sleep(.2)
    stop(q); out.clear()
stacks = {'behavior_packs': [], 'resource_packs': []}; other = sys.argv[5:6]
for i, (kind, src) in enumerate([('behavior_packs', os.path.join(addon, 'behavior_pack')), ('resource_packs', os.path.join(addon, 'resource_pack')), ('behavior_packs', os.path.join(here, 'pack'))] + [(f'{k}_packs', os.path.join(o, f'{k}_pack')) for o in other for k in ('behavior', 'resource')]):
    dst = os.path.join(world, kind, f'koi_{i}'); shutil.rmtree(dst, ignore_errors=True); shutil.copytree(src, dst); h = json.load(open(os.path.join(src, 'manifest.json')))['header']; stacks[kind].append({'pack_id': h['uuid'], 'version': h['version']})
open(os.path.join(world, 'behavior_packs/koi_2/scripts/suite.js'), 'w').write(f"export const SUITE = '{suite}';\n")
for kind, v in stacks.items(): json.dump(v, open(os.path.join(world, f'world_{kind}.json'), 'w'))
p = os.path.join(world, 'level.dat'); d = open(p, 'rb').read(); body = d[8:]                 # switch on the beta script API, for the simulated player
if b'\x01\x08\x00gametest' not in body:
    k = body.index(b'\n\x0b\x00experiments') + 14; body = body[:k] + b'\x01\x08\x00gametest\x01' + body[k:].replace(b'experiments_ever_used\x00', b'experiments_ever_used\x01', 1).replace(b'toggled_experiments\x00', b'toggled_experiments\x01', 1)
    open(p, 'wb').write(struct.pack('<II', struct.unpack('<I', d[:4])[0], len(body)) + body)
q = start(); t = time.time()
while time.time() - t < limit and q.poll() is None and not any('[T] DONE' in l or '[T] CRASH' in l or 'SyntaxError' in l for l in out): time.sleep(.3)
stop(q); keep = [re.sub(r'^\[[^\]]*?(\d\d:\d\d:\d\d):\d+ (\w+)\]', r'\1 \2', l) for l in out if '[T]' in l or re.search(r'\b(ERROR|WARN)\b', l) or 'koi' in l.lower()]
print('\n'.join(dict.fromkeys(keep))); print(f'-- {suite}: {time.time() - t:.0f} s'); sys.exit(0 if any('[T] DONE' in l for l in out) and not any('[T] FAIL' in l for l in out) else 1)
