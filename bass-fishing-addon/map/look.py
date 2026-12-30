#!/usr/bin/env python3
"""Opens a finished .mcworld on a server, reads it back, checks it against the design and draws it from above.
usage: look.py <server folder> <map.mcworld> <picture.png>"""
import collections, json, os, re, shutil, subprocess, sys, threading, time, zipfile
import numpy as np
from PIL import Image
srv, mw, pic = map(os.path.abspath, sys.argv[1:4]); here = os.path.dirname(os.path.abspath(__file__)); W_ = f'{srv}/worlds/look'; shutil.rmtree(W_, ignore_errors=True); zipfile.ZipFile(mw).extractall(W_)
shutil.copytree(f'{here}/reader', f'{W_}/behavior_packs/reader'); f = f'{W_}/world_behavior_packs.json'; v = json.load(open(f)); h = json.load(open(f'{here}/reader/manifest.json'))['header']; v.append({'pack_id': h['uuid'], 'version': h['version']}); json.dump(v, open(f, 'w'))
p = f'{srv}/server.properties'; old = open(p).read(); open(p, 'w').write(re.sub(r'level-name=.*', 'level-name=look', old)); out = []; t0 = time.time()
q = subprocess.Popen(['./bedrock_server'], cwd=srv, env={**os.environ, 'LD_LIBRARY_PATH': '.'}, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True); threading.Thread(target=lambda: [out.append(l.rstrip()) for l in q.stdout], daemon=True).start()
while time.time() - t0 < 240 and q.poll() is None and not any('[R] DONE' in l for l in out): time.sleep(.3)
open(p, 'w').write(old); q.stdin.write('stop\n'); q.stdin.flush(); q.wait(30)
for l in out:
    if 'ERROR' in l or 'CRASH' in l: print(l[:220])
ids = {}; W, H = 1152, 752; A = np.zeros((H, W, 5), int); got = np.zeros((H, W), bool); mobs = collections.Counter()
for l in out:
    m = re.search(r'\[R\] (ID|AT|MOB) (.*)', l)
    if not m: continue
    a = m[2].split()
    if m[1] == 'ID': ids[int(a[0])] = a[1]
    elif m[1] == 'MOB': mobs[a[0]] += 1
    else:
        r = np.array([[int(n) for n in c.split(',')] for c in a[2].rstrip(';').split(';')]); x, z = int(a[0]), int(a[1]); A[z, x:x+len(r)] = r; got[z, x:x+len(r)] = True
open(pic.replace('.png', '.box'), 'w').write('\n'.join(l.split('[R] BOX ')[1] for l in out if '[R] BOX ' in l))
print('read', round(got.mean()*100, 1), '% in', round(time.time() - t0), 's; entities', dict(mobs))
np.savez_compressed(pic.replace('.png', '.npz'), A=A, ids=json.dumps(ids))
COL = [('water', (60,120,190)), ('mangrove_leaves', (58,128,54)), ('mangrove_(roots|log|wood)', (92,66,52)), ('^mud$|muddy', (92,82,80)), ('moss', (104,126,84)), ('spruce_leaves', (52,88,58)), ('birch_leaves', (112,146,82)), ('leaves', (66,118,44)), ('grass_path|dirt_path', (160,136,80)), ('grass|fern', (112,160,78)), ('podzol', (108,82,48)), ('sand', (216,204,158)), ('gravel', (138,132,128)), ('clay', (158,164,178)), ('cobble|stone|andesite|diorite|granite', (126,126,126)), ('lantern|torch|campfire', (250,190,90)), ('mangrove', (190,54,40)), ('birch', (200,186,130)), ('dark_oak|dark', (70,48,26)), ('spruce', (118,86,50)), ('oak|plank|log|stairs|fence|slab', (166,132,80)), ('dirt', (128,92,64)), ('snow', (240,244,246)), ('flower|daisy|poppy|dandelion', (200,190,90))]
def col(n):
    for k, c in COL:
        if re.search(k, n): return c
    return (112,160,78) if n != 'bass:deck' else (60,120,190)
C = np.array([col(ids.get(i, 'none')) for i in range(max(ids) + 1)], float)[A[..., 0]]; y, wet, fall = A[..., 1], A[..., 2], A[..., 3]
sh = np.clip((np.roll(y, 1, 0) - y)*-.07 + (np.roll(y, 1, 1) - y)*-.04, -.3, .3); C *= (1 + sh + (y - 66)*.006)[..., None]; sea = np.stack([np.interp(wet, [1, 3, 8, 20], v) for v in ([112, 78, 44, 22], [186, 150, 102, 60], [214, 198, 156, 112])], -1); lily = np.array(['waterlily' in ids.get(i, '') for i in range(max(ids) + 1)])[A[..., 0]]
C = np.where((wet > 0)[..., None] & ~lily[..., None], sea, C); stone = np.array([bool(re.search('moss|cobble|^stone$|andesite', ids.get(i, ''))) for i in range(max(ids) + 1)])[A[..., 0]]; C = np.where(((wet > 0) & stone)[..., None], C*.45 + np.array((150, 158, 132))*.55, C); C = np.where(((fall > 0) & (wet > 0))[..., None], (226, 240, 248), C); g_ = A[..., 4]; C = np.where(((g_ % 1000 >= 100) & (wet > 0))[..., None], C*.6 + np.array((84, 160, 120))*.4, C); C = np.where(((g_ % 100 > 0) & (wet > 0))[..., None], (40, 92, 56), C); C = np.where((g_ >= 1000)[..., None], (84, 190, 62), C); im = Image.fromarray(C.clip(0, 255).astype('uint8')[::-1, ::-1]).resize((W*2, H*2), 0); im.save(pic)
# against the design (data.js)
print('in the water: kelp columns', int((g_ % 100 > 0).sum()), 'blocks', int((g_ % 100).sum()), 'tallest', int((g_ % 100).max()), '; seagrass columns', int((g_ % 1000 >= 100).sum()), '; lily pads', int((g_ >= 1000).sum()))
src = open(f'{here}/builder/scripts/data.js').read(); g = lambda n: json.loads(re.search(rf'export const {n} = (.*);\n', src)[1]); wl = np.array([[ord(c) - 32 for c in r] for r in g('WET')]); wl = np.where(wl > 0, wl - 8 + 36, 0); run = np.array([[ord(c) != 48 for c in r] for r in g('RUN')]); own = np.array([[ord(c) - 48 for c in r] for r in g('OWN')]); hg = np.array([[ord(c) - 40 + 36 for c in r] for r in g('HGT')])
B = A[16:16 + 720, 16:16 + 1120]; still = (wl > 0) & ~run; built = np.zeros_like(run)
for o in g('OPS'):
    if o[6] != 'air': built[max(o[2] + 2804, 0):o[5] + 2805, max(o[0] + 1728, 0):o[3] + 1729] = True
v = [c for k, c in g('GROVE').items()]                            # under a crown the water cannot be seen from above
for c in v: built[np.array(c[2::3]) + 2804, np.array(c[0::3]) + 1728] = True
s2 = still & ~built; print('still water at the right height', round((B[..., 1][s2] == wl[s2]).mean()*100, 2), '%, wet', round((B[..., 2][s2] > 0).mean()*100, 2), '%, depth right', round((np.abs(B[..., 2] - (wl - hg))[s2] <= 1).mean()*100, 1), '%, deepest', B[..., 2][still].max())
c = run & ~built; print('chutes wet', round((B[..., 2][c] > 0).mean()*100, 1), '%, running', round((B[..., 3][c] > 0).mean()*100, 1), '%'); land = (wl == 0) & (own >= 32) & ~built; print('water on dry land: columns', int(((B[..., 2] > 0) & land).sum()), 'of', int(land.sum()))
plan = collections.Counter(w[4] for w in g('WEEDS')); print('planned', dict(plan))
