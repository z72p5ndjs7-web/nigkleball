#!/usr/bin/env python3
"""The clear bags koi farms carry their fish in, with the koi inside: one that hangs from the hand for small and middling fish,
and for the large ones a long bag of two blocks, lying across both arms.

The bags share one picture with the koi, in the rows gen_koi.py leaves free, so that every marking needs only the picture it already has.
Their film and water are drawn as loose pixels with clear ones between: the game draws held models either solid or not at all.
Run after gen_koi.py. Units as there: 1 = one model pixel of a fish 48 long, which faces -Z.
"""
import json
import numpy as np
from plates import *
import gen_koi as K

ROW = 457                                            # first free row of the koi's picture
ATLAS = Atlas(256, 512 - ROW); _rnd = np.random.RandomState(7).rand(97, 89)
def bag(px): m = Model(256, 512 - ROW, px); m.atlas = ATLAS; m.lap = 0, 0; return m
def quad(m, a, b, c, d, paint, middle, mirror, grow=.25):
    """A plate over a, b (above) and c, d (below); what it leaves over at slanting sides is no matter in film this loose. `mirror`: also on the other side (-X)."""
    mid = (a + b + c + d) / 4; up = (a + b) - (c + d); tall = np.linalg.norm(up) / 2; along = (b + d) - (a + c); up = unit(up); along = unit(along - up*(along @ up)); n = unit(np.cross(up, along))
    if n @ (mid - middle) < 0: n = -n
    wide = max(np.linalg.norm(a - b), np.linalg.norm(c - d)); ATLAS.begin(); m.plate('bag', mid, up, n, wide + grow, tall + .02, paint, 'bag' if mirror else None, lined=True, twin=True); ATLAS.begin()
def pixels(m, P, u, v): i, j = np.floor(u*m.px + 200).astype(int), np.floor(v*m.px + 90).astype(int); return i, j, _rnd[i % 97, j % 89]
class Film:
    """Colours put on clear film, one over the other."""
    def __init__(self, shape): self.col = solid(shape, (214, 238, 242)); self.on = np.zeros(shape, bool)
    def put(self, where, rgb): self.col = np.where(where[..., None], np.array(rgb, float), self.col); self.on |= where
    def done(self): return rgba(self.col, self.on)
AQUA, PALE, LINE, DEEP, WHITE = (134, 202, 217), (224, 242, 246), (236, 252, 253), (112, 180, 198), (255, 255, 255)
cord = lambda axis: lambda P: rgba(np.where((np.floor(P[..., axis]*2) % 2 == 0)[..., None], (38, 92, 178), (74, 136, 218)), np.ones(P.shape[:2], bool))

# ---------------------------------------------------------------- the bag that hangs from the hand, by its knot
B = bag(1.05); MID = 4.0; FLOOR, WATER, SHOULDER, NECK, BAND, TIP = -4.5, 22.5, 29., 40.5, 43., 53.; GRIP = np.array([0, BAND, MID]); B.bone('bag', None, GRIP)
girth = curve([(FLOOR, .74), (FLOOR + 2.2, .92), (3, 1), (SHOULDER - 2, 1), (34, .80), (37.5, .46), (NECK, .17), (BAND, .15), (47, .26), (TIP, .50)])
def around(y):
    """The bag seen from above at height y: eight corners, from the middle of one broad side on."""
    k = girth(y); return [np.array([x*k, y, MID + z*k]) for x, z in ((12.5, -15), (12.5, 15), (5.5, 27), (-5.5, 27), (-12.5, 15), (-12.5, -15), (-5.5, -27), (5.5, -27))]
def film(side):
    """`side` counts round the bag; 0 and 4 are the broad ones, 2 and 6 the narrow ones."""
    broad, narrow = side % 4 == 0, side % 4 == 2; half = 15 if broad else 5.5 if narrow else 6.9
    def paint(P):
        y = P[..., 1]; k = girth(y); a, b = around(0)[side], around(0)[(side + 1) % 8]; d = unit(b - a); u = (P - (a + b)/2 * [0, 1, 0] - [(a + b)[0]/2, 0, MID]) @ d if broad or narrow else P @ d - np.median(P @ d)
        i, j, r = pixels(B, P, u, y); f = Film(y.shape); put = f.put; wet = y < WATER; out = np.abs(u) / half
        # few pixels where one looks at the koi, more toward the edges and the bottom
        put(wet & ((i + 2*j) % 5 == 0) & (r < (.10 + .8*np.clip((out - .55) / .4, 0, 1) + .7*np.clip((4 - y) / 5, 0, 1) if broad else .9 if narrow else .62)), AQUA)
        put(~wet & (y < SHOULDER + 3) & ((i + 3*j) % 7 == 0) & (r < (.12 + .6*(out > .8) if broad else .9 if narrow else .5)), PALE)
        put(np.abs(y - WATER) < .5, LINE); put((np.abs(y - WATER + 1) < .5) & (r < .6), (150, 212, 224))      # water line
        put((np.abs(y - WATER + 2.2) < .9) & (r > .93), WHITE)                                                     # bubbles
        if broad:                                    # light on the tight film
            put((np.abs(u + 13 - .05*(y - 12)) < .5) & (y > 3) & (y < 27) & (np.abs(y - 18) > 1.2), WHITE); put((np.abs(u + 11.4 - .05*(y - 12)) < .5) & (y > 20) & (y < 27), WHITE); put((np.abs(u - 13.2) < .5) & (y > 2) & (y < 10), LINE)
        put((y < FLOOR + 1.1) & (r < .8), DEEP)                                                                     # the seam it stands on
        fold = np.abs(((u / k + 2.2) / 4.6) % 1 - .5) < .10 / np.maximum(k, .2)                                     # folds that run together into the neck
        put((y > SHOULDER + 1) & (y < NECK) & fold, (238, 248, 250)); put((y > SHOULDER + 1) & (y < NECK) & ~fold & (r < .16), (170, 208, 218))
        put((y >= NECK) & (y < BAND + .2), (226, 240, 243)); put((y >= BAND) & ~fold & (r < .55), (206, 228, 234)); put((y >= BAND) & fold, (244, 251, 252))
        return f.done()
    return paint
for lo, hi in ((FLOOR, 1.5), (1.5, SHOULDER - 1), (SHOULDER - 1, 35), (35, NECK), (NECK, BAND), (BAND, 47.5), (47.5, TIP)):
    top, low = around(hi), around(lo)
    for s in (0, 1, 2, 6, 7): quad(B, top[s], top[(s + 1) % 8], low[s], low[(s + 1) % 8], film(s), np.array([0, (lo + hi)/2, MID]), s not in (2, 6))
def pool(m, half_x, half_z, mid):
    def paint(P): i, j, r = pixels(m, P, P[..., 0], P[..., 2]); rim = np.hypot(P[..., 0] / half_x, (P[..., 2] - mid) / half_z); return rgba(np.where((r > .88)[..., None], (246, 254, 254), (150, 212, 224)), (rim < 1) & (((i + 2*j) % 5 == 0) | (r > .955)))
    return paint
ATLAS.begin(); B.plate('bag', [0, WATER, MID], [0, 0, -1], [0, 1, 0], 25, 54, pool(B, 12.5, 27, MID), lined=True, px=.7)
ATLAS.begin(); B.plate('bag', [0, FLOOR, MID], [0, 0, -1], [0, 1, 0], 18, 40, lambda P: rgba(solid(P.shape[:2], (126, 190, 206)), (np.floor(P[..., 0] + 99) + 2*np.floor(P[..., 2] + 99)) % 4 == 0), lined=True, px=.5)
ATLAS.begin(); B.box('bag', [0, (NECK + BAND)/2 + .2, MID], 4.6, 2.2, 8.9, cord(1), px=.8)

# ---------------------------------------------------------------- the long bag: lies along the koi, tied behind its tail
L = bag(.78); HEAD, TAIL, TIE, END = -38., 34., 43.5, 55.; LEVEL, HIGH = 17.5, 10.5; HEART = np.array([0, HIGH, (HEAD + END)/2]); L.bone('bag', None, HEART); LONG = END - HEAD
thick = curve([(HEAD, .42), (HEAD + 3, .80), (HEAD + 8, 1), (TAIL - 4, 1), (TAIL + 2, .80), (TAIL + 6, .40), (TIE - 1.5, .17), (TIE + 1, .16), (TIE + 5, .32), (END, .56)])
def across(z):
    """The bag seen from the front at z: eight corners, from the lower one on the right side on. Flat underneath, where it rests on the arms; its neck rises a little."""
    k = thick(z); c = HIGH + 5*np.clip((z - TAIL) / (TIE - TAIL), 0, 1); return [np.array([x*k, c + y*k, z]) for x, y in ((12.5, -6), (12.5, 6), (6, 12.8), (-6, 12.8), (-12.5, 6), (-12.5, -6), (-7, -12), (7, -12))]
def wrap_(side):
    """`side` counts round the bag: 0 the flank, 1 above it, 2 the top, 6 the bottom, 7 between that and the flank."""
    def paint(P):
        z, y = P[..., 2], P[..., 1]; u = P[..., 0] if side in (2, 6) else y; i, j, r = pixels(L, P, u, z); f = Film(z.shape); put = f.put; wet = (y < LEVEL) & (z < TIE - 2); body = z < TAIL + 1; ends = np.clip((HEAD + 9 - z) / 7, 0, 1) + np.clip((z - TAIL + 6) / 6, 0, 1)
        put(wet & ((i + 2*j) % 5 == 0) & (r < ({0: .10, 7: .45, 6: .9}.get(side, .2) + .8*ends)), AQUA); put(~wet & body & ((i + 3*j) % 7 == 0) & (r < .22 + .7*ends), PALE)
        if side in (0, 1): put((np.abs(y - LEVEL) < .55) & (z < TIE - 3), LINE); put((np.abs(y - LEVEL + 1.3) < .6) & (r > .90) & body, WHITE)
        if side == 1: put((np.abs(y - 20.6) < .55) & (z > -24) & (z < 20) & (np.abs(z - 8) > 1.6), WHITE)          # light on the tight film
        if side == 0: put((np.abs(y - 6.6) < .5) & (z > 18) & (z < 30), LINE); put((np.abs(y - 13.6) < .5) & (z > -33) & (z < -24), WHITE)
        if side == 6: put((np.abs(z - HEAD) < 1.2) & (r < .8), DEEP)
        turn = np.arctan2(P[..., 0], y - HIGH - 5*np.clip((z - TAIL) / (TIE - TAIL), 0, 1)) * 2.55; fold = np.abs((turn + .25) % 1 - .5) < .16
        back = z > TAIL + 1; put(back & (z < TIE - 1) & fold, (238, 248, 250)); put(back & (z < TIE - 1) & ~fold & (r < .22), (170, 208, 218))
        put((z >= TIE - 1.6) & (z < TIE + 1.4), (226, 240, 243)); put((z >= TIE + 1) & ~fold & (r < .55), (206, 228, 234)); put((z >= TIE + 1) & fold, (244, 251, 252))
        return f.done()
    return paint
for lo, hi in ((HEAD, HEAD + 5), (HEAD + 5, TAIL - 2), (TAIL - 2, TAIL + 4), (TAIL + 4, TIE - 1.5), (TIE - 1.5, TIE + 1), (TIE + 1, TIE + 6), (TIE + 6, END)):
    top, low = across(hi), across(lo)
    for s in (0, 1, 2, 6, 7): quad(L, top[s], top[(s + 1) % 8], low[s], low[(s + 1) % 8], wrap_(s), (top[0] + top[5] + low[0] + low[5])/4 + [0, 2, 0], s not in (2, 6))
ATLAS.begin(); L.plate('bag', [0, LEVEL, (HEAD + TAIL)/2 + 1], [1, 0, 0], [0, 1, 0], TAIL - HEAD + 4, 23, pool(L, 11.5, (TAIL - HEAD)/2 + 2, (HEAD + TAIL)/2 + 1), lined=True, px=.7)
ATLAS.begin(); L.plate('bag', [0, HIGH, HEAD], [0, 1, 0], [0, 0, -1], 10.5, 10.5, lambda P: rgba(solid(P.shape[:2], DEEP), (np.floor(P[..., 0] + 99) + 2*np.floor(P[..., 1] + 99)) % 4 == 0), lined=True, px=.8)
ATLAS.begin(); L.box('bag', [0, HIGH + 5, TIE], 4.9, 4.9, 2.2, cord(2), px=.8)

# ---------------------------------------------------------------- how the koi moves in there, and how the bag is held
a = K.wave(.5, [1.2, 2.0, 3.0, 4.0, 4.8, 9, 11], 40, 1.2, 1.0); K.gape(a, (3.4, .8, 0, 3.4), (4, .8, 120, 4)); K.whiskers(a, .5, 4)
for b, k in zip(['head'] + K.SPINE, [-3, 2, 3, 4, 4, 4, 5, 4]): a[b]['rotation'][1] = f"{k} + {a[b]['rotation'][1]}"                          # bent a little to fit
K.scull(a, .7, 9, 9, 7, -26, 4); K.pair(a, 'pelvic', y=-8, z=K.S(5, .5, 40)); K.fins(a, .62, .9, 2, .5)
a['root'] = {'rotation': [K.S(1.2, .23), 0, K.S(1.6, .31, 40)], 'position': [0, K.S(.35, .27, 60), 0]}
PRE = 'koi_'; named = lambda bones: {PRE + b: v for b, v in bones.items()}           # a bone called like one of the player's (body, head, root) would be pinned to the player
HELD = {**named(a), 'fish': {'rotation': [0, 0, 26], 'scale': ['variable.fit'] * 3}}
SWAY = {'rotation': [K.S(.8, .31), 0, K.S(1.1, .23, 30)]}                            # a bag in the hand is never quite still
# The three sizes: which bag, how large it is drawn, and how much of it the koi fills. The long one comes out at two blocks in the hand of a player, who is drawn at 15/16
SIZES = [('', .185, .62), ('', .235, .85), ('_long', round(32 / .9375 / LONG, 4), 1.0)]
def line(pose):
    """The pose with its offset written as a line through the two bags that hang."""
    (r, p), (_, q) = pose(.185), pose(.235); return {'rotation': r, 'position': [f'{m:.2f} + (variable.bag - 0.185) * {(n - m)/.05:.1f}' for m, n in zip(p, q)], 'scale': ['variable.bag'] * 3}
VIEW, where = facing([-.95, 0, -.30], [.02, 1, .13]), lambda k: [7.0 + 14*(k - .185), EYE_Y + .2 + 34*(k - .185), -17.0 - 35*(k - .185)]      # where the knot is in first person: right, up, toward the viewer
AWAY, hand = facing([.35, 0, .94], [.10, 1, 0]), lambda k: [6.6 + 8*(k - .185), 13.7, -4.6]                                                       # third person: beside the leg, the koi's back turned outward
FP = line(lambda k: hold(*FIRST_PERSON, VIEW, where(k))); TP = line(lambda k: hold([-20, 0, 0], [0, 0, 0], np.eye(3), AWAY, hand(k)))
# the long one: its middle, in first person low in front of the viewer; in third person on both forearms, which main.js has the player hold out
VIEW2, WHERE2, ARMS, ACROSS, LAP = facing([-.90, .05, -.43], [.05, 1, .22]), [2.5, EYE_Y - 7.5, -24.], [-52, -12, 0], facing([1, .03, 0], [0, 1, 0]), [0, 20.4, -9.6]
still = lambda p: {'rotation': p[0], 'position': p[1], 'scale': ['variable.bag'] * 3}
FP2, TP2 = still(hold(*FIRST_PERSON, VIEW2, WHERE2)), still(hold(ARMS, [0, 0, 0], np.eye(3), ACROSS, LAP))
CARRY = {b: K.rot(*[f'variable.is_first_person ? 0 : {v} - this' for v in (ARMS[0], ARMS[1]*k, 0)]) for b, k in (('rightarm', 1), ('leftarm', -1))}      # whatever the walk would do with them

def bagged(koi, m, ident, bottom=None):
    """Bag and koi as one held model. What the bag is held by (its bone) is brought to the hand, which meets held models at y 24. With `bottom`, the height of its underside, the model of one that stands on the ground."""
    grip = m.bones['bag']['pivot']; shift = (0, 24 - grip[1] if bottom is None else -bottom, -grip[2]); s = lambda p: [round(float(a) + b, 3) + 0. for a, b in zip(p, shift)]
    wrap = [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}, {'name': 'grip', 'parent': 'hand', 'pivot': [0, 24, 0]}]
    if bottom is not None: wrap = [{'name': 'ground', 'pivot': [0, 0, 0]}]
    out = m.geometry(ident, shift, wrap, (5, 5, [0, 1, 0])); out['description'] |= {'texture_width': 256, 'texture_height': 512}
    out['bones'].append({'name': 'fish', 'parent': 'bag', 'pivot': s([0, K.Y0, MID])})
    for b in koi['bones']: out['bones'].append({**b, 'name': PRE + b['name'], 'parent': PRE + b['parent'] if 'parent' in b else 'fish', 'pivot': s(b['pivot']), **({'cubes': [{**c, 'origin': s(c['origin']), 'pivot': s(c['pivot'])} for c in b['cubes']]} if 'cubes' in b else {})})
    return out

if __name__ == '__main__':
    used = ATLAS.pack()
    for c in (c for b in ATLAS.blocks for c in b):
        for face, _ in c['faces']: face['uv'][1] = round(face['uv'][1] + ROW, 2)
    img = np.zeros((512, 256, 4), np.uint8); img[ROW:] = ATLAS.image(); write_png('art/koi/bag.png', img, ROOT)
    plain, turned = json.load(open(f'{RP}/models/entity/koi.geo.json'))['minecraft:geometry']
    need = max(f['uv'][1] + max(f['uv_size'][1], 0) for b in plain['bones'] for c in b.get('cubes', ()) for f in c['uv'].values()); assert need < ROW - 1, need
    write_geo('models/entity/koi_bagged.geo.json', *(bagged(koi, m, f'geometry.koi_bagged{long}{way}') for long, m in (('', B), ('_long', L)) for koi, way in ((plain, ''), (turned, '_turned'))))
    write_geo('models/entity/koi_bag_standing.geo.json', *(bagged(koi, m, f'geometry.koi_bag_standing{long}{way}', low) for long, m, low in (('', B, FLOOR), ('_long', L, HIGH - 12.8)) for koi, way in ((plain, ''), (turned, '_turned'))))
    write_json('animations/koi_bagged.animation.json', {'format_version': '1.8.0', 'animations': {'animation.koi.bagged': {'loop': True, 'bones': HELD}, 'animation.koi.bagged_young': {'loop': True, 'bones': named(K.A['young'][0])},
        'animation.koi.bagged_first_person': {'loop': True, 'bones': {'grip': FP, 'bag': SWAY}}, 'animation.koi.bagged_third_person': {'loop': True, 'bones': {'grip': TP, 'bag': SWAY}},
        'animation.koi.bagged_long_first_person': {'loop': True, 'bones': {'grip': FP2, 'bag': SWAY}}, 'animation.koi.bagged_long_third_person': {'loop': True, 'bones': {'grip': TP2, 'bag': SWAY}},
        'animation.koi.player_carry': {'loop': True, 'bones': CARRY}, 'animation.koi.player_rest': {'loop': True, 'bones': {'rightarm': K.rot()}}}})
    print('bag pieces', B.pieces(), L.pieces(), 'texture rows', used, '/', 512 - ROW)
