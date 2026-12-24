/* The driving range at dusk: ground, targets, trees, the ball, its coloured trail and the camera. */
(function (root) {
  'use strict';
  const PB = root.PB;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = { grass: 0x4c8f45, grass2: 0x44833f, rough: 0x35692f, green: 0x7cc062, line: 0xe9f2dc, mat: 0x1f5b3d, mat2: 0x2b7450, frame: 0x26323a, tee: 0xf4f1e6, flag: 0xe8452f, pole: 0xf4f1e6, leaf: 0x2d5b3a, leaf2: 0x3a6e41, leaf3: 0x24493a, trunk: 0x5b4636, steel: 0x8d99a6, haze: 0xd9a58f };

  /** Many coloured shapes baked into one mesh, so the whole range is a few draw calls. */
  class Bake {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
      const T = root.THREE, m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m), a = g.attributes.position.array, b = g.attributes.normal.array, k = new T.Color(color);
      for (let i = 0; i < a.length; i += 3) { this.p.push(a[i], a[i + 1], a[i + 2]); this.n.push(b[i], b[i + 1], b[i + 2]); this.c.push(k.r, k.g, k.b); }
      g.dispose(); return this;
    }
    mesh() {
      const T = root.THREE, g = new T.BufferGeometry();
      for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3));
      return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
    }
  }
  function painted(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new root.THREE.CanvasTexture(c); t.colorSpace = root.THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  /** Targets: how far, and how far off the middle, both in the unit on the boards. */
  const TARGETS = [[50, -9], [100, 13], [150, -16], [200, 15], [250, -8], [300, 10]];

  class Range {
    constructor(canvas) {
      const T = root.THREE;
      this.canvas = canvas;
      this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFSoftShadowMap;
      this.ratio = Math.min(2, root.devicePixelRatio || 1);
      this.scene = new T.Scene(); this.scene.fog = new T.Fog(C.haze, 170, 640);
      this.cam = new T.PerspectiveCamera(42, 1, 0.1, 1200);
      this.eye = new T.Vector3(); this.look = new T.Vector3(); this.first = true;
      this.scene.add(new T.HemisphereLight(0xffe2cf, 0x3c5a3a, 1.75));
      const sun = this.sun = new T.DirectionalLight(0xffd9b0, 2.1); sun.position.set(-7, 9, 6); sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 26 }); sun.shadow.bias = -0.002;
      this.scene.add(sun, sun.target);
      this.build(); this.boards('yd');
      this.ball = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: 0xffffff, fog: false })); this.ball.renderOrder = 5;
      this.dot = new T.Mesh(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: 0x0c2414, transparent: true, opacity: 0.45, depthWrite: false })); this.dot.rotation.x = -Math.PI / 2;
      this.scene.add(this.ball, this.dot); this.trail(); this.place([0, 0.03, 0]);
      this.mode = 'tee'; this.hand = 1; this.time = 0; this.slow = 0; this.frames = 0;
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement); this.resize();
    }
    resize() {
      const p = this.canvas.parentElement, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
      this.w = w; this.h = h; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.fov = w > h ? 40 : 52; this.cam.updateProjectionMatrix(); this.first = true;
    }

    /* ---------- what never moves ---------- */

    build() {
      const T = root.THREE, flat = new Bake(), solid = new Bake(), plane = new T.PlaneGeometry(1, 1), box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 8), blob = new T.IcosahedronGeometry(1, 1);
      let s = 7; const rnd = (a, b) => { s = (s * 16807) % 2147483647; return a + s / 2147483647 * (b - a); };
      const ground = (w, d, c, x, y, z) => flat.add(plane, c, x, y, z, -Math.PI / 2, 0, 0, w, d, 1);
      ground(1400, 1100, C.rough, 0, -0.25, -380);
      for (let i = 0; i < 38; i++) ground(136, 10, i % 2 ? C.grass : C.grass2, 0, -0.03, 11 - i * 10);        // mown in bands
      ground(4.4, 4.4, C.frame, 0, -0.012, 0.5); ground(4.1, 4.1, C.mat, 0, -0.006, 0.5); ground(1.5, 1.7, C.mat2, 0, 0, 0);
      solid.add(cyl, C.tee, 0, 0.004, 0, 0, 0, 0, 0.012, 0.012, 0.012);
      /* a tray of balls */
      solid.add(box, C.frame, 1.15, 0.05, 0.75, 0, 0, 0, 0.5, 0.1, 0.34);
      const ball = new T.IcosahedronGeometry(0.0215, 1); for (let i = 0; i < 40; i++) solid.add(ball, 0xffffff, 1.15 + rnd(-0.2, 0.2), 0.11 + rnd(0, 0.03), 0.75 + rnd(-0.13, 0.13));
      /* poles and trees */
      for (const k of [-1, 1]) for (let i = 0; i < 9; i++) solid.add(cyl, C.steel, k * 72, 10, -10 - i * 42, 0, 0, 0, 0.22, 20, 0.22);
      const tree = (x, z, h) => { solid.add(cyl, C.trunk, x, h * 0.18, z, 0, 0, 0, h * 0.03, h * 0.4, h * 0.03); for (const [a, b, r] of [[0, 0.62, 0.34], [-0.17, 0.46, 0.27], [0.18, 0.5, 0.26]]) solid.add(blob, [C.leaf, C.leaf2, C.leaf3][Math.floor(rnd(0, 3))], x + a * h, b * h, z, 0, rnd(0, 6), 0, r * h, r * h * 0.92, r * h); };
      for (const k of [-1, 1]) for (let i = 0; i < 26; i++) tree(k * rnd(80, 108), 6 - i * 15 + rnd(-4, 4), rnd(9, 17));
      for (let i = 0; i < 44; i++) tree(-170 + i * 8 + rnd(-3, 3), -385 + rnd(-14, 10), rnd(12, 22));
      const g = flat.mesh(), o = solid.mesh(); g.receiveShadow = true; o.castShadow = false;
      /* the net between the poles */
      const net = painted(64, 64, x => { x.strokeStyle = 'rgba(235,240,245,.5)'; x.lineWidth = 3; x.strokeRect(0, 0, 64, 64); }); net.wrapS = net.wrapT = T.RepeatWrapping; net.repeat.set(170, 10);
      for (const k of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(336, 20), new T.MeshBasicMaterial({ map: net, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false })); m.position.set(k * 72, 10, -178); m.rotation.y = Math.PI / 2; this.scene.add(m); }
      /* evening sky */
      const air = painted(16, 512, (x, w, h) => { const q = x.createLinearGradient(0, 0, 0, h); [[0, '#2a4a78'], [0.24, '#5a74a6'], [0.39, '#c79db0'], [0.47, '#f3b493'], [0.505, '#ffd6a4'], [0.52, '#d9a58f'], [1, '#d9a58f']].forEach(e => q.addColorStop(...e)); x.fillStyle = q; x.fillRect(0, 0, w, h); });
      const dome = new T.Mesh(new T.SphereGeometry(900, 24, 32), new T.MeshBasicMaterial({ map: air, side: T.BackSide, fog: false, depthWrite: false })); dome.renderOrder = -10; this.dome = dome;
      const clouds = painted(2048, 256, (x, w, h) => { for (let i = 0; i < 26; i++) { const cx = rnd(0, w), cy = rnd(40, h - 40), n = rnd(70, 260); x.fillStyle = `rgba(255,${Math.round(rnd(196, 226))},${Math.round(rnd(178, 206))},.34)`; for (let j = 0; j < 5; j++) { x.beginPath(); x.ellipse(cx + rnd(-n, n) * 0.6, cy + rnd(-7, 7), n * rnd(0.35, 0.7), rnd(4, 11), 0, 0, 7); x.fill(); } } });
      const ring = new T.Mesh(new T.CylinderGeometry(860, 860, 230, 48, 1, true), new T.MeshBasicMaterial({ map: clouds, side: T.BackSide, transparent: true, fog: false, depthWrite: false })); ring.position.y = 175; ring.renderOrder = -9;
      this.scene.add(dome, ring, g, o);
    }

    /** Greens, flags, lines and distance boards, in yards or metres. */
    boards(unit) {
      if (this.unit === unit) return; this.unit = unit;
      const T = root.THREE, U = unit === 'm' ? 1 : PB.YD;
      if (this.marks) { this.scene.remove(this.marks); this.marks.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
      const g = this.marks = new T.Group(), flat = new Bake(), solid = new Bake(), disc = new T.CircleGeometry(1, 40), cyl = new T.CylinderGeometry(1, 1, 1, 8), plane = new T.PlaneGeometry(1, 1);
      this.flags = [];
      for (const [d, off] of TARGETS) {
        const z = -Math.sqrt(d * d - off * off) * U, x = off * U, r = 5 + d * 0.028, big = 0.75 + d / 105;
        flat.add(disc, C.line, x, 0.0, z, -Math.PI / 2, 0, 0, r + 0.35, r + 0.35, 1); flat.add(disc, C.green, x, 0.03, z, -Math.PI / 2, 0, 0, r, r, 1);
        flat.add(plane, C.line, 0, -0.01, -d * U, -Math.PI / 2, 0, 0, 136, 0.12 + d * 0.0022, 1);
        const pole = 2.2 + d * 0.014; solid.add(cyl, C.pole, x, pole / 2, z, 0, 0, 0, 0.03 + d * 0.0004, pole, 0.03 + d * 0.0004);
        const shape = new T.Shape(); shape.moveTo(0, 0); shape.lineTo(1.5 * big * 0.6, -0.36 * big); shape.lineTo(0, -0.72 * big);
        const flag = new T.Mesh(new T.ShapeGeometry(shape), new T.MeshBasicMaterial({ color: C.flag, side: T.DoubleSide })); flag.position.set(x, pole, z); g.add(flag); this.flags.push(flag);
        const tex = painted(256, 128, (c, w, h) => { c.fillStyle = '#14352a'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 20); c.fill(); c.fillStyle = '#fbf7ea'; c.font = '700 98px "Chakra Petch", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(d), w / 2, h / 2 + 6); });
        { const k = Math.sign(off), b = new T.Mesh(new T.PlaneGeometry(2.4 * big, 1.2 * big), new T.MeshBasicMaterial({ map: tex, transparent: true, fog: false })); b.position.set(x + k * (r + 1.6 + big * 1.2), 0.75 * big, z); g.add(b); }
      }
      g.add(flat.mesh(), solid.mesh()); this.scene.add(g);
    }

    /* ---------- ball and trail ---------- */

    place(p) { this.pos = p; }
    trail() {
      const T = root.THREE, N = this.N = 420, g = new T.BufferGeometry(), idx = [];
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 8), 4));
      for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx); g.setDrawRange(0, 0);
      this.band = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, fog: false }));
      this.band.frustumCulled = false; this.band.renderOrder = 4; this.scene.add(this.band); this.tone = [new T.Color(0xff2f6d), new T.Color(0xffb03a)];
    }
    /** The part of the flight already flown, as a ribbon that always faces the camera and keeps its width on screen. */
    drawTrail(path, t, on) {
      const g = this.band.geometry; this.band.visible = !!(on && path && t > 0); if (!this.band.visible) return;
      const T = root.THREE, all = path.length / 4; let n = 0; while (n < all && path[n * 4] <= t) n++;
      const step = Math.max(1, Math.ceil(all / (this.N - 2))), P = g.attributes.position, K = g.attributes.color, pts = [];
      for (let i = 0; i < n; i += step) pts.push([path[i * 4 + 1], path[i * 4 + 2], path[i * 4 + 3], path[i * 4]]);
      pts.push([...PB.flyAt(path, t), t]);
      const px = 2 * Math.tan(this.cam.fov * Math.PI / 360) / this.h, a = this.v1 || (this.v1 = new T.Vector3()), b = this.v2 || (this.v2 = new T.Vector3()), c = this.v3 || (this.v3 = new T.Color());
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
        a.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]); b.set(this.cam.position.x - p[0], this.cam.position.y - p[1], this.cam.position.z - p[2]);
        const far = b.length(); a.cross(b); const l = a.length() || 1, w = Math.min(0.9, far * px * 2.6 + 0.008) / l;
        P.setXYZ(i * 2, p[0] + a.x * w, p[1] + a.y * w, p[2] + a.z * w); P.setXYZ(i * 2 + 1, p[0] - a.x * w, p[1] - a.y * w, p[2] - a.z * w);
        c.copy(this.tone[0]).lerp(this.tone[1], clamp(p[3] / Math.max(1, path[(all - 1) * 4] * 0.7), 0, 1)); const al = clamp(far / 2.5, 0, 1) * 0.95;
        K.setXYZW(i * 2, c.r, c.g, c.b, al); K.setXYZW(i * 2 + 1, c.r, c.g, c.b, al);
      }
      P.needsUpdate = K.needsUpdate = true; g.setDrawRange(0, Math.max(0, pts.length - 1) * 6);
    }

    /* ---------- camera ---------- */

    /** mode: 'tee' behind the player, 'chase' behind the ball, 'land' watching it stop. */
    aim(dt, side) {
      const T = root.THREE, e = this.w1 || (this.w1 = new T.Vector3()), l = this.w2 || (this.w2 = new T.Vector3()), p = this.pos, tall = this.w < this.h;
      let k = 3.2;
      if (this.mode === 'tee') { e.set((tall ? 0.1 : 0.55) * this.hand, 1.72, tall ? 5.6 : 4.7); l.set((tall ? -0.12 : 0.28) * this.hand, tall ? 1.05 : 1.2, -4); k = this.first || this.eye.distanceTo(e) > 14 ? 0 : 3.4; }          // back from down the range: cut, as on television
      else {
        const d = side || [0, -1], n = this.near || 1, back = (this.mode === 'land' ? 9 : 12 + Math.min(8, p[1] * 0.25)) * n, up = (this.mode === 'land' ? 4.2 : 2.6 + p[1] * 0.12) * (0.3 + 0.7 * n);
        const by = back * 0.26 * this.hand; e.set(p[0] - d[0] * back - d[1] * by, Math.max(1.1 * n + 0.3, p[1] + up), p[2] - d[1] * back + d[0] * by);     // a little to one side, so the trail shows its curve
        l.set(p[0] + d[0] * 6 * n, Math.max(0, p[1] - 0.4), p[2] + d[1] * 6 * n); k = 4.2;
      }
      const f = k ? 1 - Math.exp(-dt * k) : 1; this.first = false;
      this.eye.lerp(e, f); this.look.lerp(l, k ? 1 - Math.exp(-dt * (k + 2)) : 1);
      this.cam.position.copy(this.eye); this.cam.lookAt(this.look);
      this.dome.position.set(this.eye.x, 0, this.eye.z);
    }

    render(dt, { path = null, t = 0, tracer = true, dir = null } = {}) {
      this.time += dt; this.frames++;
      this.aim(dt, dir);
      const far = this.cam.position.distanceTo(this.ball.position.set(...this.pos)), px = 2 * Math.tan(this.cam.fov * Math.PI / 360) / this.h;
      this.ball.scale.setScalar(Math.max(PB.BALL_R * 1.15, far * px * 3.1));
      const h = this.pos[1]; this.dot.position.set(this.pos[0], 0.045, this.pos[2]); this.dot.scale.setScalar(Math.max(PB.BALL_R * 1.4, Math.min(1.2, far * px * 3.4))); this.dot.visible = h > 0.12; this.dot.material.opacity = 0.45 * clamp(1 - h / 45, 0.15, 1);
      this.drawTrail(path, t, tracer);
      this.flags.forEach((f, i) => { f.rotation.y = Math.sin(this.time * 1.7 + i) * 0.35; });
      this.r.render(this.scene, this.cam); this.adapt(dt);
    }
    /** Older iPads: give up sharpness before smoothness. */
    adapt(dt) {
      if (this.frames < 60 || dt > 0.2) return;
      this.slow = this.slow * 0.98 + (dt > 0.0235 ? 0.02 : 0);
      if (this.slow > 0.55 && this.frames - (this.changed || 0) > 90 && this.ratio > 1) { this.changed = this.frames; this.slow = 0.2; this.ratio = Math.max(1, this.ratio - 0.35); this.resize(); }
    }
  }
  Object.assign(PB, { Range, Bake });
})(window);
