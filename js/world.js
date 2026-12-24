/* The court and everything around it that never moves. All of it is baked into two meshes with
   vertex colours, so the whole park costs the iPad only a handful of draw calls. */
(function (root) {
  'use strict';
  const PB = root.PB;
  const { COURT, netHeight } = PB;

  const COLORS = {
    court: 0x1f66c7, kitchen: 0x4b9fe8, surround: 0xcf6a4e, apron: 0xb95a42, line: 0xffffff,
    fence: 0x123a72, post: 0xf3f0e8, grass: 0x5aa55a, grassDark: 0x47924f,
    trunk: 0xa77b52, leaf: 0x2f9557, leafLight: 0x55b866, leafDark: 0x1f7a49, hedge: 0x3b9a58,
    bench: 0xf6efe0, wood: 0xc98b57, ball: 0xe4ff3a, accent: 0xffd23f, white: 0xffffff
  };

  /** Collects coloured geometry and bakes it into one mesh. */
  class Bake {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
      const T = root.THREE, m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
      return this.addM(geo, color, m);
    }
    addM(geo, color, m) {
      const T = root.THREE, g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
      const a = g.attributes.position.array, b = g.attributes.normal.array, k = new T.Color(color);
      for (let i = 0; i < a.length; i += 3) { this.p.push(a[i], a[i + 1], a[i + 2]); this.n.push(b[i], b[i + 1], b[i + 2]); this.c.push(k.r, k.g, k.b); }
      g.dispose();
      return this;
    }
    tri(a, b, c, color) {
      const T = root.THREE, A = new T.Vector3(...a), B = new T.Vector3(...b), C = new T.Vector3(...c), k = new T.Color(color);
      const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
      if (n.y < 0) n.negate();                               // leaves are lit from above on both sides
      for (const v of [A, B, C]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); }
    }
    mesh(material) {
      const T = root.THREE, g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      return new T.Mesh(g, material);
    }
  }

  function buildWorld(scene) {
    const T = root.THREE, C = COLORS;
    let seed = 11; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
    const flat = new Bake(), solid = new Bake(), leaves = new Bake();
    const box = new T.BoxGeometry(1, 1, 1), plane = new T.PlaneGeometry(1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 12), ball = new T.IcosahedronGeometry(1, 2);
    const ground = (w, d, color, x, y, z) => flat.add(plane, color, x, y, z, -Math.PI / 2, 0, 0, w, d, 1);

    /* ground, court, lines */
    const { halfW: W, halfL: L, kitchen: K } = COURT;
    ground(130, 76, C.grass, 0, -0.03, -14);
    for (let i = 0; i < 6; i++) ground(130, 2.6, C.grassDark, 0, -0.025, -17 - i * 5.2);
    ground(13.6, 24.5, C.apron, 0, -0.012, 0.6);
    ground(12.8, 23.7, C.surround, 0, -0.008, 0.6);
    ground(W * 2, L * 2, C.court, 0, 0, 0);
    ground(W * 2, K * 2, C.kitchen, 0, 0.003, 0);
    const lw = 0.055, line = (w, d, x, z) => ground(w, d, C.line, x, 0.007, z);
    for (const s of [-1, 1]) {
      line(W * 2 + lw, lw, 0, s * L); line(W * 2 + lw, lw, 0, s * K); line(lw, L * 2, s * W, 0); line(lw, L - K, 0, s * (L + K) / 2);
    }

    /* net posts and tape */
    for (const s of [-1, 1]) {
      solid.add(cyl, C.post, s * COURT.postX, 0.47, 0, 0, 0, 0, 0.045, 0.94, 0.045);
      solid.add(ball, C.accent, s * COURT.postX, 0.96, 0, 0, 0, 0, 0.06);
      solid.add(box, C.post, s * COURT.postX, 0.02, 0, 0, 0, 0, 0.12, 0.04, 0.7);
    }
    const N = 10;
    for (let i = 0; i < N; i++) {
      const x0 = -COURT.postX + (i / N) * COURT.postX * 2, x1 = -COURT.postX + ((i + 1) / N) * COURT.postX * 2, y0 = netHeight(x0), y1 = netHeight(x1);
      solid.add(box, C.white, (x0 + x1) / 2, (y0 + y1) / 2 - 0.03, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0), x1 - x0 + 0.01, 0.065, 0.03);
    }
    solid.add(box, C.white, 0, 0.42, 0, 0, 0, 0, 0.045, 0.84, 0.025);

    /* fence with a windscreen at the far end and along the sides */
    const fz = -11.4, fh = 2.3;
    for (let x = -6.8; x <= 6.81; x += 3.4) solid.add(cyl, C.post, x, fh / 2 + 0.1, fz, 0, 0, 0, 0.05, fh + 0.2, 0.05);
    solid.add(cyl, C.post, 0, fh + 0.2, fz, 0, 0, Math.PI / 2, 0.035, 13.7, 0.035);
    for (const s of [-1, 1]) {
      for (let z = fz; z <= 6; z += 3.4) solid.add(cyl, C.post, s * 6.8, 0.5, z, 0, 0, 0, 0.045, 1.0, 0.045);
      solid.add(cyl, C.post, s * 6.8, 1.0, fz / 2 + 2.9, Math.PI / 2, 0, 0, 0.03, 17.2, 0.03);
      solid.add(box, C.fence, s * 6.8, 0.48, fz / 2 + 2.9, 0, 0, 0, 0.02, 0.8, 17.0);
    }

    /* stands: three steps on each side */
    const seats = [];
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) {
      const x = s * (8.3 + r * 0.95), y = 0.38 + r * 0.42;
      solid.add(box, r % 2 ? C.bench : 0xeadfc9, x, y / 2, -3.2, 0, 0, 0, 0.95, y, 11);
      solid.add(box, C.wood, x, y + 0.03, -3.2, 0, 0, 0, 0.6, 0.06, 11);
      for (let z = -8.2; z < 2; z += 0.86) if (rnd() < 0.72) seats.push([x + rnd(-0.08, 0.08), y + 0.06, z + rnd(-0.14, 0.14), s]);
    }
    /* parasols, a bench and a bag beside the court */
    for (const [x, z, a, b] of [[-7.9, 4.4, 0xffffff, 0xf2b632], [7.9, 4.6, 0xffffff, 0xe85a71]]) {
      solid.add(cyl, C.post, x, 1.2, z, 0, 0, 0, 0.035, 2.4, 0.035);
      for (let i = 0; i < 8; i++) {
        const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2, R = 1.25;
        leaves.tri([x, 2.75, z], [x + Math.cos(t0) * R, 2.25, z + Math.sin(t0) * R], [x + Math.cos(t1) * R, 2.25, z + Math.sin(t1) * R], i % 2 ? a : b);
      }
      solid.add(box, C.wood, x, 0.42, z + 0.9, 0, 0, 0, 0.5, 0.06, 1.5);
      for (const d of [-0.6, 0.6]) solid.add(box, C.post, x, 0.2, z + 0.9 + d, 0, 0, 0, 0.42, 0.4, 0.06);
    }

    /* hedges and trees */
    for (let x = -30; x <= 30; x += 1.25) { const h = rnd(1.0, 1.7); solid.add(ball, rnd() < 0.5 ? C.hedge : C.leafDark, x + rnd(-0.3, 0.3), h * 0.4, -14.2 + rnd(-0.5, 0.5), 0, rnd(0, 3), 0, rnd(0.9, 1.3), h, rnd(0.8, 1.1)); }
    const palm = (x, z, h, lean) => {
      const seg = 9; let px = x, py = 0, pz = z;
      for (let i = 0; i < seg; i++) {
        const a = lean * (i / seg) * 0.5, l = h / seg, nx = px + Math.sin(a) * l, ny = py + Math.cos(a) * l, r = 0.17 - 0.09 * i / seg;
        solid.add(cyl, i % 2 ? C.trunk : 0x94694a, (px + nx) / 2, (py + ny) / 2, pz, 0, 0, -a, r, l * 1.05, r);
        px = nx; py = ny;
      }
      const n = 10, spin = rnd(0, 6);
      for (let k = 0; k < n; k++) {
        const a = spin + k / n * Math.PI * 2, len = rnd(1.9, 2.6), rise = rnd(0.5, 1.15), sag = rnd(1.5, 2.2), cx = Math.cos(a), cz = Math.sin(a), S = 6, col = [C.leaf, C.leafLight, C.leafDark][k % 3];
        const at = (t, w, d) => [px + cx * len * t - cz * w, py + rise * t - sag * t * t - d, pz + cz * len * t + cx * w];
        for (let i = 0; i < S; i++) {
          const t0 = i / S, t1 = (i + 1) / S, w = t => 0.36 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)), w0 = w(t0), w1 = w(t1);
          for (const s of [-1, 1]) {
            leaves.tri(at(t0, 0, 0), at(t1, 0, 0), at(t0, s * w0, w0 * 0.5), col);
            leaves.tri(at(t1, 0, 0), at(t1, s * w1, w1 * 0.5), at(t0, s * w0, w0 * 0.5), col);
          }
        }
      }
      for (let i = 0; i < 4; i++) solid.add(ball, 0x7a4f2f, px + Math.cos(i * 1.6) * 0.16, py - 0.12, pz + Math.sin(i * 1.6) * 0.16, 0, 0, 0, 0.11);
    };
    [[-9.6, -13.3, 6.6, 0.35], [-5.2, -15.6, 7.9, -0.2], [5.7, -15.2, 7.4, 0.25], [10.2, -13.2, 6.2, -0.4], [-13.6, -9.5, 7.2, 0.4], [13.8, -8.6, 7.6, -0.35], [-16.5, -15, 8.6, 0.2], [17, -15.5, 8.8, -0.15],
      [-12.8, 1.5, 6.4, 0.3], [12.9, 2.2, 6.8, -0.3], [0.8, -18.5, 8.8, 0.12]].forEach(a => palm(...a));
    for (const [x, z, s] of [[-20, -19, 2.6], [-12, -20, 2.1], [12.5, -20, 2.4], [21, -18, 2.8], [-26, -14, 2.4], [27, -13, 2.6], [5, -22, 1.9]]) {
      solid.add(cyl, C.trunk, x, s * 0.5, z, 0, 0, 0, 0.18, s, 0.18);
      for (const [a, b, c, r, k] of [[0, 1.25, 0, 1, C.leaf], [-0.65, 0.95, 0.2, 0.72, C.leafDark], [0.7, 1.0, 0.1, 0.75, C.leafLight], [0.1, 1.75, 0, 0.7, C.leafLight]]) solid.add(ball, k, x + a * s * 0.6, b * s, z + c * s, 0, 0, 0, r * s * 0.62, r * s * 0.55, r * s * 0.6);
    }

    const group = new T.Group();
    const mFlat = flat.mesh(new T.MeshLambertMaterial({ vertexColors: true })); mFlat.receiveShadow = true;
    const mSolid = solid.mesh(new T.MeshLambertMaterial({ vertexColors: true })); mSolid.castShadow = mSolid.receiveShadow = true;
    const mLeaf = leaves.mesh(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); mLeaf.castShadow = true;
    group.add(mFlat, mSolid, mLeaf, netMesh(), banner(fz, fh), ...sky());
    const crowd = makeCrowd(seats, rnd);
    group.add(crowd.group);
    scene.add(group);
    return { group, crowd };
  }

  function canvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new root.THREE.CanvasTexture(c); t.colorSpace = root.THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  function netMesh() {
    const T = root.THREE, seg = 20, g = new T.PlaneGeometry(COURT.postX * 2, 1, seg, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setY(i, top ? netHeight(p.getX(i)) - 0.05 : 0.05); }
    const tex = canvas(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(16,34,62,.92)'; x.lineWidth = 7; x.strokeRect(0, 0, w, h); });
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(118, 15);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide, depthWrite: false }));
    m.renderOrder = 2;
    return m;
  }

  function banner(z, h) {
    const T = root.THREE, tex = canvas(2048, 340, (x, w, hh) => {
      x.fillStyle = '#123a72'; x.fillRect(0, 0, w, hh);
      x.fillStyle = '#1a4b91'; for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 200, hh); x.lineTo(i * 200 + 90, hh); x.lineTo(i * 200 + 250, 0); x.lineTo(i * 200 + 160, 0); x.fill(); }
      x.fillStyle = '#ffd23f'; x.fillRect(0, hh - 22, w, 22);
      x.font = 'italic 800 210px Kanit, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#fff'; x.fillText('PICKLEBALL', w / 2, hh / 2 - 2);
      for (const bx of [330, w - 330]) {
        x.fillStyle = '#e4ff3a'; x.beginPath(); x.arc(bx, hh / 2 - 8, 88, 0, 7); x.fill();
        x.fillStyle = '#123a72'; for (const [a, b] of [[0, 0], [-42, -26], [42, -26], [-42, 28], [42, 28], [0, -56], [0, 56]]) { x.beginPath(); x.arc(bx + a, hh / 2 - 8 + b, 12, 0, 7); x.fill(); }
      }
    });
    const m = new T.Mesh(new T.PlaneGeometry(13.6, h), new T.MeshLambertMaterial({ map: tex }));
    m.position.set(0, h / 2 + 0.12, z + 0.11); m.receiveShadow = true;
    return m;
  }

  /** A painted late-afternoon sky, and a skyline standing behind the trees. */
  function sky() {
    const T = root.THREE;
    let s = 5; const r = (a, b) => { s = (s * 16807) % 2147483647; return a + s / 2147483647 * (b - a); };
    const air = canvas(1024, 1024, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h * 0.56);
      g.addColorStop(0, '#2f8fcf'); g.addColorStop(0.62, '#6cc0e4'); g.addColorStop(0.86, '#bfe4ea'); g.addColorStop(1, '#ffe6bf');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const dome = new T.Mesh(new T.SphereGeometry(80, 32, 24), new T.MeshBasicMaterial({ map: air, side: T.BackSide, depthWrite: false }));
    dome.renderOrder = -10;

    const city = canvas(4096, 1024, (x, w, h) => {
      const base = h - 70;
      const sun = x.createRadialGradient(w * 0.36, base - 190, 0, w * 0.36, base - 190, 460);
      sun.addColorStop(0, 'rgba(255,252,232,1)'); sun.addColorStop(0.13, 'rgba(255,248,215,.95)'); sun.addColorStop(0.17, 'rgba(255,238,190,.5)'); sun.addColorStop(1, 'rgba(255,232,185,0)');
      x.fillStyle = sun; x.fillRect(0, 0, w, h);
      const cloud = (cx, cy, k) => { for (const [lift, col] of [[0, '#ffdcc0'], [-11 * k, '#ffffff']]) { x.fillStyle = col; for (const [a, b, c] of [[-120, 10, 46], [-62, -10, 66], [10, -26, 82], [84, -4, 58], [140, 14, 36], [0, 14, 60]]) { x.beginPath(); x.ellipse(cx + a * k, cy + b * k + lift, c * k * 1.3, c * k * 0.6, 0, 0, 7); x.fill(); } } };
      cloud(760, 300, 1.3); cloud(1790, 190, 1); cloud(2480, 330, 1.5); cloud(3380, 220, 1.2); cloud(250, 170, 0.9); cloud(2050, 470, 0.7); cloud(3850, 430, 0.8); cloud(1180, 480, 0.6);
      const tower = (cx, bw, bh, cap) => {
        x.fillRect(cx - bw / 2, base - bh, bw, bh + 40);
        if (cap === 1) { x.beginPath(); x.moveTo(cx - bw / 2, base - bh); x.lineTo(cx, base - bh - bw * 0.7); x.lineTo(cx + bw / 2, base - bh); x.fill(); }
        if (cap === 2) x.fillRect(cx - 3, base - bh - 46, 6, 46);
        if (cap === 3) { x.fillRect(cx - bw * 0.32, base - bh - bw * 0.3, bw * 0.64, bw * 0.3); }
      };
      const windows = (cx, bw, bh, col) => { x.fillStyle = col; for (let yy = base - bh + 14; yy < base - 14; yy += 17) for (let xx = cx - bw / 2 + 8; xx < cx + bw / 2 - 9; xx += 14) if (r(0, 1) < 0.55) x.fillRect(xx, yy, 6, 8); };
      const prang = (cx, k) => { x.beginPath(); x.moveTo(cx - 62 * k, base + 30); x.lineTo(cx - 58 * k, base); x.quadraticCurveTo(cx - 40 * k, base - 50 * k, cx - 30 * k, base - 96 * k); x.quadraticCurveTo(cx - 25 * k, base - 205 * k, cx, base - 244 * k); x.quadraticCurveTo(cx + 25 * k, base - 205 * k, cx + 30 * k, base - 96 * k); x.quadraticCurveTo(cx + 40 * k, base - 50 * k, cx + 58 * k, base); x.lineTo(cx + 62 * k, base + 30); x.fill(); x.fillRect(cx - 2.4 * k, base - 286 * k, 4.8 * k, 50 * k); for (const y of [36, 66, 98]) x.fillRect(cx - (62 - y * 0.32) * k, base - y * k, (124 - y * 0.64) * k, 6 * k); };
      x.fillStyle = '#c9dee4'; for (let i = 0; i < 95; i++) tower(r(0, w), r(30, 76), r(60, 215), Math.floor(r(0, 4)));
      for (let i = 0; i < 64; i++) { const cx = r(0, w), bw = r(40, 92), bh = r(40, 142); x.fillStyle = i % 2 ? '#a9cad8' : '#b4d0da'; tower(cx, bw, bh, Math.floor(r(0, 4))); windows(cx, bw, bh, i % 3 ? '#c4dde4' : '#ffe9bd'); }
      x.fillStyle = '#8fb6c8'; prang(2160, 0.86); prang(2080, 0.48); prang(2240, 0.48); prang(900, 0.62); prang(3300, 0.56);
      for (const [col, lift, amp] of [['#8cc09a', 34, 40], ['#6fae82', 8, 32]]) { x.fillStyle = col; for (let i = 0; i < 150; i++) { x.beginPath(); x.ellipse(i / 149 * w, base - lift + 40, r(30, 56), r(amp, amp * 2), 0, 0, 7); x.fill(); } x.fillRect(0, base - lift + 40, w, 200); }
    });
    const arc = Math.PI * 1.25, wall = new T.Mesh(new T.CylinderGeometry(58, 58, 45, 48, 1, true, Math.PI - arc / 2, arc), new T.MeshBasicMaterial({ map: city, side: T.BackSide, transparent: true, depthWrite: false }));
    wall.position.y = 45 / 2 - 3.1; wall.renderOrder = -9;
    return [dome, wall];
  }

  /** Spectators: two instanced meshes, so forty people are two draw calls. */
  function makeCrowd(seats, rnd) {
    const T = root.THREE, n = seats.length, group = new T.Group();
    const body = new T.InstancedMesh(new T.CapsuleGeometry(0.17, 0.3, 3, 10), new T.MeshLambertMaterial(), n);
    const head = new T.InstancedMesh(new T.SphereGeometry(0.15, 12, 10), new T.MeshLambertMaterial(), n);
    const hair = new T.InstancedMesh(new T.SphereGeometry(0.162, 12, 8, 0, Math.PI * 2, 0, 1.75), new T.MeshLambertMaterial(), n);
    const shirts = [0xffffff, 0xffd23f, 0xe85a71, 0x2f8fd8, 0xff9a5a, 0x7ccfb8, 0xf6e7d0, 0x8a6fd1], skins = [0xf1c39b, 0xe0a377, 0xc98a5e, 0xf5d0ae], hairs = [0x2a1c18, 0x3d2a20, 0x1b1b22, 0xffffff, 0xe85a71];
    const k = new T.Color();
    seats.forEach((s, i) => { body.setColorAt(i, k.set(shirts[Math.floor(rnd(0, shirts.length))])); head.setColorAt(i, k.set(skins[Math.floor(rnd(0, skins.length))])); hair.setColorAt(i, k.set(hairs[Math.floor(rnd(0, hairs.length))])); });
    group.add(body, head, hair);
    const phase = seats.map(() => rnd(0, 6.28)), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1), v = new T.Vector3();
    let joy = 0, idle = 0;
    const place = time => {
      seats.forEach((s, i) => {
        const hop = joy > 0 ? Math.abs(Math.sin(time * 9 + phase[i])) * 0.24 * Math.min(1, joy) : 0, sway = Math.sin(time * 1.3 + phase[i]) * 0.03;
        q.setFromEuler(e.set(0, -s[3] * Math.PI / 2, sway + 0));
        m.compose(v.set(s[0], s[1] + 0.32 + hop, s[2]), q, one); body.setMatrixAt(i, m);
        m.compose(v.set(s[0], s[1] + 0.74 + hop, s[2] + sway), q, one); head.setMatrixAt(i, m);
        m.compose(v.set(s[0], s[1] + 0.765 + hop, s[2] + sway), q, one); hair.setMatrixAt(i, m);
      });
      for (const x of [body, head, hair]) x.instanceMatrix.needsUpdate = true;
    };
    place(0);
    return { group, cheer(a) { joy = Math.max(joy, a); }, update(dt, time) { joy = Math.max(0, joy - dt * 0.8); idle += dt; if (joy > 0 || idle > 0.1) { idle = 0; place(time); } } };
  }

  Object.assign(PB, { COLORS, Bake, buildWorld, canvasTexture: canvas });
})(window);
