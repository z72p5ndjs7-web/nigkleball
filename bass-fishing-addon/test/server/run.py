#!/usr/bin/env python3
"""Runs the add-on on a real Bedrock Dedicated Server with simulated players.
usage: run.py <unpacked server folder> fishing|kinds|rigs|newcomers|tackle|keeping|land|habits|natural|warm|boat|boat/fish|schools|wood [seconds]
       run.py <server> lake|lake/river|lake/east [seconds] --map <file.mcworld>     (server must match the game version; get it from minecraft.net)"""
import json, os, re, shutil, struct, subprocess, sys, threading, time, zipfile
MAP = os.path.abspath(sys.argv.pop(sys.argv.index('--map') + 1)) if '--map' in sys.argv else None
if MAP: sys.argv.remove('--map')
srv, suite, limit = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 75
here = os.path.dirname(os.path.abspath(__file__)); addon = os.path.join(here, '..', '..'); world = os.path.join(srv, 'worlds', 'bass')
if MAP: world = os.path.join(srv, 'worlds', 'lake_test'); shutil.rmtree(world, ignore_errors=True); zipfile.ZipFile(MAP).extractall(world); [shutil.rmtree(os.path.join(world, k), ignore_errors=True) for k in ('behavior_packs', 'resource_packs')]
packs = [('behavior_packs', os.path.join(addon, 'behavior_pack')), ('resource_packs', os.path.join(addon, 'resource_pack')), ('behavior_packs', os.path.join(here, 'pack'))]
stacks = {'behavior_packs': [], 'resource_packs': []}
for i, (kind, src) in enumerate(packs):
    dst = os.path.join(world, kind, f'bass_{i}'); shutil.rmtree(dst, ignore_errors=True); shutil.copytree(src, dst)
    h = json.load(open(os.path.join(src, 'manifest.json')))['header']; stacks[kind].append({'pack_id': h['uuid'], 'version': h['version']})
open(os.path.join(world, 'behavior_packs/bass_2/scripts/suite.js'), 'w').write(f"export const SUITE = '{suite}';\n")
for kind, s in stacks.items(): json.dump(s, open(os.path.join(world, f'world_{kind}.json'), 'w'))
p = os.path.join(world, 'level.dat'); d = open(p, 'rb').read(); body = d[8:]                 # switch on the beta script API for the simulated players
if b'\x01\x08\x00gametest' not in body:
    k = body.index(b'\n\x0b\x00experiments') + 14; body = body[:k] + b'\x01\x08\x00gametest\x01' + body[k:].replace(b'experiments_ever_used\x00', b'experiments_ever_used\x01', 1).replace(b'toggled_experiments\x00', b'toggled_experiments\x01', 1)
    open(p, 'wb').write(struct.pack('<II', struct.unpack('<I', d[:4])[0], len(body)) + body)
props = os.path.join(srv, 'server.properties'); old = open(props).read(); open(props, 'w').write(re.sub(r'level-name=.*', 'level-name=' + os.path.basename(world), old))
out = []; q = subprocess.Popen(['./bedrock_server'], cwd=srv, env={**os.environ, 'LD_LIBRARY_PATH': '.'}, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
def read():
    for line in q.stdout: out.append(line.rstrip())
threading.Thread(target=read, daemon=True).start(); t = time.time()
def send(line): q.stdin.write(line + '\n'); q.stdin.flush()
if suite in ('natural', 'warm'):
    while time.time() - t < 30 and not any('[T] READY' in l for l in out): time.sleep(.2)
    for b in ('river', 'swampland', 'plains', 'frozen_river', 'taiga', 'extreme_hills') if suite == 'natural' else ('jungle', 'mangrove_swamp', 'savanna', 'extreme_hills'):
        b = 'minecraft:' + b
        n = len(out); send(f'locate biome {b}'); time.sleep(1.5)
        m = next((m for l in out[n:] if (m := re.search(r'block (-?\d+), \S+ (-?\d+)', l))), None); print(b, m and m[0])
        if m: send(f'scriptevent bass:goto {b} {m[1]} {m[2]}')
    send('scriptevent bass:goto end')
while time.time() - t < limit and q.poll() is None and not any('[T] DONE' in l or '[T] CRASH' in l or 'SyntaxError' in l for l in out): time.sleep(.3)
try: q.stdin.write('stop\n'); q.stdin.flush(); q.wait(12)
except Exception: q.kill()
open(props, 'w').write(old)
keep = [re.sub(r'^\[[^\]]*?(\d\d:\d\d:\d\d):\d+ (\w+)\]', r'\1 \2', l) for l in out if '[T]' in l or re.search(r'\b(ERROR|WARN)\b', l) or 'bass' in l.lower() and 'server.properties' not in l]
print('\n'.join(dict.fromkeys(keep))); print(f'-- {time.time() - t:.0f} s')
sys.exit(0 if any('[T] DONE' in l for l in out) and not any('[T] FAIL' in l for l in out) else 1)
