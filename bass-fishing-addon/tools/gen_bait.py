#!/usr/bin/env python3
"""The small fish that swim in schools: golden shiner and minnow. Geometry, skins and shared animations.

Same units as gen_fish.py: t = distance behind the snout, 48 = whole fish, nose toward -Z.
Fewer pieces than the big fish, since a school shows many at once.
"""
import math
import numpy as np
from plates import *

Z0, Y0 = -20.0, 8.0
JOINTS = [12.0, 19.5, 26.5, 33.0, 39.0]
SEG = ['body', 'spine1', 'spine2', 'spine3']
KINDS = {
    'golden_shiner': dict(
        top=[(0,.1),(.7,1.0),(2.2,2.0),(4.5,3.0),(9,5.0),(14,6.7),(19,7.3),(24,6.8),(29,5.2),(34,3.4),(37,2.6),(39,2.45),(41,2.8)],
        bot=[(0,-.7),(.7,-1.5),(2.2,-2.5),(4.5,-3.6),(9,-5.5),(14,-6.9),(19,-7.4),(24,-6.7),(29,-4.9),(34,-3.0),(37,-2.25),(39,-2.1),(41,-2.5)],
        wid=[(0,.5),(.7,1.0),(2.2,1.65),(4.5,2.2),(9,2.8),(15,3.1),(21,2.8),(28,2.0),(34,1.2),(38,.8),(41,.35)],
        eye=(4.6, .75, 1.35), iris=(232, 206, 112), gill=11.2,
        h=[-1,-.72,-.42,-.1,.2,.46,.66,.84,1],
        c=[[250,248,236],[246,240,214],[240,228,176],[234,214,138],[222,196,112],[192,168,92],[146,132,72],[106,100,56],[78,76,46]],
        fin=(226,166,70), ray=(168,106,36), tip=(240,200,120), scale=1.35,
        dorsal=[(20.2,5),(20.6,8.2),(22.4,11.6),(23.6,12.0),(25.2,10.2),(27.6,8.0),(28.4,6.2),(27.6,4)],
        anal=[(25.4,-4),(25.6,-6.6),(27.2,-9.9),(28.2,-10.1),(30.4,-7.3),(33.6,-5.0),(35.6,-3.6),(35.0,-1.6)]),
    'baitfish_minnow': dict(
        top=[(0,.35),(.7,1.15),(2.2,2.05),(5,3.1),(10,4.15),(16,4.75),(21,4.7),(27,3.9),(33,2.8),(37,2.15),(39,2.0),(41,2.3)],
        bot=[(0,-.75),(.7,-1.4),(2.2,-2.1),(5,-3.05),(10,-4.0),(16,-4.6),(22,-4.3),(28,-3.2),(33,-2.4),(37,-1.85),(39,-1.75),(41,-2.1)],
        wid=[(0,.6),(.7,1.1),(2.2,1.75),(5,2.35),(10,2.8),(16,2.95),(22,2.6),(28,1.95),(34,1.2),(38,.8),(41,.35)],
        eye=(4.5, .55, 1.25), iris=(226, 222, 196), gill=10.8,
        h=[-1,-.7,-.4,-.14,.14,.34,.5,.72,1],
        c=[[250,250,246],[244,245,240],[232,236,234],[214,222,222],[206,212,196],[190,190,140],[136,140,84],[98,106,62],[72,80,50]],
        fin=(206,206,178), ray=(140,140,112), tip=(228,228,208), scale=.95,
        dorsal=[(19.4,3),(19.8,5.6),(21.4,8.5),(22.6,8.9),(24.2,7.7),(26.2,5.8),(26.8,4.3),(26,2.4)],
        anal=[(26.6,-2.4),(26.8,-4.2),(28.2,-6.7),(29.2,-6.9),(30.8,-5.4),(32.4,-3.6),(32.4,-2.4),(31.6,-1)])}
def inside(t, y, poly):
    ok = np.zeros(t.shape, bool)
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if y0 != y1: ok ^= ((y0 > y) != (y1 > y)) & (t < (x1 - x0)*(y - y0)/(y1 - y0) + x0)
    return ok
CAUDAL = [(38.2,-1.7),(40.4,-2.7),(43,-4.9),(46,-7.0),(48,-7.6),(47.4,-5.4),(45.4,-2.6),(43.7,.1),(45.4,2.9),(47.4,5.8),(48,8.0),(46,7.4),(43,5.2),(40.4,3.0),(38.2,2.0)]

def build(name, K):
    SHINER = name == 'golden_shiner'
    top, bot, wid = curve(K['top']), curve(K['bot']), curve(K['wid'])
    M = Model(256, 128, 3.6); at = lambda t, y=0., x=0.: np.array([x, Y0 + y, Z0 + t]); ty = lambda P: (P[...,2] - Z0, P[...,1] - Y0)
    def ring(t, phi):
        s, c = math.sin(phi), math.cos(phi); y = float(top(t)) if c >= 0 else -float(bot(t))
        return np.array([float(wid(t))*abs(s)**.9, y*np.sign(c)*abs(c)**.96 + Y0, t + Z0])
    et, ey, er = K['eye']; col_h = np.array(K['c'], float)
    def skin(P):
        t, y = ty(P); hn = np.clip(np.where(y >= 0, y/np.maximum(top(t), .3), y/np.minimum(bot(t), -.3)*-1), -1, 1); body = step(K['gill'] - .3, K['gill'] + .8, t)
        hw = hn + (fbm(t*.5, y*.5) - .5)*.10
        col = np.stack([np.interp(hw, K['h'], col_h[:,k]) for k in range(3)], -1)
        # each scale has a bright middle and a darker rim, so the side glitters
        a = t/K['scale']; b = (y + 40)/(K['scale']*.86); row = np.floor(b); r = np.hypot((a + .5*(row % 2)) % 1 - .5, b % 1 - .5); side = 1 - step(.72, .95, np.abs(hn))
        glint = noise(np.floor(a + .5*(row % 2))*.93 + 2, row*.87)
        col = col * (1 + body*side*(.13*(1 - step(.12, .40, r)) - .20*step(.40, .60, r) + (glint - .5)*.24))[..., None]
        if SHINER:
            line = .30 - 1.05*np.sin(np.clip((t - 11)/28, 0, 1)*math.pi)*.62                      # the lateral line sags toward the belly
            col = mix(col, (150, 126, 62), np.exp(-((hn - line)/.055)**2)*body*.55)
            col = mix(col, (255, 246, 206), np.exp(-((hn - .02)/.20)**2)*body*step(.45, .7, fbm(t*.35 + 5, y*.4))*.55)
        else:
            wob = .025*np.sin(t*1.7) + (noise(t*2.4, y*2) - .5)*.07
            col = mix(col, (240, 226, 150), np.exp(-((hn - .36)/.09)**2)*step(6, 10, t)*.60)       # gold thread above
            col = mix(col, (34, 40, 48), (1 - step(.09, .17, np.abs(hn - .13 + wob)))*step(-.5, 1.5, t)*.92)    # dark stripe from snout to tail
            col = mix(col, (34, 40, 48), (1 - step(.7, 1.5, np.hypot(t - 39.2, y - .1)))*.9)
        head = 1 - body
        col = mix(col, (250, 246, 226) if SHINER else (240, 242, 240), head*(1 - step(-.15, .15, hn))*.55)
        te = K['gill'] - .045*(y + .6)**2                                                       # gill cover
        col = mix(col, (112, 98, 60) if SHINER else (96, 102, 92), np.exp(-((t - te)/.26)**2)*(1 - step(.45, .7, hn))*step(-.95, -.7, hn)*.85)
        col = mix(col, (255, 252, 236), np.exp(-((t - te + 1.3)/.75)**2)*np.exp(-((hn + .12)/.4)**2)*.55)
        m = -.15 - .52*t                                                                         # small mouth, turned up
        col = mix(col, (84, 66, 50), (1 - step(.12, .30, np.abs(y - m)))*(1 - step(2.2, 2.7, t))*.85)
        return rgba(np.clip(col, 0, 255), np.ones(t.shape, bool))
    M.bone('root', None, at(20)); M.bone('body', 'root', at(14)); M.bone('head', 'body', at(12))
    for n, p, t in zip(SEG[1:], SEG, JOINTS[1:]): M.bone(n, p, at(t, .2))
    M.bone('tail', 'spine3', at(39, .2))
    full = lambda t: np.linspace(0, math.pi, 8)
    M.tube('head', ring, [.05, .8, 2.3, 4.6, 7.4, 9.8, 12.0], full, skin, (0, .5))
    M.plate('head', at(.07, -.3), [0,1,0], [0,0,-1], 1.0, 1.0, skin)
    for n, a, b in zip(SEG, JOINTS, JOINTS[1:]): M.tube(n, ring, np.linspace(a, b, 4), full, skin, (.5, .7))
    for lo, hi in ((0, math.pi/2), (math.pi/2, math.pi)): M.patch('spine3', [ring(39, lo), ring(40.8, lo) - [0,.8*(lo == 0),0], ring(39, hi), ring(40.8, hi) + [0,.8*(lo > 0),0]], skin, 'spine3')
    # big round eye
    lim = float(top(et)); c = np.array([float(wid(et))*(1 - (ey/lim)**2)**.45, Y0 + ey, Z0 + et]); n = unit(np.array([1, .06, -.22])); up = unit(np.array([0,1.,0]) - n*n[1]); fw = np.cross(up, n); fw = fw*np.sign(fw[2])
    def eye(P):
        a, b = (P - c)@fw, (P - c)@up; d = np.hypot(a, b)/er; col = mix(solid(d.shape, K['iris']), np.array(K['iris'])*.62, step(.0, .8, b/er))
        col = np.where((d > .88)[..., None], (70, 66, 48), col); col = np.where((d < .54)[..., None], (10, 11, 13), col)
        return rgba(np.where((np.hypot(a + .24*er, b - .28*er) < .2*er)[..., None], (246, 250, 248), col), d < 1)
    M.plate('head', c + n*.22, up, n, er*2.15, er*2.15, eye, 'head', px=7)
    def fin(poly, root, slant=.55, seed=0):
        def f(P):
            t, y = ty(P); h = np.abs(y - root(t)); col = mix(solid(t.shape, K['fin']), K['tip'], step(.4, 4.2, h)*.8); k = (t - h*slant)/.95
            return rgba(mix(col, K['ray'], step(.45, 1, np.abs((k % 1) - .5)*2)*.55), inside(t, y, poly))
        return f
    def caudal(P):
        t, y = ty(P); k = (y - .15)/(1.9 + np.maximum(t - 38.4, 0)*.62)*6; s = (t - 38.4)/9.6
        col = mix(solid(t.shape, np.array(K['fin'])*.94), K['tip'], step(.1, .9, s)); col = mix(col, K['ray'], step(.4, 1, np.abs((k % 1) - .5)*2)*.60)
        if not SHINER: col = mix(col, (34, 40, 48), (1 - step(.5, 1.7, np.hypot((t - 39.6)*.8, y - .1)))*.9)
        return rgba(mix(col, np.array(K['ray'])*.8, step(.80, 1, s)*.35), inside(t, y, CAUDAL))
    def grown(paint, edge):                              # the skin runs out over the root of a fin instead of stopping at a line
        def f(P):
            img = paint(P); t, y = ty(P); q = P.copy(); q[...,2] = np.minimum(t, 43) + Z0; d = edge(t, y) + (noise(t*2.6, y*2.6) - .5)*.5; img[...,:3] = mix(img[...,:3], skin(q)[...,:3], 1 - step(-.9, .7, d)); return img
        return f
    mid39, half39 = (float(top(39)) + float(bot(39)))/2, (float(top(39)) - float(bot(39)))/2
    tail_edge = lambda t, y: t - (41 + 2*np.clip(1 - ((y - mid39)/half39)**2, 0, 1) - 3.5*step(half39 - .5, half39 + .1, np.abs(y - mid39)))
    owner = lambda t: [s for s, a, b in zip(SEG, JOINTS, JOINTS[1:]) if a <= t < b][0]
    for nm, poly, root in (('dorsal', K['dorsal'], top), ('anal', K['anal'], bot)):
        xs, ys = zip(*poly); a, b = min(xs), max(xs); mid = (a + b)/2; r = float(root(mid)); M.bone(nm, owner(mid), at(mid, r))
        M.upright(nm, a, b, min(ys), max(ys), grown(fin(poly, root), lambda t, y, root=root: np.abs(y - .1) - np.abs(root(t)) - .1), Z0, Y0)
    M.upright('tail', 38.2, 48.2, -7.8, 8.2, grown(caudal, tail_edge), Z0, Y0)
    def paired(nm, root, d, w, length, width):
        d = unit(np.array(d, float)); w = np.array(w, float); w = unit(w - d*(w@d)); M.bone(nm + '_r', 'body', root); M.bone(nm + '_l', 'body', root*MIRROR)
        def f(P):
            a, b = (P - root)@d/length, (P - root)@w/width; col = mix(solid(a.shape, K['fin']), K['tip'], step(.1, .8, a)); k = b/(.3 + .7*np.clip(a, 0, 1))*5
            return rgba(mix(col, K['ray'], step(.4, 1, np.abs((k % 1) - .5)*2)*.5), (np.abs(b) < .16 + .34*np.sin(np.clip(a, 0, 1)*math.pi*.62)) & (a > -.03) & (a < 1 - .5*np.abs(b)))
        M.plate(nm + '_r', root + d*length*.48, w, np.cross(d, w), length*1.05, width, f, nm + '_l', True)
    paired('pectoral', at(12.2, float(bot(12.2))*.52, float(wid(12.2))*.86), (.42, -.16, 1), (.2, 1, 0), 5.6, 3.0)
    paired('pelvic', at(20.6, float(bot(20.6))*.93, .9), (.26, -.62, 1), (.6, .8, .6), 4.8, 3.0)
    GRIP = at(1.0, float(bot(1.0))*.6); glove(M, GRIP); img, used = M.atlas.pack(); write_geo(f'models/entity/{name}.geo.json', M.geometry(f'geometry.{name}', skip=('glove',)), held_geometry(M, f'geometry.{name}_held', GRIP)); write_png(f'textures/entity/{name}.png', img)
    print(name, 'pieces', M.pieces(), 'texture rows', used, '/', M.tex[1])

for name, K in KINDS.items(): build(name, K)

wave = lambda amp, hz, ph=0: f'math.sin(query.anim_time * {hz*360:g} - {ph}) * {amp}'
def swim(hz, amp, fold):
    b = {n: {'rotation': [0, wave(round(a*amp, 2), hz, p), 0]} for n, a, p in (('head', 2.2, 0), ('body', 2.0, 20), ('spine1', 5, 70), ('spine2', 8, 115), ('spine3', 11, 160), ('tail', 17, 215))}
    for s, x in (('_r', 1), ('_l', -1)):
        b['pectoral' + s] = {'rotation': [0, f'{x*(8 - fold)} + ' + wave(x*(12 - fold*.4), hz*.5), 0]}; b['pelvic' + s] = {'rotation': [wave(5, hz*.5, 60), 0, 0]}
    return {'loop': True, 'bones': b}
# out of water, on its side, and hanging from the fingers: quick kicks with pauses between
def kick(ks, phs, hz, gate): return {n: {'rotation': [0, f'math.sin(query.anim_time * {hz} - {p}) * {k} * {gate}', 0]} for n, k, p in zip(('head', 'body', 'spine1', 'spine2', 'spine3', 'tail'), ks, phs)}
G1, G2 = 'math.clamp(math.sin(query.anim_time * 170) * 3, 0.05, 1)', 'math.clamp(math.sin(query.anim_time * 110) * 4 - 2, 0.08, 1)'
flop = kick((-12, 6, 12, 14, 14, 18), (0, 10, 30, 55, 85, 120), 1500, G1)
flop['root'] = {'rotation': [0, 0, f'86 + math.sin(query.anim_time * 1500) * 6 * {G1}'], 'position': [0, f'-5.2 + math.abs(math.sin(query.anim_time * 750)) * 4 * {G1}', 0]}
held = kick((-4, 4, 10, 13, 14, 18), (0, 10, 30, 55, 85, 120), 1300, G2); held['root'] = {'rotation': [wave(3, .3), wave(5, .22, 50), 0]}
for a in (flop, held):
    for s, x in (('_r', 1), ('_l', -1)): a['pectoral' + s] = {'rotation': [0, f'{x*14} + ' + wave(x*8, 1.1), 0]}
big = json.load(open(os.path.join(RP, 'animations/largemouth_bass.animation.json')))['animations']                     # held as the bass is, by the lip
HOLD = {f'animation.baitfish.{v}': {'loop': True, 'bones': {b: x for b, x in big[f'animation.largemouth_bass.{v}']['bones'].items() if 'cradle' not in b}} for v in ('hold_first_person', 'hold_third_person')}
write_json('animations/baitfish.animation.json', {'format_version': '1.8.0', 'animations': {'animation.baitfish.idle': swim(1.5, .45, 0), 'animation.baitfish.swim': swim(3, 1, 6), 'animation.baitfish.dart': swim(6.5, 1.5, 24),
    'animation.baitfish.flop': {'loop': True, 'bones': flop}, **HOLD, 'animation.baitfish.held': {'loop': True, 'bones': {'bass_' + k: v for k, v in held.items()}}}})
