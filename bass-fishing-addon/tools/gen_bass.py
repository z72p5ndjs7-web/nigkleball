#!/usr/bin/env python3
"""Builds the largemouth bass model for Minecraft Bedrock.

Writes, into resource_pack/:
  models/entity/largemouth_bass.geo.json
  textures/entity/largemouth_bass.png
  animations/largemouth_bass.animation.json

Bedrock no longer accepts free meshes (poly_mesh is deprecated), so the skin is
made of thin flat cubes, each turned to lie on the fish's surface, with one
visible face. Every texel is painted from its real 3D position, which is what
keeps the pattern continuous from one plate to the next.

Units: 1 = one model pixel (16 = one block). t = distance behind the snout.
The fish faces -Z. Working space has X mirrored against the file, as Blockbench
does, and is converted on export.
"""
import json, math, os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'resource_pack')
Z0, Y0 = -20.0, 7.0          # snout z, height of the mid axis
PX = 5.5                     # texels per unit
TEX_W, TEX_H = 256, 256

# ---------------------------------------------------------------- profile
def curve(points):
    xs, ys = np.array(points, float).T
    n = len(xs); d = np.diff(ys) / np.diff(xs); m = np.zeros(n)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):                       # monotone cubic: no overshoot
        m[i] = 0 if d[i-1] * d[i] <= 0 else 2 / (1 / d[i-1] + 1 / d[i])
    def f(x):
        x = np.clip(np.asarray(x, float), xs[0], xs[-1])
        i = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, n - 2)
        h = xs[i+1] - xs[i]; s = (x - xs[i]) / h
        return ((2*s**3 - 3*s**2 + 1) * ys[i] + (s**3 - 2*s**2 + s) * h * m[i]
                + (-2*s**3 + 3*s**2) * ys[i+1] + (s**3 - s**2) * h * m[i+1])
    return f

top = curve([(0,.55),(1,1.35),(3,2.35),(6,3.55),(9,4.75),(12,5.8),(15,6.5),(18.5,6.8),
             (22,6.45),(26,5.3),(30,3.95),(33.5,2.85),(36.5,2.3),(38.5,2.3),(41,2.6)])
bot = curve([(0,-.55),(1,-1.35),(3,-2.6),(6,-4.0),(9,-5.1),(12,-5.9),(15,-6.45),(19,-6.6),
             (23,-6.1),(26,-5.2),(29.5,-3.9),(33,-2.75),(36.5,-2.2),(38.5,-2.2),(41,-2.5)])
wid = curve([(0,.9),(1,1.7),(3,2.55),(6,3.2),(9,3.75),(12,4.2),(15,4.35),(19,4.2),
             (23,3.7),(27,2.9),(31,2.05),(35,1.3),(38,.85),(41,.35)])
mouth = curve([(0,.05),(2,-.1),(5,-.95),(8,-2.0),(9.6,-2.55)])   # the lip line
MOUTH_END = 9.6
EYE = (6.7, 1.75, 1.18)                              # t, y, radius

def ring(t, phi):
    """Surface point; phi runs 0 (back) to pi (belly) on the +X side."""
    s, c = np.sin(phi), np.cos(phi)
    x = wid(t) * np.abs(s) ** .92
    y = np.where(c >= 0, top(t), -bot(t)) * np.sign(c) * np.abs(c) ** .96
    return np.array([x, y + Y0, t + Z0], float)

def half_width(t, y):
    lim = np.where(y >= 0, top(t), -bot(t))
    return wid(t) * (1 - np.clip(np.abs(y) / lim, 0, 1) ** (2 / .96)) ** .46

def phi_at(t, y):
    """phi whose surface height (axis-relative) is y."""
    lim = top(t) if y >= 0 else -bot(t)
    c = min(1, abs(y) / float(lim)) ** (1 / .96)
    return math.acos(c if y >= 0 else -c)

# ---------------------------------------------------------------- noise
_rng = np.random.RandomState(11)
_grid = _rng.rand(64, 64)
def noise(u, v):
    u, v = np.asarray(u, float), np.asarray(v, float)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = u - i, v - j
    a, b = a*a*(3-2*a), b*b*(3-2*b)
    g = lambda p, q: _grid[p % 64, q % 64]
    return (g(i,j)*(1-a)+g(i+1,j)*a)*(1-b) + (g(i,j+1)*(1-a)+g(i+1,j+1)*a)*b
def fbm(u, v): return .6*noise(u, v) + .28*noise(u*2.1+7, v*2.1+3) + .12*noise(u*4.3+1, v*4.3+9)
def step(a, b, x):
    s = np.clip((x - a) / (b - a), 0, 1); return s*s*(3-2*s)
def mix(a, b, k): return a + (np.asarray(b, float) - a) * np.asarray(k)[..., None]

# ---------------------------------------------------------------- paint
SKIN_H = [-1.0, -.72, -.45, -.18, .12, .4, .68, 1.0]
SKIN_C = np.array([[247,244,231],[241,237,215],[219,216,171],[176,180,107],
                   [138,150,72],[99,115,50],[66,82,37],[43,55,28]], float)
DARK = (31, 40, 22)

def skin(P, part):
    """RGBA for surface points P[...,3]."""
    t, y, x = P[...,2] - Z0, P[...,1] - Y0, np.abs(P[...,0])
    hn = np.where(y >= 0, y / top(t), y / -bot(t))
    hn = np.clip(hn, -1, 1)
    body = step(12.6, 15.2, t)
    hw = hn + (fbm(t*.55, y*.55) - .5) * .16
    col = np.stack([np.interp(hw, SKIN_H, SKIN_C[:,k]) for k in range(3)], -1)
    alpha = np.full(t.shape, 255.)

    # mottling on the back
    m = step(.52, .72, fbm(t*.62 + 5, y*.75 + x*.4)) * step(.2, .55, hn)
    col = mix(col, DARK, m * .42)
    # lateral band: joined blotches, tightening to a bar at the tail
    centre = .10 + .05*np.sin(t*.35)
    blob = .5 + .5*np.sin(t*2.05 + 1.2*np.sin(t*.7))
    halfw = np.interp(t, [13,20,30,36,41], [.17,.21,.27,.36,.40])
    halfw = halfw * (.5 + .62*blob*np.interp(t,[13,34,41],[1,.8,.3]) + .3*np.interp(t,[13,34,41],[0,.3,1]))
    edge = np.abs(hn - centre) + (fbm(t*1.3+20, y*1.3) - .5) * .26
    band = (1 - step(halfw - .07, halfw + .09, edge)) * body
    col = mix(col, DARK, band * .88)
    # scales
    a = t / .92; b = (y + 40) / .74
    row = np.floor(b); fa = (a + .5*(row % 2)) % 1 - .5; fb = b % 1 - .5
    r = np.sqrt((fa*1.05)**2 + (fb*1.1)**2)
    s = body * step(-.95, -.55, hn)
    col = col * (1 + s * (.13*(1 - step(.1, .42, r)) - .17*step(.40, .60, r)))[..., None]
    # rows of dots under the band
    dots = (1 - step(.12, .30, r)) * body * step(-.62, -.35, hn) * (1 - step(-.12, .02, hn)) * step(.38,.55,noise(row*3.1, np.floor(a)*.9))
    col = mix(col, (84, 92, 48), dots * .75)
    # wet sheen along the shoulder
    col = col * (1 + .13*np.exp(-((hn - .56) / .13)**2))[..., None]

    if part in ('head', 'gill'):
        head = 1 - body
        col = mix(col, (150, 156, 74), head * .30 * np.exp(-((hn + .12) / .33)**2))
        ex, ey = t - EYE[0], y - EYE[1]
        ang = np.degrees(np.arctan2(ey, ex)); d = np.hypot(ex, ey)
        wob = (fbm(t*1.1, y*1.1 + 30) - .5) * 14
        for a0, w0, far in ((-4, 9, 9), (-27, 8, 9.5), (-52, 8, 7.5)):       # bars behind the eye
            k = (1 - step(w0*.45, w0, np.abs(ang - a0 + wob))) * step(1.2, 1.8, d) * (1 - step(far-1.5, far, d))
            col = mix(col, DARK, k * .74)
        k = (1 - step(.22, .55, np.abs(ey - ex*.27))) * step(-6, -5, ex) * (1 - step(-1.4, -.9, ex))  # snout to eye
        col = mix(col, DARK, k * .7)
        speck = step(.60, .70, noise(t*2.6, y*2.6 + 11)) * step(.05, .5, hn)
        col = mix(col, DARK, speck * .4 * head)
        lip = 1 - step(.12, .42, np.abs(y - mouth(t)))
        col = mix(col, (52, 58, 32), lip * .75 * (t < MOUTH_END + .2))
        if part == 'head': alpha = np.where((t < 8.9) & (y < mouth(t) - .10), 0., 255.)
    if part == 'gill':
        te = gill_edge(y)
        col = mix(col, (38, 44, 26), step(-1.0, -.35, t - te) * .62)
        spot = 1 - step(.55, 1.15, np.hypot((t - te) + .95, (y - .55) * 1.05))
        col = mix(col, (16, 20, 14), spot * .92)
        groove = np.exp(-((t - 11.0 - .10*(y + 1)**2 * .35) / .16)**2)       # preopercle crease
        col = mix(col, (62, 68, 36), groove * .5 * step(-4.6, -3.5, y))
        alpha = np.where((t < te) & (t > 8.4), 255., 0.)
    if part == 'under':                                                     # beneath the gill plate
        comb = .5 + .5*np.sin((t + y*.12) * 9)
        red = np.stack([130 + 62*comb, 24 + 22*comb, 28 + 20*comb], -1)
        col = red
    if part == 'jaw':
        col = mix(col, (240, 236, 214), .42)
        k = step(.50, .66, fbm(t*1.5 + 3, y*1.5 + x)) * step(-.95, -.35, hn)
        col = mix(col, (112, 122, 62), k * .6)
        lip = 1 - step(.10, .60, np.abs(y - mouth(t)))
        col = mix(col, (96, 104, 52), lip * .7)
        alpha = np.where(y > mouth(np.minimum(t, 9.6)) + .12, 0., 255.)
    return np.dstack([np.clip(col, 0, 255), alpha])

def gill_edge(y): return 14.75 - .052 * (y + .1)**2 - .03*np.abs(y + .1)

def maxilla(P, *_):
    t, y = P[...,2] - Z0, P[...,1] - Y0
    c = mouth(np.minimum(t, 9.6)) + .30
    half = np.interp(t, [.8, 3, 7, 9.6], [.30, .42, .66, .86])
    d = np.abs(y - c)
    col = np.zeros(t.shape + (3,)) + (128, 136, 68)
    col = mix(col, (188, 188, 128), step(.0, .55, -(y - c)) * .55)
    col = mix(col, (45, 52, 28), step(.62, .95, d / half) * .8)
    end = np.hypot(np.maximum(t - 9.1, 0), y - c)
    a = np.where((d < half) & (end < .86) & (t < 9.95), 255., 0.)
    return np.dstack([col, a])

def flat(rgb, grain=14):
    def f(P, *_):
        n = fbm(P[...,2]*1.4, P[...,0]*1.4 + P[...,1]*1.4) - .5
        return np.dstack([np.clip(np.array(rgb, float) + (n*grain)[..., None]*2, 0, 255), np.full(n.shape, 255.)])
    return f

def lining(rgb):
    """Mouth lining, trimmed to the outline of the lips."""
    base = flat(rgb)
    def f(P, *_):
        px = base(P); t = P[...,2] - Z0; w = half_width(t, mouth(t))
        px[..., :3] *= (1 - .55*step(3, 9.4, t))[..., None]
        px[..., 3] = np.where(np.abs(P[...,0]) < w * .9, 255, 0); return px
    return f
def cut(paint, t0, shrink=1.):
    """Paint trimmed to the body's cross-section at t0."""
    def f(P, part=None):
        px = paint(P, part); y = P[...,1] - Y0
        ok = (np.abs(P[...,0]) < half_width(t0, y) * shrink) & (y < top(t0)*shrink) & (y > bot(t0)*shrink)
        px[..., 3] = np.minimum(px[..., 3], np.where(ok, 255, 0)); return px
    return f
def web(sign):
    """Skin at the corner of the mouth; half hangs from the head, half stands on the jaw."""
    def f(P, *_):
        t, y = P[...,2] - Z0, P[...,1] - Y0
        a, b = 9.5 - t, y + 2.5; r = np.hypot(a, b); ang = np.degrees(np.arctan2(b, a)) - 19
        ok = (r < 4.3 - .04*np.abs(ang)) & (ang*sign > -4) & (ang*sign < 25)
        col = mix(np.zeros(t.shape + (3,)) + (150, 92, 84), (92, 44, 44), 1 - step(1, 4.5, r))
        col = col * rays(r * .8, .85)[..., None]
        return np.dstack([col, np.where(ok, 255., 0.)])
    return f

def eye(centre, e1, e2, r):
    def f(P, *_):
        a, b = (P - centre) @ e1, (P - centre) @ e2
        d = np.hypot(a, b) / r
        col = np.zeros(d.shape + (3,)) + (30, 32, 22)
        iris = np.stack([196 + 34*np.sin(np.arctan2(b, a)*5), 146 + 24*np.sin(np.arctan2(b, a)*5), np.full(d.shape, 52.)], -1)
        col = np.where((d < .86)[..., None], iris, col)
        col = np.where((d < .84)[..., None] & (d > .72)[..., None], (142, 92, 34), col)
        pupil = np.hypot(a*.88 + .03, b) / r < .54
        col = np.where(pupil[..., None], (10, 11, 12), col)
        glint = np.hypot(np.abs(a) - .30*r*1.0, b - .30*r) / r < .15
        glint &= a < 0
        col = np.where(glint[..., None], (240, 246, 240), col)
        return np.dstack([col, np.where(d < 1, 255., 0.)])
    return f

# fins -------------------------------------------------------------------
def rays(k, dark=.72):
    f = np.abs((k % 1) - .5) * 2
    return 1 - (1 - dark) * step(.62, .95, f)

def dorsal(P, *_):
    t, y = P[...,2] - Z0, P[...,1] - Y0
    h = y - top(t)
    k = (t - 14.2) / 1.05
    env = np.interp(t, [14.2,15,17,19.5,22,24.2,24.9], [1.2,2.5,3.7,3.9,3.0,1.6,1.1])
    f = (k - h*.16) % 1
    env = env - 1.05 * np.sin(np.pi*np.clip(f,0,1)) ** .8 * step(.8, 2.2, env)      # membrane dips between spines
    a = (h < env) & (t > 14.1) & (t < 25)
    col = np.zeros(t.shape + (3,)) + (98, 108, 56)
    col = mix(col, (150, 152, 92), step(.2, 3.4, h) * .55)
    col = mix(col, (52, 60, 32), step(.55, .72, noise(t*1.5, h*1.5)) * .55)
    spine = np.minimum(f, 1 - f) < .13
    col = np.where(spine[..., None], (186, 184, 128), col)
    return np.dstack([col, np.where(a, 255., 0.)])

def soft_dorsal(P, *_):
    t, y = P[...,2] - Z0, P[...,1] - Y0
    h = y - top(t)
    tt = t - h*.42                                                         # swept back
    env = np.interp(tt, [24.7,25.4,26.8,28.4,30.2,31.6,32.4], [1.7,4.0,5.3,5.2,4.2,2.6,.6])
    a = (h < env) & (tt > 24.7) & (tt < 32.4)
    col = np.zeros(t.shape + (3,)) + (92, 104, 52)
    col = mix(col, (146, 150, 88), step(.5, 5, h) * .6)
    col = mix(col, (46, 54, 30), step(.52, .66, noise(t*1.7 + 4, h*1.7)) * .6)
    col = col * rays(tt*1.55)[..., None]
    return np.dstack([col, np.where(a, 255., 0.)])

def anal(P, *_):
    t, y = P[...,2] - Z0, P[...,1] - Y0
    h = bot(t) - y
    tt = t - h*.42
    env = np.interp(tt, [25.9,26.5,27.8,29.3,31.0,32.2], [1.2,3.2,4.5,4.3,2.8,.6])
    a = (h < env) & (tt > 25.9) & (tt < 32.2)
    col = np.zeros(t.shape + (3,)) + (128, 132, 78)
    col = mix(col, (196, 190, 138), step(.5, 4.4, h) * .7)
    col = mix(col, (74, 80, 44), step(.60, .72, noise(t*1.7 + 9, h*1.7)) * .4)
    col = col * rays(tt*1.55, .78)[..., None]
    return np.dstack([col, np.where(a, 255., 0.)])

def caudal(P, *_):
    t, y = P[...,2] - Z0, P[...,1] - Y0
    s = (t - 38.6) / 9.4; ay = np.abs(y)
    half = np.interp(s, [0,.12,.35,.62,.85,1], [2.3,2.7,4.0,5.3,5.95,5.7])
    rear = 47.0 + 1.05*np.clip(ay/5.2, 0, 1)**1.6                          # shallow fork
    rear = rear - 2.4*np.clip((ay - 4.4)/1.6, 0, 1)**2                     # rounded lobes
    a = (ay < half) & (t < rear) & (t > 38.3)
    k = (y / (2.0 + np.maximum(t - 38.6, 0)*.42)) * 5.5
    col = np.zeros(t.shape + (3,)) + (98, 108, 56)
    col = mix(col, (140, 144, 82), step(.15, .8, s) * .6)
    col = mix(col, (46, 54, 30), step(.50, .66, noise(t*1.4 + 31, y*1.4)) * .55)
    col = mix(col, DARK, (1 - step(39.2, 41.2, t + ay*.35)) * .75)         # dark base bar
    col = col * rays(k, .74)[..., None]
    col = mix(col, (44, 50, 28), step(rear - 1.1, rear - .1, t) * .5)
    return np.dstack([col, np.where(a, 255., 0.)])

def fan(root, e_len, e_wid, length, width, tint, tip, spot):
    def f(P, *_):
        a = (P - root) @ e_len / length; b = (P - root) @ e_wid / width
        half = .16 + .36*np.sin(np.clip(a, 0, 1)*np.pi*.62)
        lim = 1 - .9*np.clip(np.abs(b) - .12, 0, 1)**1.5
        ok = (np.abs(b) < half) & (a < lim) & (a > -.02)
        col = mix(np.zeros(a.shape + (3,)) + tint, tip, step(.15, 1, a) * .8)
        col = mix(col, (70, 78, 42), step(.6, .75, noise(a*7 + spot, b*7)) * .3)
        col = col * rays(b / (.25 + .75*np.clip(a, 0, 1)) * 6 + .5, .76)[..., None]
        return np.dstack([col, np.where(ok, 255., 0.)])
    return f

# ---------------------------------------------------------------- atlas
class Atlas:
    """Cells are laid out in rows inside a block (so a block still looks like an
    unrolled piece of fish); blocks are then packed together."""
    def __init__(self): self.blocks = []; self.begin()
    def begin(self):
        self.cells = []; self.blocks.append(self.cells); self.x = self.y = self.h = 0
    def newline(self): self.y += self.h; self.x = self.h = 0
    def place(self, pixels):
        h, w = pixels.shape[:2]
        if self.x + w > TEX_W: self.newline()
        cell = dict(x=self.x, y=self.y, w=w, h=h, px=pixels, faces=[]); self.cells.append(cell)
        self.x += w; self.h = max(self.h, h); return cell
    def pack(self):
        img = np.zeros((TEX_H, TEX_W, 4), np.uint8); used = np.zeros((TEX_H, TEX_W), bool); low = 0
        size = lambda b: (max(c['y'] + c['h'] for c in b), max(c['x'] + c['w'] for c in b))
        for b in sorted(filter(None, self.blocks), key=lambda b: -size(b)[0] * size(b)[1]):
            mask = np.zeros(size(b), bool)
            for c in b: mask[c['y']:c['y']+c['h'], c['x']:c['x']+c['w']] = True
            h, w = mask.shape
            spot = next(((x, y) for y in range(TEX_H - h + 1) for x in range(TEX_W - w + 1)
                         if not (used[y:y+h, x:x+w] & mask).any()), None)
            if spot is None: raise SystemExit('texture full')
            x, y = spot; low = max(low, y + h)
            for dy in (-1, 0, 1):                       # one clear texel round every block
                for dx in (-1, 0, 1):
                    ys, xs = np.nonzero(mask); ys, xs = ys + y + dy, xs + x + dx
                    k = (ys >= 0) & (xs >= 0) & (ys < TEX_H) & (xs < TEX_W); used[ys[k], xs[k]] = True
            for c in b:
                u, v = x + c['x'], y + c['y']; img[v:v+c['h'], u:u+c['w']] = c['px']
                for face, flip in c['faces']:
                    e = .02                         # stay clear of the neighbouring cell
                    face['uv'] = [round(u + (c['w'] - e if flip else e), 2), round(v + e, 2)]
                    face['uv_size'] = [round((-1 if flip else 1) * (c['w'] - 2*e), 2), round(c['h'] - 2*e, 2)]
        return img, low
atlas = Atlas()

# ---------------------------------------------------------------- bones and plates
bones, order = {}, []
def bone(name, parent, pivot):
    bones[name] = dict(name=name, parent=parent, pivot=np.array(pivot, float), cubes=[]); order.append(name)

def unit(v): return v / np.linalg.norm(v)
def euler_zyx(R):
    if abs(R[2,0]) > .99999:                        # straight sideways: x and z turn the same axis, use z
        return [0., -90. * np.sign(R[2,0]), math.degrees(math.atan2(-R[0,1], R[1,1]))]
    return [math.degrees(math.atan2(R[2,1], R[2,2])), math.degrees(math.asin(max(-1, min(1, -R[2,0])))),
            math.degrees(math.atan2(R[1,0], R[0,0]))]

def emit(name, c, up, n, w, h, cell, flip, double):
    lz = -n; lx = np.cross(up, lz); ex, ey, ez = euler_zyx(np.column_stack([lx, up, lz]))
    r = lambda q: [round(float(i), 3) + 0.0 for i in q]
    cube = {'origin': r([-c[0] - w/2, c[1] - h/2, c[2]]), 'size': r([w, h, 0]), 'pivot': r([-c[0], c[1], c[2]]),
            'rotation': r([-ex, -ey, ez]), 'uv': {'north': {}}}
    cell['faces'].append((cube['uv']['north'], flip))
    if double: cube['uv']['south'] = {}; cell['faces'].append((cube['uv']['south'], not flip))
    bones[name]['cubes'].append(cube)

def plate(name, c, up, n, w, h, paint, part=None, mirror=None, double=False, px=PX):
    """One flat piece. `mirror` names the bone that gets its reflection (same texels)."""
    n = unit(n); up = unit(up - n * (up @ n)); lx = np.cross(up, -n)
    cw, ch = max(2, round(w * px)), max(2, round(h * px))
    ii, jj = np.meshgrid((np.arange(cw) + .5) / cw, (np.arange(ch) + .5) / ch)
    P = c + (-(ii - .5) * w)[..., None] * lx + (-(jj - .5) * h)[..., None] * up
    rgba = paint(P, part) if part else paint(P)
    if double: atlas.begin()                        # see-through edges get a clear border
    cell = atlas.place(np.clip(rgba, 0, 255).astype(np.uint8))
    emit(name, c, up, n, w, h, cell, False, double)
    if double: atlas.begin()
    if mirror:
        M = np.array([-1, 1, 1])
        emit(mirror, c*M, up*M, n*M, w, h, cell, True, double)

def patch(name, q, paint, part, mirror=None, grow=(0, 0), lift=0., inward=False, px=PX):
    """Plate over a surface quad q = [front-top, rear-top, front-low, rear-low]."""
    ft, rt, fl, rl = q
    e1 = unit((rt + rl) - (ft + fl)); e2 = (ft + rt) - (fl + rl)
    n = np.cross(e2, e1); n = unit(n)
    if n[0] < 0: n = -n
    up = unit(e2 - n*(e2 @ n)); e1 = unit(e1 - up*(e1 @ up))
    c = (ft + rt + fl + rl) / 4
    s1 = [(p - c) @ e1 for p in q]; s2 = [(p - c) @ up for p in q]
    lo, hi = (s1[0] + s1[2])/2 - .07 - grow[0], (s1[1] + s1[3])/2 + .07 + grow[1]
    w = hi - lo; h = max(s2[0] - s2[2], s2[1] - s2[3]) + .10
    c = c + e1*(lo + hi)/2 + up*((s2[0]+s2[1]+s2[2]+s2[3])/4) + n*lift
    plate(name, c, up, -n if inward else n, w, h, paint, part, mirror, px=px)

def tube(name, ts, phis, paint, part, ends=(0, 0), lift=0., mirror=None, inward=False, px=PX):
    """Skin between stations ts. phis(t) gives the facet edges from top to bottom."""
    atlas.begin()
    for i in range(len(phis(ts[0])) - 1):
        for j in range(len(ts) - 1):
            a, b = ts[j], ts[j+1]; pa, pb = phis(a), phis(b)
            q = [ring(a, pa[i]), ring(b, pb[i]), ring(a, pa[i+1]), ring(b, pb[i+1])]
            patch(name, q, paint, part, mirror or name,
                  (ends[0] if j == 0 else 0, ends[1] if j == len(ts) - 2 else 0), lift, inward, px)
        atlas.newline()
    atlas.begin()

def at(t, y=0., x=0.): return [x, Y0 + y, Z0 + t]

bone('root', None, [0, Y0, 0])
bone('body', 'root', at(15.5))
bone('head', 'body', at(14))
bone('jaw', 'head', at(9.2, -2.7))
bone('maxilla_r', 'head', at(1.6, .5, 1.6)); bone('maxilla_l', 'head', at(1.6, .5, -1.6))
bone('gill_r', 'head', at(8.9, -.5, 3.6));   bone('gill_l', 'head', at(8.9, -.5, -3.6))
JOINTS = [14, 19.5, 24.5, 28.7, 32.4, 35.7, 38.8]
parent = 'body'
for k, t in enumerate(JOINTS[1:-1], 1):
    bone(f'spine{k}', parent, at(t)); parent = f'spine{k}'
bone('tail', parent, at(38.8)); bone('tail_tip', 'tail', at(43.4))
SEG = ['body', 'spine1', 'spine2', 'spine3', 'spine4', 'spine5']

# trunk: 8 facets a side
N = 8
full = lambda t: np.linspace(0, math.pi, N + 1)
for name, a, b in zip(SEG, JOINTS, JOINTS[1:]):
    k = max(2, round((b - a) / 1.75))
    tube(name, np.linspace(a, b, k + 1), full, skin, 'body', (1.0 if name == 'body' else .6, .8))
patch('spine5', [ring(38.8, 0), ring(40.4, 0) - [0,.9,0], ring(38.8, math.pi/2), ring(40.4, math.pi/2)], skin, 'body', 'spine5')
patch('spine5', [ring(38.8, math.pi/2), ring(40.4, math.pi/2), ring(38.8, math.pi), ring(40.4, math.pi) + [0,.9,0]], skin, 'body', 'spine5')
atlas.begin()

# head: above the lips in front, whole ring behind the mouth
upper = lambda t: np.linspace(0, phi_at(t, float(mouth(t))), 6)
lower = lambda t: np.linspace(phi_at(t, float(mouth(t))), math.pi, 5)
tube('head', [.35, 1.2, 2.4, 3.9, 5.6, 7.4, 9.0], upper, skin, 'head', (0, .5))
tube('head', [9.0, 10.8, 12.4], full, skin, 'head', (.1, .1))
tube('head', [12.4, 14.0], full, lambda P, _: np.where(((P[...,2] - Z0 < gill_edge(P[...,1] - Y0) - .7) & (np.abs(P[...,1] - Y0 + 1) < 3.6))[..., None],
                                                      skin(P, 'under'), skin(P, 'head')), 'head', (.1, 1.2))
plate('head', np.array(at(.36, .45)), np.array([0,1.,0]), np.array([0,0,-1.]), 2.8, 1.1, cut(skin, .36), 'head')
tube('jaw', [.05, 1.0, 2.3, 4.0, 6.0, 8.0, 9.6], lower, skin, 'jaw', (0, .9))
plate('jaw', np.array(at(.06, -.25)), np.array([0,1.,0]), np.array([0,0,-1.]), 2.2, .8, cut(skin, .06), 'jaw')
atlas.begin()

# mouth lining: roof, floor, gullet
roof, floor_, gullet = lining((198, 148, 130)), lining((160, 112, 100)), flat((66, 26, 28), 10)
for a, b in ((.4, 3), (3, 6), (6, 9.5)):
    for nm, dy, sgn, paint in (('head', .02, -1, roof), ('jaw', -.02, 1, floor_)):
        ca, cb = np.array(at(a, float(mouth(a)) + dy)), np.array(at(b, float(mouth(b)) + dy))
        d = unit(cb - ca); n = np.cross(d, [1., 0, 0]); n = n * sgn * np.sign(n[1])
        plate(nm, (ca + cb)/2, d, n, 2 * float(max(wid(a), wid(b))), np.linalg.norm(cb - ca) + .1, paint, px=3)
plate('head', np.array(at(9.6, -.2)), np.array([0,1.,0]), np.array([0,0,-1.]), 7.6, 10, cut(gullet, 9.4, .88), px=2)
for nm, sgn in (('head', -1), ('jaw', 1)):
    c = np.array([2.05, Y0 - 1.6 + sgn*.7, Z0 + 7.2])
    plate(nm, c, np.array([-.22*sgn, 1., 0]), np.array([1., .22*sgn, .22]), 5.2, 3.8, web(sgn), None, nm, True, px=4)
atlas.begin()

# upper lip bone, gill plates, eyes
for a, b in ((.9, 3), (3, 5.2), (5.2, 7.4), (7.4, 9.9)):
    q = []
    for dy in (1.05, -.65):
        for t in (a, b):
            y = float(mouth(min(t, 9.6))) + dy
            q.append(ring(t, phi_at(t, y)))
    patch('maxilla_r', q, maxilla, None and '' or 'm', 'maxilla_l', (.05, .05), .16)
band = lambda t: np.linspace(.27*math.pi, .86*math.pi, 6)
tube('gill_r', [8.5, 10.1, 11.7, 13.3, 14.9], band, skin, 'gill', (0, 0), .14, 'gill_l')
atlas.begin()
pt = phi_at(EYE[0], EYE[1]); c = ring(EYE[0], pt)
du = ring(EYE[0], pt - .05) - ring(EYE[0], pt + .05); dt = ring(EYE[0] + .1, pt) - ring(EYE[0] - .1, pt)
n = unit(np.cross(du, dt)); n = n if n[0] > 0 else -n
n = unit(n + [.55, -.12, 0]); up = unit(np.array([0, 1., 0]) - n*n[1]); fw = np.cross(up, n)
fw = fw if fw[2] > 0 else -fw
socket = lambda P, _: np.dstack([np.zeros(P.shape[:2] + (3,)) + (44, 50, 28), np.where(np.hypot((P - c) @ fw, (P - c) @ up) < EYE[2]*1.12, 255., 0.)])
plate('head', c + n*.10, up, n, 2.9, 2.9, socket, 's', 'head', px=6)
plate('head', c + n*.24, up, n, 2.6, 2.6, eye(c, fw, up, EYE[2]), 'e', 'head', px=8)
lens = lambda P, _: np.dstack([np.zeros(P.shape[:2] + (3,)) + np.where((np.hypot((P-c)@fw + .22, (P-c)@up - .26) < .17)[..., None], (238,244,240), (10,11,12)),
                               np.where(np.hypot((P - c) @ fw, (P - c) @ up) < .64, 255., 0.)])
plate('head', c + n*.36, up, n, 1.4, 1.4, lens, 'l', 'head', px=8)
atlas.begin()

# midline fins, cut at the joints so they bend without gaps
def upright(name, t0, t1, y0, y1, paint):
    plate(name, np.array(at((t0 + t1)/2, (y0 + y1)/2)), np.array([0,1.,0]), np.array([1.,0,0]), t1 - t0, y1 - y0, paint, double=True)
def fin(prefix, paint, a, b, ylo, yhi, base):
    cuts = [a] + [t for t in JOINTS if a < t < b] + [b]; made = []
    for i, (p, q) in enumerate(zip(cuts, cuts[1:]), 1):
        owner = [s for s, j0, j1 in zip(SEG, JOINTS, JOINTS[1:]) if j0 <= (p+q)/2 < j1][0]
        nm = f'{prefix}{i}'; m = (p + q)/2
        lo, hi = ylo(p, q), yhi(p, q)
        bone(nm, owner, at(m, lo if base is top else hi)); upright(nm, p, q, lo, hi, paint); made.append(nm)
    return made
FINS = {
 'dorsal': fin('dorsal', dorsal, 14.1, 24.8, lambda p,q: float(min(top(p), top(q))) - .7, lambda p,q: float(max(top(p), top(q), top((p+q)/2))) + 4.0, top),
 'soft':   fin('soft_dorsal', soft_dorsal, 24.8, 34.6, lambda p,q: float(min(top(p), top(q))) - .7, lambda p,q: float(max(top(p), top(q))) + 5.0, top),
 'anal':   fin('anal', anal, 26.0, 34.0, lambda p,q: float(min(bot(p), bot(q))) - 4.2, lambda p,q: float(max(bot(p), bot(q))) + .7, bot)}
atlas.begin()
upright('tail', 38.4, 43.4, -5.2, 5.2, caudal); upright('tail_tip', 43.4, 48.2, -6.1, 6.1, caudal)

def paired(name, t, y, x, direction, wide, length, width, tint, tip, spot):
    root_pt = np.array(at(t, y, x)); d = unit(np.array(direction, float)); w = np.array(wide, float); w = unit(w - d*(w @ d))
    bone(name + '_r', 'body', root_pt); bone(name + '_l', 'body', root_pt * [-1, 1, 1])
    plate(name + '_r', root_pt + d*length*.48, w, np.cross(d, w), length*1.04, width, fan(root_pt, d, w, length, width, tint, tip, spot), None, name + '_l', True)
paired('pectoral', 14.9, -2.3, 4.25, (.62, -.18, 1), (.1, 1, .12), 6.4, 4.4, (152,150,84), (196,192,134), 2)
paired('pelvic', 15.6, -6.05, 1.35, (.34, -.52, 1), (.75, 1, .3), 5.4, 3.4, (188,182,126), (230,224,184), 21)

# ---------------------------------------------------------------- animation
S = lambda amp, hz, ph=0, bias=0: (f'{bias} + ' if bias else '') + f'math.sin(query.anim_time * {round(hz*360, 3)} - {ph}) * {amp}'
SPINE = ['spine1', 'spine2', 'spine3', 'spine4', 'spine5', 'tail', 'tail_tip']
def rot(x=0, y=0, z=0): return {'rotation': [x, y, z]}
def wave(hz, amps, lag, head=0., body=0.):
    a = {'body': rot(y=S(body, hz, 0)), 'head': rot(y=S(head, hz, 150))}
    for i, (b, amp) in enumerate(zip(SPINE, amps)): a[b] = rot(y=S(amp, hz, round(lag*(i + 1), 1)))
    return a
def fins(out, dorsal_h, soft_h=None, anal_h=None):
    for k, h in (('dorsal', dorsal_h), ('soft', soft_h or 1), ('anal', anal_h or 1)):
        for b in FINS[k]: out[b] = {'scale': [1, h, 1]}
def pair(out, name, x=0, y=0, z=0):
    """Left and right together; positive y swings the free edge away from the body."""
    neg = lambda e: f'-({e})' if isinstance(e, str) else -e
    out[name + '_r'] = rot(x, neg(y), neg(z)); out[name + '_l'] = rot(x, y, z)
def breathe(out, hz, jaw, gill):
    out['jaw'] = rot(x=S(jaw, hz, 0, jaw)); pair(out, 'gill', y=S(gill, hz, 120, gill))
    pair(out, 'maxilla', x=S(-jaw*.35, hz, 0, -jaw*.35))
def keys(d, comps):
    """{time: value} per axis triple, smoothed."""
    return {f'{t:g}': {'post': v if isinstance(v, list) else comps(v), 'lerp_mode': 'catmullrom'} for t, v in d.items()}
yaw, pitch = (lambda v: [0, v, 0]), (lambda v: [v, 0, 0])

A = {}
# hovering in place
a = wave(.55, [1.2, 1.8, 2.6, 3.4, 4.2, 7, 9], 42, .8, .6); breathe(a, .8, 2.6, 3.2)
a['root'] = {'rotation': [S(1.4, .23), 0, S(1.2, .31, 40)], 'position': [0, S(.35, .27, 60), 0]}
pair(a, 'pectoral', x=S(10, .95, 70), y=S(26, .95, 0, 14), z=S(12, .95, 40)); pair(a, 'pelvic', y=S(7, .5, 0, 4))
fins(a, .62, S(.04, .55, 90, .94), 1); A['idle'] = (a, None)
# cruising
a = wave(1.15, [2, 3.2, 4.6, 6, 7, 11, 12], 38, 2.6, 2.2); breathe(a, .9, 1.6, 2.2)
a['root'] = {'rotation': [0, 0, S(1.6, 1.15, 30)], 'position': [S(.35, 1.15, 90), 0, 0]}
pair(a, 'pectoral', y=S(6, .6, 0, -10)); pair(a, 'pelvic', y=-4)
fins(a, .45, .85, .92); A['swim'] = (a, None)
# full speed
a = wave(3.3, [3.5, 5.5, 7.5, 9, 10, 15, 16], 36, 4.5, 3.6)
a['jaw'] = rot(x=2); a['root'] = {'rotation': [0, 0, S(3, 3.3, 30)], 'position': [S(.6, 3.3, 90), 0, 0]}
pair(a, 'pectoral', y=-28); pair(a, 'pelvic', x=14, y=-9); fins(a, .22, .62, .7); A['burst'] = (a, None)
# turning: the whole spine curls, outer pectoral opens; game code sets v.turn (-1..1)
a = {}; T = 'variable.turn'
for b, k in zip(['head', 'body'] + SPINE, [-9, 0, 5, 7, 8, 8, 8, 9, 8]):
    i = SPINE.index(b) if b in SPINE else 0
    a[b] = rot(y=f'{T} * {k} + math.sin(query.anim_time * 432 - {38*(i+1)}) * {round(1 + i*1.1, 1)}')
a['root'] = rot(z=f'{T} * 14'); breathe(a, .9, 1.6, 2.2)
a['pectoral_r'] = rot(y=f'-8 - {T} * 20'); a['pectoral_l'] = rot(y=f'8 - {T} * 20')
fins(a, .9, 1, 1); A['turn'] = (a, None)
# stalking a lure: nose level, brakes on, everything flared
a = wave(.85, [1.4, 2, 2.8, 3.6, 4.4, 8, 10], 44, 1.2, .8); breathe(a, 1.5, 3.4, 5)
a['root'] = {'rotation': [S(2.5, .4, 0, 5), S(4, .33), 0], 'position': [0, S(.3, .5), S(1.3, .4, 90)]}
pair(a, 'pectoral', x=S(14, 1.9, 70), y=S(24, 1.9, 0, 34), z=S(14, 1.9, 40)); pair(a, 'pelvic', y=S(6, 1, 0, 14))
fins(a, 1, 1, 1); A['stalk'] = (a, None)
# the bite: S-coil, vacuum gape with gills thrown open, clamp, turn away
K = [0, .16, .27, .36, .46, .62, .85, 1.1]
a = {b: {'rotation': keys(dict(zip(K, v)), yaw)} for b, v in {
    'head': [0, -7, 4, 0, -5, 8, -3, 0], 'spine1': [0, 8, -4, 2, 6, -4, 2, 0], 'spine2': [0, 12, -7, 3, 9, -6, 3, 0],
    'spine3': [0, 8, -12, 2, 12, -9, 4, 0], 'spine4': [0, -8, -12, 10, 12, -12, 5, 0], 'spine5': [0, -16, -6, 16, 8, -13, 5, 0],
    'tail': [0, -24, 10, 22, -10, -14, 7, 0], 'tail_tip': [0, -22, 24, 14, -20, -8, 7, 0]}.items()}
a['head']['rotation'] = keys({0:[0,0,0], .16:[3,-7,0], .27:[-13,4,0], .36:[-15,0,0], .46:[4,-5,0], .62:[2,8,0], .85:[0,-3,0], 1.1:[0,0,0]}, yaw)
a['jaw'] = {'rotation': keys({0:0, .16:3, .25:44, .35:50, .44:4, .52:9, .62:1, 1.1:0}, pitch)}
for s, g in (('_r', -1), ('_l', 1)):
    a['maxilla' + s] = {'rotation': keys({0:0, .16:-1, .25:-16, .35:-19, .44:-2, 1.1:0}, pitch)}
    a['gill' + s] = {'rotation': keys({0:0, .16:0, .27:10, .37:32, .50:20, .66:5, 1.1:0}, lambda v, g=g: [0, v*g, 0])}
    a['pectoral' + s] = {'rotation': keys({0:0, .14:40, .28:-26, .44:38, .7:20, 1.1:0}, lambda v, g=g: [0, v*g, 0])}
a['root'] = {'rotation': keys({0:[0,0,0], .16:[4,0,0], .3:[-9,0,0], .46:[2,0,10], .7:[3,0,-6], 1.1:[0,0,0]}, yaw)}
fins(a, 1, 1, 1); A['strike'] = (a, 1.1)
# hooked, pulling against the line
a = wave(2.3, [5, 7, 8, 9, 9, 13, 14], 40, 13, 7)
a['head'] = rot(x='-4 + math.sin(query.anim_time * 1490) * 3', y='math.sin(query.anim_time * 828 - 150) * 15 + math.sin(query.anim_time * 2050) * 4', z=S(7, 2.3, 60))
a['jaw'] = rot(x=S(5, 2.3, 0, 17)); pair(a, 'maxilla', x=S(-3, 2.3, 0, -10)); pair(a, 'gill', y=S(5, 2.3, 90, 9))
a['root'] = {'rotation': [S(8, .7, 0, 4), S(9, .9), S(14, 1.15, 30)], 'position': [S(1, 1.1), S(.8, .9), 0]}
pair(a, 'pectoral', x=S(12, 2.3), y=S(22, 2.3, 0, 26)); pair(a, 'pelvic', y=12); fins(a, 1, 1, 1); A['fight'] = (a, None)
# airborne head shake
a = wave(3.6, [8, 10, 11, 11, 10, 14, 14], 34, 20, 10)
a['head'] = rot(x=-9, y=S(22, 3.6, 150), z=S(9, 3.6, 90)); a['jaw'] = rot(x=S(6, 3.6, 0, 42)); pair(a, 'maxilla', x=-17)
pair(a, 'gill', y=S(8, 3.6, 40, 24)); a['root'] = rot(z=S(22, 1.8))
pair(a, 'pectoral', y=S(18, 3.6, 0, 38)); pair(a, 'pelvic', y=20); fins(a, 1, 1, 1); A['jump'] = (a, None)
# out of water, on its side: slaps in bursts, then gasps
gate = 'math.clamp(math.sin(query.anim_time * 150) * 3, 0.06, 1)'
a = {}
for b, k, ph in zip(['head'] + SPINE, [-9, 8, 10, 10, 9, 8, 10, 10], [0, 10, 25, 40, 60, 80, 105, 130]):
    a[b] = rot(y=f'math.sin(query.anim_time * 1150 - {ph}) * {k} * {gate}')
a['root'] = {'rotation': [0, 0, f'86 + math.sin(query.anim_time * 1150) * 5 * {gate}'], 'position': [0, f'-2.9 + math.abs(math.sin(query.anim_time * 575)) * 2.2 * {gate}', 0]}
a['jaw'] = rot(x=S(9, .8, 0, 13)); pair(a, 'gill', y=S(9, .8, 90, 10)); pair(a, 'maxilla', x=-6)
pair(a, 'pectoral', y=6); fins(a, .7, .9, .9); A['flop'] = (a, None)

# ---------------------------------------------------------------- write
image, rows = atlas.pack()
def dump(path, data):
    path = os.path.join(OUT, path); os.makedirs(os.path.dirname(path), exist_ok=True)
    txt = json.dumps(data, separators=(',', ':')).replace('{"origin"', '\n{"origin"').replace('{"name"', '\n\n{"name"')
    txt = txt.replace('"animation.', '\n\n"animation.')
    open(path, 'w').write(txt + '\n')

out_bones = []
for nm in order:
    b = bones[nm]; p = b['pivot']
    o = {'name': nm, 'pivot': [round(-float(p[0]), 3) + 0., round(float(p[1]), 3), round(float(p[2]), 3)]}
    if b['parent']: o['parent'] = b['parent']
    if b['cubes']: o['cubes'] = b['cubes']
    out_bones.append(o)
dump('models/entity/largemouth_bass.geo.json', {'format_version': '1.16.0', 'minecraft:geometry': [{
    'description': {'identifier': 'geometry.largemouth_bass', 'texture_width': TEX_W, 'texture_height': TEX_H,
                    'visible_bounds_width': 5, 'visible_bounds_height': 3, 'visible_bounds_offset': [0, .5, 0]}, 'bones': out_bones}]})
anims = {}
for nm, (b, length) in A.items():
    d = {'loop': True} if length is None else {'animation_length': length}
    d['bones'] = b; anims['animation.largemouth_bass.' + nm] = d
dump('animations/largemouth_bass.animation.json', {'format_version': '1.8.0', 'animations': anims})
p = os.path.join(OUT, 'textures/entity'); os.makedirs(p, exist_ok=True)
Image.fromarray(image).save(os.path.join(p, 'largemouth_bass.png'))
print('pieces', sum(len(b['cubes']) for b in bones.values()), 'bones', len(order), 'texture rows used', rows, '/', TEX_H)
