"""What the koi wear: ground colours, and the red and black laid over them.

A fish is drawn in up to three layers with the same shape: a ground (white or metal), the red (`hi`), the black
(`sumi`). Each layer is a picture of its own and the game stacks them, so ten reds and twelve blacks make 120 Showa.

Patterns live on the unrolled skin: t runs from the snout (0) to the tail root (39), v round the body, 0 on the ridge
of the back, 9 half way down a flank, 18 under the belly, one side positive and the other negative.
"""
import math
import numpy as np
from plates import *

# ---------------------------------------------------------------- shapes of markings, as distance inside the edge
def blob(tc, vc, a, b, p=2.5, lean=0.):
    def f(t, v):
        q = v - vc - lean*(t - tc); d = ((np.abs(t - tc) / a)**p + (np.abs(q) / b)**p) ** (1/p); return (1 - d) * min(a, b)
    return f
def stroke(pts, r):
    """A brush drawn through points; r is its half-width, or one for each point."""
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    def f(t, v):
        out = np.full(np.shape(t), -99.)
        for (a, b), (c, d), r0, r1 in zip(pts, pts[1:], rs, rs[1:]):
            k = np.clip(((t - a)*(c - a) + (v - b)*(d - b)) / ((c - a)**2 + (d - b)**2), 0, 1)
            out = np.maximum(out, r0 + (r1 - r0)*k - np.hypot(t - a - k*(c - a), v - b - k*(d - b)))
        return out
    return f
def marks(shapes, seed, rough=1.5, fine=.5, calm=0.):
    """Shapes joined and given a living edge; the edge on the head (calm) is smoother."""
    def f(t, v):
        d = np.max([s(t, v) for s in shapes], 0); k = 1 - calm*(1 - step(10, 14, t))
        return d + k*((fbm(t*.34 + seed*3.1, v*.34 + seed*1.7) - .5) * 2*rough + (noise(t*1.1 + seed, v*1.1 + 5) - .5) * 2*fine)
    return f

# ---------------------------------------------------------------- reds of the Kohaku
head = lambda a=3.7, b=4.0, tc=7.5, vc=0.: blob(tc, vc, a, b, 2.3)
KOHAKU = {
    'nidan': [blob(10.4, .4, 7.2, 6.4, 2.6), blob(28.0, -.6, 7.4, 8.2, 3)],
    'nidan_wide': [head(3.4, 3.8, 7.0), blob(23.8, .8, 11.0, 8.6, 3)],
    'sandan': [head(), blob(18.2, -1.2, 4.3, 8.4), blob(30.2, .9, 5.3, 8.0)],
    'sandan_low': [head(3.9, 4.3, 7.6, .3), blob(18.6, 3.2, 4.4, 8.6), blob(30.4, -2.4, 5.2, 9.2)],
    'yondan': [head(3.5, 3.9, 7.2), blob(15.9, 1.0, 2.9, 7.4), blob(24.2, -1.6, 3.5, 8.4), blob(32.9, .6, 3.0, 7.8)],
    'yondan_step': [head(3.4, 3.7, 7.1, -.4), blob(16.2, 3.6, 3.2, 6.4), blob(24.0, -3.8, 3.6, 7.0), blob(32.7, 2.6, 3.2, 7.0)],
    'inazuma': [stroke([(5.5, 0), (10.5, -4.6), (17.0, 6.0), (24.4, -6.4), (31.0, 5.0), (34.4, 1)], [3.3, 2.7, 3.2, 3.3, 2.8, 2.0])],
    'inazuma_bold': [stroke([(6, .4), (13.0, 6.4), (20.6, -6.2), (28.2, 6.4), (34, -1.5)], [3.4, 3.3, 3.9, 3.7, 2.3])],
    'maruten': [blob(7.3, 0, 2.7, 3.0, 2), blob(19.0, 1.4, 4.9, 8.4, 2.8), blob(31.0, -1.2, 4.6, 8.2, 2.8)],
    'maruten_inazuma': [blob(7.3, 0, 2.8, 3.1, 2), stroke([(15.5, -6.0), (21.2, 6.2), (28.2, -5.8), (33.8, 2.6)], [3.3, 3.5, 3.4, 2.4])],
    'ippon': [blob(19.5, 0, 15.9, 7.0, 3.6)],
    'kanoko': [head(3.6, 4.0, 7.2), blob(18.4, -.8, 4.4, 8.2), blob(30.0, .8, 5.4, 8.0)],
}
# ---------------------------------------------------------------- the one red sun of the Tancho
def heart(t, v):                                      # its point toward the back
    a, b = (7.3 - t) / 2.75, v / 2.95; q = a*a + b*b - 1; return -np.cbrt(q**3 - b*b*a**3) * 1.6
def petals(t, v):
    a, b = t - 7.4, v*.92; r = np.hypot(a, b); return 2.45 + .50*np.cos(5*np.arctan2(b, -a)) - r
TANCHO = {
    'round': [blob(7.4, 0, 2.75, 2.95, 2)], 'large': [blob(7.5, 0, 3.5, 3.9, 2.1)], 'small': [blob(7.3, 0, 2.0, 2.15, 2)],
    'oval': [blob(7.6, 0, 3.7, 2.55, 2)], 'wide': [blob(7.4, 0, 2.35, 3.8, 2.1)], 'heart': [heart], 'plum': [petals],
    'diamond': [blob(7.5, 0, 3.5, 3.5, 1.25)],
}
# ---------------------------------------------------------------- Showa: a broad red, and black that wraps the body like lightning
def showa_red(i):
    r = np.random.RandomState(100 + i); out = [head(3.9 + r.rand()*1.0, 4.8 + r.rand()*1.4, 7.4 + r.rand()*.8, (r.rand() - .5)*2)]; t, side = 15.6 + r.rand()*2.4, r.choice([-1, 1])
    if i % 3 == 2:                                    # a red that runs on along the back, swinging from side to side
        pts = [(13.5, side*(1 + r.rand()*3))]
        while pts[-1][0] < 31: side = -side; pts.append((pts[-1][0] + 5.5 + r.rand()*2.5, side*(2.5 + r.rand()*3.5)))
        return out + [stroke(pts, [3.0 + r.rand()*1.8 for _ in pts])]
    while t < 34:
        a = 3.2 + r.rand()*2.4; out.append(blob(t + a*.5, side*(1.4 + r.rand()*4.2), a, 7.0 + r.rand()*2.8, 2.6, side*(r.rand() - .3)*.9)); t += a*1.5 + 3.4 + r.rand()*2.2; side = -side if r.rand() < .8 else side
    return out
FACE = {                                              # black on the head
    'v': lambda g: [stroke([(13.5, 0), (9.6, 1.2*g), (5.4, 5.2*g), (2.6, 6.6*g)], [2.3, 1.5, 1.35, 1.0]), stroke([(11.5, 0), (8.0, -2.8*g), (5.6, -5.6*g)], [2.1, 1.3, .8])],
    'bolt': lambda g: [stroke([(14, -5.0*g), (10.6, -1.6*g), (8.0, 1.9*g), (4.4, .6*g), (1.2, 3.0*g)], [2.3, 1.55, 1.5, 1.15, 1.3])],
    'split': lambda g: [stroke([(14, 3.6*g), (9.2, 4.0*g), (4.6, 3.3*g), (.5, 2.4*g)], [2.2, 2.0, 2.0, 2.6]), stroke([(1.2, -3), (.9, 3)], 1.0)],
    'nape': lambda g: [stroke([(12.4, -7*g), (11.0, 0), (12.8, 6.5*g)], [2.2, 1.7, 2.0]), stroke([(1.4, 0), (4.0, 1.4*g)], [1.9, .7])],
}
def showa_black(i):
    """A few great swathes, each climbing slantwise out of one flank and over the back, some joined by a thinner arm into lightning."""
    r = np.random.RandomState(300 + i); g = r.choice([-1, 1]); out = FACE[list(FACE)[i % 4]](g); t, side, last = 15.8 + r.rand()*3.2, g, None
    while t < 36:
        k = np.interp(t, [14, 36], [1, .72]); low, over, w = 11 + r.rand()*6, r.rand()*8.5 - 1.5, (1.8 + r.rand()*1.7)*k; slant = (3.0 + r.rand()*3.2) * (1 if r.rand() < .66 else -.8)*k; knee = (t + slant*.30, side*low*.42)
        out.append(stroke([(t + slant*1.1, side*low), knee, (t - slant*.55, -side*over)], [w*1.35, w, w*.66]))
        if last and r.rand() < .68: out.append(stroke([last, ((last[0] + t)/2, (last[1] + knee[1])*.4), knee], [w*.66, w*.52, w*.70]))
        last = (t - slant*.55, -side*over); t += 7.0 + r.rand()*3.4; side = -side if r.rand() < .85 else side
    return out
SHOWA_RED = {f'{i}': showa_red(i) for i in range(10)}
SHOWA_BLACK = {f'{i}': showa_black(i) for i in range(12)}
# ---------------------------------------------------------------- Hikari: metal patches over platinum
HIKARI = {
    'gold_step': [head(3.8, 4.4, 7.4), blob(19.0, -1.6, 5.0, 8.8, 2.8), blob(31.2, 1.6, 4.9, 8.4, 2.8)],
    'gold_wave': [stroke([(6, 0), (13.0, -5.8), (20.6, 6.4), (28.4, -5.8), (34.2, 1.5)], [3.6, 3.4, 3.9, 3.6, 2.3])],
    'gold_saddle': [head(3.4, 3.9, 7.0, .4), blob(23.5, 0, 10.6, 9.4, 3.2)],
    'gold_patch': [blob(9.6, 1.0, 6.2, 5.8), blob(22.2, -2.6, 3.9, 8.0), blob(32.0, 1.8, 4.1, 8.2)],
    'orange_step': [head(3.7, 4.2, 7.3, -.3), blob(16.8, 2.0, 3.5, 8.2), blob(25.0, -2.0, 3.6, 8.8), blob(33.2, .8, 3.0, 8.0)],
    'orange_bolt': [stroke([(6, .2), (12.6, 5.6), (19.6, -6.6), (26.8, 6.4), (33.6, -2)], [3.5, 3.2, 3.7, 3.6, 2.4])],
    'orange_crown': [blob(7.3, 0, 2.9, 3.3, 2), blob(19.4, 1.8, 5.2, 9.0, 2.8), blob(31.6, -1.4, 4.5, 8.6, 2.8)],
    'orange_back': [blob(19.5, 0, 15.9, 7.4, 3.6)],
}

# ---------------------------------------------------------------- pigments
def ramp(x, at_, cols): return np.stack([np.interp(x, at_, [c[k] for c in cols]) for k in range(3)], -1)
ROUND = [0, .16, .34, .50, .66, .84, 1.0]             # ridge of the back to belly, as shares of half the way round
WHITE = [(246,243,238),(252,250,246),(253,251,248),(250,247,243),(247,243,238),(249,245,240),(252,249,245)]
METAL = {                                             # the sheen: a bright band high on each flank, deeper colour below it, light again under the belly
    'platinum': [(206,209,212),(244,247,249),(226,229,232),(198,202,207),(214,217,220),(236,238,239),(246,247,246)],
    'yamabuki': [(236,190,62),(255,232,118),(250,212,82),(232,182,54),(244,202,84),(255,226,136),(255,238,176)],
    'kin': [(196,138,40),(244,198,86),(226,170,56),(196,138,42),(212,160,62),(236,194,104),(248,218,146)],
    'orenji': [(228,104,26),(255,162,62),(250,134,40),(226,104,26),(238,128,48),(252,166,92),(255,196,136)],
}
def metal(name, c):
    """Polished scales: dark where each comes out from under the one before, a bright free edge, here and there one that flashes."""
    col = ramp(np.abs(c.phi) / math.pi, ROUND, METAL[name]); b = c.on[..., None]; n = c.n
    s = col * (.97 + .10*(n - .5))[..., None]; deep = np.array(METAL[name][3], float)*.66
    s = mix(s, deep, (1 - step(.02, .36, c.e + .28*np.abs(c.f))) * .58); s = mix(s, np.minimum(col*1.05 + 30, 255), step(.46, .66, c.e) * (1 - step(.34, .48, np.abs(c.f))) * .85)
    s = mix(s, (255, 253, 240), step(.80, .90, n) * step(.30, .55, c.e) * .42); s = mix(s, deep, step(.93, .99, c.e) * .34)
    gloss = col * (1 + (fbm(c.t*.9 + 4, c.y*.9) - .5) * .16)[..., None]; gloss = mix(gloss, np.minimum(col*1.04 + 26, 255), np.exp(-((np.abs(c.phi) - .55) / .24)**2) * .55)
    return gloss*(1 - b) + s*b
def pinecone(col, c, ink=(54, 50, 50)):               # every scale with a dark heart, along the back and flanks
    return mix(col, ink, (1 - step(.34, .60, np.hypot((c.e - .36)*1.5, c.f*1.5))) * c.on * (1 - step(.56, .70, np.abs(c.phi) / math.pi)) * .80)

class Coat:
    """A ground colour. skin/fin/plain give colours and whether the coat covers that spot; layers below cover only their markings."""
    FIN = (247, 245, 241), (219, 214, 208), (253, 252, 250); LIP = (246, 226, 214), (226, 190, 176); JAW = (252, 244, 238); BARBEL = (246, 222, 206), (232, 186, 166); IRIS = (222, 214, 196); CREASE = (232, 214, 206), (255, 253, 250), .55
    def __init__(self, ground='white', cone=False):
        self.ground, self.cone = ground, cone
        if ground != 'white':
            m = [np.array(q, float) for q in METAL[ground]]; self.FIN = m[2], m[3]*.86, np.minimum(m[1] + 6, 255); self.LIP = np.minimum(m[5] + 4, 255), m[3]*.84; self.JAW = m[5]; self.BARBEL = m[4], m[3]*.86; self.CREASE = m[3]*.72, np.minimum(m[1] + 14, 255), .6
            if ground == 'platinum': self.LIP = (238, 228, 222), (206, 184, 178); self.BARBEL = (232, 216, 208), (206, 178, 168)
    def skin(self, c, part):
        if self.ground != 'white': col = metal(self.ground, c); return pinecone(col, c) if self.cone else col, True
        col = ramp(np.abs(c.phi) / math.pi, ROUND, WHITE); b = c.on
        col = mix(col, (216, 211, 206), (1 - step(.0, .22, c.e + .30*np.abs(c.f))) * b * .62); col = mix(col, (226, 222, 218), step(.92, .99, c.e) * b * .55)                # the net shows only faintly
        col = mix(col, (246, 214, 204), np.exp(-(np.hypot((c.t - 9.0) / 1.9, (c.y + 1.0) / 2.6))**2) * .42); col = mix(col, (246, 218, 208), (1 - step(.8, 3.0, c.t)) * .42)      # blood under thin skin: cheeks and lips
        return col, True
    def fin(self, kind, t, y, h, ray, a):
        base, line, pale = self.FIN; col = mix(solid(t.shape, base), pale, step(.1, .8, a)); col = mix(col, line, step(.52, 1.0, np.abs((ray % 1) - .5) * 2) * .62)
        if self.ground == 'white': col = mix(col, (236, 228, 222), step(.55, 1.0, a) * .25)
        return col, True
    def plain(self, kind, shape): return None, True

class Layer(Coat):
    def __init__(self, shapes, seed, rough=1.5, fine=.5, calm=.45): self.d = marks(shapes, seed, rough, fine, calm); self.seed = seed
    def depth(self, c):
        """Distance inside the marking. On the body it is taken at the middle of each scale for the most part, so the edge follows the scales."""
        k = .78*c.on; return self.d(c.t + (c.ct - c.t)*k, c.v + (c.cv - c.v)*k)
    def fin(self, kind, t, y, h, ray, a): return solid(t.shape, (0, 0, 0)), np.zeros(t.shape, bool)
    def plain(self, kind, shape): return None, False
class Hi(Layer):
    RED, DEEP, WARM = (219, 52, 24), (176, 30, 18), (240, 96, 46)
    def __init__(self, shapes, seed, dapple=False, **k): super().__init__(shapes, seed, **k); self.dapple = dapple
    def skin(self, c, part):
        d = self.depth(c); b = c.on; ok = d > 0; col = solid(c.t.shape, self.RED) * (1 + (c.n - .5)*.14*b + (fbm(c.t*.5, c.v*.5 + 9) - .5)*.16)[..., None]
        col = mix(col, self.DEEP, (1 - step(.0, .30, c.e + .30*np.abs(c.f))) * b * .55); col = mix(col, self.WARM, step(.50, .72, c.e) * (1 - step(.34, .48, np.abs(c.f))) * b * .50); col = mix(col, self.DEEP, step(.93, .99, c.e) * b * .35)
        ahead = self.d(c.t - .9, c.v); col = mix(col, (246, 150, 116), (1 - step(-.5, .5, ahead)) * b * .62)                 # the front edge lies under white scales and shows through them
        if self.dapple: ok &= (c.on < .5) | (c.n > .30 + .30*(1 - step(.3, 2.4, d))) | (d > 5.5)
        return col, ok
    def fin(self, kind, t, y, h, ray, a):
        ok = (self.d(t, t*0) > .6) & (h < .9 + .5*np.sin(ray*2*math.pi)) if kind == 'dorsal' else np.zeros(t.shape, bool); return solid(t.shape, self.RED), ok
class Gilt(Layer):
    """Gold or orange metal over platinum."""
    def __init__(self, shapes, seed, name, **k): super().__init__(shapes, seed, **k); self.name = name
    def skin(self, c, part): return metal(self.name, c), self.depth(c) > 0
    def fin(self, kind, t, y, h, ray, a): return solid(t.shape, METAL[self.name][2]), (self.d(t, t*0) > .6) & (h < 1.6 + .7*np.sin(ray*2*math.pi)) if kind == 'dorsal' else np.zeros(t.shape, bool)
class Sumi(Layer):
    INK, RIM = (24, 24, 29), (62, 64, 76)
    def skin(self, c, part):
        d = self.depth(c); b = c.on; col = solid(c.t.shape, self.INK) * (1 + (c.n - .5)*.30*b)[..., None]; col = mix(col, self.RIM, step(.56, .76, c.e) * (1 - step(.30, .46, np.abs(c.f))) * b * .50)
        return mix(col, (104, 110, 124), (1 - step(.0, .55, d)) * b * step(.45, .7, c.n) * .7), d > 0                       # the last scales of an edge still coming up through the skin
    def fin(self, kind, t, y, h, ray, a):
        col = mix(solid(t.shape, (30, 30, 36)), (66, 68, 78), step(.52, 1.0, np.abs((ray % 1) - .5) * 2) * .6); k = np.floor(ray); n = noise(k*.77 + self.seed*2.3, self.seed*1.9 + 3)
        if kind == 'pectoral': return col, a < .30 + .34*n                                                                 # motoguro: black at the root, running out along the rays
        if kind == 'dorsal': return col, (self.d(t - h*.35, t*0) > -.2) & (h < 1.4 + 4.2*n)
        if kind == 'caudal': return col, a < .05 + .62*np.maximum(n - .42, 0)
        return col, np.zeros(t.shape, bool)

# ---------------------------------------------------------------- the wardrobe: file name -> coat
def wardrobe():
    w = {'ground_white': Coat(), 'ground_platinum': Coat('platinum'), 'ground_kujaku': Coat('platinum', True), 'ground_yamabuki': Coat('yamabuki'), 'ground_kin': Coat('kin'), 'ground_orenji': Coat('orenji'), 'ground_matsuba': Coat('kin', True)}
    for i, (k, s) in enumerate(KOHAKU.items()): w[f'kohaku_{i}'] = Hi(s, 11 + i, dapple=k == 'kanoko')
    for i, (k, s) in enumerate(TANCHO.items()): w[f'tancho_{i}'] = Hi(s, 31 + i, rough=.22 if k in ('heart', 'plum', 'diamond') else .55, fine=.12, calm=0.)
    for i, s in enumerate(SHOWA_RED.values()): w[f'showa_hi_{i}'] = Hi(s, 41 + i, rough=1.6, fine=.35)
    for i, s in enumerate(SHOWA_BLACK.values()): w[f'showa_sumi_{i}'] = Sumi(s, 61 + i, rough=1.05, fine=.25, calm=.3)
    for i, (k, s) in enumerate(HIKARI.items()): w[f'hikari_{i}'] = Gilt(s, 81 + i, 'yamabuki' if k.startswith('gold') else 'orenji')
    return w
