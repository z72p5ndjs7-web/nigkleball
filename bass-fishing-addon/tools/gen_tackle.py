#!/usr/bin/env python3
"""Popper, minnow, grub, gold spoon, fly, and the rod, reel and net: geometry, skins and animations.

Lures: 1 unit = 1/16 block, nose toward -Z, middle at the entity's origin. Every lure
has the same bones, so one animation file drives them all. `line` is one block long
and is stretched and aimed at the rod tip by the client entity.
"""
import math
import numpy as np
from plates import *

STEEL = (198, 204, 208)
def shape(rx, top, bot, z0, power=1.):
    def ring(t, phi):
        s, c = math.sin(phi), math.cos(phi)
        return np.array([float(rx(t))*s, (float(top(t)) if c > 0 else -float(bot(t)))*c, t + z0], float)
    return ring
def treble(P, c, size):
    """Treble hook seen side on: shank and two bends."""
    z, y = (P[...,2] - c[2]) / size, (P[...,1] - c[1]) / size
    shank = (np.abs(z) < .07) & (y < 0) & (y > -1.0)
    bend = (np.abs(np.hypot(np.abs(z) - .36, y + .95) - .36) < .085) & (y < -.93)
    barb = (np.abs(np.abs(z) - .72) < .08) & (y > -.98) & (y < -.55)
    eyelet = np.abs(np.hypot(z, y - .10) - .13) < .06
    return rgba(np.where((shank | eyelet)[..., None], STEEL, (150, 157, 163)), shank | bend | barb | eyelet)
def add_treble(m, bone, y, z, size=1.35):
    c = np.array([0, y, z]); f = lambda P: treble(np.dstack([P[...,0], P[...,1], P[...,2]]), c, size)
    m.plate(bone, c - [0, size*.62, 0], [0,1,0], [1,0,0], size*1.75, size*1.9, f, double=True)
    g = lambda P: treble(np.dstack([P[...,2], P[...,1], P[...,0] + z]), c, size)
    m.plate(bone, c - [0, size*.62, 0], [0,1,0], [0,0,1], size*1.75, size*1.9, g, double=True)
def add_eye(m, bone, c, n, r, iris=(236, 206, 60)):
    n = unit(np.array(n, float)); c = np.array(c, float); up = unit(np.array([0,1.,0]) - n*n[1]); fw = np.cross(up, n)
    def f(P):
        d = np.hypot((P - c) @ fw, (P - c) @ up) / r; col = np.where((d < .55)[..., None], (12, 12, 12), solid(d.shape, iris))
        return rgba(np.where((d > .86)[..., None], (30, 30, 30), col), d < 1)
    m.plate(bone, c + n*.07, up, n, r*2.1, r*2.1, f, bone, px=16)
def new(nose, tail, tail2, tex=64):
    m = Model(128, tex, 9); m.bone('root', None, [0,0,0]); m.bone('lure', 'root', [0,0,0]); m.bone('tail', 'lure', tail); m.bone('tail2', 'tail', tail2)
    m.bone('line', 'root', [0,0,0])
    for n, up in (([1,0,0], [0,1,0]), ([0,1,0], [1,0,0])):
        m.plate('line', [0,0,-8], up, n, 16, .30, lambda P: rgba(solid(P.shape[:2], (228, 236, 226)), np.ones(P.shape[:2], bool)), px=.5, double=True)
    m.atlas.begin(); return m
half = lambda t: np.linspace(0, math.pi, 6)

def popper():
    m = new([0, .1, -2.9], [0, .1, 2.6], [0, .1, 4])
    r = curve([(0,1.12),(.35,1.22),(1.2,1.18),(2.6,1.0),(4.2,.68),(5.4,.30)]); body = shape(r, r, lambda t: -r(t), -2.8)
    def paint(P):
        t, y = P[...,2] + 2.8, P[...,1]
        col = mix(solid(t.shape, (246, 244, 236)), (214, 222, 226), step(.2, -.7, y))
        sc = np.hypot((t*2.6 + .5*(np.floor(y*3.2) % 2)) % 1 - .5, (y*3.2) % 1 - .5)
        col = col * (1 - .12*step(.36, .5, sc))[..., None]
        edge = 1.95 + .18*np.sin(y*7)
        col = mix(col, (206, 32, 30), 1 - step(edge - .12, edge + .12, t))
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .35, 1.2, 2.6, 4.2, 5.4], half, paint, mirror='lure')
    def cup(P):
        d = np.hypot(P[...,0], P[...,1]) / 1.12
        col = mix(solid(d.shape, (96, 12, 14)), (232, 60, 52), step(.25, .95, d)); return rgba(np.where((d < .14)[..., None], STEEL, col), d < 1)
    m.plate('lure', [0,0,-2.79], [0,1,0], [0,0,-1], 2.3, 2.3, cup)
    add_eye(m, 'lure', [1.12, .42, -1.75], [1, .30, -.05], .36)
    add_treble(m, 'lure', -1.0, -.7); add_treble(m, 'lure', -.42, 2.2, 1.2)
    def feather(P):
        z, y = P[...,2] - 2.4, np.hypot(P[...,1] - .1, P[...,0]) * np.sign(P[...,1] - .1 + P[...,0]*.01)
        w = .25 + .75*np.sin(np.clip(z / 2.9, 0, 1) * 2.4); hair = noise(y*9 + 3, z*.6)
        col = np.where((hair > .60)[..., None], (208, 40, 36), solid(z.shape, (248, 246, 240))); return rgba(col, (np.abs(y) < w*(.75 + .4*hair)) & (z < 2.3 + hair*.7) & (z > 0))
    for n, up in (([1,0,0], [0,1,0]), ([0,1,0], [1,0,0])): m.plate('tail', [0, .1, 3.8], up, n, 3.0, 2.4, feather, double=True)
    return m

def minnow():
    m = new([0, .05, -3.5], [0, .1, 3.0], [0, .1, 4])
    r = curve([(0,.12),(.5,.42),(1.6,.62),(3,.62),(5,.42),(6.4,.14)]); hi = curve([(0,.15),(.6,.62),(2,.98),(3.6,.92),(5.2,.60),(6.4,.24)]); lo = curve([(0,-.15),(.6,-.58),(2,-.95),(3.6,-.88),(5.2,-.55),(6.4,-.2)])
    body = shape(r, hi, lo, -3.3)
    def paint(P):
        t, y = P[...,2] + 3.3, P[...,1]; hn = y / np.maximum(np.where(y > 0, hi(t), -lo(t)), .1)
        col = np.stack([np.interp(hn, [-1,-.6,-.35,.0,.35,.6,1], v) for v in ([246,240,206,226,150,52,24],[132,170,214,236,196,96,52],[52,110,220,240,196,86,60])], -1)
        sc = np.hypot((t*3.4 + .5*(np.floor(y*4.6) % 2)) % 1 - .5, (y*4.6) % 1 - .5)
        col = col * (1 + (.10*(1 - step(.1, .35, sc)) - .14*step(.38, .5, sc)) * step(1.3, 1.7, t))[..., None]
        bars = step(.35, .8, np.sin(t*4.2)) * step(.15, .45, hn) * step(1.6, 2, t); col = mix(col, (18, 34, 34), bars*.7)
        col = mix(col, (24, 30, 30), (1 - step(.10, .24, np.hypot(t - 1.75, (y - .02)*1.1))) * .9)
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .5, 1.6, 3, 4.6, 6.0, 6.4], half, paint, mirror='lure')
    def lip(P):
        x, d = P[...,0], (P[...,1] + .30) * -1.0; k = np.hypot(x / .72, (d - .48) / .72)
        return rgba(mix(solid(x.shape, (206, 232, 238)), (150, 190, 204), step(.6, .95, k)), k < 1)
    m.plate('lure', [0, -.78, -3.35], [0, 1, .80], [0, .80, -1], 1.6, 1.7, lip, double=True)
    add_eye(m, 'lure', [.54, .24, -2.35], [1, .15, -.25], .33, (244, 244, 236))
    add_treble(m, 'lure', -.86, -1.0, 1.15); add_treble(m, 'tail', -.05, 3.1, 1.1)
    return m

def grub():
    m = new([0, .62, -2.35], [0, 0, 1.2], [0, .05, 2.7])
    hr = curve([(0,.12),(.25,.52),(.8,.80),(1.35,.62),(1.7,.42)]); head = shape(hr, hr, lambda t: -hr(t), -2.6)
    br = lambda t: np.interp(t, [0,.3,2.4,3.0], [.52,.62,.52,.40]) * (1 + .10*np.cos(np.asarray(t)*math.pi*2/.42)); body = shape(br, br, lambda t: -br(t), -1.1)
    def lead(P):
        k = noise(P[...,2]*3, P[...,1]*3); return rgba(mix(solid(k.shape, (214, 226, 40)), (150, 170, 22), step(.0, -.6, P[...,1]) * .8) * (1 + (k - .5)*.12)[..., None], np.ones(k.shape, bool))
    def flesh(P):
        t, y = P[...,2] + 1.1, P[...,1]; k = noise(t*5, y*5 + P[...,0]*4)
        col = mix(solid(t.shape, (126, 142, 48)), (178, 182, 78), step(.1, -.55, y)); col = col * (1 - .22*(np.cos(t*math.pi*2/.42) < -.2))[..., None]
        return rgba(np.where((k > .74)[..., None], (214, 60, 40), np.where((k < .16)[..., None], (30, 34, 20), col)), np.ones(t.shape, bool))
    m.tube('lure', head, [0, .25, .8, 1.35, 1.7], half, lead, mirror='lure')
    m.tube('lure', body, [0, .6, 1.2, 1.8, 2.4], half, flesh, mirror='lure')
    add_eye(m, 'lure', [.76, .14, -1.85], [1, .18, -.1], .29, (246, 246, 240))
    def curl(a, b):
        def f(P):
            z, y = P[...,2] - 1.1, P[...,1]; mid = .75*np.sin(np.clip(z / 3.4, 0, 1.1)*math.pi*.92) - .1; w = np.interp(z, [0,.7,1.8,2.9,3.6], [.36,.34,.46,.52,.10])
            k = noise(z*4, y*4); col = mix(solid(z.shape, (140, 156, 56)), (186, 196, 92), step(.4, 3, z)); return rgba(np.where((k > .76)[..., None], (206, 62, 42), col), np.abs(y - mid) < w)
        return f
    m.plate('tail', [0, .35, 1.9], [0,1,0], [1,0,0], 1.62, 1.9, curl(0, 1), double=True)
    m.plate('tail2', [0, .35, 3.75], [0,1,0], [1,0,0], 2.1, 1.9, curl(1, 2), double=True)
    def hook(P):
        z, y = P[...,2], P[...,1]; shank = (np.abs(y - .62) < .07) & (z > -2.4) & (z < -1.6)
        out = (np.abs(np.hypot(z - 1.0, y - .95) - .55) < .08) & (z > .95) | (np.abs(y - 1.5) < .07) & (z < 1.0) & (z > .1) | (np.hypot(z - .2, y - 1.38) < .12)
        return rgba(solid(z.shape, STEEL), shank | out)
    m.plate('lure', [0, 1.0, -.3], [0,1,0], [1,0,0], 4.4, 1.5, hook, double=True)
    return m

def spoon():
    """A bent, dished leaf of hammered gold. The broad side faces sideways so the flash shows."""
    m = new([0, 0, -2.9], [0, 0, 2.95], [0, 0, 4], 128); L = 5.7
    w = curve([(0,.20),(.5,.62),(1.5,1.0),(3.0,1.36),(4.2,1.36),(5.1,.92),(5.7,.22)])
    def leaf(t, v):                                  # v runs -1..1 across; S-bend along, dish across
        return np.array([.30*math.sin(t/L*2*math.pi) + .38*(1 - v*v)*float(w(t))/1.36, v*float(w(t)), t - L/2], float)
    def gold(P):
        t, y = P[...,2] + L/2, P[...,1]; v = y / np.maximum(w(t), .1)
        a, b = t / .52, y / .52; i = np.floor(b); u = (a + .5*(i % 2)) % 1 - .5; q = b % 1 - .5           # hammer marks: lit above, dark below
        dent = np.clip(q*1.5 + u*.6, -1, 1) * (1 - step(.38, .52, np.hypot(u, q)))
        k = .5 + .5*np.sin(v*3.4 + .5 + .9*math.pi*np.sin(t*.62)) + dent*.42                     # bands of reflected light and dark, as polished metal shows
        col = np.stack([np.interp(k, [-.1, .18, .45, .72, .95, 1.2], c) for c in ([168, 208, 246, 255, 255, 255], [110, 148, 194, 220, 242, 252], [18, 30, 48, 86, 158, 214])], -1)
        col = mix(col, (150, 98, 18), step(.88, .99, np.abs(v)) * .7)
        return rgba(col, np.abs(v) < 1.02)
    ts, vs = [0, .5, 1.5, 2.6, 3.7, 4.7, 5.35, 5.7], [1, .36, -.36, -1]
    for a, b in zip(ts, ts[1:]):
        for hi, lo in zip(vs, vs[1:]): m.patch('lure', [leaf(a, hi), leaf(b, hi), leaf(a, lo), leaf(b, lo)], gold, grow=(.02, .02), px=13, lined=True)
        m.atlas.newline()
    m.atlas.begin()
    ring = lambda c, r: (lambda P: rgba(solid(P.shape[:2], STEEL), np.abs(np.hypot(P[...,1] - c[1], P[...,2] - c[2]) - r) < .10))
    for bone, c, r in (('lure', [0, 0, -3.0], .30), ('tail', [0, 0, 3.05], .32)): m.plate(bone, c, [0,1,0], [1,0,0], r*2.8, r*2.8, ring(c, r), double=True, px=12)
    add_treble(m, 'tail', -.42, 3.2, 1.35)
    return m

def fly():
    """A small hackled fly: peacock body with a red waist, white wings, brown collar, one bent hook."""
    m = new([0, .1, -1.9], [0, .15, 1.2], [0, .2, 2], 128); Z = -1.7
    r = curve([(0,.14),(.25,.26),(.6,.30),(1.0,.36),(1.5,.27),(2.0,.36),(2.6,.32),(3.0,.12)]); body = shape(r, lambda t: r(t) + .1, lambda t: -r(t) + .1, Z)
    def herl(P):
        t, y = P[...,2] - Z, P[...,1]; k = noise(t*9, y*9 + P[...,0]*7); col = mix(solid(t.shape, (40, 86, 58)), (96, 136, 60), k)
        col = np.where(((t > 1.25) & (t < 1.80))[..., None], mix(solid(t.shape, (198, 34, 36)), (236, 74, 60), k), col); return rgba(np.where((t < .32)[..., None], (30, 28, 30), col), np.ones(t.shape, bool))
    m.tube('lure', body, [0, .3, .7, 1.25, 1.8, 2.4, 3.0], half, herl, mirror='lure')
    def collar(P, c, n):                             # stiff fibres standing out all round
        q = P - c; e = unit(np.cross(n, [0, 1., 0])); f = np.cross(n, e); a, b = q @ e, q @ f; d, th = np.hypot(a, b), np.arctan2(b, a); k = noise(th*7 + 20, d*.4)
        return rgba(mix(solid(d.shape, (132, 74, 34)), (222, 160, 92), step(.35, 1.25, d)), (d > .2) & (d < .95 + .55*k) & (np.abs((th*30/(2*math.pi)) % 1 - .5) > .23 + .10*step(.5, 1.4, d)))
    for z, lean in ((-1.02, .18), (-.72, -.10), (-.45, -.34)):
        c = np.array([0, .1, z]); n = unit(np.array([0, lean, -1.])); m.plate('lure', c, [0,1,0], n, 3.0, 3.0, lambda P, c=c, n=n: collar(P, c, n), double=True, px=10)
    def feather(P, c, up, side, long, wide, pale, dark):
        q = P - c; a, b = q @ up / long, q @ side / wide; k = noise(b*7 + 5, a*1.4)
        return rgba(mix(solid(a.shape, pale), dark, step(.5, .8, k) * .5), (a > 0) & (a < .86 + .14*k) & (np.abs(b) < .22 + .75*np.sin(np.clip(a, 0, 1)*2.2)*.5))
    for x in (1, -1):                                # two upright wings, spread in a V, swept back a little
        up = unit(np.array([.42*x, 1., .30])); side = unit(np.array([0, -.30, 1.])); side = unit(side - up*(side @ up)); c = np.array([0, .25, -1.05])
        m.plate('lure', c + up*.95, up, np.cross(up, side), 1.3, 2.0, lambda P, up=up, side=side: feather(P, c, up, side, 1.9, .62, (250, 248, 240), (206, 208, 206)), double=True, px=10)
    up = unit(np.array([0, .28, 1.])); c = np.array([0, .15, 1.15])
    for side in (np.array([1., 0, 0]), unit(np.cross(up, [1., 0, 0]))):
        m.plate('tail', c + up*.95, up, np.cross(up, side), 1.0, 2.0, lambda P, side=side: feather(P, c, up, side, 1.9, .42, (206, 150, 84), (120, 76, 38)) * np.array([1, 1, 1, 0]) + np.array([0, 0, 0, 1]) * (feather(P, c, up, side, 1.9, .42, (0, 0, 0), (0, 0, 0))[..., 3:] * (np.abs((((P - c) @ side) * 6.5) % 1 - .5) > .2)[..., None]), double=True, px=13)
    def hook(P):
        z, y = P[...,2], P[...,1]; shank = (np.abs(y - .02) < .06) & (z > -1.95) & (z < 1.05); bend = (np.abs(np.hypot(z - 1.05, y + .50) - .52) < .075) & (z > 1.0)
        point = (np.abs(y + 1.02) < .065) & (z > .25) & (z < 1.1) | (np.hypot(z - .38, y + .90) < .13); eye = np.abs(np.hypot(z + 2.05, y - .05) - .15) < .06
        return rgba(solid(z.shape, (176, 182, 188)), shank | bend | point | eye)
    m.plate('lure', [0, -.45, -.25], [0,1,0], [1,0,0], 4.0, 1.5, hook, double=True, px=12)
    return m

# ---------------------------------------------------------------- rod: grip at the origin, tip toward -Z
TIP = 38.0
def rod():
    m = Model(64, 64, 2.4); m.bone('rod', None, [0,0,0])
    def flat(rgb, grain=.12, stripe=None):
        def f(P):
            k = noise(P[...,2]*3 + P[...,0]*5, P[...,1]*5 + P[...,2]); col = solid(k.shape, rgb) * (1 + (k - .5)*2*grain)[..., None]
            if stripe is not None: col = np.where((np.abs((P[...,2] % stripe[0]) - stripe[0]/2) < stripe[1])[..., None], stripe[2], col)
            return rgba(col, np.ones(k.shape, bool))
        return f
    box = m.box
    cork, dark, metal, gold = flat((196, 150, 98), .22), flat((38, 42, 48)), flat((150, 158, 166), .08), flat((206, 164, 70), .08)
    box('rod', [0,0,4.6], 1.5, 1.5, 6.4, cork); box('rod', [0,0,8.2], 1.3, 1.3, .9, dark); box('rod', [0,0,-.7], 1.2, 1.2, 4.2, dark); box('rod', [0,0,-4.8], 1.45, 1.45, 4.0, cork); box('rod', [0,0,-7.1], 1.1, 1.1, .7, gold)
    box('rod', [0,-1.5,-.6], .5, 2.0, 1.0, metal); box('rod', [0,-3.3,-.2], 1.7, 2.0, 2.4, metal); box('rod', [0,-3.3,-2.4], 2.5, 2.5, 1.7, flat((228, 234, 224), .05, (.42, .07, (180, 190, 178)))); box('rod', [0,-3.3,-3.5], 2.9, 2.9, .5, gold)
    m.bone('crank', 'rod', [-1.0,-3.3,-.2]); box('crank', [-1.7,-3.3,-.2], 1.4, .45, .45, dark); box('crank', [-2.4,-4.2,-.2], .35, 2.3, .5, metal); box('crank', [-3.2,-5.2,-.2], 1.5, .9, .9, dark)
    cuts = np.linspace(-7.4, -TIP, 6); parent = 'rod'; size = [.78, .62, .48, .36, .26]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        nm = f'blank{i+1}'; m.bone(nm, parent, [0,0,a]); parent = nm; s = size[i]
        box(nm, [0,0,(a+b)/2], s, s, abs(b - a) + .1, flat((44, 74, 58), .10, (6.1, .28, (206, 164, 70))))
        g = [0, -s/2 - .55, b + .5]; r = 1.15 - i*.16
        m.plate(nm, g, [0,1,0], [0,0,1], r*1.3, r*1.3, lambda P, g=g, r=r: rgba(solid(P.shape[:2], (176, 184, 190)), np.abs(np.hypot(P[...,0], P[...,1] - g[1]) - r*.45) < r*.17), double=True, px=6)
        m.plate(nm, [0, -s/2 - .55, (a+b)/2], [0,1,0], [1,0,0], abs(b - a), .12, lambda P: rgba(solid(P.shape[:2], (226, 234, 224)), np.ones(P.shape[:2], bool)), double=True, px=.5)
    return m
# ---------------------------------------------------------------- hand net: grip at the origin, hoop toward -Z, bag hanging down
def net():
    m = Model(128, 128, 2.6); m.bone('net_hold', None, [0,0,0]); m.bone('net_scoop', 'net_hold', [0,0,0]); B = 'net_scoop'
    def tone(rgb, grain=.12):
        def f(P): k = noise(P[...,2]*2.4 + P[...,0]*5, P[...,1]*5 + P[...,2]); return rgba(solid(k.shape, rgb) * (1 + (k - .5)*2*grain)[..., None], np.ones(k.shape, bool))
        return f
    wood, wrap, steel = tone((158, 112, 66), .24), tone((40, 46, 50)), tone((176, 184, 190), .07)
    m.box(B, [0,0,1.6], 1.5, 1.5, 7.2, wrap); m.box(B, [0,0,-6.4], 1.15, 1.15, 9.0, wood); m.box(B, [0,0,-11.4], 1.4, 1.4, 1.4, steel)
    N, R, Z = 10, 5.4, -17.2; ring = lambda i, r, y: np.array([r*math.sin(i*2*math.pi/N), y, Z + r*math.cos(i*2*math.pi/N)])
    def mesh(P):                                     # string squares, with holes between
        a = np.arctan2(P[...,0], P[...,2] - Z) * R; g = lambda v, s: np.abs((v / s) % 1 - .5) > .36
        return rgba(solid(a.shape, (214, 224, 206)), g(a, 1.13) | g(P[...,1], 1.05))
    for i in range(N):                               # hoop, then two rows of bag
        a, b = ring(i, R, 0), ring(i + 1, R, 0); c, d = (a + b)/2, b - a; w = np.linalg.norm(d) + .34; out = unit(c - [0, 0, Z])
        for n, up in ((out, [0,1,0]), (-out, [0,1,0]), ([0,1,0], out), ([0,-1,0], out)): m.plate(B, c + np.array(n)*.36, up, n, w, .72, steel)
        for (r0, y0), (r1, y1) in (((R, -.2), (R*.86, -3.6)), ((R*.86, -3.6), (R*.42, -6.6))):
            q = [ring(i, r0, y0), ring(i+1, r0, y0), ring(i, r1, y1), ring(i+1, r1, y1)]; mid = sum(q)/4; up = unit((q[0] + q[1]) - (q[2] + q[3])); n = unit(np.cross(q[1] - q[0], up)); n = n if n @ out > 0 else -n
            m.plate(B, mid, up, n, np.linalg.norm(q[1] - q[0]), np.linalg.norm((q[0] + q[1]) - (q[2] + q[3]))/2, mesh, double=True, px=5)
    m.plate(B, [0, -6.6, Z], [0,0,-1], [0,-1,0], R*.86, R*.86, lambda P: (lambda g: rgba(solid(P.shape[:2], (214, 224, 206)), g(P[...,0]) | g(P[...,2])))(lambda v: np.abs((v / 1.1) % 1 - .5) > .36), double=True, px=5)
    return m
NET_FP = hold(*FIRST_PERSON, facing([-.34, .30, -.88], [-.05, 1, .3]), [9.0, 17.4, -13.0])
NET_TP = hold([-20, 0, 0], [0,0,0], np.eye(3), facing([.03, .10, -.99], [0, 1, .1]), [6.0, 13.4, -4.2])
AIM = np.array([-.30, .47, -.83]); GRIP_AT = np.array([11.2, 16.6, -19.5])      # first person: where the grip sits, which way the tip points
ROD_FP = hold(*FIRST_PERSON, facing(AIM, [.10, 1, .3]), GRIP_AT)
ROD_TP = hold([-20, 0, 0], [0,0,0], np.eye(3), facing([.05, .62, -.78], [0, 1, .3]), [6.0, 13.4, -4.2])
def tip_offset():
    """Rod tip from the eye, in blocks: right, up, forward. The scripts aim the line here."""
    p = (GRIP_AT + unit(AIM)*TIP - [0, EYE_Y, 0]) / 16 * .9375; return [round(float(p[0]), 2), round(float(p[1]), 2), round(float(-p[2]), 2)]

b = lambda **k: {n: ({'rotation': v} if not isinstance(v, dict) else v) for n, v in k.items()}
sin = lambda hz, amp, ph=0: f'math.sin(query.anim_time * {hz*360:g} - {ph}) * {amp}'
GO = 'variable.go'                                   # 0 resting, 1 being pulled
ANIMS = {
  'animation.bass_lure.line': b(line={'rotation': ['variable.lp', 'variable.ly - query.body_y_rotation', 0], 'scale': [1, 1, 'variable.ll']}),
  'animation.bass_lure.heading': b(lure={'rotation': [0, 'query.property(\'bass:yaw\') - query.body_y_rotation', 0], 'scale': [.6, .6, .6]}),
  'animation.bass_lure.popper': b(lure={'rotation': [f'-14 + {GO} * 20 + {sin(.7, 2.5)}', f'{sin(2.6, 16)} * {GO}', f'{sin(.5, 3)}'], 'position': [0, f'.5 + {sin(.6, .35)}', 0]}, tail=[f'8 - {GO} * 8', f'{sin(2.6, 14, 60)} * {GO}', 0]),
  'animation.bass_lure.minnow': b(lure=[f'-6 + {GO} * 16', f'{sin(5.5, 13)} * {GO}', f'{sin(5.5, 24, 60)} * {GO} + {sin(.6, 3)}'], tail=[0, f'{sin(5.5, 10, 90)} * {GO}', 0]),
  'animation.bass_lure.grub': b(lure=[f'14 - {GO} * 10', f'{sin(1.4, 5)} * {GO}', 0], tail=[0, f'{sin(4.2, 34)} * (0.2 + {GO} * 0.8)', 0], tail2=[0, f'{sin(4.2, 52, 80)} * (0.2 + {GO} * 0.8)', 0]),
  'animation.bass_lure.spoon': b(lure=[f'10 - {GO} * 8', f'{sin(3.2, 20)} * {GO}', f'{sin(3.2, 48, 70)} * {GO} + {sin(.5, 6)}'], tail=[0, f'{sin(3.2, 22, 120)} * {GO}', f'{sin(3.2, 30, 20)} * {GO}']),
  'animation.bass_lure.fly': b(lure={'rotation': [f'6 + {sin(.8, 4)} - {GO} * 14', f'{sin(.45, 9)}', f'{sin(.6, 5, 40)}'], 'position': [0, f'{sin(.8, .30)}', 0]}, tail=[f'{sin(1.6, 7, 60)}', f'{sin(2.4, 9)} * {GO}', 0]),
  'animation.bass_rod.hold_first_person': b(rod={'rotation': ROD_FP[0], 'position': ROD_FP[1]}),
  'animation.bass_rod.hold_third_person': b(rod={'rotation': ROD_TP[0], 'position': ROD_TP[1]}),
  'animation.bass_net.hold_first_person': b(net_hold={'rotation': NET_FP[0], 'position': NET_FP[1]}),
  'animation.bass_net.hold_third_person': b(net_hold={'rotation': NET_TP[0], 'position': NET_TP[1]}),
  'animation.bass_net.scoop': b(net_scoop={'rotation': ['26 * variable.dip', '-8 * variable.dip', 0], 'position': [0, '-1 * variable.dip', '-1.5 * variable.dip']}),
  'animation.bass_rod.reel': b(crank=['query.anim_time * -640', 0, 0], **{f'blank{i}': [f'{k} + {sin(7, .5, i*30)}', 0, 0] for i, k in zip(range(1, 6), (3, 5, 7, 9, 10))}),
}
if __name__ == '__main__':
    geos = []
    for nm, f in (('popper', popper), ('minnow', minnow), ('grub', grub), ('spoon', spoon), ('fly', fly)):
        m = f(); img, used = m.atlas.pack(); write_png(f'textures/entity/bass_lure_{nm}.png', img)
        geos.append(m.geometry(f'geometry.bass_lure_{nm}', bounds=(70, 40, [0, 0, 0]))); print(nm, 'pieces', m.pieces(), 'rows', used, '/', m.tex[1])
    write_geo('models/entity/bass_lures.geo.json', *geos)
    m = rod(); img, used = m.atlas.pack(); write_png('textures/entity/bass_rod.png', img)
    write_geo('models/entity/bass_rod.geo.json', m.geometry('geometry.bass_rod', (0, 24, 0), [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}], (6, 6, [0, 1, 0])))
    n = net(); img, low = n.atlas.pack(); write_png('textures/entity/bass_net.png', img)
    write_geo('models/entity/bass_net.geo.json', n.geometry('geometry.bass_net', (0, 24, 0), [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}], (5, 5, [0, 1, 0]))); print('net pieces', n.pieces(), 'rows', low)
    write_json('animations/bass_tackle.animation.json', {'format_version': '1.8.0', 'animations': {k: {'loop': True, 'bones': v} for k, v in ANIMS.items()}})
    print('rod pieces', m.pieces(), 'rows', used, '| tip', tip_offset(), '| FP', ROD_FP, '| TP', ROD_TP)
