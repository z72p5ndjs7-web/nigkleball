"""Shared pieces for the model generators.

Bedrock no longer accepts free meshes (poly_mesh is deprecated), so every
surface here is made of thin flat cubes, each turned to lie on the surface and
painted from its real 3D position. That keeps the pattern continuous from one
plate to the next.

Working space has X mirrored against the file, as Blockbench does; `emit`
converts on the way out.
"""
import json, math, os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RP = os.path.join(ROOT, 'resource_pack')

def curve(points):
    """Smooth line through the points that never overshoots them."""
    xs, ys = np.array(points, float).T
    n = len(xs); d = np.diff(ys) / np.diff(xs); m = np.zeros(n)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        m[i] = 0 if d[i-1] * d[i] <= 0 else 2 / (1 / d[i-1] + 1 / d[i])
    def f(x):
        x = np.clip(np.asarray(x, float), xs[0], xs[-1])
        i = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, n - 2)
        h = xs[i+1] - xs[i]; s = (x - xs[i]) / h
        return ((2*s**3 - 3*s**2 + 1) * ys[i] + (s**3 - 2*s**2 + s) * h * m[i]
                + (-2*s**3 + 3*s**2) * ys[i+1] + (s**3 - s**2) * h * m[i+1])
    return f

_grid = np.random.RandomState(11).rand(64, 64)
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
def mix(a, b, k): return a + (np.asarray(b, float) - a) * np.asarray(k, float)[..., None]
def solid(shape, rgb): return np.zeros(shape + (3,)) + rgb
def rgba(col, ok): return np.dstack([col, np.where(ok, 255., 0.)])
def unit(v): return v / np.linalg.norm(v)

def euler_zyx(R):
    if abs(R[2,0]) > .99999:                        # straight sideways: x and z turn the same axis, use z
        return [0., -90. * np.sign(R[2,0]), math.degrees(math.atan2(-R[0,1], R[1,1]))]
    return [math.degrees(math.atan2(R[2,1], R[2,2])), math.degrees(math.asin(max(-1, min(1, -R[2,0])))),
            math.degrees(math.atan2(R[1,0], R[0,0]))]
def file_angles(R):
    x, y, z = euler_zyx(R); return [round(-x, 2) + 0., round(-y, 2) + 0., round(z, 2) + 0.]
def matrix(a):
    """Bedrock file angles to a working-space matrix."""
    x, y, z = math.radians(-a[0]), math.radians(-a[1]), math.radians(a[2])
    c, s = math.cos, math.sin
    X = np.array([[1,0,0],[0,c(x),-s(x)],[0,s(x),c(x)]]); Y = np.array([[c(y),0,s(y)],[0,1,0],[-s(y),0,c(y)]])
    return np.array([[c(z),-s(z),0],[s(z),c(z),0],[0,0,1]]) @ Y @ X

# Holding things. The hand bone meets a held model at y 24. In first person the arm is
# parked at a fixed angle and the camera looks along +Z of that space; `hold` works back
# from where the model should appear in view (right, up, toward the viewer).
_ITEM, _ARM, EYE_Y = np.array([6., 15, 1]), np.array([5., 22, 0]), 27.0
FIRST_PERSON = ([95, -45, 115], [13.5, -10, 12], np.diag([-1., 1, -1]))
def hold(arm_rot, arm_pos, view, want_rot, want_pos):
    A = matrix(arm_rot); p = _ARM + np.array([-arm_pos[0], arm_pos[1], arm_pos[2]]) + A @ (_ITEM - _ARM)
    A, p = view @ A, view @ p; off = A.T @ (np.array(want_pos, float) - p)
    return file_angles(A.T @ want_rot), [round(-off[0], 2) + 0., round(off[1], 2) + 0., round(off[2], 2) + 0.]
def facing(head, back):
    """Rotation taking a model (nose -Z, back +Y) to the given directions."""
    z = -unit(np.array(head, float)); y = np.array(back, float); y = unit(y - z*(y @ z)); return np.column_stack([np.cross(y, z), y, z])

class Atlas:
    """Cells are laid out in rows inside a block (so a block still looks like an
    unrolled piece of skin); blocks are then packed together."""
    def __init__(self, w, h): self.w, self.h_ = w, h; self.blocks = []; self.begin()
    def begin(self):
        self.cells = []; self.blocks.append(self.cells); self.x = self.y = self.h = 0
    def newline(self): self.y += self.h; self.x = self.h = 0
    def place(self, pixels):
        h, w = pixels.shape[:2]
        if self.x + w > self.w: self.newline()
        cell = dict(x=self.x, y=self.y, w=w, h=h, px=pixels, faces=[]); self.cells.append(cell)
        self.x += w; self.h = max(self.h, h); return cell
    def pack(self):
        W, H = self.w, self.h_
        img = np.zeros((H, W, 4), np.uint8); used = np.zeros((H, W), bool); low = 0
        size = lambda b: (max(c['y'] + c['h'] for c in b), max(c['x'] + c['w'] for c in b))
        for b in sorted(filter(None, self.blocks), key=lambda b: -size(b)[0] * size(b)[1]):
            mask = np.zeros(size(b), bool)
            for c in b: mask[c['y']:c['y']+c['h'], c['x']:c['x']+c['w']] = True
            h, w = mask.shape
            spot = next(((x, y) for y in range(H - h + 1) for x in range(W - w + 1)
                         if not (used[y:y+h, x:x+w] & mask).any()), None)
            if spot is None: raise SystemExit('texture full')
            x, y = spot; low = max(low, y + h)
            for dy in (-1, 0, 1):                       # one clear texel round every block
                for dx in (-1, 0, 1):
                    ys, xs = np.nonzero(mask); ys, xs = ys + y + dy, xs + x + dx
                    k = (ys >= 0) & (xs >= 0) & (ys < H) & (xs < W); used[ys[k], xs[k]] = True
            for c in b:
                u, v = x + c['x'], y + c['y']; img[v:v+c['h'], u:u+c['w']] = c['px']
                for face, flip in c['faces']:
                    e = .02                         # stay clear of the neighbouring cell
                    face['uv'] = [round(u + (c['w'] - e if flip else e), 2), round(v + e, 2)]
                    face['uv_size'] = [round((-1 if flip else 1) * (c['w'] - 2*e), 2), round(c['h'] - 2*e, 2)]
        return img, low

MIRROR = np.array([-1, 1, 1])
class Model:
    def __init__(self, tex_w, tex_h, px):
        self.atlas = Atlas(tex_w, tex_h); self.px = px; self.lap = .07, .10;      # lap: how far neighbouring pieces overlap, along and across
        self.bones = {}; self.tex = (tex_w, tex_h)

    def bone(self, name, parent, pivot):
        self.bones[name] = dict(name=name, parent=parent, pivot=np.array(pivot, float), cubes=[])

    def emit(self, name, c, up, n, w, h, cell, flip, double=False):
        lz = -n; lx = np.cross(up, lz); ex, ey, ez = euler_zyx(np.column_stack([lx, up, lz]))
        r = lambda q: [round(float(i), 3) + 0.0 for i in q]
        cube = {'origin': r([-c[0] - w/2, c[1] - h/2, c[2]]), 'size': r([w, h, 0]), 'pivot': r([-c[0], c[1], c[2]]),
                'rotation': r([-ex, -ey, ez]), 'uv': {'north': {}}}
        cell['faces'].append((cube['uv']['north'], flip))
        if double: cube['uv']['south'] = {}; cell['faces'].append((cube['uv']['south'], not flip))
        self.bones[name]['cubes'].append(cube)

    def plate(self, name, c, up, n, w, h, paint, mirror=None, double=False, px=None, lined=False):
        """One flat piece facing n. `mirror` names the bone that gets its reflection (same texels).
        double: a see-through piece such as a fin. lined: skin that also shows from inside."""
        c = np.array(c, float); up = np.array(up, float); n = unit(np.array(n, float)); px = px or self.px
        up = unit(up - n * (up @ n)); lx = np.cross(up, -n)
        cw, ch = max(2, round(w * px)), max(2, round(h * px))
        ii, jj = np.meshgrid((np.arange(cw) + .5) / cw, (np.arange(ch) + .5) / ch)
        P = c + (-(ii - .5) * w)[..., None] * lx + (-(jj - .5) * h)[..., None] * up
        skin = np.clip(paint(P), 0, 255).astype(np.uint8)
        if not skin[..., 3].any(): return               # nothing to see here
        if double: self.atlas.begin()                   # see-through edges get a clear border
        cell = self.atlas.place(skin)
        self.emit(name, c, up, n, w, h, cell, False, double or lined)
        if double: self.atlas.begin()
        if mirror: self.emit(mirror, c*MIRROR, up*MIRROR, n*MIRROR, w, h, cell, True, double or lined)

    def patch(self, name, q, paint, mirror=None, grow=(0, 0), lift=0., px=None, lined=False):
        """Plate over a surface quad q = [front-top, rear-top, front-low, rear-low]."""
        ft, rt, fl, rl = q
        e1 = unit((rt + rl) - (ft + fl)); e2 = (ft + rt) - (fl + rl); n = unit(np.cross(e2, e1))
        if n[0] < 0: n = -n
        up = unit(e2 - n*(e2 @ n)); e1 = unit(e1 - up*(e1 @ up)); c = (ft + rt + fl + rl) / 4
        s1 = [(p - c) @ e1 for p in q]; s2 = [(p - c) @ up for p in q]
        lo, hi = (s1[0] + s1[2])/2 - self.lap[0] - grow[0], (s1[1] + s1[3])/2 + self.lap[0] + grow[1]
        h = max(s2[0] - s2[2], s2[1] - s2[3]) + self.lap[1]
        self.plate(name, c + e1*(lo + hi)/2 + up*(sum(s2)/4) + n*lift, up, n, hi - lo, h, paint, mirror, px=px, lined=lined)

    def tube(self, name, ring, ts, phis, paint, ends=(0, 0), lift=0., mirror=None, px=None, lined=False):
        """Skin between stations ts. phis(t) gives the facet edges from top to bottom."""
        self.atlas.begin()
        for i in range(len(phis(ts[0])) - 1):
            for j in range(len(ts) - 1):
                a, b = ts[j], ts[j+1]; pa, pb = phis(a), phis(b)
                self.patch(name, [ring(a, pa[i]), ring(b, pb[i]), ring(a, pa[i+1]), ring(b, pb[i+1])], paint,
                           mirror or name, (ends[0] if j == 0 else 0, ends[1] if j == len(ts) - 2 else 0), lift, px, lined)
            self.atlas.newline()
        self.atlas.begin()

    def upright(self, name, t0, t1, y0, y1, paint, zoff=0, yoff=0):
        """Fin standing on the midline."""
        self.plate(name, [0, (y0 + y1)/2 + yoff, (t0 + t1)/2 + zoff], [0,1,0], [1,0,0], t1 - t0, y1 - y0, paint, double=True)

    def box(self, bone, c, w, h, d, paint, px=None):
        c = np.array(c, float); self.atlas.begin()
        for n, up, a, b, o in (([1,0,0],[0,1,0],d,h,w), ([-1,0,0],[0,1,0],d,h,w), ([0,1,0],[1,0,0],d,w,h), ([0,-1,0],[1,0,0],d,w,h), ([0,0,-1],[0,1,0],w,h,d), ([0,0,1],[0,1,0],w,h,d)):
            self.plate(bone, c + np.array(n)*o/2, up, n, a, b, paint, px=px)
        self.atlas.begin()

    def geometry(self, ident, shift=(0, 0, 0), wrap=None, bounds=(5, 3, [0, .5, 0]), skip=(), prefix=''):
        s = lambda p: [round(float(a) + b, 3) + 0. for a, b in zip(p, shift)]
        out = list(wrap or [])
        for b in self.bones.values():
            if b['name'] in skip: continue
            p = b['pivot']; o = {'name': prefix + b['name'], 'pivot': s([-p[0], p[1], p[2]])}
            parent = prefix + b['parent'] if b['parent'] else (wrap[-1]['name'] if wrap else None)
            if parent: o['parent'] = parent
            if b['cubes']: o['cubes'] = [{**c, 'origin': s(c['origin']), 'pivot': s(c['pivot'])} for c in b['cubes']]
            out.append(o)
        return {'description': {'identifier': ident, 'texture_width': self.tex[0], 'texture_height': self.tex[1],
                                'visible_bounds_width': bounds[0], 'visible_bounds_height': bounds[1], 'visible_bounds_offset': bounds[2]}, 'bones': out}

    def pieces(self): return sum(len(b['cubes']) for b in self.bones.values())

def glove(M, GRIP):
    """A fishing glove and sleeve, seen in first person only: the arm runs along +Z from the lip."""
    M.bone('glove', None, GRIP)
    def cloth(rgb, seam=None):
        def f(P):
            q = P - GRIP; k = noise(q[...,2]*3 + q[...,0]*4, q[...,1]*4 + q[...,2]); col = solid(k.shape, rgb) * (1 + (k - .5)*.22)[..., None]
            if seam: col = np.where((np.abs(q[...,2] - seam[0]) < seam[1])[..., None], seam[2], col)
            return rgba(col, np.ones(k.shape, bool))
        return f
    g = lambda c, *size, paint: M.box('glove', GRIP + np.array(c, float), *size, paint, px=1.6)
    BLACK, GREY, NAVY = cloth((46, 50, 54)), cloth((92, 98, 102)), cloth((52, 82, 104), (11.2, .8, (222, 224, 214)))
    g([0, -.6, 4.2], 3.8, 4.2, 4.6, paint=BLACK); g([0, -.6, 8.0], 3.4, 3.8, 3.2, paint=GREY); g([0, -.6, 20.4], 4.5, 4.8, 22, paint=NAVY)
    g([0, 1.35, .9], 1.5, 1.1, 3.8, paint=BLACK); g([0, .5, -.9], 1.4, 1.9, 1.0, paint=GREY)                      # thumb over the lip
    for x in (-1.35, -.45, .45, 1.35): g([x, -2.15, .8], .82, 1.2, 3.4, paint=BLACK)                                # fingers under the chin
def cradle(M, name, spot, half, reach, parent):
    """A gloved hand under the belly of a fish held out by the lip, seen in first person only: palm up, thumb on the near side (+X),
    fingers over the far side, the forearm running down and back toward the viewer. `half` is half the fish's breadth there."""
    spot = np.array(spot, float); M.bone(name, parent, spot)
    def cloth(rgb, seam=None):
        def f(P):
            q = P - spot; k = noise(q[...,2]*3 + q[...,0]*4, q[...,1]*4 + q[...,2]); col = solid(k.shape, rgb) * (1 + (k - .5)*.22)[..., None]
            if seam: d = q @ ARM; col = np.where((np.abs(d - seam[0]) < seam[1])[..., None], seam[2], col)
            return rgba(col, np.ones(k.shape, bool))
        return f
    ARM = unit(np.array([.62, -.72, reach])); z = unit(np.cross([0, 0, 1.], ARM)); R = np.column_stack([np.cross(z, ARM), z, ARM])       # columns: across, over, along the arm
    def block(c, w, h, d, paint, R=np.eye(3)):
        c = spot + np.array(c, float); M.atlas.begin()
        for n, up, a, b, o in (([1,0,0],[0,1,0],d,h,w), ([-1,0,0],[0,1,0],d,h,w), ([0,1,0],[1,0,0],d,w,h), ([0,-1,0],[1,0,0],d,w,h), ([0,0,-1],[0,1,0],w,h,d), ([0,0,1],[0,1,0],w,h,d)):
            n = R @ np.array(n, float); M.plate(name, c + n*o/2, R @ np.array(up, float), n, a, b, paint, px=1.6)
        M.atlas.begin()
    BLACK, GREY, NAVY = cloth((46, 50, 54)), cloth((92, 98, 102)), cloth((52, 82, 104), (5.4, .5, (222, 224, 214)))
    block([.2, -.75, 0], 2*half + 1.4, 1.5, 4.0, BLACK)                                                            # palm
    for k in (-1.5, -.5, .5, 1.5): block([-half - .55, .75, k], 1.0, 2.6, .88, BLACK)                               # fingers over the far side
    block([half + .75, .65, -1.1], 1.1, 2.6, 1.3, GREY)                                                            # thumb
    block(np.array([half*.6 + .4, -1.2, 0]) + ARM*1.6, 3.4, 3.0, 3.0, GREY, R); block(np.array([half*.6 + .4, -1.2, 0]) + ARM*13.0, 4.2, 4.0, 20, NAVY, R)
def held_geometry(M, ident, GRIP):
    """The fish as it hangs from the hand. The game pins any bone of a held model that shares a name with one of
    the player's (root, body, head...) to the player instead of the hand, so these bones carry a prefix."""
    wrap = [{'name': 'hand', 'pivot': [0, 24, 0], 'binding': 'query.item_slot_to_bone_name(context.item_slot)'}, {'name': 'grip', 'parent': 'hand', 'pivot': [0, 24, 0]}]
    held = M.geometry(ident, (0, 24 - GRIP[1], -GRIP[2]), wrap, (6, 6, [0, 1, 0]), prefix='bass_')
    next(b for b in held['bones'] if b['name'] == 'bass_glove')['parent'] = 'hand'; return held

def write_json(path, data, base=RP):
    path = os.path.join(base, path); os.makedirs(os.path.dirname(path), exist_ok=True)
    txt = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
    for k in ('{"origin"', '{"name"', '"animation.', '"controller.'): txt = txt.replace(k, '\n' + k)
    with open(path, 'w') as f: f.write(txt + '\n')
def write_geo(path, *geos): write_json(path, {'format_version': '1.16.0', 'minecraft:geometry': list(geos)})
def write_png(path, img, base=RP):
    path = os.path.join(base, path); os.makedirs(os.path.dirname(path), exist_ok=True); Image.fromarray(img).save(path)
