#!/usr/bin/env python3
"""The koi: one shape (and its mirror image), one set of movements, and every ground and marking it can wear.

Units: 1 = one model pixel (16 = one block). t = distance behind the snout, 48 = whole fish. The fish faces -Z.
"""
import math, multiprocessing, sys
from types import SimpleNamespace
import numpy as np
from plates import *
import coats

Z0, Y0 = -20.0, 8.0          # snout z, height of the mid axis
M = Model(256, 512, 6.0); M.lap = .11, .16

# ---------------------------------------------------------------- outline: high shoulders just ahead of the back fin, a long sloping face, a thick tail root
AXIS = curve([(0,-2.2),(1.5,-1.75),(4,-1.15),(7,-.65),(10,-.2),(12,0),(48,0)])
top = curve([(0,-1.50),(.3,-.95),(1,-.28),(2,.68),(3,1.52),(4,2.2),(6,3.38),(8,4.50),(10,5.58),(12,6.35),(14,6.85),(16.5,7.18),(18.5,7.25),(21,7.0),(24,6.5),(28,5.55),(32,4.05),(35,3.1),(37,2.85),(39,3.15),(41,3.7)])
bot = curve([(0,-2.95),(.4,-3.3),(1,-3.58),(2,-3.98),(3,-4.42),(4,-4.80),(6,-5.52),(8,-6.15),(10,-6.78),(12,-7.25),(14,-7.5),(17,-7.6),(20,-7.48),(23,-7.1),(26,-6.68),(29,-5.85),(31,-5.1),(33,-4.1),(35,-3.2),(37,-2.85),(39,-3.25),(41,-3.8)])
wid = curve([(0,1.45),(.4,2.15),(1.3,2.95),(2.8,3.6),(4.5,4.08),(7,4.65),(10,5.05),(13.5,5.32),(17,5.32),(21,4.98),(26,4.2),(31,3.15),(35.5,2.05),(39,1.30),(40.2,.78),(41.4,.24)])
mouth = curve([(0,-2.55),(.7,-2.72),(1.6,-3.05),(2.4,-3.42),(3.1,-3.8)])
HINGE, MOUTH_END, EYE = (2.6, -3.5), 2.45, (4.87, -.20, .84)
LIP_A, LIP_B, LIP_W = np.array([.3, -2.45]), np.array([2.7, -3.35]), .62
NOSE, CHIN, JUT, SQ = (-1.95, 1.40), -2.85, -.05, .92
HL, HD, HW = .76, .88, .88                           # head length, depth and width against the bass the code grew from
JOINTS = [11.0, 16.8, 22.3, 27.3, 31.6, 35.5, 39.0]
top, bot, mouth = ((lambda t, f=f: f(t) - AXIS(t)) for f in (top, bot, mouth)); lower_ = lambda q: (q[0], float(q[1] - AXIS(q[0]))) + tuple(q[2:])      # from here on heights are measured from `AXIS`
HINGE, EYE, LIP_A, LIP_B = lower_(HINGE), lower_(EYE), np.array(lower_(LIP_A)), np.array(lower_(LIP_B)); NOSE = NOSE[0] - float(AXIS(.13)), NOSE[1]; CHIN -= float(AXIS(0))
GILL0 = 8.6*HL

def ring(t, phi):
    """Surface point; phi runs 0 (back) to pi (belly) on the +X side."""
    s, c = np.sin(phi), np.cos(phi); x = wid(t) * np.abs(s) ** SQ; y = np.where(c >= 0, top(t), -bot(t)) * np.sign(c) * np.abs(c) ** .96
    return np.array([x, y + Y0 + AXIS(t), t + Z0], float)
def phi_at(t, y):
    c = min(1, abs(y) / max(1e-6, float(top(t) if y >= 0 else -bot(t)))) ** (1 / .96); return math.acos(c if y >= 0 else -c)
def half_width(t, y):
    lim = np.maximum(np.where(y >= 0, top(t), -bot(t)), 1e-6); return wid(t) * (1 - np.clip(np.abs(y) / lim, 0, 1) ** (2 / .96)) ** (SQ / 2)
def at(t, y=0., x=0.): return np.array([x, Y0 + y + float(AXIS(t)), Z0 + t])
def ty(P): t = P[...,2] - Z0; return t, P[...,1] - Y0 - AXIS(t)

# ---------------------------------------------------------------- skin
ALONG = np.linspace(0, 48, 97); _d = top(ALONG) - bot(ALONG); RUN = np.concatenate([[0], np.cumsum(.5 / (.50 + .50*np.clip(_d / _d[ALONG < 38].max(), 0, 1))[1:])]); ROWS, LONG = 12.5, 1.42
def where(P):
    """Everything a coat may ask about a spot: its place on the unrolled skin, and its place on its scale
    (e: 0 where the scale comes out from under the one before, 1 at the free edge; f: across it; n: a number of its own; ct, cv: its middle)."""
    t, y = ty(P); phi = np.arctan2(P[...,0] / np.maximum(wid(t), .3), y / np.maximum(np.where(y >= 0, top(t), -bot(t)), .3)); r = phi / math.pi * ROWS; run = np.interp(t, ALONG, RUN) / LONG
    low = np.floor(r); row = low + (r - low > .5 + .17*np.cos(math.tau*(run + .5*(low % 2) - .13))); f = r - row; odd = .5*(row % 2); u = run + odd + 1.7*f**2; i = np.floor(u); on = step(13.4*HL, 15.0*HL, t) * (1 - step(.90, .98, np.abs(phi) / math.pi))
    return SimpleNamespace(t=t, y=y, phi=phi, v=phi / math.pi * 18, e=u - i, f=f, n=noise(i*1.37 + 3, row*.91 + 20), ct=np.interp((i + .55 - odd)*LONG, RUN, ALONG), cv=row / ROWS * 18, on=on, hn=np.clip(np.where(y >= 0, y / np.maximum(top(t), .3), y / -bot(t)), -1, 1))
COAT = coats.Coat()
def gill_edge(y): d = y + .6; return 11.75 - np.where(d > 0, .165, .105) * d**2
def spot(t, y, a, b, r0=.20, r1=.40): return 1 - step(r0, r1, np.hypot(t - a, y - b))
def skin(part):
    def paint(P):
        c = where(P); t, y = c.t, c.y; col, lay = COAT.skin(c, part); ok = np.ones(t.shape, bool); ground = lay is True
        if part in ('head', 'gill', 'under') and ground: col = mix(col, (70, 54, 48), spot(t, y + AXIS(t), 2.35, .42, .16, .34) * .85)                     # nostrils
        if part == 'head': ok = ~((t < MOUTH_END) & (y < mouth(t) - .10))
        if part == 'gill':                                                  # two curved seams: the cheek plate and the free edge of the cover
            te = gill_edge(y); v = y / HD; seam = 7.9 + .65*np.sin(np.clip((y + 5.6) / 8.6, 0, 1) * math.pi); lit = step(-6.4, -5.2, v) * (1 - step(1.8, 2.8, v)); dark, pale, k = COAT.CREASE
            if ground: col = mix(col, pale, np.exp(-((t - seam + .34) / .26)**2) * lit * k); col = mix(col, dark, np.exp(-((t - seam) / .16)**2) * lit * .8); col = mix(col, pale, np.exp(-((t - te + .75) / .34)**2) * k); col = mix(col, np.array(dark)*.80, step(-.34, -.05, t - te) * .70)
            else: col = col * (1 - .28*np.exp(-((t - seam) / .16)**2) * lit - .34*step(-.34, -.05, t - te))[..., None]
            ok = (t < te) & (t > GILL0)
        if part == 'under':                                                 # gills, beneath the cover
            comb = .5 + .5*np.sin((t + y*.10) * 8); hidden = (t < gill_edge(y) - 1.05) & (y > -6.4*HD) & (y < 2.5*HD)
            if ground: col = np.where(hidden[..., None], np.stack([128 + 58*comb, 20 + 18*comb, 22 + 16*comb], -1), col)
            else: ok &= ~hidden
        if part == 'jaw':
            lip = y - mouth(np.minimum(t, MOUTH_END + .5)); ok = lip < .12
            if ground: col = mix(col, COAT.JAW, .6); col = mix(col, COAT.LIP[1], (1 - step(.25, .95, -lip)) * .55)
        return rgba(np.clip(col, 0, 255), ok if ground else ok & lay)
    return paint

# upper lip: a soft leaf lying along the mouth
LIP_D = unit(LIP_B - LIP_A); LIP_L = np.linalg.norm(LIP_B - LIP_A); LIP_N = np.array([-LIP_D[1], LIP_D[0]])
def bare(paint):
    """Parts that carry no markings: the layers leave them alone."""
    def f(P):
        img = paint(P)
        if COAT.plain(None, None)[1] is False: img[..., 3] = 0
        return img
    return f
def maxilla(P):
    t, y = ty(P); s = ((t - LIP_A[0])*LIP_D[0] + (y - LIP_A[1])*LIP_D[1]) / LIP_L; v = ((t - LIP_A[0])*LIP_N[0] + (y - LIP_A[1])*LIP_N[1]) / LIP_W
    hi = np.interp(s, [-.02, .1, .45, .8, .93, 1.0], [.18, .40, .72, 1.05, .90, .35]); lo = np.interp(s, [-.02, .1, .45, .8, .93, 1.0], [-.22, -.34, -.52, -.78, -.70, -.2]); k = (v - lo) / (hi - lo)
    col = mix(solid(s.shape, COAT.LIP[0]), COAT.LIP[1], step(.15, .9, k)); col = mix(col, np.minimum(np.array(COAT.LIP[0]) + 14, 255), (1 - step(.0, .22, k)) * .6); return rgba(col, (v < hi) & (v > lo) & (s > -.02) & (s < 1.0))
def cheek_skin(P):
    """Fold behind the upper lip. Lies inside the head until the lip swings forward."""
    t, y = ty(P); a, b = t - LIP_A[0], y - LIP_A[1]; r = np.hypot(a, b); ang = np.degrees(np.arctan2(b, a)) - math.degrees(math.atan2(LIP_D[1], LIP_D[0]))
    col = mix(solid(t.shape, COAT.LIP[0]), COAT.LIP[1], step(10, 40, ang)) * (1 + .07*np.sin(ang*.9))[..., None]; return rgba(col, (ang > -6) & (ang < 41) & (r < LIP_L*(.97 - .0016*np.maximum(ang, 0))) & (r > .5))
def eye(c, fw, up, r):
    def f(P):
        a, b = (P - c) @ fw, (P - c) @ up; d = np.hypot(a, b) / r; th = np.arctan2(b, a); col = solid(d.shape, np.array(COAT.CREASE[0])*.62)
        col = np.where((d < .92)[..., None], np.array(COAT.IRIS) + 14*np.sin(th*5)[..., None], col); col = np.where(((d < .68) & (d > .58))[..., None], (126, 122, 118), col); col = np.where((d < .58)[..., None], (12, 12, 14), col)
        return rgba(np.where((np.hypot(a + .26*r, b - .28*r) < .19*r)[..., None], (244, 248, 248), col), d < 1)
    return f
def palate(P):
    t, y = ty(P); s = np.clip(t / (MOUTH_END + .1), 0, 1); x = np.abs(P[...,0]); col = mix(solid(t.shape, (236, 168, 158)), (150, 62, 62), step(.10, .80, s)); return rgba(col, x < half_width(t, mouth(t)) * .95)
def jaw_floor(P):
    t, y = ty(P); s = np.clip(t / (MOUTH_END + .1), 0, 1); x = np.abs(P[...,0]); col = mix(solid(t.shape, (238, 176, 166)), (138, 54, 56), step(.15, .9, s)); return rgba(col, x < half_width(t, mouth(t)) * .84)

# fins -------------------------------------------------------------------
def inside(t, y, poly):
    """Even-odd test against an outline."""
    ok = np.zeros(t.shape, bool); n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i+1) % n]
        if y0 != y1: ok ^= ((y0 > y) != (y1 > y)) & (t < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return ok
DORSAL = [(18.3,6.6),(18.6,7.2),(19.2,8.35),(20,9.75),(21,11.05),(22,12.0),(22.8,12.45),(23.5,12.4),(23.45,11.95),(23.7,11.5),(24.5,10.65),(25.5,9.8),(27,9.0),(29,8.2),(30.5,7.6),(32,6.76),(33,6.02),(34,5.04),(34.75,4.15),(34.6,3.74),(33.6,3.72),(32.4,3.4),(28,5),(21,6.3)]
ANAL = [(30.0,-5.2),(30.5,-6.1),(31.2,-6.9),(32,-7.64),(33,-8.42),(34,-8.95),(34.7,-9.2),(35.15,-8.95),(35.35,-8.1),(35.4,-6.9),(35.65,-5.6),(36.05,-4.35),(35.7,-3.85),(34.9,-3.5),(34.2,-2.9),(32.5,-3.4)]
CAUDAL = [(38.2,2.8),(39,3.44),(40,4.07),(41,4.75),(42,5.39),(43,6.02),(44,6.56),(45,7.0),(46,7.38),(47,7.66),(47.7,7.58),(48.05,7.1),(47.95,6.2),(47.5,5.1),(46.9,3.95),(46,2.74),(45,1.57),(44.25,.65),(43.9,-.1),(44.05,-.75),(44.5,-1.5),(45.1,-2.35),(46,-3.77),(46.7,-5.1),(47.15,-6.3),(47.25,-7.35),(47,-8.05),(46.4,-8.38),(45.4,-8.3),(44.3,-7.85),(43,-7.1),(42,-6.37),(41,-5.58),(40,-4.7),(39,-3.82),(38.2,-3.2)]
TAIL0 = 40.6                                         # the skin runs out over the tail fin in a rounded edge, so that the two grow together
def tail_edge(t, y): m = (float(top(39.0)) + float(bot(39.0))) / 2; r = (float(top(39.0)) - float(bot(39.0))) / 2; return t - (TAIL0 + 2.1*np.clip(1 - ((y - m) / r)**2, 0, 1) - 3.5*step(r - .55, r + .1, np.abs(y - m)))
back_edge = lambda t, y: np.minimum(y - top(np.minimum(t, 40.6)) - .10, 9.); belly_edge = lambda t, y: bot(np.minimum(t, 40.6)) - .10 - y
def joined(col, lay, sk, w, ok):
    """Fin and skin put together where one grows out of the other; w is the share of skin."""
    if lay is True: return rgba(mix(col, sk[..., :3], w), ok)
    s = w > .5; return rgba(np.where(s[..., None], sk[..., :3], col), ok & np.where(s, sk[..., 3] > 0, lay))
def dorsal(P):
    t, y = ty(P); h = y - top(t); ray = (t - h*.72) / .74; f = (ray + .5) % 1; col, lay = COAT.fin('dorsal', t, y, h, ray, np.clip(h / 5.2, 0, 1)); return joined(col, lay, skin('body')(P), 1 - step(-.35, .55, back_edge(t, y)), inside(t, y + .14*np.sin(f*math.pi), DORSAL))
def anal(P):
    t, y = ty(P); h = bot(t) - y; col, lay = COAT.fin('anal', t, y, h, (t - h*.45) / .62, np.clip(h / 4.6, 0, 1)); return joined(col, lay, skin('body')(P), 1 - step(-.35, .55, belly_edge(t, y)), inside(t, y, ANAL))
def caudal(P):
    t, y = ty(P); q = P.copy(); q[..., 2] = np.minimum(t, 43.2) + Z0; q[..., 1] = .4 + Y0 + (y - .4)*.86; q[..., 0] = half_width(q[..., 2] - Z0, q[..., 1] - Y0); d = tail_edge(t, y) + (noise(t*2.6, y*2.6) - .5) * .5; k = (y + .1) / (2.3 + np.maximum(t - 38.4, 0)*.52) * 9.5
    col, lay = COAT.fin('caudal', t, y, t - 38.4, k, np.clip((t - 40.4) / 7.5, 0, 1)); return joined(col, lay, skin('body')(q), 1 - step(-1.1, .9, d), inside(t, y, CAUDAL))

# ---------------------------------------------------------------- bones
M.bone('root', None, at(20)); M.bone('body', 'root', at(15.5*HL)); M.bone('head', 'body', at(14.2*HL)); M.bone('jaw', 'head', at(*HINGE))
for s, x in (('_r', 1), ('_l', -1)): M.bone('maxilla' + s, 'head', at(LIP_A[0], LIP_A[1], 1.5*HW*x)); M.bone('gill' + s, 'head', at(9.1*HL, -1.5*HD, 4.5*HW*x))
SEG = ['body', 'spine1', 'spine2', 'spine3', 'spine4', 'spine5']
for name, parent, t in zip(SEG[1:], SEG, JOINTS[1:]): M.bone(name, parent, at(t, .4))
M.bone('tail', 'spine5', at(39.0, .4)); M.bone('tail_tip', 'tail', at(43.6, .4))

full = lambda t: np.linspace(0, math.pi, 9)
for name, a, b in zip(SEG, JOINTS, JOINTS[1:]): M.tube(name, ring, np.linspace(a, b, max(2, round((b - a) / 1.45)) + 1), full, skin('body'), (.35 if name == 'body' else .6, .8))
def tail_skin(P): t, y = ty(P); px = skin('body')(P); px[..., 3] = np.where(tail_edge(t, y) < .25, px[..., 3], 0); return px
M.tube('tail', lambda t, phi: ring(t, phi) - [0, .55*(t - 38.8)*math.cos(phi)**3, 0], [38.8, 40.1, 41.3], lambda t: np.linspace(0, math.pi, 5), lambda P: tail_skin(P), (.1, 0))
upper = lambda t: np.linspace(0, phi_at(t, float(mouth(t))), 7); lower = lambda t: np.linspace(phi_at(t, float(mouth(t))), math.pi, 4)
def cut(paint, t0):
    def f(P):
        px = paint(P); y = P[...,1] - Y0 - float(AXIS(t0)); px[..., 3] = np.minimum(px[..., 3], np.where((np.abs(P[...,0]) < half_width(t0, y)) & (y < top(t0)) & (y > bot(t0)), 255, 0)); return px
    return f
ME = MOUTH_END / 6.4; mid = 11.4*HL
M.tube('head', ring, [q*ME for q in (.12, .7, 1.6, 2.8, 4.2, 5.4, 6.4)], upper, skin('head'), (0, .4))
M.tube('head', ring, [MOUTH_END + q*(mid - MOUTH_END) for q in (0, .17, .34, .51, .68, .84, 1)], full, skin('head'), (.1, .1))
M.tube('head', ring, [mid, 12.1*HL, 12.9*HL, 13.6*HL, 14.3*HL], full, skin('under'), (.1, 1.2))
M.plate('head', at(.13, NOSE[0]), [0,1,0], [0,0,-1], 3.4, NOSE[1], cut(skin('head'), .13))
M.tube('jaw', lambda t, phi: ring(t, phi) - [0, 0, JUT*max(0, 1 - t/(4*ME))], [q*ME for q in (.0, .7, 1.7, 3.0, 4.4, 5.6, 6.9)], lower, skin('jaw'), (0, .9), lined=True)
M.plate('jaw', at(.01 - JUT, CHIN), [0,1,0], [0,0,-1], 2.8, .8, cut(skin('jaw'), .01)); M.atlas.begin()
for a, b in ((.15*ME, 2.3*ME), (2.3*ME, 4.4*ME), (4.4*ME, 6.6*ME)):                                # lining of the mouth
    for nm, dy, sgn, paint in (('head', .03, -1, palate), ('jaw', -.38, 1, jaw_floor)):
        e = min(b, 5.9*ME) if nm == 'jaw' else b; ca, cb = at(a, float(mouth(a)) + dy), at(e, float(mouth(e)) + dy); d = unit(cb - ca); n = np.cross(d, [1., 0, 0]); n = n * sgn * np.sign(n[1]); M.plate(nm, (ca + cb)/2, d, n, 2 * float(max(wid(a), wid(e))), np.linalg.norm(cb - ca) + .1, bare(paint), px=4)
M.atlas.begin()
def lip_point(s, v):                                 # the lip leaf is bent once so that it follows the head
    t, y = LIP_A + LIP_D*s*LIP_L + LIP_N*v; t_ = max(t, .15); p = ring(t_, phi_at(t_, max(y, float(bot(t_)) * .98))); p[1], p[2] = y + Y0 + float(AXIS(t)), t + Z0; p[0] = max(p[0], float(wid(t_)) * .80); return p
cuts = [0, .22, .5, 1.0]
for a, b in zip(cuts, cuts[1:]): M.patch('maxilla_r', [lip_point(a, 1.15*LIP_W), lip_point(b, 1.15*LIP_W), lip_point(a, -.82*LIP_W), lip_point(b, -.82*LIP_W)], bare(maxilla), 'maxilla_l', (.02, .02), .20, 5.6)
n = unit(np.array([1., .10, -.24])); up = unit(np.array([0, 1., 0]) - n*n[1]); M.plate('maxilla_r', at(3.7*ME, -1.2*ME, 2.0*HW) + .4*np.cross(up, -n) - .3*up, up, n, 2.6, 2.6, bare(cheek_skin), 'maxilla_l', True, 5, twin=True)
M.tube('gill_r', ring, [GILL0] + [q*HL for q in (10.2, 11.8, 13.4, 15.9)], lambda t: np.linspace(.27*math.pi, .90*math.pi, 7), skin('gill'), lift=.14, mirror='gill_l')

# the sucking mouth: a short soft pipe that lies inside the head and slides out when the fish feeds
PIPE, PR = 2.5, 1.32; pc = lambda t: np.array([0, Y0 - 3.0, Z0 + t]); M.bone('lips', 'head', pc(PIPE)); M.atlas.begin()
def pipe_skin(P): s = P[..., 2] - Z0 - PIPE; return rgba(mix(mix(solid(s.shape, COAT.LIP[0]), COAT.LIP[1], step(.35, 1.0, s) * .8), COAT.JAW, step(1.0, 2.0, s)), np.ones(s.shape, bool))
def pipe_end(P):
    q = P - pc(PIPE); d = np.hypot(q[..., 0], q[..., 1]*1.06) / PR; col = mix(solid(d.shape, COAT.LIP[0]), COAT.LIP[1], step(.98, .70, d)); col = mix(col, (150, 48, 50), step(.74, .66, d)); return rgba(mix(col, (62, 16, 22), step(.62, .20, d)), d < 1.06)
for i in range(12): a = math.tau*i/12; n = np.array([math.sin(a), math.cos(a), 0.]); M.plate('lips', pc(PIPE + 1.1) + n*PR*.985, [0, 0, -1.], n, 2*PR*math.tan(math.pi/12) + .08, 2.2, bare(pipe_skin), px=5)
M.plate('lips', pc(PIPE + .02), [0, 1., 0], [0, 0, -1.], 2*PR + .2, 2*PR + .2, bare(pipe_end), px=8); M.atlas.begin()

pt = phi_at(EYE[0], EYE[1]); c = ring(EYE[0], pt); n = unit(np.cross(ring(EYE[0], pt - .05) - ring(EYE[0], pt + .05), ring(EYE[0] + .1, pt) - ring(EYE[0] - .1, pt))); n = n * np.sign(n[0]); n = unit(n + [.35, .05, 0])
up = unit(np.array([0, 1., 0]) - n*n[1]); fw = np.cross(up, n); fw = fw * np.sign(fw[2]); r = EYE[2]; disc = lambda rgb, rad: (lambda P: rgba(solid(P.shape[:2], rgb), np.hypot((P - c) @ fw, (P - c) @ up) < rad))
M.plate('head', c + n*.14, up, n, 2.75*r, 2.75*r, bare(lambda P: disc(COAT.CREASE[0], r*1.28)(P)), 'head', px=6, twin=True)
M.plate('head', c + n*.32, up, n, 2.2*r, 2.2*r, bare(eye(c, fw, up, r)), 'head', px=10, twin=True)
M.plate('head', c + n*.50, up, n, 1.24*r, 1.24*r, bare(lambda P: np.where((np.hypot((P-c)@fw + .26*r, (P-c)@up - .28*r) < .19*r)[..., None], (244,248,248,255.), disc((12,12,14), .58*r)(P))), 'head', px=10, twin=True); M.atlas.begin()

def barbel(name, root, d, l, wide):
    d = unit(np.array(d, float)); up = -d; n = unit(np.cross(up, [0, .3, 1])); side = np.cross(up, n); M.bone(name + '_r', 'head', root); M.bone(name + '_l', 'head', root * MIRROR)
    def paint(P): s, w = (P - root) @ d / l, (P - root) @ side; return rgba(mix(solid(s.shape, COAT.BARBEL[0]), COAT.BARBEL[1], s), (np.abs(w + .12*np.sin(s*4.5)) < wide*(.40 - .22*s)) & (s > -.06) & (s < 1))
    M.plate(name + '_r', root + d*l*.46, up, n, wide*1.5, l, bare(paint), name + '_l', True, 8, twin=True)
barbel('barbel1', ring(1.5, phi_at(1.5, float(mouth(1.5)) + .55)), (.62, -.62, .46), 1.3, .55); barbel('barbel2', ring(2.75, phi_at(2.75, float(mouth(2.75)) + .15)), (.60, -.62, .52), 2.6, .66)

FINS = {}; LAP = .14                                 # neighbouring pieces share a sliver, painted alike: no hairline between them
def fin(prefix, paint, a, b, ylo, yhi, anchor):
    cuts = [a] + [t for t in JOINTS if a < t < b] + [b]; FINS[prefix] = []
    for i, (p, q) in enumerate(zip(cuts, cuts[1:]), 1):
        owner = ([s for s, j0, j1 in zip(SEG, JOINTS, JOINTS[1:]) if j0 <= (p+q)/2 < j1] or [SEG[-1]])[0]; lo, hi = ylo(p, q), yhi(p, q); nm = f'{prefix}{i}'
        M.bone(nm, owner, at((p+q)/2, lo if anchor == 'low' else hi)); M.upright(nm, p - LAP*(i > 1), q + LAP*(i < len(cuts) - 1), lo, hi, paint, Z0, Y0); FINS[prefix].append(nm)
reach = lambda poly, p, q: [y for (a, c), (b, d) in zip(poly, poly[1:]) for y in np.interp([max(p, min(a, b)), min(q, max(a, b))], *zip(*sorted([(a, c), (b, d)]))) if max(a, b) >= p and min(a, b) <= q]
fin('dorsal', dorsal, 18.3, 34.9, lambda p, q: float(min(top(p), top(q))) - .8, lambda p, q: max(reach(DORSAL, p, q)) + .15, 'low')
fin('anal', anal, 30.0, 36.15, lambda p, q: min(reach(ANAL, p, q)) - .15, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
M.upright('tail', 38.6, 43.6 + LAP, -7.75, 6.65, caudal, Z0, Y0); M.upright('tail_tip', 43.6 - LAP, 48.3, -8.55, 7.8, caudal, Z0, Y0)

# outlines as (share of the length, share of the width); the stiff leading edge is on the negative side
PECTORAL = [(-.03,-.15),(.12,-.26),(.30,-.36),(.52,-.45),(.74,-.49),(.90,-.43),(.985,-.26),(1.0,-.05),(.95,.16),(.84,.34),(.68,.46),(.50,.49),(.32,.40),(.15,.26),(-.03,.17)]
PELVIC = [(-.03,-.17),(.25,-.28),(.55,-.40),(.82,-.49),(.95,-.47),(1.0,-.34),(1.0,-.05),(.97,.22),(.90,.43),(.80,.49),(.60,.43),(.30,.29),(-.03,.17)]
def paddle(name, outline, root, direction, wide, length, width, rays, halves, droop=0.):
    """Fan-shaped paired fin lying out from the body, in one piece or hinged half way so that its tip can trail."""
    d = unit(np.array(direction, float)); w = np.array(wide, float); w = unit(w - d*(w @ d)); n = np.cross(d, w); n = n*np.sign(n[1]); M.bone(name + '_r', 'body', root); M.bone(name + '_l', 'body', root * MIRROR)
    lead = sorted(q for q in outline if q[1] < 0)
    for i in range(halves):
        a0, a1 = i / halves, (i + 1) / halves; nm = name if i == 0 else name + '_tip'; k = math.radians(droop*i); dd = d*math.cos(k) - n*math.sin(k); hinge = root + d*length*a0
        if i: M.bone(nm + '_r', name + '_r', hinge); M.bone(nm + '_l', name + '_l', hinge * MIRROR)
        def paint(P, a0=a0, dd=dd, hinge=hinge):
            m = np.sign(P[..., :1].mean() or 1); Q = P * [m, 1, 1]; a = a0 + (Q - hinge) @ dd / length; b = (Q - hinge) @ w / width; t, y = ty(P); ray = b / (.30 + .70*np.clip(a, 0, 1)) * rays + .5
            col, lay = COAT.fin(name, t, y, a*length, ray + 3*(m < 0), np.clip(a, 0, 1)); root_ = skin('body')(P)
            if lay is True: edge = b - np.interp(a, *zip(*lead)); col = mix(col, COAT.LIP[0], (1 - step(.05, .09, edge)) * (1 - step(.6, .9, a)) * .75); col = mix(col, COAT.FIN[1], np.exp(-((edge - .105) / .018)**2) * (1 - step(.5, .85, a)) * .8)     # the thick first ray
            return joined(col, lay, root_, (1 - step(.0, .13, a)) * (.9 if lay is True else 0), inside(a, b + .010*np.sin(ray*math.tau), outline) & (a > -.03))
        lo, hi = a0*length - (.25 if i == 0 else .08), a1*length + (.08 if i < halves - 1 else .1); M.plate(nm + '_r', hinge + dd*((lo + hi)/2 - a0*length), w, np.cross(dd, w), hi - lo, width*1.02, paint, nm + '_l', True, 6.5)
on_skin = lambda t, y, k=.94: at(t, y - float(AXIS(t)), float(half_width(t, y - float(AXIS(t)))) * k)
paddle('pectoral', PECTORAL, on_skin(11.9, -4.6), (.84, -.30, .44), (-.42, -.40, .82), 8.0, 6.3, 10, 2, 6.)
paddle('pelvic', PELVIC, on_skin(20.9, -6.5), (.40, -.57, .72), (-.25, .62, .74), 6.2, 4.5, 7, 1)

# ---------------------------------------------------------------- animation
A = {}
S = lambda amp, hz, ph=0, bias=0: (f'{bias} + ' if bias else '') + f'math.sin(query.anim_time * {round(hz*360, 3)} - {ph}) * {amp}'
SPINE = ['spine1', 'spine2', 'spine3', 'spine4', 'spine5', 'tail', 'tail_tip']
def rot(x=0, y=0, z=0): return {'rotation': [x, y, z]}
def wave(hz, amps, lag, head=0., body=0.):
    a = {'body': rot(y=S(body, hz, 0)), 'head': rot(y=S(head, hz, 150))}
    for i, (b, amp) in enumerate(zip(SPINE, amps)): a[b] = rot(y=S(amp, hz, round(lag*(i + 1), 1)))
    return a
def fins(out, sail, rear=1, sway=0., hz=.5):
    for i, b in enumerate(FINS['dorsal']): out[b] = {'scale': [1, sail, 1], **({'rotation': [0, 0, S(sway, hz, 30*i)]} if sway else {})}
    for b in FINS['anal']: out[b] = {'scale': [1, rear, 1]}
neg = lambda e: f'-({e})' if isinstance(e, str) else -e
def pair(out, name, x=0, y=0, z=0):
    """Left and right together; positive y sweeps the fin forward, away from the flank, positive z lifts it."""
    out[name + '_r'] = rot(x, neg(y), neg(z)); out[name + '_l'] = rot(x, y, z)
def scull(out, hz, sweep, lift, twist, y0=0., z0=0., ph=0, x0=0.):
    """The koi's own way of holding station: wide slow strokes of the breast fins, the tips trailing."""
    pair(out, 'pectoral', x=S(twist, hz, 90 + ph, x0), y=S(sweep, hz, ph, y0), z=S(lift, hz, 60 + ph, z0)); pair(out, 'pectoral_tip', z=S(lift*.9, hz, 125 + ph))
LIP_SWING = .54
def gape(out, jaw, gill):
    """jaw and gill are (swing, hz, phase, rest) or a fixed angle. The upper lip swings forward with the jaw."""
    e = lambda v, k=1.: S(round(v[0]*k, 2), v[1], v[2], round(v[3]*k, 2)) if isinstance(v, tuple) else round(v*k, 2)
    out['jaw'] = rot(x=e(jaw)); pair(out, 'maxilla', x=e(jaw, -LIP_SWING)); pair(out, 'gill', y=e(gill))
def whiskers(out, hz, amp=7):
    for b in ('barbel1_r', 'barbel1_l', 'barbel2_r', 'barbel2_l'): out[b] = rot(x=S(amp, hz, 40))
def keys(d, comps): return {f'{t:g}': {'post': v if isinstance(v, list) else comps(v), 'lerp_mode': 'catmullrom'} for t, v in sorted(d.items())}
def lin(d): return {k: {'post': v['post'], 'lerp_mode': 'linear'} for k, v in d.items()}
pitch = lambda v: [v, 0, 0]

# resting in mid water
a = wave(.42, [1.0, 1.6, 2.4, 3.2, 4.0, 7, 9], 42, .8, .6); gape(a, (2.6, .7, 0, 2.6), (2.8, .7, 120, 2.8)); whiskers(a, .42, 4)
a['root'] = {'rotation': [S(1.4, .21), 0, S(1.3, .29, 40)], 'position': [0, S(.40, .25, 60), 0]}; scull(a, .62, 15, 13, 9, 4, 2); pair(a, 'pelvic', y=S(6, .42, 0, 2), z=S(7, .42, 40)); fins(a, S(.04, .3, 0, .96), 1, 2.5, .4); A['idle'] = (a, None)
# cruising round the pond: long easy strokes, breast fins spread like wings
a = wave(.86, [2.0, 3.3, 4.9, 6.6, 7.8, 12, 13], 38, 2.8, 2.4); gape(a, (1.6, .8, 0, 1.6), (2, .8, 120, 2)); whiskers(a, .86, 3)
a['root'] = {'rotation': [0, 0, S(1.8, .86, 30)], 'position': [S(.45, .86, 90), 0, 0]}; scull(a, .43, 5, 7, 4, -24, 6, x0=16); pair(a, 'pelvic', y=-4, z=S(5, .43, 40)); fins(a, .88, 1, 2, .86); A['swim'] = (a, None)
# a dash: every fin clamped down
a = wave(3.0, [3.5, 5.5, 7.5, 9, 10, 15, 16], 36, 4.5, 3.6); gape(a, 2, 1); a['root'] = {'rotation': [0, 0, S(3, 3.0, 30)], 'position': [S(.6, 3.0, 90), 0, 0]}; pair(a, 'pectoral', y=-37, z=-4); pair(a, 'pectoral_tip', z=3); pair(a, 'pelvic', y=-20, z=4); fins(a, .24, .7); A['burst'] = (a, None)
# turning: a long even curve through the whole spine, the inner fin dug in. variable.turn (-1..1) comes from the client entity file
T = 'variable.turn'; a = {b: rot(y=f'{T} * {k}') for b, k in zip(['head', 'body'] + SPINE, [-10, -1, 4, 6, 7, 8, 8, 9, 8])}; a['root'] = rot(z=f'{T} * 9'); a['pectoral_r'] = rot(y=f'-{T} * 16', z=f'{T} * 8'); a['pectoral_l'] = rot(y=f'-{T} * 16', z=f'{T} * 8'); A['turn'] = (a, None)
push = lambda v: [0, round(-.20*v, 2), round(-.45*v, 2)]; suck = lambda v: [0, round(-.10*v, 2), round(-3.45*v, 2)]
def mouthing(a, J, G, OUT):
    a['jaw'] = {'rotation': lin(keys(J, pitch)), 'position': lin(keys(OUT, push))}; a['lips'] = {'position': lin(keys(OUT, suck)), 'scale': lin(keys(OUT, lambda v: [round(.80 + .24*v, 2)] * 3))}
    for s, g in (('_r', -1), ('_l', 1)): a['maxilla' + s] = {'rotation': lin(keys({t: round(-v*LIP_SWING, 1) for t, v in J.items()}, pitch)), 'position': lin(keys(OUT, push))}; a['gill' + s] = {'rotation': lin(keys(G, lambda v, g=g: [0, v*g, 0]))}
def held_mouth(P, H):
    """Root positions that keep the mouth at height H while the body pitches about it."""
    at_ = at(.6, float(mouth(.6))) - at(20); out = {}
    for k in P: p = matrix([P[k], 0, 0]) @ at_; out[k] = [0, round(H[k] - Y0 - float(p[1]), 2), 0]
    return out
# at the surface: head up, mouth a round O at the water line, gulping pellets one after another
SURFACE = 15.; END = 4.8; P = {0:-25, 1.2:-29, 2.4:-24, 3.6:-30, END:-25}; H = {0:SURFACE - .2, .6:SURFACE + .5, 1.5:SURFACE + .2, 2.1:SURFACE + .7, 3.0:SURFACE, 3.9:SURFACE + .6, END:SURFACE - .2}
a = wave(5/END, [1.4, 2.4, 3.6, 4.8, 6, 10, 12], 42, 1.5, 1.2); full_P = {k: float(np.interp(k, list(P), list(P.values()))) for k in H}; a['root'] = {'rotation': keys(P, lambda v: [v, 0, 0]), 'position': keys(held_mouth(full_P, H), None)}
J, G, OUT = {0:8, END:8}, {0:5, END:5}, {0:.1, END:.1}
for k in (.45, 1.05, 1.60, 2.35, 2.90, 3.45, 4.20): J.update({round(k - .20, 2):9, round(k - .04, 2):30, round(k + .08, 2):28, round(k + .20, 2):4}); OUT.update({round(k - .20, 2):.1, round(k - .03, 2):1, round(k + .07, 2):.95, round(k + .20, 2):.1}); G.update({round(k, 2):3, round(k + .20, 2):17, round(k + .34, 2):6})
mouthing(a, J, G, OUT); whiskers(a, 10/END, 12); scull(a, 6/END, 16, 15, 10, 14, 4); pair(a, 'pelvic', y=S(8, 3/END, 0, 8), z=S(8, 3/END, 40)); fins(a, 1, 1, 3, 2/END); A['feed'] = (a, END)
# rooting on the bottom: nose down, sucks up mud in quick puffs, then levels off and chews
END = 9.6; P = {0:9, .5:24, 1.1:41, 2.0:45, 3.2:42, 4.4:46, 5.0:43, 5.8:27, 6.6:14, 7.6:11, 8.8:10, END:9}; H = {0:5.4, .5:3.2, 1.1:.5, 2.0:.1, 3.2:.6, 4.4:.1, 5.0:.4, 5.8:3.0, 6.6:5.2, 7.6:5.8, 8.8:5.7, END:5.4}
a = wave(9/END, [1.2, 2.0, 3.0, 4.2, 5.4, 9, 11], 40, .8, .8); a['root'] = {'rotation': keys(P, pitch), 'position': keys(held_mouth(P, H), None)}; SIPS = [1.25, 1.75, 2.2, 2.9, 3.35, 4.1, 4.55]; J, G, OUT = {0:3, END:3}, {0:2, END:2}, {0:0, END:0}
for k in SIPS: J.update({round(k - .13, 2):3, k:27, round(k + .16, 2):6}); OUT.update({round(k - .13, 2):0, k:1, round(k + .16, 2):.15}); G.update({round(k - .05, 2):2, round(k + .16, 2):15, round(k + .36, 2):4})
for i in range(10):
    k = 5.9 + i*.30; J.update({round(k, 2):2 + 2*(i % 2 == 0), round(k + .15, 2):10 - (i % 3)*2})
    if i % 2 == 0: G.update({round(k + .05, 2):3, round(k + .2, 2):8})
mouthing(a, J, G, OUT); a['head']['rotation'][0] = f'math.clamp(math.sin(query.anim_time * {round(360/END, 3)} + 15) * 5, 0, 2.5)'; whiskers(a, 12/END); scull(a, 10/END, 14, 15, 9, 8, 6); pair(a, 'pelvic', y=S(6, 5/END, 0, 6)); fins(a, 1, 1, 2, 3/END); A['graze'] = (a, END)
# out of water, on its side: slaps in bursts, then gasps
gate = 'math.clamp(math.sin(query.anim_time * 150) * 3, 0.06, 1)'
a = {b: rot(y=f'math.sin(query.anim_time * 1150 - {ph}) * {k} * {gate}') for b, k, ph in zip(['head'] + SPINE, [-9, 8, 10, 10, 9, 8, 10, 10], [0, 10, 25, 40, 60, 80, 105, 130])}
a['root'] = {'rotation': [0, 0, f'86 + math.sin(query.anim_time * 1150) * 5 * {gate}'], 'position': [0, f'-2.9 + math.abs(math.sin(query.anim_time * 575)) * 2.2 * {gate}', 0]}; gape(a, (10, .8, 0, 20), (7, .8, 90, 9)); pair(a, 'pectoral', y=-24); fins(a, .7, .9); A['flop'] = (a, None)
# young fish: slimmer, with a bigger head and eye for their length. variable.young runs from 1 (fry) to 0 (grown); laid over every other movement
Y = 'variable.young'; A['young'] = ({'root': {'scale': [f'1 - {Y} * 0.24', f'1 - {Y} * 0.20', 1]}, 'head': {'scale': [f'1 + {Y} * 0.16'] * 3}}, None); A['tilt'] = ({'root': rot('variable.pitch')}, None)

# ---------------------------------------------------------------- files
def mirrored(geo, ident):
    """The same fish with its sides changed over, so that every marking can also be had the other way round."""
    swap = lambda n: n[:-2] + ('_l' if n.endswith('_r') else '_r') if n[-2:] in ('_r', '_l') else n; out = []
    for b in geo['bones']:
        o = {**b, 'name': swap(b['name']), 'pivot': [-b['pivot'][0] + 0., *b['pivot'][1:]]}
        if 'parent' in b: o['parent'] = swap(b['parent'])
        if 'cubes' in b:
            o['cubes'] = []
            for c in b['cubes']: uv = {f: {'uv': [round(q['uv'][0] + q['uv_size'][0], 2), q['uv'][1]], 'uv_size': [-q['uv_size'][0], q['uv_size'][1]]} for f, q in c['uv'].items()}; x = lambda v: -v + 0.; o['cubes'].append({**c, 'origin': [round(x(c['origin'][0]) - c['size'][0], 3) + 0., *c['origin'][1:]], 'pivot': [x(c['pivot'][0]), *c['pivot'][1:]], 'rotation': [c['rotation'][0], x(c['rotation'][1]), x(c['rotation'][2])], 'uv': uv})
        out.append(o)
    return {'description': {**geo['description'], 'identifier': ident}, 'bones': out}

def paint_coat(name):
    global COAT
    COAT = coats.wardrobe()[name]; write_png(f'art/koi/{name}.png', M.atlas.image(), ROOT)        # one layer; gen_pack.py puts them together

# small fish beat their tails faster: time itself runs quicker for them in these. gen_pack.py sets the two rates from the size;
# feeding keeps its own time, as the script counts the gulps
PACE = {'swim': 'beat', 'idle': 'flick', 'burst': 'flick'}

if __name__ == '__main__':
    used = M.atlas.pack(); geo = M.geometry('geometry.koi'); write_geo('models/entity/koi.geo.json', geo, mirrored(geo, 'geometry.koi_turned'))
    write_json('animations/koi.animation.json', {'format_version': '1.8.0', 'animations': {f'animation.koi.{nm}': {'loop': True, **({'animation_length': n} if n else {}), **({'anim_time_update': f'query.anim_time + query.delta_time * variable.{PACE[nm]}'} if nm in PACE else {}), 'bones': b} for nm, (b, n) in A.items()}})
    print('pieces', M.pieces(), 'bones', len(M.bones), 'texture rows', used, '/', M.tex[1]); only = sys.argv[1:]; todo = [q for q in coats.wardrobe().items() if not only or any(q[0].startswith(o) for o in only)]
    with multiprocessing.get_context('fork').Pool() as pool: pool.map(paint_coat, [n for n, _ in todo])
    print(len(todo), 'pictures')
