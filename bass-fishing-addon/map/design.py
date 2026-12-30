#!/usr/bin/env python3
"""Turns the plan of the map into blocks: a height for every column, water levels, and a list of things to build.

Plan coordinates: x to the right, z down the picture, 640 by 720. In the world the plan lies turned by 180 degrees,
because that is how the spruce country and the ordinary country meet there (world seed 8).
Writes data.js for the builder pack and design.png, a picture of the result.
"""
import collections, json, math, os, random, sys
import numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__))); src = open('plan.py').read()
exec(compile(src[:src.index("img=Image.fromarray(col.clip")], 'plan.py', 'exec'))                    # the shapes, shared with the picture
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
random.seed(11); X1, Z1 = -609, -2085; SEA = 62; step = lambda a, b, v: (lambda t: t*t*(3 - 2*t))(np.clip((v - a)/(b - a), 0, 1))

def reach(mask, far=48):
    """Distance to the nearest cell of the mask, up to `far`."""
    out = np.full(mask.shape, float(far)); idx = np.argwhere(mask & ~(np.pad(mask, 1)[:-2,1:-1] & np.pad(mask, 1)[2:,1:-1] & np.pad(mask, 1)[1:-1,:-2] & np.pad(mask, 1)[1:-1,2:]))
    gy, gx = np.mgrid[-far:far+1, -far:far+1]; disc = np.hypot(gy, gx); pad = np.full((H + 2*far, W + 2*far), float(far)); pad[far:-far, far:-far] = out
    for y, x in idx: v = pad[y:y+2*far+1, x:x+2*far+1]; np.minimum(v, disc, out=v)
    out = pad[far:-far, far:-far]; out[mask] = 0; return out

# ---------------------------------------------------------------- water: where, and how high
path = spline(pts); trail = spline(river)[:13*60 + 6]
# The stream comes down 8 blocks in chutes six long, all across the picture so that the water runs one way.
def slant(z): i = min(range(len(path)), key=lambda i: abs(path[i][1] - z)); a, b = path[max(i-8, 0)], path[min(i+8, len(path)-1)]; return abs(b[0] - a[0])/max(.1, abs(b[1] - a[1]))
def chutes(lo, hi, n, gap):
    best = []
    for z in sorted(range(lo, hi), key=slant):
        if all(abs(z - b) >= gap for b in best): best.append(z)
        if len(best) == n: return sorted(best)
    raise SystemExit('no room for chutes')
FALLS = chutes(108, 206, 5, 15) + chutes(244, 404, 3, 34); print('chutes at', FALLS)
level = np.array([70 - sum(z >= f + 6 for f in FALLS) for z in range(H)])                             # by row; the stream always runs down the picture
run = np.zeros((H, W), bool); wet = np.zeros((H, W), int); depth = np.zeros((H, W)); xi = {}
for x, y in path:
    xi[int(round(y))] = x; q = (xx - x)**2 + (yy - y)**2; m = q < 13; depth = np.where(m, np.maximum(depth, 1 + 1.9*(1 - q/13)), depth); run |= m
big = lake < 1; far_up = north < 1
rv = np.zeros((H, W), bool)
for i, (x, y) in enumerate(trail):
    w = 9 - 3.5*(i/840)**2; q = (xx - x)**2 + (yy - y)**2; m = q < w*w; rv |= m; depth = np.where(m & ~big, np.maximum(depth, 1.5 + 4*(1 - q/(w*w))), depth)
q = (xx - 356)**2 + (yy - 242)**2; rv |= q < 110; depth = np.where(q < 110, np.maximum(depth, 1 + 3.5*(1 - q/110)), depth)
lone = run & ~rv & ~big & ~far_up; chute = np.zeros((H, W), bool)
for f in FALLS:                                       # straight and one deep; no springs in it, the water runs down from above
    c = int(round(xi[f + 3])); rows = slice(f, f + 6); lone[rows] = False; run[rows] = False; lone[rows, c-2:c+3] = True; chute[rows, c-2:c+3] = True
    for z in (f - 2, f - 1, f + 6, f + 7): lone[z, c-3:c+4] = True; depth[z, c-3:c+4] = np.maximum(depth[z, c-3:c+4], 1.6)
wet = np.where(lone, level[:, None], 0); depth = np.where(chute, 1, depth)
# the side arm: at the fork part of the stream turns off and drops three blocks into the head of the river
ax = int(np.argwhere(lone[219:232])[:, 1].max()) + 1; top = level[226]; at = ax; arm = np.zeros((H, W), bool)
for k in range(top - SEA): 
    pool = slice(at - (4 if k == 0 else 0), at + 4); wet[223:228, pool] = np.where(lone[223:228, pool], wet[223:228, pool], top - k); depth[223:228, pool] = np.maximum(depth[223:228, pool], 1.7); arm[223:228, pool] = True
    c = slice(at + 4, at + 10); wet[223:228, c] = top - k; depth[223:228, c] = 1; chute[223:228, c] = True; arm[223:228, c] = True; at += 10
rv |= (np.abs(yy - 230) < 8) & (xx >= at) & (xx < at + 14); depth = np.where(rv & (depth < 1), 2.4, depth); rv &= ~arm
wet = np.where(rv, SEA, wet); wet = np.where(big, SEA, wet); wet = np.where(far_up, 70, wet); chute &= ~(big | far_up)
print('side arm from', ax, 'to', at, 'levels', top, SEA)

# ---------------------------------------------------------------- ground
nz = lambda s, a: noise(s, a*2); ease = np.convolve(np.pad(level, 30, 'edge'), np.ones(61)/61, 'valid')
G = ease[:, None] + 2.0 + nz(40, .8); G += step(150, 100, yy)*(nz(36, 2.4) + nz(14, .8) + 1); G += step(385, 440, yy)*(nz(44, 2.4) + nz(17, .8) + 1.0)
dr, ds, db, dn = reach(rv), reach(lone | arm), reach(big, 40), reach(far_up, 40)
G = np.minimum(G, 62.9 + dr*.34 + step(8, 30, dr)*3); G = np.minimum(G, 62.7 + db*.22 + step(10, 34, db)*3)          # valley of the river, beach round the lake
lip = np.where(arm.any(0)[None] & (np.abs(yy - 225) < 12), 0, 0) + level[:, None]; G = np.where(ds < 9, lip + 1 + step(2, 9, ds)*(np.maximum(G, lip + 1) - lip - 1), G)
near_arm = reach(arm, 8)
for z, x in np.argwhere((near_arm < 4) & (near_arm > 0) & ~rv & ~lone): v = wet[max(z-4, 0):z+5, x-4:x+5]; G[z, x] = max(G[z, x] if G[z, x] < v.max() + 2 else 0, v.max() + 1)
G = np.where(dn < 14, 71 + step(3, 14, dn)*(np.maximum(G, 71) - 71), G)
# cliffs
rise = steep*step(1.42, 1.16, lake)*(lake >= 1); crag = 10.5 + nz(11, 3) + nz(5, 1); high = (rise > .02) & (dr > 5); G = np.where(high, np.maximum(G, 62 + crag*np.clip(rise*1.25, 0, 1)), G)
# beds
d = np.clip(lake*(1 - .68*steep*np.clip((lake - .15)/.4, 0, 1)), 0, 1); deep = np.interp(d, [0, .3, .5, .7, .86, .96, 1], [20, 18.6, 14, 8.5, 4.4, 1.8, 1]) + nz(12, .7)*(d < .9)
bed = np.where(big, SEA - np.clip(deep, 1, 20), 0); bed = np.where(big & rv, np.minimum(bed, SEA - depth), bed)
bed = np.where(far_up, 70 - np.clip(np.interp(north, [0, .35, .7, .92, 1], [10, 8.5, 5, 1.8, 1]), 1, 10), bed); rest = (wet > 0) & ~big & ~far_up; bed = np.where(rest, wet - np.maximum(1, depth), bed)
ground = np.where(wet > 0, bed, G)
ISLES = ((375,520,24,17),(225,585,15,12),(455,600,12,10),(150,500,9,7),(310,640,8,6),(280,490,7,6)); isle = np.zeros((H, W))
for cx, cy, rx, ry in ISLES:
    m = ell(cx, cy, rx, ry); peak = 3 + rx*.22; ground = np.where(m < 1, np.maximum(ground, 63 + peak*np.clip(1 - m, 0, 1)**.7), np.where(m < 2.2, np.maximum(ground, 62 - (m - 1)*18), ground)); wet = np.where(m < 1, 0, wet); isle = np.where(m < 1, 1 - m, isle)
hgt = np.round(ground).astype(int); hgt = np.where(wet > 0, np.minimum(hgt, wet - 1), hgt)
# nothing may leak: every dry column beside water stands above it, and chutes have walls
for _ in range(2):
    for dy, dx in ((0,1),(0,-1),(1,0),(-1,0)): nb = np.roll(wet, (dy, dx), (0, 1)); hgt = np.where((wet == 0) & (nb > 0), np.maximum(hgt, nb), hgt)
# water never stands beside lower water, except where a chute pours
bad = 0
for dy, dx in ((0,1),(1,0),(0,-1),(-1,0)): nb = np.roll(wet, (dy, dx), (0, 1)); spill = (wet > 0) & (nb > 0) & (wet > nb) & ~chute; bad += int(spill.sum()); [print('  at', x, z, wet[z, x], nb[z, x]) for z, x in np.argwhere(spill)[:6]]
print('springs beside lower water:', bad)

# ---------------------------------------------------------------- what the ground is made of
KIND = ['grass_block', 'sand', 'gravel', 'dirt', 'stone', 'andesite', 'podzol', 'coarse_dirt', 'clay', 'cobblestone', 'mossy_cobblestone']; top = np.zeros((H, W), int); r1, r2 = rng.random((H, W)), noise(9, 1) + .5
put = lambda m, *names: top.__setitem__(m, np.array([KIND.index(n) for n in names])[(r2[m]*.999*len(names)).clip(0, len(names) - 1).astype(int)])
dry = wet == 0; put(dry & (yy + noise(12, 18)*2 < 158) & (r2 > .62), 'podzol', 'podzol', 'coarse_dirt'); put(dry & (db < 5) & (hgt <= 64) & ~high, 'sand', 'sand', 'gravel'); put(dry & (dr < 2.5), 'gravel', 'sand', 'grass_block'); put(dry & (dn < 3) & (hgt <= 72), 'gravel', 'coarse_dirt', 'sand')
put(dry & high & ((lake < 1.09) | (r2 > .72)), 'stone', 'andesite', 'stone', 'cobblestone')
put(big, 'gravel', 'sand', 'dirt', 'clay', 'sand'); put(big & (hgt < 50), 'gravel', 'dirt', 'clay', 'dirt'); put(big & (steep > .5) & (lake > .8), 'stone', 'andesite', 'gravel'); put(far_up, 'gravel', 'dirt', 'sand'); put(rv & ~big, 'sand', 'gravel', 'clay'); put((lone | arm), 'gravel', 'stone', 'cobblestone', 'gravel', 'mossy_cobblestone')
put(isle > 0, 'grass_block'); put(dry & (isle > 0) & (isle < .28), 'stone', 'andesite', 'mossy_cobblestone')
edge = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]); own = np.maximum(step(2, 32, edge), step(9, 3, np.minimum.reduce([dr, db, dn, ds])))            # 1: our ground, 0: the land as it was

# ---------------------------------------------------------------- things to build, already turned for the world
ops = []; wx_ = lambda x: X1 - x; wz_ = lambda z: Z1 - z
def fill(x0, y0, z0, x1, y1, z1, block, **st): a, b, c, e = sorted((wx_(x0), wx_(x1))), sorted((wz_(z0), wz_(z1))), min(y0, y1), max(y0, y1); ops.append([a[0], c, b[0], a[1], e, b[1], block, st])
def one(x, y, z, block, **st): fill(x, y, z, x, y, z, block, **st)
G_ = lambda x, z: int(hgt[int(z), int(x)])
UP, ACROSS = dict(pillar_axis='y'), lambda dx: dict(pillar_axis='x' if dx else 'z')
STAIR = {(1, 0): 1, (-1, 0): 0, (0, 1): 3, (0, -1): 2}                            # weirdo_direction for a stair climbing this way on the plan
FACE = {(1, 0): 'west', (-1, 0): 'east', (0, 1): 'north', (0, -1): 'south'}; BED = {(1, 0): 1, (-1, 0): 3, (0, 1): 2, (0, -1): 0}
taken = np.zeros((H, W), bool); chests, boats_, spawn = [], [], None
def cabin(cx, cz, ux, uz, wood='spruce'):
    """Nine by seven with a gable roof; (ux, uz) points out of the door."""
    vx, vz = -uz, ux; y = max(G_(cx + ux*i, cz + uz*i) for i in (-3, 0, 3)); P = lambda a, b: (cx + ux*a + vx*b, cz + uz*a + vz*b)
    def bx(a0, b0, y0, a1, b1, y1, block, **st): p, q = P(a0, b0), P(a1, b1); fill(p[0], y0, p[1], q[0], y1, q[1], block, **st)
    n = lambda k: f'{wood}_{k}'
    bx(-5, -6, y + 1, 6, 6, y + 12, 'air'); bx(-3, -4, y - 5, 3, 4, y - 1, 'cobblestone'); bx(-3, -4, y, 3, 4, y, n('planks')); bx(4, -2, y - 3, 5, 2, y - 1, 'cobblestone'); bx(4, -2, y, 5, 2, y, n('planks'))
    for a in (-3, 3): bx(a, -4, y + 1, a, 4, y + 4, n('planks'))
    for b in (-4, 4): bx(-3, b, y + 1, 3, b, y + 4, n('planks'))
    for a in (-3, 3):
        for b in (-4, 4): bx(a, b, y - 1, a, b, y + 4, n('log'), **UP)
    bx(3, 0, y + 1, 3, 0, y + 2, 'air')
    for b in (-2, 2): bx(3, b, y + 2, 3, b, y + 3, 'glass_pane'); bx(-3, b, y + 2, -3, b, y + 3, 'glass_pane')
    for b in (-4, 4): bx(-1, b, y + 2, 1, b, y + 3, 'glass_pane')
    for i in range(5):                                                                # ridge runs out over the door
        for s in (-1, 1): bx(-4, s*(5 - i), y + 4 + i, 5, s*(5 - i), y + 4 + i, n('stairs'), weirdo_direction=STAIR[(-s*vx, -s*vz)], upside_down_bit=False)
        if i: bx(-3, -(4 - i), y + 4 + i, -3, 4 - i, y + 4 + i, n('planks')); bx(3, -(4 - i), y + 4 + i, 3, 4 - i, y + 4 + i, n('planks'))
    bx(-4, 0, y + 9, 5, 0, y + 9, n('slab'), **{'minecraft:vertical_half': 'bottom'}); bx(-3, 0, y + 8, 3, 0, y + 8, n('planks'))
    for b in (-2, 2): bx(5, b, y + 1, 5, b, y + 3, n('fence')); 
    p = P(-1, -3); q = P(-2, -3); one(p[0], y + 1, p[1], 'bed', direction=BED[(-ux, -uz)], head_piece_bit=False); one(q[0], y + 1, q[1], 'bed', direction=BED[(-ux, -uz)], head_piece_bit=True)
    p = P(-2, 3); one(p[0], y + 1, p[1], 'chest', **{'minecraft:cardinal_direction': FACE[(ux, uz)]}); chests.append([wx_(p[0]), y + 1, wz_(p[1])])
    p = P(-1, 3); one(p[0], y + 1, p[1], 'crafting_table'); p = P(0, 3); one(p[0], y + 1, p[1], 'barrel'); p = P(0, 0); one(p[0], y + 7, p[1], 'lantern', hanging=True); one(p[0], y + 8, p[1], n('planks')); p = P(4, 0); one(p[0], y + 7, p[1], 'lantern', hanging=True) if 0 else None
    p = P(7, 4); g = G_(*p)
    if wet[int(p[1]), int(p[0])] == 0: one(p[0], g + 1, p[1], 'campfire')
    taken[cz-9:cz+10, cx-9:cx+10] = True; return y, P
def pier(x, z, ux, uz, n, wl=SEA, tee=5):
    """From the bank out over the water; one block above it, on posts that go down to the bottom."""
    vx, vz = -uz, ux; y = wl + 1
    def bx(a0, b0, a1, b1, y0, y1, block, **st): fill(x + ux*a0 + vx*b0, y0, z + uz*a0 + vz*b0, x + ux*a1 + vx*b1, y1, z + uz*a1 + vz*b1, block, **st)
    def post(a, b, light=False):
        px, pz = x + ux*a + vx*b, z + uz*a + vz*b; g = G_(px, pz); one(px, y + 1, pz, 'air'); fill(px, min(g, y), pz, px, y + 1, pz, 'spruce_log', **UP)
        if light: one(px, y + 2, pz, 'lantern', hanging=False)
    bx(0, -1, n, 1, y + 1, y + 4, 'air'); bx(n - 2, -tee, n, tee, y + 1, y + 4, 'air'); bx(0, -1, n, 1, y, y, 'spruce_planks'); bx(n - 2, -tee, n, tee, y, y, 'spruce_planks')
    for a in range(3, n - 2, 4): post(a, -2, a % 8 == 3); post(a, 2, a % 8 == 7)
    for b in (-tee, tee): post(n, b, True); post(n - 2, b)
    for i in range(0, n + 1): 
        for b in range(-3, 4): taken[int(z + uz*i + vz*b), int(x + ux*i + vx*b)] = True
def walk(ang, m):
    x, y = 300., 545.
    while m[int(y), int(x)] < 1.02: x += np.cos(ang); y += np.sin(ang)
    return int(x), int(y)
for k, ang in enumerate((-np.pi*.80, np.pi*.70, np.pi*.10, -np.pi*.42, np.pi*.36, np.pi*.24, -np.pi*.62)):
    x, z = walk(ang, lake); ux, uz = ((int(np.sign(np.cos(ang))), 0) if abs(np.cos(ang)) > abs(np.sin(ang)) else (0, int(np.sign(np.sin(ang)))))
    while wet[z, x]: x += ux; z += uz
    while not wet[z, x]: x -= ux; z -= uz
    pier(x + ux*3, z + uz*3, -ux, -uz, 23); y, _ = cabin(x + ux*15, z + uz*15, -ux, -uz, ('spruce', 'oak', 'dark_oak')[k % 3])
    for i in range(3, 10):                                                            # a path down to the pier
        for b in (-1, 0, 1):
            px, pz = x + ux*i - uz*b, z + uz*i + ux*b
            if not wet[pz, px]: one(px, G_(px, pz), pz, 'grass_path'); taken[pz, px] = True
    vx, vz = uz, -ux; bxz = (x - ux*13 + vx*5, z - uz*13 + vz*5); boats_.append([wx_(bxz[0]) + .5, SEA + .88, wz_(bxz[1]) + .5, {(1,0): -90, (-1,0): 90, (0,1): 0, (0,-1): 180}[(ux, uz)]])      # bow toward open water, turned with the map
    if k == 3: spawn = [wx_(x + ux*2), SEA + 2, wz_(z + uz*2), {(1,0): -90, (-1,0): 90, (0,1): 0, (0,-1): 180}[(ux, uz)]]
x = 366
while wet[62, x]: x += 1
pier(x + 2, 62, -1, 0, 14, 70, 3); cabin(x + 15, 62, -1, 0)
z = 372
while wet[z, 560]: z -= 1
pier(560, z - 2, 0, 1, 7, SEA, 2); cabin(560, z - 15, 0, 1, 'oak')
# a footbridge over the stream in the meadow
bz = 300; c = int(round(xi[bz])); y = level[bz] + 1; fill(c - 7, y, bz - 1, c + 7, y, bz + 1, 'spruce_planks'); fill(c - 7, y + 1, bz - 1, c + 7, y + 3, bz + 1, 'air')
for s in (-2, 2): fill(c - 5, y, bz + s, c + 5, y, bz + s, 'spruce_planks'); fill(c - 5, y + 1, bz + s, c + 5, y + 1, bz + s, 'spruce_fence')
# a red gate standing in the lake off the largest island, like the one at Lake Biwa
gx, gz = 341, 541
for s in (-4, 4): fill(gx + s, G_(gx + s, gz), gz, gx + s, SEA + 8, gz, 'stripped_mangrove_log', **UP)
fill(gx - 5, SEA + 6, gz, gx + 5, SEA + 6, gz, 'mangrove_planks'); fill(gx - 6, SEA + 9, gz, gx + 6, SEA + 9, gz, 'mangrove_planks'); fill(gx - 7, SEA + 10, gz, gx + 7, SEA + 10, gz, 'blackstone_slab', **{'minecraft:vertical_half': 'bottom'}); one(gx, SEA + 7, gz, 'mangrove_planks'); one(gx, SEA + 8, gz, 'mangrove_planks')
# drowned timber: a few dead trunks standing, one lying on the bottom
TIMBER = [(170,450),(215,470),(200,540),(255,650),(380,655),(505,560),(430,490),(330,450),(255,530),(345,575),(130,560),(300,590),(420,540),(480,640),(520,482),(486,306),(330,72)]; stumps = 0; trunks = []
for x, z in TIMBER:
    for _ in range(random.randint(3, 5)):
        a, b = x + random.randint(-5, 5), z + random.randint(-5, 5); wl = int(wet[b, a])
        if not wl or taken[b, a] or chute[b, a]: continue
        g = G_(a, b); t = min(wl + random.choice((-3, -1, 1, 2, 3)), g + 15); t = max(t, g + 2); fill(a, g, b, a, t, b, random.choice(('spruce_log', 'dark_oak_log', 'stripped_spruce_log', 'oak_log')), **UP); stumps += 1; trunks.append((a, b))
        if t - g > 5 and random.random() < .6: dx, dz = random.choice(((1,0),(-1,0),(0,1),(0,-1))); hy = t - random.randint(2, 4); wood = 'spruce_log'; (one(a + dx, hy, b + dz, wood, **ACROSS(dx)) if hy > G_(a + dx, b + dz) else None)
    a, b = x + random.randint(-3, 3), z + random.randint(-3, 3); dx, dz = random.choice(((1, 0), (0, 1))); n = random.randint(4, 7); hs = [G_(a + dx*i, b + dz*i) for i in range(n)]
    if all(wet[b + dz*i, a + dx*i] > max(hs) + 1 for i in range(n)): fill(a, max(hs) + 1, b, a + dx*(n - 1), max(hs) + 1, b + dz*(n - 1), 'spruce_log', **ACROSS(dx))
# weeds and lily pads: [x, first y, z, how many high, what]
weeds = []; seenw = set()
def weed(a, b):
    a, b = int(a), int(b)
    if not (0 <= a < W and 0 <= b < H) or not wet[b, a] or chute[b, a] or taken[b, a] or (a, b) in seenw: return
    seenw.add((a, b)); g, wl = G_(a, b), int(wet[b, a]); room = wl - g; x = random.random()
    if room <= 4 and x < .22: weeds.append([wx_(a), wl + 1, wz_(b), 1, 'waterlily'])
    elif room >= 4 and x < .6: weeds.append([wx_(a), g + 1, wz_(b), random.randint(2, min(room - 1, 9)), 'kelp'])
    else: weeds.append([wx_(a), g + 1, wz_(b), 1, 'seagrass'])
for x, z, n in ((150,462,110),(500,620,150),(215,655,120),(390,470,60),(272,52,60),(350,665,90),(110,520,60),(300,440,60)):
    for _ in range(n): weed(x + random.gauss(0, 8), z + random.gauss(0, 6))
for z, x in np.argwhere((wet > 0) & (wet - hgt <= 5) & (r1 < .035)): weed(x, z)
# Zones along the shores of the big lake and its islands: pads, a meadow of seagrass, both together, and open bank in between.
pick = random.Random(23); room = np.where(wet > 0, wet - hgt, 0); shore = reach(wet == 0, 16); clump = noise(5, 1) + .5; clump2 = noise(4, 1) + .5
built = np.zeros((H, W), bool)                       # piers and moored boats keep a way out to open water
for x0, y0, z0, x1, y1, z1, block, _ in ops:
    if 'planks' in block and y0 == SEA + 1: built[max(Z1 - z1, 0):Z1 - z0 + 1, max(X1 - x1, 0):X1 - x0 + 1] = True
for bx_, _, bz_, _ in boats_: built[int(Z1 - bz_) - 2:int(Z1 - bz_) + 4, int(X1 - bx_) - 2:int(X1 - bx_) + 4] = True
clear = reach(built, 12) < 5; mouths = reach(rv & ~big, 24) < 12; mouths |= reach(lone, 24) < 7
old = {(X1 - w[0], Z1 - w[2]): w for w in weeds}; plants = {}
def tall(x, z, y): plants[(x, z, 'g')] = [wx_(x), y, wz_(z), 2, 'seagrass']
def bottom(x, z, kelp, high=.7):
    g, r = G_(x, z), int(room[z, x])
    if r >= 4 and pick.random() < kelp: plants[(x, z, 'g')] = [wx_(x), g + 1, wz_(z), max(2, min(r - 1, round(r*high*pick.uniform(.6, 1.25)))), 'kelp']
    elif r >= 3 and pick.random() < .45: tall(x, z, g + 1)
    else: plants[(x, z, 'g')] = [wx_(x), g + 1, wz_(z), 1, 'seagrass']
around = []; kinds = ['pads', 'grass', 'both', 'grass', 'pads', 'both']; k = 0
while len(around) < 1300: around += [kinds[k % 6]]*pick.randint(34, 58) + ['open']*pick.randint(14, 26); k += 1
turn = np.arctan2(yy - 545, xx - 300); coast = np.zeros(1441); step_ = 2*np.pi/1440                # blocks walked along the shore, by direction from the middle
for i in range(1440):
    a, r = -np.pi + i*step_, 40.
    while lake[int(545 + np.sin(a)*r), int(300 + np.cos(a)*r)] < 1: r += 1
    coast[i + 1] = coast[i] + r*step_*1.05
at_ = coast[((turn + np.pi)/step_).astype(int).clip(0, 1440)].astype(int); zones = collections.Counter()
for z, x in np.argwhere(big & (wet > 0) & ~taken & ~mouths & (shore < 15) & (room <= 8)):
    kind = around[min(int(at_[z, x] + 5*(clump2[z, x] - .5)), len(around) - 1)]; q, r = shore[z, x], room[z, x]
    if kind == 'open': continue
    pads = {'pads': 1, 'both': .7, 'grass': 0}[kind]*(clump[z, x] > .38)*(.62 if q < 9 else .3)*(r <= 6)*(q < 12)*(not clear[z, x])
    grass = {'pads': .22, 'both': .5, 'grass': .72}[kind]*(1.2 if clump2[z, x] > .5 else .6)
    if pick.random() < pads: plants[(x, z, 'p')] = [wx_(x), int(wet[z, x]) + 1, wz_(z), 1, 'waterlily']; zones['pads'] += 1
    if pick.random() < grass: bottom(x, z, .10 if kind != 'pads' else 0, .6); zones['grass'] += 1
# Round every standing trunk a thicket of kelp and seagrass, with open water right against the wood for the fish to hang in.
beside = {(a + i, b + j) for a, b in trunks for i, j in ((0,0),(1,0),(-1,0),(0,1),(0,-1))}; jungle = 0
for a, b in trunks:
    for i in range(-7, 8):
        for j in range(-7, 8):
            x, z, q = a + i, b + j, math.hypot(i, j)
            if q > 7.5 or not wet[z, x] or taken[z, x] or chute[z, x] or (x, z, 'g') in plants or pick.random() > (.85 if q < 4.5 else .5): continue
            if (x, z) in beside: plants[(x, z, 'g')] = [wx_(x), G_(x, z) + 1, wz_(z), 1, 'seagrass']
            else: bottom(x, z, .5 if q < 5.5 else .3, .72)
            jungle += 1
for (a, b), w in old.items():
    if (a, b, 'p' if w[4] == 'waterlily' else 'g') not in plants and not ((a, b) in beside and w[4] == 'kelp') and not (w[4] == 'waterlily' and clear[b, a]): plants[(a, b, 'p' if w[4] == 'waterlily' else 'g')] = w
for a, b in trunks: plants.pop((a, b, 'g'), None); plants.pop((a, b, 'p'), None)
weeds = list(plants.values()); print('shore', dict(zones), 'round the trunks', jungle, 'all', dict(collections.Counter(w[4] for w in weeds)), 'zones', k)
# trees
trees = []
free = lambda x, z: 2 < x < W - 3 and 2 < z < H - 3 and wet[z-1:z+2, x-1:x+2].max() == 0 and not taken[z, x] and min(dr[z, x], ds[z, x]) > 3 and top[z, x] in (0, 6, 7)
def tree(x, z, kind): trees.append([wx_(x), G_(x, z) + 1, wz_(z), kind])
for z in range(4, 180, 6):
    for x in range(3, W, 6):
        a, b = x + random.randint(-2, 2), z + random.randint(-2, 2)
        if random.random() < (.92 if b < 140 else (182 - b)/44) and free(a, b) and dn[b, a] > 4: tree(a, b, random.choices(('spruce', 'pine', 'big'), (70, 27, 3))[0])
for _ in range(5200):
    a, b = random.randint(3, W - 4), random.randint(368, H - 4)
    if free(a, b) and db[b, a] > 6 and random.random() < (1 if a < 60 or a > 545 or b > 690 else .16) and all((wx_(a) - t[0])**2 + (wz_(b) - t[2])**2 > 22 for t in trees[-900:]): tree(a, b, random.choices(('oak', 'birch', 'fancy'), (60, 28, 12))[0])
for _ in range(16): a, b = random.randint(20, 620), random.randint(185, 360); (tree(a, b, 'spruce') if free(a, b) and dr[b, a] > 9 and ds[b, a] > 10 else None)       # a few lone ones in the meadow
for cx, cy, rx, ry in ISLES:
    for _ in range(int(rx*ry/11) + 1):
        a, b = int(cx + random.uniform(-rx, rx)*.6), int(cy + random.uniform(-ry, ry)*.6)
        if free(a, b): tree(a, b, 'pine' if random.random() < .6 else 'spruce')
# low plants
low = np.zeros((H, W), int); LOW = ['', 'short_grass', 'fern', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'tall_grass']; lawn = (wet == 0) & np.isin(top, (0, 6)) & ~taken
thick = noise(21, 1) + .5; cold = yy < 372; low[lawn & (r1 < .10 + .28*thick)] = 1; low[lawn & (yy < 172) & (r1 < .16)] = 2; low[lawn & cold & (yy > 172) & (r1 > .982) & (thick > .45)] = 5; low[lawn & cold & (yy > 172) & (r1 > .992)] = 6; low[lawn & ~cold & (r1 > .985)] = 3; low[lawn & ~cold & (r1 > .993)] = 4

ell_isle = ell(*ISLES[0]); exec(compile(open('east.py').read(), 'east.py', 'exec'))

# ---------------------------------------------------------------- out
flip = lambda a: a[::-1, ::-1]; row = lambda a, base: [''.join(chr(base + int(v)) for v in r) for r in flip(a)]                     # world order: west to east, north to south
os.makedirs(OUT, exist_ok=True); D = lambda n, v: f'export const {n} = {json.dumps(v, separators=(",", ":"), default=lambda o: o.item())};\n'
with open(os.path.join(OUT, 'data.js'), 'w') as f:
    f.write(D('X0', X1 - W + 1) + D('Z0', Z1 - H + 1) + D('W', W) + D('H', H) + D('KIND', KIND) + D('LOW', LOW))
    f.write('// one character per column: height - 36, top block, water level - 36 (a space: none), chute, how much of the ground is ours in 32nds, plant\n')
    f.write(D('HGT', row(hgt - 36, 40)) + D('TOP', row(top, 48)) + D('WET', row(np.where(wet > 0, wet - 36 + 8, 0), 32)) + D('RUN', row(chute, 48)) + D('OWN', row(np.round(own*32), 48)) + D('LOWS', row(low, 48)))
    for n, v in (('OPS', ops), ('WEEDS', weeds), ('TREES', trees), ('CHESTS', chests), ('BOATS', boats_), ('SPAWN', spawn), ('GROVE', GROVE), ('WATERS', WATERS)): f.write(D(n, v))
rgb = np.array([(120,165,84),(214,200,150),(140,136,130),(120,88,60),(120,120,122),(140,140,142),(104,78,48),(110,84,58),(156,162,176),(118,118,118),(104,120,96),(84,72,70),(92,128,52),(92,74,58)])[top]*(1 + (hgt - 65)[..., None]*.022); sea = np.stack([np.interp(wet - hgt, [1, 4, 10, 20], v) for v in ([110, 72, 46, 26], [190, 146, 104, 66], [214, 196, 158, 118])], -1)
rgb = np.where((wet > 0)[..., None], sea, rgb); rgb = np.where(chute[..., None], (235, 245, 250), rgb); im = Image.fromarray(rgb.clip(0, 255).astype('uint8')); dd = ImageDraw.Draw(im)
for x, y, z, k in trees: a, b = X1 - x, Z1 - z; dd.ellipse([a-2, b-2, a+2, b+2], fill={'spruce': (38,84,56), 'pine': (48,96,62), 'big': (26,66,44), 'oak': (60,116,44), 'birch': (110,150,70), 'fancy': (50,104,40)}[k])
for x, y, z, n, k in sorted(weeds, key=lambda w: w[4] == 'waterlily'): im.putpixel((X1 - x, Z1 - z), {'waterlily': (70, 190, 60), 'kelp': (34, 84, 40)}.get(k, (84, 160, 120)))
for (x, y, z), k in sorted(blocks.items(), key=lambda b: b[0][1]): im.putpixel((x, z), (52, 104, 40) if 'leaves' in k else (90, 60, 44) if 'mangrove' in k else (112, 132, 92) if 'moss' in k else (150, 150, 146) if 'vine' not in k else im.getpixel((x, z)))
for o in ops:
    if o[6] != 'air' and o[6] != 'cobblestone': dd.rectangle([X1 - o[3], Z1 - o[5], X1 - o[0], Z1 - o[2]], fill=(196, 60, 40) if 'mangrove' in o[6] else (92, 62, 36) if 'log' in o[6] else (170, 122, 70))
im.resize((W*2, H*2), 0).save(os.path.join(OUT, 'design.png')); print('trees', len(trees), 'weeds', len(weeds), 'ops', len(ops), 'timber', stumps, 'deepest', int((wet - hgt)[wet > 0].max()), 'highest', hgt.max(), 'boats', len(boats_), 'spawn', spawn, 'KB', os.path.getsize(os.path.join(OUT, 'data.js'))//1024)
