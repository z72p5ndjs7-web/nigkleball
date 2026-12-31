#!/usr/bin/env python3
"""Popper, minnow, jig (called grub in the files), gold spoon, fly, deep minnow, micro jig, small fly, and the rod, reel and net: geometry, skins and animations.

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
def strand(r, mid, z0):
    """A round body of radius r(t) whose middle rises and falls along mid(t)."""
    return lambda t, phi: np.array([float(r(t))*math.sin(phi), float(mid(t)) + float(r(t))*math.cos(phi), t + z0], float)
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
def new(nose, tail, tail2, tex=64, head=(0, 0, 0)):          # `head`: the point the body swings about
    m = Model(128, tex, 9); m.bone('root', None, [0,0,0]); m.bone('heading', 'root', [0,0,0]); m.bone('lure', 'heading', list(head)); m.bone('tail', 'lure', tail); m.bone('tail2', 'tail', tail2)
    m.bone('line', 'root', [0,0,0])
    for n, up in (([1,0,0], [0,1,0]), ([0,1,0], [1,0,0])):
        m.plate('line', [0,0,-8], up, n, 16, .30, lambda P: rgba(solid(P.shape[:2], (228, 236, 226)), np.ones(P.shape[:2], bool)), px=.5, double=True)
    m.atlas.begin(); return m
half = lambda t: np.linspace(0, math.pi, 6)

def popper():
    """Golden yellow, cupped face, big dark eye in an orange blush, a treble under the belly and one at the tail."""
    m = new([0, .1, -2.9], [0, .1, 2.95], [0, .1, 4], 128); Z = -2.8
    r = curve([(0,1.05),(.3,1.16),(1.1,1.22),(2.2,1.10),(3.6,.84),(4.9,.56),(5.7,.42)]); hi = curve([(0,1.08),(.4,1.20),(1.4,1.34),(2.6,1.30),(4.0,1.08),(5.2,.82),(5.7,.70)]); lo = curve([(0,-1.10),(.4,-1.18),(1.3,-1.16),(2.6,-.94),(4.0,-.52),(5.2,-.16),(5.7,-.02)])
    body = shape(r, hi, lo, Z); EY = (.86, .40)
    def paint(P):
        t, y = P[...,2] - Z, P[...,1]; mid = (hi(t) + lo(t))/2; hn = (y - mid) / ((hi(t) - lo(t))/2)
        col = np.stack([np.interp(hn, [-1, -.45, -.05, .22, .42, .62, 1], v) for v in ([255,255,246,196,204,255,255],[176,192,170,108,118,206,222],[22,28,20,12,14,30,62])], -1)     # one dark bronze reflection along the side
        head = 1 - step(1.55, 1.95, t + .22*hn); col = mix(col, (252, 178, 44), head * .82)
        for edge in (1.72, 2.30): d = t - (edge - .42*hn**2); col = mix(col, (255, 226, 120), np.exp(-(d/.06)**2) * (np.abs(hn) < .85) * .75); col = mix(col, (206, 118, 18), np.exp(-((d + .13)/.07)**2) * (np.abs(hn) < .85) * .55)       # gill covers, moulded in
        col = mix(col, (240, 72, 18), (1 - step(.42, .86, np.hypot(t - EY[0] - .06, y - EY[1]))) * .95); col = mix(col, (240, 108, 24), (1 - step(.0, .34, t)) * step(.2, -.9, hn) * .8)
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .35, 1.1, 2.2, 3.4, 4.6, 5.7], half, paint, mirror='lure', px=11)
    def cup(P):
        d = np.hypot(P[...,0], P[...,1]) / 1.10; col = mix(solid(d.shape, (168, 78, 10)), (255, 196, 60), step(.2, .95, d)); return rgba(np.where((d < .15)[..., None], STEEL, col), d < 1)
    m.plate('lure', [0, 0, Z + .01], [0,1,0], [0,0,-1], 2.3, 2.3, cup, px=11)
    m.plate('lure', [0, .34, Z + 5.69], [0,1,0], [0,0,1], .9, .9, lambda P: rgba(solid(P.shape[:2], (236, 164, 26)), np.hypot(P[...,0]/.44, (P[...,1] - .34)/.38) < 1), px=11)
    c, n = np.array([1.15, EY[1], Z + EY[0]]), unit(np.array([1., .22, -.10])); up = unit(np.array([0,1.,0]) - n*n[1]); fw = np.cross(up, n); fw = fw*np.sign(fw[2])
    def eye(P):
        u, v = (P - c) @ fw / .50, (P - c) @ up / .50; d = np.hypot(u, v); col = np.where((d > .84)[..., None], (150, 140, 120), solid(d.shape, (18, 16, 12)))
        col = np.where(((d < .84) & (d > .60) & (v < .25))[..., None], (222, 196, 40), col); return rgba(np.where((np.hypot(u + .22, v - .34) < .22)[..., None], (244, 244, 236), col), d < 1)
    m.plate('lure', c + n*.09, up, n, 1.05, 1.05, eye, 'lure', px=16)
    loop = lambda c, r: (lambda P: rgba(solid(P.shape[:2], STEEL), np.abs(np.hypot(P[...,1] - c[1], P[...,2] - c[2]) - r) < .08))
    for bone, c, r in (('lure', [0, -1.12, -.55], .20), ('tail', [0, .28, 3.1], .22)): m.plate(bone, c, [0,1,0], [1,0,0], r*2.9, r*2.9, loop(c, r), double=True, px=14)
    add_treble(m, 'lure', -1.38, -.55, 1.3); add_treble(m, 'tail', .05, 3.25, 1.25)
    return m

def minnow(deep=False):
    """deep: fatter, navy over white, with the long bill that takes it down."""
    m = new([0, .05, -3.5], [0, .1, 3.0], [0, .1, 4], 128 if deep else 64); k = 1.16 if deep else 1.
    r = curve([(0,.12),(.5,.42*k),(1.6,.62*k),(3,.62*k),(5,.42),(6.4,.14)]); hi = curve([(0,.15),(.6,.62*k),(2,.98*k),(3.6,.92*k),(5.2,.60),(6.4,.24)]); lo = curve([(0,-.15),(.6,-.58*k),(2,-.95*k),(3.6,-.88*k),(5.2,-.55),(6.4,-.2)])
    body = shape(r, hi, lo, -3.3)
    RAMP = [-1,-.6,-.35,.0,.35,.6,1], ([252,252,246,222,70,24,14],[252,253,248,232,104,42,26],[248,252,250,242,176,104,70]) if deep else ([246,240,206,226,150,52,24],[132,170,214,236,196,96,52],[52,110,220,240,196,86,60])
    def paint(P):
        t, y = P[...,2] + 3.3, P[...,1]; hn = y / np.maximum(np.where(y > 0, hi(t), -lo(t)), .1)
        col = np.stack([np.interp(hn, RAMP[0], v) for v in RAMP[1]], -1)
        sc = np.hypot((t*3.4 + .5*(np.floor(y*4.6) % 2)) % 1 - .5, (y*4.6) % 1 - .5)
        col = col * (1 + (.10*(1 - step(.1, .35, sc)) - .14*step(.38, .5, sc)) * step(1.3, 1.7, t))[..., None]
        if deep: col = mix(col, (150, 196, 240), np.exp(-((hn - .20)/.10)**2) * step(1.4, 2.2, t) * .6)                   # a line of light where blue meets white
        else: bars = step(.35, .8, np.sin(t*4.2)) * step(.15, .45, hn) * step(1.6, 2, t); col = mix(col, (18, 34, 34), bars*.7)
        col = mix(col, (24, 30, 30), (1 - step(.10, .24, np.hypot(t - 1.75, (y - .02)*1.1))) * (.0 if deep else .9))
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .5, 1.6, 3, 4.6, 6.0, 6.4], half, paint, mirror='lure')
    if deep:                                         # clear bill, two units long, lying close to level
        root, along = np.array([0, -.42, -2.95]), unit(np.array([0, -.50, -1.]))
        def bill(P):
            a, x = (P - root) @ along, np.abs(P[...,0]); w = np.interp(a, [0, .5, 1.5, 2.1, 2.4], [.34, .52, .84, .74, .30]); edge = step(.70, .96, x / w)
            return rgba(mix(mix(solid(a.shape, (214, 236, 244)), (150, 194, 214), edge), (180, 188, 194), (np.hypot(x, a - .75) < .16) * 1.), (x < w) & (a > -.05) & (a < 2.4))
        m.plate('lure', root + along*1.18, along, np.cross(along, [1., 0, 0]), 1.8, 2.5, bill, double=True)
    else:
        def lip(P):
            x, d = P[...,0], (P[...,1] + .30) * -1.0; k = np.hypot(x / .72, (d - .48) / .72)
            return rgba(mix(solid(x.shape, (206, 232, 238)), (150, 190, 204), step(.6, .95, k)), k < 1)
        m.plate('lure', [0, -.78, -3.35], [0, 1, .80], [0, .80, -1], 1.6, 1.7, lip, double=True)
    add_eye(m, 'lure', [.54*k, .24, -2.35], [1, .15, -.25], .38 if deep else .33, (250, 214, 70) if deep else (244, 244, 236))
    add_treble(m, 'lure', -.86*k, -1.0, 1.15); add_treble(m, 'tail', -.05, 3.1, 1.1)
    return m

def big_minnow():
    """Long and slim, deep red over a pale orange belly with dark bars, three trebles: a mouthful that only big fish manage."""
    m = new([0, .05, -5.3], [0, .1, 4.6], [0, .1, 5.6], 128)
    r = curve([(0,.12),(.6,.42),(2,.60),(4.4,.60),(7,.46),(9,.26),(10,.14)]); hi = curve([(0,.14),(.8,.56),(2.6,.84),(5,.80),(7.6,.54),(9.2,.28),(10,.22)]); lo = curve([(0,-.14),(.8,-.52),(2.6,-.80),(5,-.74),(7.6,-.48),(9.2,-.24),(10,-.18)])
    body = shape(r, hi, lo, -5.1)
    def paint(P):
        t, y = P[...,2] + 5.1, P[...,1]; hn = y / np.maximum(np.where(y > 0, hi(t), -lo(t)), .1)
        col = np.stack([np.interp(hn, [-1,-.6,-.3,.05,.4,.65,1], v) for v in ([255,255,238,226,200,140,104],[196,160,84,34,20,12,8],[140,92,50,28,24,16,14])], -1)
        sc = np.hypot((t*3.4 + .5*(np.floor(y*4.6) % 2)) % 1 - .5, (y*4.6) % 1 - .5)
        col = col * (1 + (.12*(1 - step(.1, .35, sc)) - .14*step(.38, .5, sc)) * step(1.5, 2, t))[..., None]
        col = mix(col, (70, 6, 10), step(.35, .8, np.sin(t*3.3)) * step(.2, .55, hn) * step(2.2, 2.7, t) * .75)
        col = mix(col, (255, 190, 90), np.exp(-((hn + .06)/.08)**2) * step(2, 3, t) * .55)                   # a gold line down the flank
        col = mix(col, (90, 8, 12), np.exp(-((t - 2.35 + .35*hn**2)/.09)**2) * (np.abs(hn) < .8) * .7)      # the gill cover
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .6, 2, 4, 6, 8, 9.4, 10], half, paint, mirror='lure')
    def lip(P):
        x, d = P[...,0], (P[...,1] + .30) * -1.0; k = np.hypot(x / .66, (d - .52) / .78)
        return rgba(mix(solid(x.shape, (206, 232, 238)), (150, 190, 204), step(.6, .95, k)), k < 1)
    m.plate('lure', [0, -.72, -5.15], [0, 1, .80], [0, .80, -1], 1.5, 1.8, lip, double=True)
    add_eye(m, 'lure', [.53, .22, -3.9], [1, .15, -.25], .36, (255, 210, 60))
    add_treble(m, 'lure', -.82, -2.4, 1.15); add_treble(m, 'lure', -.76, 1.6, 1.15); add_treble(m, 'tail', -.05, 5.1, 1.15)
    return m

def crankbait():
    """Short, fat and orange with dark bars down a browner back, and a wide square bill that digs it down."""
    m = new([0, .1, -3.0], [0, .1, 2.9], [0, .1, 3.9], 128); Z = -2.9
    r = curve([(0,.20),(.4,.80),(1.2,1.30),(2.4,1.38),(3.6,1.02),(4.8,.46),(5.6,.18)]); hi = curve([(0,.26),(.5,1.02),(1.4,1.70),(2.6,1.82),(3.8,1.30),(4.9,.62),(5.6,.40)]); lo = curve([(0,-.24),(.5,-.90),(1.4,-1.52),(2.6,-1.60),(3.8,-1.12),(4.9,-.46),(5.6,-.24)])
    body = shape(r, hi, lo, Z)
    def paint(P):
        t, y = P[...,2] - Z, P[...,1]; hn = y / np.maximum(np.where(y > 0, hi(t), -lo(t)), .1)
        col = np.stack([np.interp(hn, [-1,-.55,-.2,.2,.5,.72,1], v) for v in ([255,255,255,250,224,150,96],[222,184,142,112,84,54,34],[120,56,18,8,8,10,10])], -1)
        sc = np.hypot((t*3 + .5*(np.floor(y*4) % 2)) % 1 - .5, (y*4) % 1 - .5)
        col = col * (1 + (.10*(1 - step(.1, .35, sc)) - .12*step(.38, .5, sc)) * step(1.6, 2.1, t))[..., None]
        col = mix(col, (48, 22, 8), step(.3, .75, np.sin(t*4.1 + 1)) * step(.3, .62, hn) * step(1.7, 2.1, t) * .8)
        col = mix(col, (150, 62, 8), np.exp(-((t - 1.85 + .45*hn**2)/.09)**2) * (np.abs(hn) < .8) * .75)    # the gill cover
        return rgba(col, np.ones(t.shape, bool))
    m.tube('lure', body, [0, .4, 1.2, 2.4, 3.6, 4.8, 5.6], half, paint, mirror='lure', px=11)
    root, along = np.array([0, -.62, -2.55]), unit(np.array([0, -.80, -1.]))
    def bill(P):
        a, x = (P - root) @ along, np.abs(P[...,0]); w = np.interp(a, [0, .5, 1.3, 1.8, 2.05], [.50, .82, 1.12, 1.04, .66]); edge = step(.72, .96, x / w)
        return rgba(mix(mix(solid(a.shape, (214, 236, 244)), (150, 194, 214), edge), (180, 188, 194), (np.hypot(x, a - .65) < .18) * 1.), (x < w) & (a > -.05) & (a < 2.05))
    m.plate('lure', root + along*1.0, along, np.cross(along, [1., 0, 0]), 2.4, 2.2, bill, double=True)
    add_eye(m, 'lure', [1.06, .42, -1.75], [1, .18, -.30], .46, (250, 226, 90))
    add_treble(m, 'lure', -1.66, -.2, 1.35); add_treble(m, 'tail', -.05, 3.05, 1.2)
    return m

def tuft(m, bone, root, along, long, wide, pale, dark, seed=0, px=16):
    """Soft fibres trailing from a point, as two crossed plates."""
    root, along = np.array(root, float), unit(np.array(along, float))
    for side in (np.array([1., 0, 0]), unit(np.cross(along, [1., 0, 0]))):
        def f(P, side=side):
            q = P - root; a, b = q @ along / long, q @ side / wide; k = noise(b*9 + 5 + seed, a*1.3 + seed); w = .22 + .55*np.sin(np.clip(a, 0, 1)*2.1)
            return rgba(mix(solid(a.shape, pale), dark, step(.42, .72, k)), (a > 0) & (a < .72 + .40*k) & (np.abs(b) < w*(.70 + .5*k)))
        m.plate(bone, root + along*long*.54, along, np.cross(along, side), wide*1.7, long*1.12, f, double=True, px=px)
def small_hook(m, z0, z1, y=0., up=True, r=.34):
    """One fine hook: shank from z0 to z1, bent up (jig) or down (fly)."""
    s = 1 if up else -1
    def f(P):
        z, v = P[...,2], (P[...,1] - y)*s; k = (np.abs(v) < .055) & (z > z0) & (z < z1) | (np.abs(np.hypot(z - z1, v - r) - r) < .06) & (z > z1 - .02) | (np.abs(v - 2*r) < .055) & (z > z1 - .55) & (z < z1 + .02) | (np.hypot(z - z1 + .45, v - 2*r + .09) < .10)
        return rgba(solid(z.shape, (184, 190, 196)), k)
    m.plate('lure', [0, y + s*r, (z0 + z1 + r)/2], [0,1,0], [1,0,0], z1 - z0 + r*2 + .3, r*2.8, f, double=True, px=16)

def jig():
    """Micro jig: a pinhead of orange lead with an eye, a chartreuse body and a soft white tail."""
    m = new([0, .45, -1.05], [0, 0, .35], [0, 0, 1.2], 128); hr = curve([(0,.10),(.16,.36),(.45,.52),(.8,.44),(1.05,.26)]); head = shape(hr, hr, lambda t: -hr(t), -1.5)
    br = lambda t: .27 + .05*np.cos(np.asarray(t)*math.pi*2/.26); body = shape(br, br, lambda t: -br(t), -.5)
    def lead(P): return rgba(mix(mix(solid(P.shape[:2], (246, 104, 34)), (255, 176, 96), step(.15, .5, P[...,1])), (196, 60, 20), step(-.1, -.5, P[...,1])), np.ones(P.shape[:2], bool))
    def chenille(P): k = noise(P[...,2]*9, P[...,1]*9 + P[...,0]*7); return rgba(mix(solid(k.shape, (176, 206, 40)), (232, 244, 110), k), np.ones(k.shape, bool))
    m.tube('lure', head, [0, .16, .45, .8, 1.05], half, lead, mirror='lure', px=15); m.tube('lure', body, [0, .45, .95], half, chenille, mirror='lure', px=15)
    add_eye(m, 'lure', [.47, .10, -1.10], [1, .12, -.12], .24, (250, 250, 240)); small_hook(m, -1.0, .75, .28)
    tuft(m, 'tail', [0, 0, .30], [0, .02, 1], 1.9, 1.05, (250, 250, 240), (206, 222, 120)); tuft(m, 'tail2', [0, .02, .95], [0, .08, 1], 1.25, .75, (255, 255, 250), (232, 238, 190), 3)
    m.plate('lure', [0, .56, -1.12], [0,1,0], [1,0,0], .5, .5, lambda P: rgba(solid(P.shape[:2], STEEL), np.abs(np.hypot(P[...,1] - .58, P[...,2] + 1.12) - .15) < .06), double=True, px=16)
    return m

def bug():
    """Small fly: a floating bug, yellow and black, with rubbery legs and a white post to see it by."""
    m = new([0, .05, -1.2], [0, .05, .75], [0, .05, 1.2], 128); r = curve([(0,.16),(.2,.36),(.55,.42),(.85,.27),(1.2,.36),(1.65,.30),(1.95,.08)]); body = shape(r, lambda t: r(t) + .06, lambda t: -r(t) + .06, -1.1)
    def foam(P):
        t = P[...,2] + 1.1; k = noise(t*7, P[...,1]*7 + P[...,0]*5); col = mix(solid(t.shape, (246, 200, 44)), (255, 226, 110), k)
        return rgba(np.where(((t > .78) & (t < .98) | (t > 1.32) & (t < 1.52) | (t < .14))[..., None], (34, 30, 28), col), np.ones(t.shape, bool))
    m.tube('lure', body, [0, .2, .55, .85, 1.2, 1.65, 1.95], half, foam, mirror='lure', px=15); add_eye(m, 'lure', [.33, .16, -.82], [1, .3, -.3], .15, (200, 40, 30)); small_hook(m, -1.0, .72, -.05, False, .30)
    c = np.array([0, .10, -.28]); n = unit(np.array([0, .12, -1.]))
    def hackle(P):
        a, b = P[...,0], P[...,1] - .10; d, th = np.hypot(a, b), np.arctan2(b, a); k = noise(th*7 + 20, d*.4); return rgba(mix(solid(d.shape, (120, 84, 50)), (214, 176, 120), step(.3, .9, d)), (d > .2) & (d < .62 + .42*k) & (np.abs((th*22/(2*math.pi)) % 1 - .5) > .25))
    for z in (0, .26): m.plate('lure', c + [0, 0, z], [0,1,0], n, 2.1, 2.1, hackle, double=True, px=14)
    tuft(m, 'lure', [0, .32, -.42], [0, 1, .15], .85, .55, (252, 252, 246), (222, 226, 222)); tuft(m, 'tail', [0, .06, .75], [0, .10, 1], .9, .5, (214, 176, 120), (120, 84, 50), 7)
    return m

def shad():
    """The jig: a soft paddle-tail shad over a buried lead head. Teal scaled back, pearl belly, black pepper, a big silver eye, a clear tail, one hook out of the back."""
    m = new([0, .62, -2.35], [0, .10, 1.7], [0, .22, 3.0], 128); Z = -2.9
    hi = curve([(0,.02),(.15,.28),(.6,.62),(1.3,.88),(2.2,1.0),(3.2,.94),(4.4,.72),(5.4,.52),(6.1,.46)]); lo = curve([(0,-.16),(.15,-.36),(.6,-.62),(1.4,-.84),(2.4,-.86),(3.4,-.66),(4.4,-.38),(5.4,-.12),(6.1,-.02)])
    r = curve([(0,.12),(.15,.26),(.6,.48),(1.4,.64),(2.4,.66),(3.4,.55),(4.4,.40),(5.4,.27),(6.1,.18)]); body = shape(r, hi, lo, Z)
    def flesh(P):
        t, y = P[...,2] - Z, P[...,1]; mid = (hi(t) + lo(t))/2; hn = (y - mid) / ((hi(t) - lo(t))/2); clear = step(5.0, 6.0, t)
        k = noise(t*4, y*5); col = mix(solid(t.shape, (188, 206, 212)), (236, 242, 244), step(-.35, -.95, hn)); col = mix(col, (224, 226, 232), (np.abs((t*3.2) % 1 - .5) < .10) * (hn < -.25) * .5)       # moulded ribs along the belly
        back = step(-.12, .20, hn + (k - .5)*.22); a, b = t / .30, y / .22; i = np.floor(b); u = np.abs((a + .5*(i % 2)) % 1 - .5) + np.abs(b % 1 - .5)
        teal = mix(solid(t.shape, (24, 122, 124)), (150, 222, 216), (u < .36) * step(.9, 1.5, t) * .85); teal = mix(teal, (10, 74, 86), step(.55, 1.0, hn) * .7); col = mix(col, teal, back)
        col = mix(col, (206, 208, 130), np.exp(-((t - 1.75)/.30)**2 - ((hn + .15)/.35)**2) * .55); col = mix(col, (120, 206, 206), (np.abs(hn + .42 + (t - 2.9)*.10) < .08) * (t > 2.3) * (t < 3.5) * .8)        # yellow behind the gill, the little side fin
        col = mix(col, (96, 126, 132), (np.abs(t - 1.55 - .22*(1 - hn**2)) < .05) * (np.abs(hn) < .8) * .55); col = mix(col, (216, 230, 234), clear * .85)
        pepper = noise(t*14 + 3, y*14 + P[...,0]*9 + 11); return rgba(np.where((pepper > .84)[..., None], (18, 30, 34), col), np.ones(t.shape, bool))
    m.tube('lure', body, [0, .15, .6, 1.4, 2.4, 3.5, 4.6], half, flesh, mirror='lure', px=13); m.tube('tail', body, [4.55, 5.3, 6.1], half, flesh, mirror='tail', px=13)
    add_eye(m, 'lure', [.50, .13, Z + .82], [1, .06, -.22], .36, (226, 240, 255))
    def paddle(P):                                   # clear rubber, sweeping down and back from a thin neck
        z, y = P[...,2] - 3.1, P[...,1]; mid = .24 - .30*np.maximum(z - .35, 0)**1.35; w = np.interp(z, [-.1, .25, .8, 1.3, 1.75, 1.95], [.23, .27, .52, .72, .60, .20])
        k = noise(z*9 + 5, y*9); return rgba(np.where((k > .83)[..., None], (40, 52, 58), mix(solid(z.shape, (214, 228, 234)), (242, 247, 250), step(.2, 1.6, z))), np.abs(y - mid) < w)
    m.atlas.begin(); m.plate('tail2', [0, 0, 4.05], [0,1,0], [1,0,0], 2.15, 2.6, paddle, double=True, px=13)
    def hook(P):
        z, y = P[...,2], P[...,1]; eyelet = np.abs(np.hypot(z + 2.28, y - .98) - .19) < .075; neck = (np.abs(z + 2.24) < .07) & (y > .55) & (y < .82)
        bend = (np.abs(np.hypot(z - .10, y - 1.42) - .46) < .075) & (z > .02) | (np.abs(z - .56) < .075) & (y < 1.44) & (y > .6) | (np.abs(y - 1.88 + .22*(.1 - z)) < .07) & (z < .12) & (z > -.95) | (np.hypot(z + .62, y - 1.60) < .12)
        return rgba(solid(z.shape, (92, 98, 104)), eyelet | neck | bend)
    m.plate('lure', [0, 1.3, -.8], [0,1,0], [1,0,0], 3.7, 1.7, hook, double=True, px=13)
    return m

def spoon():
    """A bent, dished leaf of hammered gold. The broad side faces sideways so the flash shows."""
    m = new([0, 0, -2.9], [0, 0, 2.95], [0, 0, 4], 128, head=(0, 0, -3.0)); L = 5.7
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

# ---------------------------------------------------------------- hooks to be baited: bare, with a lead, under a float
def rig(kind):
    """`drop` carries the hook and whatever is on it, straight below the float, or at the lead. `leader` is one block of line, stretched by the client."""
    m = Model(128, 128, 9); m.bone('root', None, [0,0,0]); m.bone('heading', 'root', [0,0,0]); m.bone('lure', 'heading', [0,0,0]); m.bone('drop', 'heading', [0,0,0]); m.bone('hook', 'drop', [0,0,0]); m.bone('bread', 'hook', [0,-1.1,.7]); m.bone('worm', 'hook', [0,-1.2,.6]); m.bone('worm_a', 'worm', [0,-1.35,-.2]); m.bone('worm_b', 'worm', [0,-1.35,1.5])
    m.bone('line', 'root', [0,0,0]); m.bone('leader', 'root', [0,0,0])
    for bone, c, across, long in (('line', [0,0,-8], (([1,0,0],[0,1,0]), ([0,1,0],[1,0,0])), 0), ('leader', [0,-8,0], (([1,0,0],[0,1,0]), ([0,0,1],[0,1,0])), 1)):
        for n, up in across: m.plate(bone, c, up, n, .30 if long else 16, 16 if long else .30, lambda P: rgba(solid(P.shape[:2], (228, 236, 226)), np.ones(P.shape[:2], bool)), px=.5, double=True)
    m.atlas.begin()
    def wire(P):                                     # eye, shank, round bend, barbed point
        z, y = P[...,2], P[...,1]; w = .13; bend = (np.abs(np.hypot(z - .72, y + 1.35) - .72) < w) & (y < -1.33)
        k = (np.abs(z) < w) & (y < -.2) & (y > -1.36) | bend | (np.abs(z - 1.44) < w*np.clip((y + .1)/-.5, .25, 1)) & (y > -1.36) & (y < -.42) | (np.abs(np.hypot(z, y) - .22) < .095) | (np.abs(z - 1.24 - (y + .78)*.5) < .07) & (y > -1.0) & (y < -.62)
        return rgba(mix(solid(z.shape, (120, 126, 134)), (206, 212, 218), step(-.4, .4, np.sin(z*5 + y*3))), k)
    m.plate('hook', [0, -.95, .7], [0,1,0], [1,0,0], 2.4, 2.6, wire, double=True, px=14)
    blob = curve([(0,.25),(.25,.82),(.9,1.06),(1.6,.98),(2.1,.62),(2.35,.2)])
    def crumb(P):                                    # a torn lump of bread, some of the crust left on
        k = noise(P[...,2]*3.1 + 4, P[...,1]*3.1 + P[...,0]*2.3); holes = noise(P[...,2]*6 + 9, P[...,1]*6 + P[...,0]*5); col = mix(solid(k.shape, (250, 236, 200)), (232, 208, 156), k); col = np.where((holes > .80)[..., None], (206, 176, 120), col)
        return rgba(mix(col, (178, 112, 48), step(-.95, -.62, P[...,1] + (k - .5)*.4)), np.ones(k.shape, bool))
    m.tube('bread', strand(blob, lambda t: -1.35, -.45), [0, .25, .9, 1.6, 2.1, 2.35], half, crumb, mirror='bread', px=11)
    along = lambda t: -1.35 + .42*np.sin(np.asarray(t)*1.9); r = lambda t: .30*np.clip(np.minimum(np.asarray(t, float) + .25, 6.45 - np.asarray(t, float)) / .5, .25, 1)
    def skin(P):
        t = P[...,2] + 2.4; c = solid(t.shape, (206, 118, 104)); c = np.where(((t*3.4) % 1 < .26)[..., None], (172, 88, 80), c); return rgba(mix(c, (228, 160, 138), (t > 1.7)*(t < 2.4)*.8), np.ones(t.shape, bool))
    for bone, ts in (('worm_a', [0, .35, .8, 1.3, 1.75, 2.2]), ('worm', [2.2, 2.65, 3.1, 3.5, 3.9]), ('worm_b', [3.9, 4.35, 4.8, 5.3, 5.8, 6.2])): m.tube(bone, strand(r, along, -2.4), ts, half, skin, mirror=bone, px=11)
    if kind == 'sinker':                             # an egg of lead on the line, a hand's breadth above the hook
        e = curve([(0,.18),(.25,.62),(.9,.92),(1.6,.80),(2.2,.44),(2.45,.16)]); lead = lambda P: rgba(mix(mix(solid(P.shape[:2], (96, 100, 108)), (164, 170, 178), step(.2, .85, P[...,1])), (62, 66, 74), step(-.1, -.8, P[...,1])) * (1 + (noise(P[...,2]*4, P[...,1]*4 + P[...,0]*3) - .5)*.18)[..., None], np.ones(P.shape[:2], bool))
        m.tube('lure', shape(e, e, lambda t: -e(t), -3.6), [0, .25, .9, 1.6, 2.2, 2.45], half, lead, mirror='lure', px=11)
    if kind == 'float':                              # red over white, a black waist, a bright tip to watch
        for bone in ('lure',):
            prof = curve([(0,.16),(.35,.55),(1.1,1.02),(1.9,1.20),(2.7,1.02),(3.4,.55),(3.8,.22)]); N = 10
            for i in range(N):
                a0, a1 = i*2*math.pi/N, (i + 1)*2*math.pi/N; am = (a0 + a1)/2; n = np.array([math.cos(am), 0, math.sin(am)]); side = np.cross([0, 1., 0], n)
                for y0, y1 in ((0, .35), (.35, 1.1), (1.1, 1.9), (1.9, 2.7), (2.7, 3.4), (3.4, 3.8)):
                    r0, r1 = float(prof(y0))*math.cos(math.pi/N), float(prof(y1))*math.cos(math.pi/N); mid = n*(r0 + r1)/2 + [0, (y0 + y1)/2 - 1.75, 0]; up = unit(n*(r1 - r0) + np.array([0, y1 - y0, 0])); face = np.cross(side, up); face *= np.sign(face @ n)
                    def paint(P, side=side, y0=y0, y1=y1):
                        y = P[...,1] + 1.75; w = prof(np.clip(y, 0, 3.8))*math.tan(math.pi/N)*1.08; c = np.where((y > 1.95)[..., None], (222, 40, 32), solid(y.shape, (246, 246, 240))); c = np.where((np.abs(y - 1.9) < .13)[..., None], (24, 24, 26), c); c = mix(c, (255, 190, 170), (np.abs(y - 2.75) < .3)*(side[0] > .55)*.5); return rgba(c, np.abs(P @ side) < w + .05)
                    m.plate(bone, mid, up, face, 2*max(r0, r1)*math.tan(math.pi/N)*1.2 + .1, math.hypot(r1 - r0, y1 - y0) + .06, paint, px=9)
            stick = lambda P: rgba(np.where((P[...,1] > 3.6)[..., None], (255, 236, 60), np.where((P[...,1] > 2.9)[..., None], (30, 30, 32), solid(P.shape[:2], (232, 70, 36)))), np.abs(P[...,0] + P[...,2]) < .17)
            for n in ([1,0,0], [0,0,1]): m.plate(bone, [0, 3.2, 0], [0,1,0], n, .5, 2.4, stick, double=True, px=12)
            peg = lambda P: rgba(solid(P.shape[:2], (40, 40, 44)), np.abs(P[...,0] + P[...,2]) < .12)
            for n in ([1,0,0], [0,0,1]): m.plate(bone, [0, -2.2, 0], [0,1,0], n, .4, 1.0, peg, double=True, px=12)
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
  'animation.bass_lure.heading': b(heading={'rotation': [0, 'query.property(\'bass:yaw\') - query.body_y_rotation', 0], 'scale': [.6, .6, .6]}),
  'animation.bass_lure.popper': b(lure={'rotation': [f'-14 + {GO} * 20 + {sin(.7, 2.5)}', f'{sin(2.6, 16)} * {GO}', f'{sin(.5, 3)}'], 'position': [0, f'.5 + {sin(.6, .35)}', 0]}, tail=[f'8 - {GO} * 8', f'{sin(2.6, 14, 60)} * {GO}', 0]),
  'animation.bass_lure.minnow': b(lure=[f'-6 + {GO} * 16', f'{sin(5.5, 13)} * {GO}', f'{sin(5.5, 24, 60)} * {GO} + {sin(.6, 3)}'], tail=[0, f'{sin(5.5, 10, 90)} * {GO}', 0]),
  # the paddle beats from side to side when pulled and still quivers on the way down; the body rolls against it
  'animation.bass_lure.grub': b(lure=[f'12 - {GO} * 8', f'{sin(4.4, 5, 200)} * (0.25 + {GO} * 0.75)', f'{sin(4.4, 9, 150)} * (0.25 + {GO} * 0.75)'], tail=[0, f'{sin(4.4, 15)} * (0.25 + {GO} * 0.75)', 0], tail2=[0, f'{sin(4.4, 46, 75)} * (0.25 + {GO} * 0.75)', 0]),
  # the ring at the head stays on the line's axis and only trembles; the body leans out from it and swings round that axis
  'animation.bass_lure.spoon': b(lure={'rotation': [f'10 + {GO} * 9 + {sin(6.4, 3)} * {GO}', f'{sin(3.2, 5, 40)} * {GO}', f'({sin(3.2, 78)} + {sin(.43, 75)}) * {GO} + {sin(.5, 6)}'],
      'position': [f'{sin(3.2, .16, 90)} * {GO}', f'{sin(3.2, .16)} * {GO}', 0]}, tail=[f'{sin(6.4, 10, 60)} * {GO}', f'{sin(3.2, 22, 120)} * {GO}', f'{sin(3.2, 24, 20)} * {GO}']),
  'animation.bass_lure.deep': b(lure=[f'-4 + {GO} * 30', f'{sin(4.2, 11)} * {GO}', f'{sin(4.2, 20, 60)} * {GO} + {sin(.6, 3)}'], tail=[0, f'{sin(4.2, 9, 90)} * {GO}', 0]),
  'animation.bass_lure.big': b(lure=[f'-5 + {GO} * 14', f'{sin(3.6, 14)} * {GO}', f'{sin(3.6, 20, 60)} * {GO} + {sin(.5, 3)}'], tail=[0, f'{sin(3.6, 16, 100)} * {GO}', 0]),
  'animation.bass_lure.crank': b(lure=[f'-8 + {GO} * 34', f'{sin(6.8, 9)} * {GO}', f'{sin(6.8, 30, 60)} * {GO} + {sin(.6, 4)}'], tail=[0, f'{sin(6.8, 12, 90)} * {GO}', 0]),
  'animation.bass_lure.jig': b(lure=[f'16 - {GO} * 22', f'{sin(1.8, 5)} * {GO}', 0], tail=[f'{sin(1.3, 9)}', f'{sin(2.2, 10)}', 0], tail2=[f'{sin(1.3, 14, 70)}', f'{sin(2.2, 16, 80)}', 0]),
  'animation.bass_lure.bug': b(lure={'rotation': [f'4 + {sin(.8, 4)} - {GO} * 12', f'{sin(.45, 9)}', f'{sin(.6, 5, 40)}'], 'position': [0, f'{sin(.8, .30)}', 0]}, tail=[f'{sin(1.6, 7, 60)}', f'{sin(2.4, 9)} * {GO}', 0]),
  'animation.bass_lure.fly': b(lure={'rotation': [f'6 + {sin(.8, 4)} - {GO} * 14', f'{sin(.45, 9)}', f'{sin(.6, 5, 40)}'], 'position': [0, f'{sin(.8, .30)}', 0]}, tail=[f'{sin(1.6, 7, 60)}', f'{sin(2.4, 9)} * {GO}', 0]),
  # the bait lies still but for the worm; the float stands up in the water, leans over when pulled, and holds hook and bait `hang` blocks below
  'animation.bass_lure.hook': b(leader={'scale': [0, 0, 0]}, drop={'rotation': [f'{GO} * -28', 0, f'{sin(.4, 6)}'], 'scale': [1.2, 1.2, 1.2]}, bread=[f'{sin(.5, 5)}', 0, f'{sin(.37, 7, 40)}'], worm_a=[f'{sin(.9, 24)}', f'{sin(.63, 30, 50)}', 0], worm_b=[f'{sin(.8, 26, 120)}', f'{sin(.71, 32, 10)}', 0]),
  'animation.bass_lure.sinker': b(leader={'scale': [0, 0, 0]}, lure={'position': [0, .9, 0]}, drop={'rotation': [0, 0, f'{sin(.3, 4)}'], 'position': [0, 1.9, 0], 'scale': [1.2, 1.2, 1.2]}, bread=[0, 0, f'{sin(.37, 4, 40)}'], worm_a=[f'{sin(.9, 14)}', f'{sin(.63, 30, 50)}', 0], worm_b=[f'{sin(.8, 14, 120)}', f'{sin(.71, 32, 10)}', 0]),
  'animation.bass_lure.float': b(leader={'scale': [1, 'variable.hang', 1]}, lure={'rotation': [f'{sin(.31, 4)} - {GO} * 42', 0, f'{sin(.43, 5, 30)}'], 'position': [0, f'.6 + {sin(.55, .35)}', 0], 'scale': [1.25, 1.25, 1.25]}, drop={'rotation': [0, f'{sin(.11, 60)}', f'{sin(.4, 7)}'], 'position': [0, 'variable.hang * -26.667', 0], 'scale': [1.2, 1.2, 1.2]}, bread=[f'{sin(.5, 5)}', 0, 0], worm_a=[f'{sin(.9, 24)}', f'{sin(.63, 30, 50)}', 0], worm_b=[f'{sin(.8, 26, 120)}', f'{sin(.71, 32, 10)}', 0]),
  'animation.bass_rod.hold_first_person': b(rod={'rotation': ROD_FP[0], 'position': ROD_FP[1]}),
  'animation.bass_rod.hold_third_person': b(rod={'rotation': ROD_TP[0], 'position': ROD_TP[1]}),
  'animation.bass_net.hold_first_person': b(net_hold={'rotation': NET_FP[0], 'position': NET_FP[1]}),
  'animation.bass_net.hold_third_person': b(net_hold={'rotation': NET_TP[0], 'position': NET_TP[1]}),
  'animation.bass_net.scoop': b(net_scoop={'rotation': ['26 * variable.dip', '-8 * variable.dip', 0], 'position': [0, '-1 * variable.dip', '-1.5 * variable.dip']}),
  'animation.bass_rod.reel': b(crank=['query.anim_time * -640', 0, 0], **{f'blank{i}': [f'{k} + {sin(7, .5, i*30)}', 0, 0] for i, k in zip(range(1, 6), (3, 5, 7, 9, 10))}),
}
if __name__ == '__main__':
    geos = []
    for nm, f in (('popper', popper), ('minnow', minnow), ('grub', shad), ('spoon', spoon), ('fly', fly), ('deep', lambda: minnow(True)), ('jig', jig), ('bug', bug), ('big', big_minnow), ('crank', crankbait), *((k, lambda k=k: rig(k)) for k in ('hook', 'sinker', 'float'))):
        m = f(); img, used = m.atlas.pack(); write_png(f'textures/entity/bass_lure_{nm}.png', img)
        geos.append(m.geometry(f'geometry.bass_lure_{nm}', bounds=(70, 40, [0, 0, 0]))); print(nm, 'pieces', m.pieces(), 'rows', used, '/', m.tex[1])
    write_geo('models/entity/bass_lures.geo.json', *geos)
    m = rod(); img, used = m.atlas.pack(); write_png('textures/entity/bass_rod.png', img)
    write_geo('models/entity/bass_rod.geo.json', m.geometry('geometry.bass_rod', (0, 24, 0), [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}], (6, 6, [0, 1, 0])))
    n = net(); img, low = n.atlas.pack(); write_png('textures/entity/bass_net.png', img)
    write_geo('models/entity/bass_net.geo.json', n.geometry('geometry.bass_net', (0, 24, 0), [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}], (5, 5, [0, 1, 0]))); print('net pieces', n.pieces(), 'rows', low)
    write_json('animations/bass_tackle.animation.json', {'format_version': '1.8.0', 'animations': {k: {'loop': True, 'bones': v} for k, v in ANIMS.items()}})
    print('rod pieces', m.pieces(), 'rows', used, '| tip', tip_offset(), '| FP', ROD_FP, '| TP', ROD_TP)
