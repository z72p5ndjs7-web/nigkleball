"""The country to the east: a second, wider river that leaves the first one, splits round wooded islands, turns into mangrove
and ends in a muddy lagoon. Also what was added to the big lake later on: mossy boulders, seagrass that thins out slowly, kelp round the
island by the gate and kelp stems under the lily pads. Run by design.py, whose names it uses; what was there before stays block for block."""
E = random.Random(41); W0, W = W, 1120; wide = lambda a, v=0: np.pad(a, ((0, 0), (0, W - W0)), constant_values=v)
hgt, wet, top, chute, low, taken, own0, hold = wide(hgt), wide(wet), wide(top), wide(chute), wide(low), wide(taken), wide(own), wide(hgt)
r1, r2 = np.concatenate([r1, np.random.default_rng(5).random((H, W - W0))], 1), noise(9, 1) + .5; YY, XX = np.mgrid[0:H, 0:W].astype(float); KIND += ['mud', 'moss_block', 'muddy_mangrove_roots']
sx, sz = XX + noise(26, 11) + noise(9, 5), YY + noise(26, 11) + noise(9, 5)

# ---------------------------------------------------------------- where the water is
TRUNK = [(546,258),(585,276),(628,284),(672,268),(716,284),(762,280),(806,300),(850,292),(892,302),(950,300)]
ARMS = [[(630,284),(660,310),(700,324),(740,312),(768,284)], [(738,284),(766,256),(806,248),(842,260),(866,290)], [(798,298),(820,328),(852,342),(888,334),(916,308)], [(844,264),(872,250),(900,252),(926,272)]]
near_ = np.full((H, W), 9.); cut = np.zeros((H, W))
for k, line in enumerate([TRUNK] + ARMS):
    for x, z in spline(line):
        w = 10.5 if k == 0 else 7.5; a, b, c, d = int(max(z - 24, 0)), int(z + 24), int(max(x - 24, 0)), int(min(x + 24, W)); q = np.hypot(sx[a:b, c:d] - x - (XX[a, c] * 0), sz[a:b, c:d] - z)/w
        near_[a:b, c:d] = np.minimum(near_[a:b, c:d], q); cut[a:b, c:d] = np.maximum(cut[a:b, c:d], (1.2 + (4.6 if k == 0 else 3.4)*(1 - q**2))*(q < 1))
bay = np.hypot((sx - 975)/106, (sz - 300)/76); grove = np.clip((XX - 812)/60, 0, 1)                     # how far the mangrove has taken over
bumps = noise(17, 1) + .5; islet = (bay > .42) & (bay < 1) & (near_ > .75) & (bumps > .60)
flood = (near_ < 1) | (bay < 1) & ~islet; cut = np.where((bay < 1) & flood, np.maximum(cut*.85, 1.1 + 3.1*np.clip(1 - bay, 0, 1)**.7 + noise(12, 1.2)), cut)
fresh = flood & (wet == 0); cut = np.where(flood, np.clip(cut + noise(14, 1.6)*(near_ < .7), 1, 6.4), 0); away = reach(flood, 60)

# ---------------------------------------------------------------- the ground beside it
bank = 62.9 + away*np.where(grove > .5, .07, .22) + step(10, 34, away)*3 + noise(11, .8)*(away > 3); w_ = own0*step(6, 20, away); G2 = np.where(own0 > 0, np.minimum(hold, bank*(1 - w_) + hold*w_), bank); G2 = np.where(islet, 63 + (bumps - .6)*4, G2)
hgt = np.where(flood, np.where(wet > 0, np.minimum(hold, SEA - np.round(cut)), SEA - np.round(cut)), np.where((wet == 0) & (away < 40), np.round(G2), hgt)).astype(int); wet = np.where(flood, SEA, wet)
own = np.where(flood, 1, np.maximum(own0, step(36, 13, away))); chute &= ~flood; changed = flood | (hgt != hold)
for _ in range(2):
    for dy, dx in ((0,1),(0,-1),(1,0),(-1,0)): nb = np.roll(wet, (dy, dx), (0, 1)); hgt = np.where((wet == 0) & (nb > 0) & (away < 40), np.maximum(hgt, nb), hgt)
new = (away < 40) & changed; muddy = grove*.9 + .1 > noise(7, .6) + .55
def lay(m, *names): top[m] = np.array([KIND.index(n) for n in names])[(r2[m]*.999*len(names)).clip(0, len(names) - 1).astype(int)]
dryn = new & (wet == 0); lay(dryn & (XX >= W0 - 32), 'grass_block'); lay(dryn & (away < 2.6), 'gravel', 'sand', 'grass_block', 'coarse_dirt'); lay(dryn & muddy & ((away < 7) | islet), 'mud', 'mud', 'muddy_mangrove_roots', 'moss_block', 'mud'); lay(dryn & muddy & (away >= 7) & (r1 < .4), 'mud', 'podzol', 'moss_block')
lay(flood & (fresh | (XX > 575)), 'sand', 'gravel', 'clay', 'gravel'); lay(flood & muddy & (fresh | (XX > 575)), 'mud', 'mud', 'clay', 'mud', 'mud')
trees = [t for t in trees if away[Z1 - t[2], X1 - t[0]] > 3 and not flood[Z1 - t[2], X1 - t[0]]]; low = np.where(new, 0, low)
for k in [k for k in plants if changed[k[1], k[0]]]: plants.pop(k)
room = np.where(wet > 0, wet - hgt, 0)

# ---------------------------------------------------------------- trees along the banks, mangroves further in
leafy = lambda x, z: 3 < x < W - 4 and wet[z-1:z+2, x-1:x+2].max() == 0 and not taken[z, x] and KIND[top[z, x]] in ('grass_block', 'podzol', 'coarse_dirt')
spots = collections.defaultdict(list)
def apart(x, z, gap):
    if any((x - a)**2 + (z - b)**2 < gap*gap for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in spots[x//12 + i, z//12 + j]): return False
    spots[x//12, z//12].append((x, z)); return True
for t in trees: spots[(X1 - t[0])//12, (Z1 - t[2])//12].append((X1 - t[0], Z1 - t[2]))
for _ in range(9000):
    x, z = E.randint(572, W - 6), E.randint(150, 460); d_ = away[z, x]
    if 1.5 < d_ < 33 and leafy(x, z) and grove[z, x] < E.uniform(.3, 1) + (d_ > 14)*.6 and E.random() < (.8 if d_ < 12 else .5) and (XX[z, x] > W0 - 24 or d_ < 13) and apart(x, z, 4.6 if d_ < 12 else 5.4): trees.append([wx_(x), G_(x, z) + 1, wz_(z), E.choices(('oak', 'birch', 'fancy'), (62, 18, 20))[0]])
blocks = {}; SOLID = ('mangrove_log', 'mangrove_wood', 'mangrove_roots', 'mossy_cobblestone', 'cobblestone', 'stone', 'andesite', 'moss_block')
def lay1(x, y, z, block):
    x, y, z = int(x), int(y), int(z)
    if not (2 < x < W - 2 and 2 < z < H - 2) or y <= hgt[z, x] or taken[z, x]: return
    if (x, y, z) not in blocks or blocks[x, y, z].startswith(('mangrove_leaves', 'vine')) and block in SOLID: blocks[x, y, z] = block
groves = 0
def mangrove(x, z, size):
    """A trunk that stands on stilts: roots bend outward and go down into the mud all round it."""
    g = G_(x, z); foot = max(g, SEA) + (2 if size < 2 else 3); high = foot + E.randint(3, 4) + size
    for y in range(foot, high + 1): lay1(x, y, z, 'mangrove_log')
    for y in range(g + 1, foot): lay1(x, y, z, 'mangrove_roots')
    for k in range(E.randint(4, 5) + size):
        a = k*6.283/(4.5 + size) + E.uniform(-.35, .35); r, y = 1., foot - (k % 2)
        while r < 5.5:
            i, j = round(x + math.cos(a)*r), round(z + math.sin(a)*r); drop_ = 1 if r < 2 else E.randint(1, 3)
            for _ in range(drop_): lay1(i, y, j, 'mangrove_roots'); y -= 1
            if y <= hgt[min(max(j, 0), H-1), min(max(i, 0), W-1)] + 1: lay1(i, y, j, 'mangrove_roots'); break
            r += .8
        else:
            while y > hgt[min(max(j, 0), H-1), min(max(i, 0), W-1)]: lay1(i, y, j, 'mangrove_roots'); y -= 1
    tips = [(x, high + 1, z, 2.4 + size*.45)]
    for k in range(1 + size):
        a, n = E.uniform(0, 6.283), E.randint(2, 2 + size); y = high - E.randint(0, 2)
        for r in range(1, n + 1): lay1(round(x + math.cos(a)*r), y + r//2, round(z + math.sin(a)*r), 'mangrove_wood')
        tips.append((round(x + math.cos(a)*n), y + n//2 + 1, round(z + math.sin(a)*n), 1.9 + size*.35))
    for cx, cy, cz, r in tips:
        R = math.ceil(r)
        for i in range(-R, R + 1):
            for k in range(-R, R + 1):
                for j in (-1, 0, 1, 2):
                    if i*i + k*k + (j*1.5)**2 < r*r*E.uniform(.75, 1.15): lay1(cx + i, cy + j, cz + k, 'mangrove_leaves')
    for _ in range(3 + size*2):                                                       # a few creepers hanging from the edge
        cx, cy, cz, r = E.choice(tips); dx, dz = E.choice(((1,0),(-1,0),(0,1),(0,-1))); i, k, y = cx, cz, cy
        while blocks.get((i, y, k)) == 'mangrove_leaves': i += dx; k += dz
        if blocks.get((i - dx, y, k - dz)) != 'mangrove_leaves': continue
        bit = {(1,0): 8, (-1,0): 2, (0,1): 1, (0,-1): 4}[(dx, dz)]                    # the side it holds on to, turned with the map
        for n in range(E.randint(2, 4)):
            if y - n > SEA and (i, y - n, k) not in blocks: lay1(i, y - n, k, f'vine:{bit}')
            else: break
for _ in range(14000):
    x, z = E.randint(815, W - 8), E.randint(200, 405); g_ = grove[z, x]; b_ = bay[z, x]
    ring = islet[z, x] or .86 < b_ < 1.22 or (b_ > 1 and away[z, x] < 9)
    if not ring or near_[z, x] < .93 or E.random() > g_ or room[z, x] > 3 or away[z, x] > 14 or not apart(x, z, 5.6 if b_ > .95 else 5): continue
    mangrove(x, z, E.choices((0, 1, 2), (30, 45, 25))[0]); groves += 1

# ---------------------------------------------------------------- mossy boulders
MOSSY = ('mossy_cobblestone', 'mossy_cobblestone', 'mossy_cobblestone', 'cobblestone', 'stone', 'andesite'); piles = []
def boulder(x, z, r, lid):
    if not room[int(z), int(x)]: return
    g = G_(x, z); ry = r*E.uniform(.75, 1.1); mix = E.sample(MOSSY, 3); R = math.ceil(r)
    for i in range(-R, R + 1):
        for k in range(-R, R + 1):
            for j in range(-3, math.ceil(ry) + 1):
                if (i/r)**2 + (k/r)**2 + (j/ry)**2 < E.uniform(.8, 1.12) and g + j + 1 <= lid and 0 <= int(x + i) < W and room[int(z + k), int(x + i)]:
                    crown = (i/r)**2 + (k/r)**2 + ((j + 1)/ry)**2 >= 1; lay1(x + i, g + j + 1, z + k, 'moss_block' if crown and E.random() < .28 else E.choice(mix) if E.random() < .8 else 'mossy_cobblestone')
def pile(x, z, n, big_, lid=SEA - 2, spread_=4.5):
    piles.append((x, z))
    for _ in range(n): boulder(x + E.gauss(0, spread_), z + E.gauss(0, spread_*.8), E.uniform(1.1, big_), lid)
clear_, mouths_, big_l = wide(clear), wide(mouths), wide(big) & ~flood; mids = [(a, b) for a, b in trunks]
far_from = lambda x, z, gap, pts: all((x - a)**2 + (z - b)**2 > gap*gap for a, b in pts)
for want_, lo, hi, n, gap in ((17, 4, 9, (5, 8), 30), (9, 10, 17, (5, 9), 34), (6, 3, 5, (4, 6), 26)):
    for _ in range(4000):
        x, z = E.randint(60, 560), E.randint(415, 690)
        if big_l[z, x] and lo <= room[z, x] <= hi and not taken[z-4:z+5, x-4:x+5].any() and not clear_[z, x] and not mouths_[z, x] and far_from(x, z, 11, mids) and far_from(x, z, gap, piles) and math.hypot(x - 341, z - 541) > 12: pile(x, z, E.randint(*n), 3.1 if lo > 3 else 2.3); want_ -= 1
        if not want_: break
lake_piles = len(piles)
for _ in range(400):                                                                  # single stones between them
    x, z = E.randint(60, 560), E.randint(415, 690)
    if big_l[z, x] and 3 <= room[z, x] <= 12 and not taken[z-3:z+4, x-3:x+4].any() and not clear_[z, x] and far_from(x, z, 6, mids) and E.random() < .28: boulder(x, z, E.uniform(1.1, 1.9), SEA - 2)
for _ in range(6000):                                                                 # the river: heads of the islands and the runs between
    x, z = E.randint(585, 905), E.randint(236, 350)
    if flood[z, x] and bay[z, x] > 1 and room[z, x] >= 2 and E.random() < 1.1 - grove[z, x]*.75 and far_from(x, z, 13, piles): edge_ = near_[z, x] > .7; pile(x, z, E.randint(3, 6), 2.2, SEA + 1 if edge_ else SEA - 2, 2.6)

# ---------------------------------------------------------------- water plants
trunkside = {(a + i, b + j) for a, b in trunks for i in (-1, 0, 1) for j in (-1, 0, 1)}; count = collections.Counter()
free_ = lambda x, z: not taken[z, x] and not chute[z, x] and (x, hgt[z, x] + 1, z) not in blocks and (x, z) not in trunkside
def grass_(x, z, share=.35):
    if room[z, x] >= 3 and E.random() < share: plants[(x, z, 'g')] = [wx_(x), G_(x, z) + 1, wz_(z), 2, 'seagrass']
    else: plants[(x, z, 'g')] = [wx_(x), G_(x, z) + 1, wz_(z), 1, 'seagrass']
kelp_ = lambda x, z, n: plants.__setitem__((x, z, 'g'), [wx_(x), G_(x, z) + 1, wz_(z), int(n), 'kelp'])
m = np.pad(ell_isle, ((0, 0), (0, W - W0)), constant_values=99.); gate = np.hypot(XX - 341, YY - 541)      # round the island by the gate, most of all on that side
for z, x in np.argwhere((((m > 1) & (m < 2.2)) | (gate < 19)) & big_l & (room >= 3)):
    p = max((.84 if m[z, x] < 1.65 else .30) if m[z, x] < 2.2 else 0, .55*(gate[z, x] < 19))
    if free_(x, z) and not clear_[z, x] and not (abs(z - 541) < 3 and gate[z, x] < 9) and E.random() < p: r_ = int(room[z, x]); kelp_(x, z, max(2, min(r_ - 1, 13, round(r_*E.uniform(.5, 1))))); count['kelp by the gate'] += 1
for _ in range(60):                                                                   # pads in the lagoon, in patches
    x, z = E.randint(850, W - 20), E.randint(225, 380)
    if bay[z, x] < .97 and room[z, x] and near_[z, x] > .6:
        for _ in range(E.randint(14, 34)):
            a, b = int(x + E.gauss(0, 3.2)), int(z + E.gauss(0, 3.2))
            if flood[b, a] and 1 <= room[b, a] <= 4 and not any((a, SEA + 1 - q, b) in blocks for q in (0, 1)): plants[(a, b, 'p')] = [wx_(a), SEA + 1, wz_(b), 1, 'waterlily']
cl = noise(6, 1) + .5; cl2 = noise(15, 1) + .5
for z, x in np.argwhere(flood & (XX > 580) & (room >= 1)):
    if free_(x, z) and E.random() < (.34 if grove[z, x] > .5 else .16)*(cl[z, x] > .45)*(1.7 if cl2[z, x] > .55 else .6): grass_(x, z)
# everywhere else the meadows run out little by little instead of stopping at a line
def soft(a, r):
    for _ in range(2):
        for ax_ in (0, 1): c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax_ else (0, 0) for i in (0, 1)]), ax_); a = (np.take(c, range(2*r + 1, c.shape[ax_]), ax_) - np.take(c, range(0, c.shape[ax_] - 2*r - 1), ax_))/(2*r + 1)
    return a
has = np.zeros((H, W)); 
for a, b, k in plants: has[b, a] = max(has[b, a], k == 'g')
seen = np.maximum(soft((wet > 0)*1., 4), .15); D = np.maximum(soft(has, 4)/seen*.85, soft(has, 9)/np.maximum(soft((wet > 0)*1., 9), .15)*.9); fade = np.interp(room, [1, 9, 13, 16], [1, 1, .45, 0])
for z, x in np.argwhere((big_l | wide(far_up)) & (room > 0) & (has == 0)):
    p = min(.62, D[z, x]*1.15)*(.45 + .9*cl[z, x]) + (.09 if room[z, x] <= 7 else .025)*(cl2[z, x] > .42)
    if E.random() < p*fade[z, x] and free_(x, z) and not mouths_[z, x]: grass_(x, z, .3); count['blended in'] += 1
# stems: most pads have a strand of kelp under them that ends a block below
for a, b, k in list(plants):
    if k == 'p' and room[b, a] >= 2 and (a, b) not in trunkside and (a, hgt[b, a] + 1, b) not in blocks and E.random() < .7: r_ = int(room[b, a]); kelp_(a, b, r_ - 1 if E.random() < .8 else E.randint(1, r_ - 1)); count['stems'] += 1
weeds = list(plants.values())
for z, x in np.argwhere(new & (wet == 0) & (low == 0) & np.isin(top, (0, 6)) & ~taken):
    if E.random() < .24: low[z, x] = 1 if E.random() < .8 else 2
# blocks for the builder, one list for each kind; and which fish belong in the new water
GROVE = collections.defaultdict(list)
for (x, y, z), k in blocks.items(): GROVE[k] += [wx_(x), y, wz_(z)]
zone = lambda x0, z0, x1, z1, kinds: [wx_(x1), wz_(z1), wx_(x0), wz_(z0), kinds]
WATERS = [zone(588, 232, 858, 352, ['gd', 'gm']), zone(859, 205, 1100, 395, ['pb', 'gd', 'gm'])]
print('east: water', int(fresh.sum()), 'mangroves', groves, 'piles in the lake', lake_piles, 'in the river', len(piles) - lake_piles, 'blocks', {k: len(v)//3 for k, v in GROVE.items() if 'vine' not in k}, dict(count), 'lagoon depth', round(float(room[(bay < 1) & flood].mean()), 1), 'river', round(float(room[(near_ < 1) & (bay > 1)].mean()), 1), int(room[flood].max()))
bad = sum(int(((wet > 0) & (np.roll(wet, s, (0, 1)) > 0) & (wet > np.roll(wet, s, (0, 1))) & ~chute).sum()) for s in ((0,1),(1,0),(0,-1),(-1,0))); print('springs beside lower water:', bad)
