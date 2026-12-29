#!/usr/bin/env python3
"""The black bass boat: geometry, skin and animations.

1 unit = 1/16 block: 96 long without the motor (6 blocks) and 38 wide. The bow points
toward -Z, y 0 is the waterline and t = distance behind the bow.
"""
import math
import numpy as np
from plates import *

Z0 = -48.0
M = Model(512, 512, 2.6)
beam = curve([(0,2.4),(2,6.4),(6,10.8),(12,14.2),(20,16.8),(32,18.6),(46,19.0),(70,19.0),(92,17.6)])        # gunwale
rim = curve([(0,11.6),(12,11.6),(30,11.0),(50,10.4),(92,9.6)])
chx = curve([(0,.9),(4,4.2),(10,8.8),(18,12.6),(30,15.6),(46,16.8),(92,16.0)])                              # chine: where side meets bottom
chy = curve([(0,8.6),(4,5.0),(10,1.9),(18,-.2),(30,-1.8),(46,-2.6),(92,-3.0)])
keel = curve([(0,10.4),(1.5,6.8),(4,3.0),(9,-.8),(16,-3.6),(28,-5.6),(46,-6.4),(92,-6.6)])
DECK, FLOOR, COCKPIT, STERN = 8.6, 1.2, (42.0, 69.0), 91.0
at = lambda x, y, t: np.array([x, y, t + Z0], float)
T = lambda P: P[...,2] - Z0
yes = lambda P: np.ones(P.shape[:2], bool)

# ---------------------------------------------------------------- skins
def flake(P, col, k=1.):
    """Gloss black with metal flake."""
    a = noise(P[...,2]*2.7 + P[...,0]*1.9, P[...,1]*2.9 + 11); b = noise(P[...,2]*3.3 + 31, P[...,1]*3.7 + P[...,0]*2.3)
    return np.where(((a > .80) & (b > .52))[..., None], col + 40*k, col*(1 + (a - .5)*.22*k)[..., None])
def hull(P):
    t, y = T(P), P[...,1]; low, high = chy(t), rim(t); h = (y - low)/np.maximum(high - low, .5)
    col = np.stack([np.interp(h, [0,.28,.55,.74,.86,1], v) for v in ([16,20,26,58,34,22],[17,21,28,62,37,24],[20,25,33,70,42,28])], -1)      # a band of reflected sky
    col = flake(P, col)
    # graphite sweep along the side, with silver pinstripes
    mid = np.interp(t, [6, 30, 92], [.70, .46, .34]); wide = np.interp(t, [6, 40, 92], [.02, .10, .17]); d = np.abs(h - mid)
    col = np.where(((d < wide) & (t > 8))[..., None], flake(P, solid(t.shape, (74, 78, 84)), .7), col)
    col = np.where(((np.abs(d - wide) < .028) & (t > 8))[..., None], (196, 201, 206), col)
    return rgba(col, (y < high + .1) & (y > low - .35))
def bottom(P):
    t, y = T(P), P[...,1]; x = np.abs(P[...,0]); k = x/np.maximum(chx(t), .1)
    col = flake(P, solid(t.shape, (24, 25, 28)), .5); col = mix(col, (52, 55, 60), (np.abs(k - .36) < .035) | (np.abs(k - .68) < .035)); return rgba(col, k < 1.06)
def carpet(P, base=(58, 61, 66)):
    a = noise(P[...,2]*3.1, P[...,0]*3.1); b = noise(P[...,2]*.5 + 9, P[...,0]*.5); return solid(a.shape, base)*(1 + (a - .5)*.34 + (b - .5)*.10)[..., None]
LIDS = [(12.5, 27, 1.2, 9.0), (28.6, 40, 1.2, 13.4), (72, 88, 8.6, 15.4), (72, 79.4, 1.0, 7.4), (80.8, 88, 1.0, 7.4)]           # storage and livewell hatches: t from, to, x from, to
def deck(P):
    t, x = T(P), np.abs(P[...,0]); col = carpet(P)
    for a, b, l, r in LIDS:
        d = np.maximum(np.maximum(a - t, t - b), np.maximum(l - x, x - r)); col = np.where((np.abs(d) < .24)[..., None], (22, 23, 25), col); col = np.where((d < -.24)[..., None], col*1.10, col)
        latch = (np.abs(t - (a + b)/2) < .95) & (np.abs(x - l - 1.5) < .6); col = np.where(latch[..., None], (176, 181, 186), col); col = np.where((latch & (np.abs(t - (a + b)/2) < .4))[..., None], (60, 62, 66), col)
    # the live well: a lid with a window, lit water below, on the right of the bow deck (scripts/boat.js has its place)
    a, b, l, r = LIDS[1]; d = np.maximum(np.maximum(a + 1.3 - t, t - b + 1.3), np.maximum(l + 1.3 - P[...,0], P[...,0] - r + 1.3)); k = noise(t*.9, x*.9)
    col = np.where((d < .5)[..., None], (150, 158, 163), col); glass = mix(solid(t.shape, (30, 108, 134)), (112, 204, 214), np.clip(k*1.3 - .2, 0, 1)); u, v = P[...,0] - (l + r)/2, t - (a + b)/2
    glass = np.where(((np.hypot((u + .5)/2.7, v/1.25) < 1) | ((u > 1.7) & (u < 3.6) & (np.abs(v) < (u - 1.2)*.75)))[..., None], (14, 48, 62), glass); col = np.where((d < -.1)[..., None], glass, col)
    return rgba(col, x < beam(t) - 1.5)
def cap(P):
    t, x = T(P), np.abs(P[...,0]); d = beam(t) - x; col = flake(P, solid(t.shape, (30, 31, 35)), 1.); return rgba(col, (d > -.12) & (d < 2.9))
def liner(P): return rgba(flake(P, mix(solid(P.shape[:2], (30, 31, 34)), (46, 48, 53), step(2, 12, P[...,1])), .6), yes(P))
def plain(rgb, grain=.10):
    return lambda P: rgba(solid(P.shape[:2], rgb)*(1 + (noise(P[...,2]*2 + P[...,0], P[...,1]*2 + P[...,0]*1.3) - .5)*grain)[..., None], yes(P))
STEEL, RUBBER, GLOSS = plain((186, 191, 196), .16), plain((28, 29, 31)), plain((34, 35, 39), .25)

# ---------------------------------------------------------------- parts
def loft(bone, ring, vs, n, paint, px=None, mirror=None):
    """Skin over rounded sections; ring(v, a) with a from 0 (front) to pi (rear) on the +X side, vs from top to bottom."""
    M.atlas.newline()
    for v, w in zip(vs, vs[1:]):
        for a, b in zip(np.linspace(0, math.pi, n + 1), np.linspace(0, math.pi, n + 1)[1:]): M.patch(bone, [ring(v, a), ring(v, b), ring(w, a), ring(w, b)], paint, mirror or bone, px=px)
        M.atlas.newline()
def block(bone, c, w, h, d, paint, tilt=0., px=None, faces='rltbfa', mirror=None):
    """Box of w by h by d, leaning back by `tilt` degrees."""
    c = np.array(c, float); s, k = math.sin(math.radians(tilt)), math.cos(math.radians(tilt)); up, back = np.array([0, k, s]), np.array([0, -s, k]); X = np.array([1., 0, 0])
    for f, nrm, u, a, b, o in (('r', X, up, d, h, w), ('l', -X, up, d, h, w), ('t', up, -back, w, d, h), ('b', -up, -back, w, d, h), ('f', -back, up, w, h, d), ('a', back, up, w, h, d)):
        if f in faces: M.plate(bone, c + nrm*o/2, u, nrm, a, b, paint, px=px, mirror=mirror)
def flat(bone, t0, t1, y, half, paint, px=None): M.plate(bone, at(0, y, (t0 + t1)/2), [0,0,-1], [0,1,0], half*2, t1 - t0, paint, px=px)

M.bone('root', None, [0,0,0]); M.bone('boat', 'root', [0,0,20]); M.bone('motor', 'boat', at(0, 12, 94)); M.bone('prop', 'motor', at(0, -7.6, 104)); M.bone('wheel', 'boat', at(9.6, 14.6, 50.4)); M.bone('troll', 'boat', at(-5.4, 10, 11))

ST = [0, .9, 2.2, 4, 6.5, 10, 15, 21, 29, 40, 54, 72, 92]
gun, chine, kl = (lambda t: at(beam(t), rim(t), t)), (lambda t: at(chx(t), chy(t), t)), (lambda t: at(0, keel(t), t))
M.atlas.begin()
for top, low, paint in ((gun, chine, hull), (chine, kl, bottom)):
    for a, b in zip(ST, ST[1:]): M.patch('boat', [top(a), top(b), low(a), low(b)], paint, 'boat', (.1, .1))
    M.atlas.newline()
def transom(P):
    x, y = np.abs(P[...,0]), P[...,1]; edge = np.where(y > chy(92), np.interp(y, [float(chy(92)), float(rim(92))], [float(chx(92)), float(beam(92))]), np.interp(y, [float(keel(92)), float(chy(92))], [0, float(chx(92))]))
    col = flake(P, solid(x.shape, (28, 29, 33))); col = np.where(((np.abs(y - 1.2) < .35) & (x > 9))[..., None], (190, 194, 198), col); return rgba(col, x < edge)
M.plate('boat', at(0, 1.6, 92), [0,1,0], [0,0,1], 38, 17, transom)
M.atlas.begin()
# rub rail: a bright strip all the way round, then the cap on top of it
for a, b in zip(ST, ST[1:]):
    p, q = gun(a), gun(b); M.patch('boat', [p + [.18,.1,0], q + [.18,.1,0], p + [.18,-1.0,0], q + [.18,-1.0,0]], lambda P: rgba(mix(solid(P.shape[:2], (206, 210, 214)), (110, 114, 120), step(-.35, -.8, P[...,1] - rim(T(P)))), yes(P)), 'boat', (.1, .1), px=3)
M.atlas.newline()
for a, b in zip(ST, ST[1:]):
    m, w = (a + b)/2, abs(float(beam(b)) - float(beam(a))) + 3.2; x = min(float(beam(a)), float(beam(b))) - 2.9 + w/2
    M.plate('boat', at(x, float(rim(m)) + .06, m), [0,0,-1], [0,1,0], w, b - a + .15, cap, 'boat')
M.atlas.begin()
flat('boat', 1.0, COCKPIT[0], DECK, 18, deck); M.atlas.begin(); flat('boat', COCKPIT[1], STERN + .6, DECK, 18, deck); M.atlas.begin()
flat('boat', *COCKPIT, FLOOR, 17.5, lambda P: rgba(carpet(P, (50, 53, 57)), yes(P)))
# inner walls: a low lip along the decks, deep beside the cockpit
for a, b, y in [(3, 8, DECK), (8, 15, DECK), (15, 25, DECK), (25, COCKPIT[0], DECK), (*COCKPIT, FLOOR), (COCKPIT[1], STERN, DECK)]:
    p, q = float(beam(a)) - 2.6, float(beam(b)) - 2.6; c = at((p + q)/2, (y + rim((a + b)/2))/2, (a + b)/2); d = unit(np.array([q - p, 0, b - a])); M.plate('boat', c, [0,1,0], [-d[2], 0, d[0]], math.hypot(b - a, q - p), float(rim((a + b)/2)) - y + .3, liner, 'boat')
for t, z in ((COCKPIT[0], 1), (COCKPIT[1], -1)): M.plate('boat', at(0, (DECK + FLOOR)/2, t), [0,1,0], [0,0,z], 34, DECK - FLOOR, liner)
M.plate('boat', at(0, (DECK + 9.6)/2 + .1, STERN), [0,1,0], [0,0,-1], 33, 1.6, liner)

# seats: two buckets and a middle cushion, then a fishing seat on each deck
def leather(P):
    x, y, t = P[...,0], P[...,1], T(P); u = np.abs((np.abs(x) % 11.2) - 8.2)                       # paler panel down the middle of each seat
    col = np.where((u < 2.3)[..., None], (112, 116, 122), solid(x.shape, (40, 42, 46))); col = np.where((np.abs(u - 2.3) < .22)[..., None], (176, 40, 38), col)
    return rgba(col*(1 + (noise(t*1.6 + y*1.6, x*1.6) - .5)*.16 - .10*step(.40, .5, np.abs(((y + t)/2.3) % 1 - .5)))[..., None], yes(P))
M.atlas.begin()
for x in (9.0,):
    block('boat', at(x, 4.2, 61.5), 9.4, 6.2, 9, plain((26, 27, 30)), faces='rlfa', mirror='boat'); block('boat', at(x, 8.2, 61.3), 9.6, 1.7, 9.8, leather, mirror='boat', faces='rltfa'); M.atlas.newline()
    block('boat', at(x, 13.4, 66.4), 9.2, 9.6, 2.2, leather, 12, mirror='boat', faces='rltfa'); M.atlas.newline()
block('boat', at(0, 4.6, 62.5), 7.4, 7.0, 8, leather, faces='tf'); M.atlas.begin()
def pedestal(t, x=0):
    block('boat', at(x, DECK + 2.2, t), 1.5, 4.4, 1.5, STEEL, faces='rlfa'); block('boat', at(x, DECK + 4.9, t), 7.6, 1.5, 7, leather); block('boat', at(x, DECK + 8.0, t + 3.6), 7.2, 5.6, 1.4, leather, 10); M.atlas.newline()
pedestal(22); pedestal(83)

# console, screens, wheel, windshield
def dash(P):
    x, y = P[...,0] - 9.6, P[...,1] - 12.3; col = flake(P, solid(x.shape, (32, 33, 37)), .6)
    for cx in (-3.4, 3.4): d = np.hypot(x - cx, y - .3); col = np.where((d < 1.25)[..., None], (198, 202, 206), col); col = np.where((d < 1.0)[..., None], (14, 15, 17), col); col = np.where(((np.abs(y - .3 - (x - cx)*.7) < .22) & (d < .9) & (x > cx))[..., None], (236, 72, 48), col)
    return rgba(col, yes(P))
def screen(P, c, w, h):
    u, v = (P[...,0] - c[0])/w*2, (P[...,1] - c[1])/h*2; bed = -.30 + .25*np.sin(u*3 + 1) + .12*np.sin(u*8)
    col = mix(solid(u.shape, (18, 62, 116)), (30, 104, 156), step(-1, 1, v)); col = np.where((v < bed)[..., None], (226, 150, 44), col); col = np.where((v < bed - .22)[..., None], (150, 62, 36), col)
    for a, b in ((-.45, .35), (.30, .10), (.55, .55)): col = np.where(((np.abs(u - a) < .16) & (np.abs(v - b + (u - a)**2*6) < .09))[..., None], (236, 226, 90), col)
    return rgba(np.where(((np.abs(u) > .88) | (np.abs(v) > .84))[..., None], (18, 19, 21), col), yes(P))
M.atlas.begin()
block('boat', at(9.6, 7.6, 46.6), 13, 12.8, 6.4, liner, faces='rlfa'); M.plate('boat', at(9.6, 14.0, 46.6), [0,0,-1], [0,1,0], 13, 6.4, liner); M.plate('boat', at(9.6, 12.3, 49.9), [0,1,0], [0,0,1], 12, 3.0, dash, px=5); M.atlas.begin()
def monitor(x, y, t, w, h, z=1):
    block('boat', at(x, y - h/2 - .7, t), 1, 1.6, 1, RUBBER, faces='rlfa'); block('boat', at(x, y, t), w, h, 1, RUBBER, faces='rltbfa'); M.plate('boat', at(x, y, t + z*.56), [0,1,0], [0,0,z], w, h, lambda P: screen(P, (x, y), w, h), px=6)
monitor(4.9, 16.8, 47.4, 5.4, 3.8); monitor(6.4, 11.6, 9.6, 5.4, 3.6); M.atlas.begin()
def glass(P):
    x, y = (P[...,0] - 10.2)/5.6, (P[...,1] - 17.2)/3.4; edge = (np.abs(x) > .90) | (y > .78) | (y < -.86); shine = np.abs(x - y*.5 - .1) < .13
    return rgba(np.where(edge[..., None], (30, 31, 34), np.where(shine[..., None], (150, 172, 184), (62, 78, 90))), np.abs(x) < 1 - .16*step(.3, 1, y))
M.plate('boat', at(10.6, 17.0, 45.0), [0,1,.55], [0,.48,-.88], 10.4, 6.6, glass, double=True, px=3.4)
def wheel(P):
    d = P - at(9.6, 14.6, 50.4); a, b = d[...,0], d[...,1]*1.12; r = np.hypot(a, b); th = np.arctan2(b, a); spoke = np.min([np.abs(np.sin(th - q)) + 9*(np.cos(th - q) < 0) for q in (math.pi*1.5, math.pi/6, math.pi*5/6)], 0)*r < .34
    return rgba(np.where((r < .8)[..., None], (60, 63, 68), np.where((r > 2.1)[..., None], (26, 27, 29), (180, 184, 188))), (r < 2.75) & ((r > 2.1) | spoke | (r < .8)))
M.plate('wheel', at(9.6, 14.6, 50.9), [0,1,-.45], [0,.42,.9], 6, 6, wheel, double=True, px=6)
block('boat', at(15.4, 12.2, 53.4), 1.1, 4.2, 1.5, STEEL, -14, faces='rltfa'); block('boat', at(15.4, 14.6, 52.8), 1.8, 1.4, 2, RUBBER, faces='rltfa'); M.atlas.begin()          # throttle

# electric motor lying on the bow
block('troll', at(-5.4, 9.4, 12), 3.4, 1.4, 9, RUBBER, faces='rltfa'); block('troll', at(-5.4, 10.8, 17), 1.0, 1.0, 22, STEEL, faces='rltfa', px=2); block('troll', at(-5.4, 11.0, 29.4), 3.4, 2.8, 4.8, GLOSS); M.atlas.newline()
def pod(v, a): r = float(np.interp(v, [0, 1, 2, 6, 8, 9], [.25, 1.0, 1.45, 1.45, 1.0, .5])); return np.array([-5.4 + r*math.sin(a), 10.8 + r*math.cos(a), v + 1.4 + Z0])
for s in (1, -1):
    for a, b in zip([0, 1, 2, 6, 8], [1, 2, 6, 8, 9]):
        for i in range(4):
            p, q = i*math.pi/4, (i + 1)*math.pi/4; m = (p + q)/2; c = (pod(a, m) + pod(b, m))/2; c[0] = -5.4 + s*(c[0] + 5.4)
            ra, rb = pod(a, 0)[1] - 10.8, pod(b, 0)[1] - 10.8; n = np.array([s*math.sin(m), math.cos(m), -(rb - ra)/(b - a)]); M.plate('troll', c, [0,0,-1], n, .80*max(ra, rb), math.hypot(b - a, rb - ra) + .06, GLOSS, px=3)
M.plate('troll', at(-5.4, 10.8, 1.3), [0,1,0], [0,0,-1], 5, 1.4, lambda P: rgba(solid(P.shape[:2], (60, 62, 66)), np.abs(P[...,1] - 10.8) < .2 + .5*np.sin(np.clip(np.abs(P[...,0] + 5.4)/2.5, 0, 1)*3)), double=True)

# cleats and lights
M.atlas.begin()
for t in (15, 86):
    x = float(beam(t)) - 1.5; block('boat', at(x, float(rim(t)) + .7, t), .8, .5, 3.2, STEEL, mirror='boat', faces='rltfa'); block('boat', at(x, float(rim(t)) + .3, t), .7, .7, 1, STEEL, mirror='boat', faces='rlfa')
for x, rgb in ((1.3, (60, 214, 96)), (-1.3, (232, 52, 44))): block('boat', at(x, 12.2, 3.4), 1.5, 1.1, 2.4, plain(rgb), faces='rltfa')
block('boat', at(-15.0, 17.6, 89), .6, 17, .6, STEEL, faces='rlfa', px=2); block('boat', at(-15.0, 26.7, 89), 1.4, 1.5, 1.4, plain((250, 246, 224)), faces='rltfa')

# outboard
def rounded(cx, wx, dz, z, p=.62): return lambda a: np.array([wx*abs(math.sin(a))**p, 0, z - dz*np.sign(math.cos(a))*abs(math.cos(a))**p + Z0])
def cowl(v, a):
    w = float(np.interp(v, [13, 15, 20, 26, 29.5, 31], [3.8, 5.2, 5.7, 5.3, 4.2, 2.6])); d = float(np.interp(v, [13, 15, 20, 26, 29.5, 31], [6.0, 7.4, 8.2, 7.8, 6.6, 4.8])); p = rounded(0, w, d, 100.5 + (v - 20)*.10)(a); p[1] = v; return p
def cowling(P):
    y, t = P[...,1], T(P); col = flake(P, mix(solid(y.shape, (24, 25, 28)), (62, 65, 72), np.exp(-((y - 27.2)/1.5)**2)*.8)); band = np.abs(y - 18.6 - (t - 100)*.16)
    col = np.where((band < 1.2)[..., None], (74, 78, 84), col); col = np.where((np.abs(band - 1.2) < .24)[..., None], (200, 204, 208), col); return rgba(np.where((np.abs(y - 14.8) < .3)[..., None], (12, 12, 13), col), yes(P))
M.atlas.begin(); loft('motor', cowl, [31, 29.5, 26, 20, 15, 13], 6, cowling)
M.plate('motor', at(0, 30.95, 101.6), [0,0,-1], [0,1,0], 5.0, 9.4, lambda P: rgba(flake(P, solid(P.shape[:2], (40, 42, 47))), np.hypot(P[...,0]/2.6, (T(P) - 101.6)/4.8) < 1.02))
M.atlas.begin()
def leg(v, a): w = float(np.interp(v, [-8, 0, 13], [1.0, 1.6, 2.4])); d = float(np.interp(v, [-8, 0, 13], [2.8, 3.4, 4.4])); p = rounded(0, w, d, 100.4, .8)(a); p[1] = v; return p
loft('motor', leg, [13, 6, 0, -6.6], 4, GLOSS)
block('motor', at(0, -1.6, 101.6), 6.6, .6, 9.4, GLOSS); block('motor', at(0, 9.6, 94.4), 6, 9, 4.6, RUBBER, faces='rltba')                          # splash plate, clamp
def torpedo(v, a): r = float(np.interp(v, [0, 1.6, 4, 8, 9], [.2, 1.3, 1.75, 1.6, 1.3])); return np.array([r*math.sin(a), -7.6 + r*math.cos(a), 95 + v + Z0])
M.atlas.newline(); M.tube('motor', torpedo, [0, 1.6, 4, 8, 9], lambda t: np.linspace(0, math.pi, 5), GLOSS)
M.plate('motor', at(0, -10.6, 100.8), [0,1,0], [1,0,0], 5, 5, lambda P: rgba(solid(P.shape[:2], (34, 35, 39)), (P[...,1] < -8.6) & (T(P) - 98.6 > (-8.6 - P[...,1])*.62) & (T(P) < 103.2 - (-8.6 - P[...,1])*.1) & (P[...,1] > -12.8)), double=True)
def blades(P):
    x, y = P[...,0], P[...,1] + 7.6; r = np.hypot(x, y); th = np.arctan2(y, x) + r*.16; k = np.cos(th*3); return rgba(mix(solid(r.shape, (214, 218, 222)), (132, 137, 143), step(.2, .9, k)), ((k > .02) & (r < 3.7)) | (r < 1.1))
M.plate('prop', at(0, -7.6, 104.4), [0,1,0], [0,0,1], 7.8, 7.8, blades, double=True, px=4); block('prop', at(0, -7.6, 105), 1.5, 1.5, 1.8, STEEL, faces='rltba')

if __name__ == '__main__':
    img, used = M.atlas.pack(); write_geo('models/entity/bass_boat.geo.json', M.geometry('geometry.bass_boat', bounds=(9, 5, [0, 1, 0]))); write_png('textures/entity/bass_boat.png', img)
    W = lambda amp, hz, ph=0, bias=0: f'{bias} + math.sin(query.anim_time * {hz*360:g} - {ph}) * {amp}'
    def ride(pitch, roll, heave, hz, spin, lift):
        return {'loop': True, 'bones': {'boat': {'rotation': [W(pitch*.35, hz, 40, -pitch if pitch > 2 else 0), 0, W(roll, hz*.6) + ' + variable.steer * %g' % (lift*2.2)], 'position': [0, W(heave, hz, 90, lift), 0]},
            'motor': {'rotation': [0, 'variable.steer * 24', 0]}, 'wheel': {'rotation': [0, 0, 'variable.steer * 100']}, **({'prop': {'rotation': [0, 0, f'query.anim_time * {spin}']}} if spin else {})}}
    write_json('animations/bass_boat.animation.json', {'format_version': '1.8.0', 'animations': {'animation.bass_boat.drift': ride(1.2, 1.1, .5, .28, 0, 0), 'animation.bass_boat.cruise': ride(1.8, .8, .4, .55, 700, .5), 'animation.bass_boat.fast': ride(4.5, .7, .5, 1.7, 2200, .9)}})
    print('boat pieces', M.pieces(), 'texture rows', used, '/', M.tex[1])
