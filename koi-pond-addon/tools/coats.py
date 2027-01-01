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
def poly(*pts):
    """A hand-drawn patch: corners (t, v) in order round its edge, softened a little."""
    q = np.array(pts, float)
    for _ in range(2): n = np.roll(q, -1, 0); q = np.stack([.78*q + .22*n, .22*q + .78*n], 1).reshape(-1, 2)
    def f(t, v):
        t, v = np.asarray(t, float), np.asarray(v, float); best = np.full(t.shape, 1e9); ok = np.zeros(t.shape, bool)
        for (a, b), (c, d) in zip(q, np.roll(q, -1, 0)):
            k = np.clip(((t - a)*(c - a) + (v - b)*(d - b)) / ((c - a)**2 + (d - b)**2 + 1e-9), 0, 1); best = np.minimum(best, np.hypot(t - a - k*(c - a), v - b - k*(d - b)))
            if b != d: ok ^= ((b > v) != (d > v)) & (t < (c - a) * (v - b) / (d - b) + a)
        return np.where(ok, best, -best)
    return f
def marks(shapes, seed, rough=1.5, fine=.5, calm=0.):
    """Shapes joined and given a living edge; the edge on the head (calm) is smoother."""
    def f(t, v):
        k = 1 - calm*(1 - step(10, 14, t)); w = lambda a, b, q: (fbm(t*q + seed*a, v*q + seed*b) - .5) * 2*rough*k          # the whole patch bends and bulges, its edge frays
        d = np.max([s(t + w(3.1, 1.7, .27), v + 1.25*w(1.3, 2.9, .27)) for s in shapes], 0)
        return d + k*((fbm(t*.55 + seed*2.3, v*.55 + seed) - .5) * 1.1*rough + (noise(t*1.3 + seed, v*1.3 + 5) - .5) * 2*fine)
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
# ---------------------------------------------------------------- Showa, drawn by hand after show fish: deep red plates with white windows, black in heavy blocks that climb
# out of the flanks, and always something of it on the head
CAP = poly((3.5,0),(3.9,3.2),(5.4,5.2),(7.8,6.1),(9.8,5.0),(10.7,2.4),(10.6,-2.6),(9.5,-5.3),(7.4,-6.1),(5.1,-5.0),(3.8,-3.0))
SHOWA_RED = {
    'crown_shoulder': [poly((3.4,0),(3.9,3.4),(5.6,5.5),(8,6.3),(10.2,5.2),(11.8,4.6),(13.2,8),(15.6,11.2),(19,11.6),(21.4,9.2),(21.8,5),(20.4,1),(21.6,-3.5),(20,-8.4),(17,-10.6),(14,-8.6),(12.4,-4.8),(10.6,-3.6),(9.4,-5.7),(7,-6.3),(4.6,-4.5)),
                       poly((25,-3),(24.2,1.5),(25.4,6.8),(28,9.4),(30.8,8),(31.8,3.5),(30.6,-1),(31.2,-5.8),(29,-9.4),(26.6,-8.2)), poly((35,-3.8),(34.6,1),(35.6,5.2),(38,5.6),(38.8,0),(38,-5.2))],
    'great_saddle': [CAP, poly((13.2,-4),(12.6,1),(13.4,6.5),(15.4,11.6),(19.4,13),(23.4,11),(25.4,6),(24.2,0),(25,-5),(22.6,-10),(18.6,-12),(15,-9.4)), poly((29.6,-6.5),(28.6,-1),(29.4,4.5),(32,8),(35.4,6.6),(36.6,1),(35.6,-4.6),(32.6,-8.4))],
    'red_back': [poly((3.4,0),(4.4,5),(7,7.6),(11,8),(14,11.4),(18,13),(21,10),(24,11.6),(28,11),(30.4,7.4),(34,8.6),(38,6.4),(39,0),(38,-6),(34.4,-7),(31.6,-9.8),(27,-11.6),(24,-8),(20.6,-9.6),(16.6,-12.6),(13,-10.4),(10.6,-7.4),(7,-7.8),(4.4,-5))],
    'three_steps': [CAP, poly((13.6,-7),(13,-1.5),(14,4),(16.4,5.4),(19.4,3),(20.8,-2),(20.2,-8.6),(17.6,-12.4),(14.8,-11)), poly((23,-1.8),(22.4,4),(23.4,10),(26,12.6),(29,10.4),(30.2,5),(29,-.4),(26.2,-3.4)), poly((32.8,-6.6),(32.4,0),(33.6,4.4),(36.2,5),(37.8,0),(37,-6),(34.8,-8.6))],
    'lightning': [poly((3.5,-1),(3.8,2.8),(6,5.4),(9,5.4),(11.6,3.2),(13.6,5.6),(16,9.8),(19.6,10.8),(22,7),(22.8,2),(25,-1.4),(28,-.4),(30.2,3.8),(33,7),(36.4,5.6),(38.4,1.6),(36.6,-1.6),(33,-3),(30.6,-7.6),(27,-9.8),(22.6,-8.4),(19.4,-4),(17,-1),(14,-4),(11,-5.6),(7.6,-6),(4.8,-4.6))],
    'sun': [poly((3.7,0),(4.3,2.7),(6.2,4.1),(8.2,3.9),(9.8,2.1),(10,-1.4),(8.8,-3.7),(6.6,-4.2),(4.6,-3))],
    'half_face': [poly((2.0,-1),(3.4,1.4),(7.4,1.8),(10.6,.8),(12.6,-3),(11.4,-8),(8.4,-11),(5,-9.4),(2.8,-5)), poly((13,2),(12.6,7),(14.8,12),(19,13),(22.4,9.6),(23,3.4),(20.4,-1.4),(16,-2.4)), poly((22.8,-3.4),(22,-8),(24.4,-12.4),(28.4,-11.6),(30.6,-6),(29,-1.6),(25.6,-.6)), poly((32.6,0),(32.2,5),(35,8.4),(38.2,5.5),(38.4,1),(35.6,-1.4))],
    'mantle': [poly((3.4,.4),(4,4),(6.4,6.4),(10,6.4),(13,9.4),(16.6,10.4),(18.8,6),(18.2,0),(19.2,-5),(17.4,-10),(13.6,-9.6),(10.4,-6.4),(7,-6.4),(4.2,-4)), poly((22.4,2),(22,7),(24.6,11.6),(29.6,11.4),(33.4,9),(36,4),(35,0),(30.6,1.6),(26,-.8)), poly((36.2,-4.6),(36,0),(38.4,2.4),(39.4,-2),(38.2,-5.6))],
    'windows': [poly((1.8,0),(2.3,4.4),(4,6.4),(6,7.6),(6.7,10),(7.5,10.1),(8,8.6),(8.7,11.7),(9.8,12.3),(11.5,10),(12.2,8.2),(14,8.5),(15.5,8.9),(16.5,10.4),(17.6,8.6),(17.2,4),(16.7,0),(17.3,-4.4),(17.8,-8.4),(15.6,-9.4),(13.4,-8.3),(11.6,-9.8),(9.6,-11.4),(7.8,-8.8),(5.6,-7.4),(3.4,-5.8)),
                poly((19.2,-7),(18.8,0),(19.4,6),(21,10.4),(23.2,10),(23.4,4),(23,-3),(23.6,-8.6),(21.2,-10)), poly((26,0),(26.4,5),(27.8,8.8),(30.4,8.6),(31,3),(30.6,-4),(30,-8.6),(27.6,-8.6)), poly((32.2,0),(32.4,6),(33.6,8.4),(36,7.8),(38.4,5.4),(38.8,0),(37.8,-5.4),(34.4,-8),(32.6,-5))],
    'all_red': [lambda t, v: np.full(np.shape(t), 9.) ],
}
NOSE = poly((-1,-7),(1.5,-6),(2.4,-2.5),(2.2,1.8),(1.6,6),(-1,7))
SHOWA_BLACK = {                                       # name: (how far it runs out on the breast fins, on the tail fin, patches)
    'mantle_black': (.55, .5, [NOSE, poly((11.2,-15),(12,-7),(12.9,-1),(11.8,5),(11.2,15),(15.8,15),(17,8),(15.8,2),(17,-4),(16.2,-15)), poly((15,16),(16,10),(19.6,11),(23,8.6),(26,10.6),(30,7.8),(34,8.4),(37.4,4),(39.5,3),(39.5,17)), poly((15,-16),(16,-9),(20,-11.6),(24,-9.6),(27,-6),(29,-9.4),(33,-6),(36,-7.6),(39.5,-4),(39.5,-17))]),
    'thunder': (.45, .3, [poly((1,3.6),(2.6,5),(5,2.6),(7,3.6),(9,.6),(11,1.2),(13.4,-3.4),(14.6,-9),(12.6,-9.4),(10.8,-4.4),(8.6,-2.8),(6.6,.4),(4.6,-.2),(2.4,2)), poly((15.6,12),(16,6),(17.6,.6),(20,-1.4),(22.8,1),(22.4,6),(23.6,12.4),(20.6,14.6),(17.4,14)), poly((22.8,-13),(23.2,-8),(25,-2.6),(27.6,-.8),(29,-4),(28.4,-9),(29,-13.4),(26,-14.6)), poly((31,9),(31.4,3),(33.4,-1.6),(35.6,.4),(35.6,5.6),(34.6,9.8))]),
    'half_mask': (.95, .8, [poly((1.2,1.4),(2.2,6),(4.6,9),(8.6,8.8),(10.4,6),(9.8,2),(7.4,.2),(6,1.8),(4.4,-.6),(2.6,-.4)), poly((10,-9),(12.4,-10),(13,-4.4),(11.9,-1),(13,2.6),(12.8,8),(11.2,9.4),(9.9,4),(10.6,.6),(9.8,-3.6)),
                  poly((18.6,-13),(17,-7.6),(18.6,-3.6),(18.8,0),(17.4,5),(16.8,11),(20.6,14),(22.8,9),(23.6,3),(21.8,.2),(22.2,-4),(23.4,-9),(22.4,-13)), poly((25.2,-10),(24.8,-5),(26,-1),(28.2,-1),(28.6,-5),(27.8,-10)), poly((28,1),(27.6,5),(29,9.6),(31.2,9),(30.6,4),(31.6,1.2)), poly((34,-10),(33.4,0),(34,9),(36.8,8),(36.4,1),(37.2,-8))]),
    'great_wrap': (.70, .4, [poly((.6,-1.5),(2,1.4),(3.6,.6),(3.2,-2.4),(1.8,-3.6)), poly((10.4,9.4),(10.8,3.4),(13.2,1.6),(14.4,-3),(17.4,-7.4),(21.4,-7),(22.6,-1.6),(21.2,3.4),(22.4,8),(21,14),(16,15.4),(12.4,13.4)), poly((24.4,2),(24,8),(25.6,13),(29,12),(31.4,8.4),(35,8.6),(36.6,4.6),(34,1.6),(30.4,3),(27.4,.4)), poly((26.4,-13),(26.8,-7.4),(28.6,-3.6),(30.8,-5),(31,-10),(29.6,-13.6))]),
    'kindai': (.30, .12, [poly((8.8,1.2),(10.6,-1.6),(12.4,-1),(13.2,2),(12.8,6.4),(11,8),(9.8,4.6)), poly((1.0,-3),(2.4,-2),(4.6,-4.4),(6.2,-7.4),(5,-8.6),(3,-6.4)), poly((16.6,-12.6),(17,-7),(18.6,-2.4),(21,-2),(21.8,-6.4),(21.4,-12)), poly((23.6,11.6),(24,6),(25.6,2),(28,2.6),(28.6,7.6),(27.4,12.6)), poly((31.6,-8),(32,-3),(33.6,-.4),(35.2,-3),(34.8,-8))]),
    'nape_bolt': (.50, .3, [poly((2.4,-6.6),(4.4,-6),(7,-2.6),(9.4,-1.4),(10.8,1.4),(13.6,3.6),(14.6,8.6),(12.6,10),(10.8,5.4),(8.6,3),(6.6,.6),(4,-3)), poly((9,-2),(11.2,-5.6),(12.8,-10),(14.4,-9),(13,-3),(11.4,.4)), poly((17,-13.6),(17.4,-8),(19.4,-2),(22,3.6),(24.6,4.6),(25,.4),(23.2,-5),(23,-12),(20,-14.6)), poly((26.4,14),(27,8),(29,3),(32,-1),(34,0),(33,5),(31.6,9),(31,14)), poly((34.4,-8),(35,-3),(37.2,-1.6),(38,-4.6),(37,-8.6))]),
    'sanke_steps': (.28, .10, [poly((12.5,8.8),(13.4,7),(14.8,7.4),(15.2,10),(16.6,10.4),(16.4,12),(14.8,12.4),(13,12.6)), poly((20,9.2),(21,9.4),(21.8,11.6),(21,13),(20.2,11.6)), poly((23.4,-4),(23,1),(23.4,5.4),(25,8.8),(26.8,6.4),(27,1.6),(26.4,-3)), poly((27.4,10.2),(28.8,10.4),(29.4,12.6),(30.8,13),(30.2,15),(28.2,14.6)), poly((30.2,-2),(30,4),(31,9),(32.2,8),(32.4,2),(32,-4)),
                     poly((14,-12),(14.4,-7.6),(16.4,-6),(17.4,-9),(16.4,-12.6)), poly((27.6,-9),(28.4,-6.4),(30,-8),(29.6,-12),(28,-12)), poly((35,1.6),(36,2.4),(35.8,4.4),(34.9,4)), poly((8.9,-3.4),(10.2,-1.4),(11.2,-3.6),(10.4,-6.2),(9,-5.8))]),
    'bands': (.60, .45, [poly((-1,-8),(2.6,-8),(4.4,-5),(3.4,-1),(2.6,1.4),(1,5),(-1,6)), poly((8.8,-10),(10,-4),(11.2,0),(12.4,5),(11.6,11),(14.4,12),(16.2,6),(14.4,1),(13,-4),(13.4,-11)), poly((18.6,-15),(18,-9),(19.4,-3),(20,3),(18.6,8.4),(19,14.4),(23,14),(24.4,8),(23.4,2),(24.4,-3.6),(23.4,-9),(23.4,-15)),
                poly((27,-14),(26.8,-8),(28.6,-3),(28.2,2.4),(29.6,8),(29,13.4),(32,12.4),(32.4,6),(31.2,1),(32.4,-4.6),(30.6,-13)), poly((35.4,-9),(34.8,-3),(35.8,2),(35.4,8),(37.6,7),(38,0),(37.6,-8))]),
    'serpent': (.50, .35, [stroke([(3.4, 6.4), (7.2, 3.0), (10.8, 1.0), (14.6, -4.6), (18.8, -5.6), (22.4, 1.4), (26.0, 5.4), (29.8, 1.4), (33.2, -3.8), (37.0, -.5)], [1.1, 1.5, 2.1, 2.6, 2.9, 2.4, 2.9, 2.0, 2.1, 1.3]), poly((15.8,-5),(18.6,-6),(20,-10),(19.4,-14.6),(16.4,-14),(15,-9)), poly((24,5),(27.4,5.6),(28.4,10),(27.4,14),(24.6,13.6),(23.6,9))]),
    'v_mask': (.65, .4, [poly((2.6,-8),(4,-7.2),(7.4,-3.4),(9.8,-1.4),(9.8,1.4),(7.2,3.6),(4.4,7.4),(3,8.2),(4.6,9.4),(8,7.2),(11,4.4),(13,4.8),(14.2,0),(12.8,-4.4),(10.8,-4.6),(8,-7),(4.8,-9.4)), poly((17.4,2),(16.6,8),(17.8,14),(21.8,14.8),(24,10),(23.8,4),(21,-.6)), poly((24,-14),(23.4,-8),(24.8,-2.4),(28,-1),(30,-4.6),(29.4,-10),(29.4,-14)), poly((32.2,8.6),(32,3),(33.8,.4),(36.4,2),(36,7.4),(34.4,9.6))]),
    'twin_saddles': (.75, .5, [poly((5.2,5.8),(6.6,2.6),(8.8,.6),(10.2,-2.4),(12.6,-4.6),(14,-2.4),(12.4,1),(10.6,2.8),(8.6,6.2),(6.4,7.4)), poly((.2,-3.4),(1.6,-4.4),(3.2,-3),(3.4,-.6),(2.2,1),(.8,.2)), poly((14.8,-14),(14.2,-8),(15.8,-3),(16.4,2),(15,7),(15.6,13),(19.6,14),(21.4,9),(20.6,3.4),(21.4,-2),(20.4,-8),(20.6,-14)), poly((27.2,-12.6),(26.8,-6),(28.2,0),(27.2,5),(28,11.4),(31.6,11),(32.4,5),(31.4,0),(32.4,-6),(31.4,-12)), poly((36.6,-5),(36,0),(36.8,5),(39.4,4),(39.4,-4))]),
    'ink_drop': (.35, .2, [poly((7.8,5.4),(8.6,1),(10.6,-1.6),(13,-.6),(13.8,3),(12.6,7),(10.2,8.4)), poly((18.8,-13),(18.6,-7.4),(20.4,-3.4),(23,-2.6),(24.8,-6),(24.4,-11),(22.6,-14)), poly((26.4,6),(27.2,2.4),(29.6,1.4),(31.8,4),(32,8.6),(30,12),(27.4,11)), poly((1.2,1.2),(2.6,.4),(3.6,2.4),(2.8,4.8),(1.4,4)), poly((15.4,10.4),(17,8.4),(18.6,10.6),(18,14),(15.8,14))]),
}
# ---------------------------------------------------------------- pigments
def ramp(x, at_, cols): return np.stack([np.interp(x, at_, [c[k] for c in cols]) for k in range(3)], -1)
ROUND = [0, .16, .34, .50, .66, .84, 1.0]             # ridge of the back to belly, as shares of half the way round
WHITE = [(247,243,236),(252,249,244),(252,250,246),(247,245,241),(238,237,234),(236,234,230),(246,242,237)]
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
    FIN = (247, 245, 241), (219, 214, 208), (253, 252, 250); LIP = (246, 226, 214), (226, 190, 176); JAW = (252, 244, 238); BARBEL = (246, 222, 206), (232, 186, 166); IRIS = (212, 214, 212); CREASE = (232, 214, 206), (255, 253, 250), .55
    def __init__(self, ground='white', cone=False):
        self.ground, self.cone = ground, cone
        if ground != 'white':
            m = [np.array(q, float) for q in METAL[ground]]; self.FIN = m[2], m[3]*.86, np.minimum(m[1] + 6, 255); self.LIP = np.minimum(m[5] + 4, 255), m[3]*.84; self.JAW = m[5]; self.BARBEL = m[4], m[3]*.86; self.CREASE = m[3]*.72, np.minimum(m[1] + 14, 255), .6
            if ground == 'platinum': self.LIP = (238, 228, 222), (206, 184, 178); self.BARBEL = (232, 216, 208), (206, 178, 168)
    def skin(self, c, part):
        if self.ground != 'white': col = metal(self.ground, c); return pinecone(col, c) if self.cone else col, True
        col = ramp(np.abs(c.phi) / math.pi, ROUND, WHITE); b = c.on
        col = mix(col, (204, 200, 196), (1 - step(.0, .24, c.e + .30*np.abs(c.f))) * b * .70); col = mix(col, (255, 254, 251), step(.50, .70, c.e) * (1 - step(.34, .48, np.abs(c.f))) * b * .45); col = mix(col, (220, 215, 210), step(.92, .99, c.e) * b * .55)                # the net shows only faintly
        col = mix(col, (246, 214, 204), np.exp(-(np.hypot((c.t - 9.0) / 1.9, (c.y + 1.0) / 2.6))**2) * .42); col = mix(col, (246, 218, 208), (1 - step(.8, 3.0, c.t)) * .42)      # blood under thin skin: cheeks and lips
        return col, True
    def fin(self, kind, t, y, h, ray, a):
        base, line, pale = self.FIN; col = mix(solid(t.shape, base), pale, step(.1, .8, a)); col = mix(col, line, step(.46, 1.0, np.abs((ray % 1) - .5) * 2) * .80)
        if self.ground == 'white': col = mix(col, (246, 206, 180), (1 - step(.02, .52, a)) * (.55 + .35*step(.3, .9, np.abs((ray % 1) - .5) * 2))); col = mix(col, (226, 228, 230), step(.45, 1.0, a) * .45)            # flesh tone at the root, glassy at the rim
        return col, True
    def plain(self, kind, shape): return None, True

class Layer(Coat):
    def __init__(self, shapes, seed, rough=1.5, fine=.5, calm=.45, jag=1.1): self.d = marks(shapes, seed, rough, fine, calm); self.seed, self.jag = seed, jag
    def depth(self, c):
        """Distance inside the marking. On the body it is taken at the middle of each scale, so a scale is never cut in two."""
        k = c.on; return self.d(c.t + (c.ct - c.t)*k, c.v + (c.cv - c.v)*k) + (c.n - .5)*self.jag*c.on          # some scales take the colour early, some late
    def fin(self, kind, t, y, h, ray, a): return solid(t.shape, (0, 0, 0)), np.zeros(t.shape, bool)
    def plain(self, kind, shape): return None, False
class Hi(Layer):
    RED, DEEP, WARM = (233, 58, 18), (190, 34, 14), (250, 104, 40)
    def __init__(self, shapes, seed, dapple=False, fins=False, **k): super().__init__(shapes, seed, **k); self.dapple, self.fins = dapple, fins
    def skin(self, c, part):
        d = self.depth(c); b = c.on; ok = d > 0; col = solid(c.t.shape, self.RED) * (1 + (c.n - .5)*.14*b + (fbm(c.t*.5, c.v*.5 + 9) - .5)*.16)[..., None]
        col = mix(col, self.DEEP, (1 - step(.0, .30, c.e + .30*np.abs(c.f))) * b * .55); col = mix(col, self.WARM, step(.50, .72, c.e) * (1 - step(.34, .48, np.abs(c.f))) * b * .50); col = mix(col, self.DEEP, step(.93, .99, c.e) * b * .35)
        ahead = self.d(c.t - .9, c.v); col = mix(col, (246, 150, 116), (1 - step(-.5, .5, ahead)) * b * .62)                 # the front edge lies under white scales and shows through them
        if self.dapple: ok &= (c.on < .5) | (c.n > .30 + .30*(1 - step(.3, 2.4, d))) | (d > 5.5)
        return col, ok
    def fin(self, kind, t, y, h, ray, a):
        
        if self.fins: return mix(mix(solid(t.shape, self.RED), self.WARM, step(.1, .8, a)), (255, 196, 150), step(.50, 1.0, np.abs((ray % 1) - .5) * 2) * .55), np.ones(t.shape, bool)
        return solid(t.shape, self.RED), (self.d(t, t*0) > .8) & (h < .55 + .30*np.sin(ray*math.tau)) if kind == 'dorsal' else np.zeros(t.shape, bool)
class Sumi(Layer):
    INK, RIM = (19, 19, 23), (58, 60, 72)
    def __init__(self, design, seed, **k): self.breast, self.tail, shapes = design; super().__init__(shapes, seed, **k)
    def skin(self, c, part):
        d = self.depth(c); b = c.on; col = solid(c.t.shape, self.INK) * (1 + (c.n - .5)*.30*b)[..., None]; col = mix(col, self.RIM, step(.56, .76, c.e) * (1 - step(.30, .46, np.abs(c.f))) * b * .50)
        return mix(col, (104, 110, 124), (1 - step(.0, .5, d)) * b * step(.50, .75, c.n) * .55), d > 0                       # the last scales of an edge still coming up through the skin
    def fin(self, kind, t, y, h, ray, a):
        col = mix(solid(t.shape, (30, 30, 36)), (66, 68, 78), step(.52, 1.0, np.abs((ray % 1) - .5) * 2) * .6); k = np.floor(ray); n = noise(k*.77 + self.seed*2.3, self.seed*1.9 + 3)
        streak = np.abs((ray % 1) - .5) < .5 - .30*step(self.breast*.45, self.breast*.8, a)
        if kind == 'pectoral': return col, (a < self.breast*(.45 + .70*n)) & streak                                         # motoguro: black at the root, running out between the rays
        if kind == 'dorsal': return col, (self.d(t - h*.35, t*0) > .2) & (h < 1.2 + 4.0*n)
        if kind == 'caudal': q = noise(np.floor(ray/2)*.83 + self.seed*1.7, self.seed*.9 + 8); return col, a < self.tail*(.10 + 1.1*np.maximum(q - .34, 0))
        return col, np.zeros(t.shape, bool)

# ---------------------------------------------------------------- the wardrobe: file name -> coat
def wardrobe():
    w = {'ground_white': Coat(), 'ground_platinum': Coat('platinum'), 'ground_yamabuki': Coat('yamabuki'), 'ground_kin': Coat('kin'), 'ground_orenji': Coat('orenji'), 'ground_matsuba': Coat('kin', True)}
    for i, (k, s) in enumerate(KOHAKU.items()): w[f'kohaku_{i}'] = Hi(s, 11 + i, dapple=k == 'kanoko')
    for i, (k, s) in enumerate(TANCHO.items()): w[f'tancho_{i}'] = Hi(s, 31 + i, rough=.22 if k in ('heart', 'plum', 'diamond') else .55, fine=.12, calm=0.)
    for i, s in enumerate(SHOWA_RED.values()): w[f'showa_hi_{i}'] = Hi(s, 41 + i, fins=i == 9, rough=1.5, fine=.35, calm=.55)
    for i, s in enumerate(SHOWA_BLACK.values()): w[f'showa_sumi_{i}'] = Sumi(s, 61 + i, rough=1.35, fine=.35, calm=.45, jag=1.7)
    return w
