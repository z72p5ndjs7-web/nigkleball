/* Draws the game: camera, players, ball, trails and the small effects that make a hit feel like one. */
(function (root) {
  'use strict';
  const PB = root.PB;
  const { COURT, BALL_R, clamp, lerp, pathPos, posAt, COLORS: C } = PB;
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

  const TINT = { all: 0xffffff, spin: 0xff7ac0, power: 0xffb01f };          // of the ball's trail, and of the marks on the paddle that hit it
  const LOOK = {
    me: { marks: { spin: 0xffb3dc, power: 0xffc531 }, shirt: 0xffffff, trim: 0xffc531, shorts: 0x17386b, skin: 0xe3a87c, hair: 0x33211b, cap: 0xffc531, shoes: 0xffffff, paddle: 0xf0563f, paddleEdge: 0xffffff },
    cpu: { marks: { spin: 0xff7ac0, power: 0xffb01f }, shirt: 0xe8477d, trim: 0xffffff, shorts: 0xffffff, skin: 0xf0c09a, hair: 0x2a1c18, tail: true, shoes: 0xffffff, paddle: 0x17386b, paddleEdge: 0xffd23f }
  };

  class View {
    constructor(canvas, game) {
      const T = root.THREE;
      this.game = game; this.canvas = canvas; this.time = 0;
      const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      this.ratio = Math.min(root.devicePixelRatio || 1, 2);
      const s = this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(42, 1, 0.1, 160);
      this.eye = new T.Vector3(0, 5, 14); this.look = new T.Vector3(0, 0.6, -1); this.shake = 0;
      s.add(new T.HemisphereLight(0xfff6e8, 0xa9b4cc, 1.75));
      const sun = this.sun = new T.DirectionalLight(0xffeccf, 2.15);
      sun.position.set(-7, 13, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
      Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -13, near: 1, far: 40 });
      s.add(sun, sun.target);
      this.world = PB.buildWorld(s);
      this.fig = [new PB.Figure(LOOK.me), new PB.Figure(LOOK.cpu)];
      this.fig.forEach(f => s.add(f.group));
      this.strike = [null, null]; this.hands = [{ to: null, q: null }, { to: null, q: null }];      // attitudes from real phones, and as shown
      this.makeBall(); this.makeFx(); this.makeMachine();
      this.slow = 0; this.frames = 0;
      game.listen('hit', e => this.onHit(e));
      game.listen('bounce', e => this.dust(e.p, clamp(e.speed / 7, 0.2, 1)));
      game.listen('point', e => { if (e.winner === 0 || e.touches > 7) this.world.crowd.cheer(e.winner === 0 ? 1.6 : 0.8); });
      game.listen('serveResult', e => { if (e.bull) this.world.crowd.cheer(1.4); });
      this.resize();
    }

    /* ---------- set pieces ---------- */

    makeBall() {
      const T = root.THREE;
      const tex = PB.canvasTexture(512, 256, (x, w, h) => {
        x.fillStyle = '#e9ff3f'; x.fillRect(0, 0, w, h); x.fillStyle = '#8fa312';
        for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) { const y = (r + 0.5) / 5 * h, k = 1 / Math.max(0.35, Math.sin(y / h * Math.PI)); x.beginPath(); x.ellipse((i + (r % 2) / 2) / 9 * w + 14, y, 12 * k, 12, 0, 0, 7); x.fill(); }
      });
      this.ballGeo = new T.SphereGeometry(1, 24, 16);
      this.ballMat = new T.MeshLambertMaterial({ map: tex, emissive: 0xb6c81e, emissiveIntensity: 0.45 });
      this.rimMat = new T.MeshBasicMaterial({ color: 0x0f2b55, side: T.BackSide });
      this.balls = [];
      for (let i = 0; i < 6; i++) {
        const g = new T.Group(), b = new T.Mesh(this.ballGeo, this.ballMat), rim = new T.Mesh(this.ballGeo, this.rimMat); rim.scale.setScalar(1.13);
        const shade = new T.Mesh(new T.CircleGeometry(1, 24), new T.MeshBasicMaterial({ color: 0x0a1f40, transparent: true, opacity: 0.4, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.renderOrder = 1;
        g.add(b, rim); this.scene.add(g, shade); g.visible = shade.visible = false; this.balls.push({ g, b, shade, spin: Math.random() * 6 });
      }
      const N = this.trailN = 22, geo = this.trailGeo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 2 * 3), 3)); geo.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 2 * 4), 4));
      const idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); geo.setIndex(idx);
      this.trail = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); this.trail.frustumCulled = false; this.trail.renderOrder = 3;
      this.scene.add(this.trail); this.trailPts = [];
    }

    makeFx() {
      const T = root.THREE, flat = (geo, color, op) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide })); m.visible = false; m.renderOrder = 4; this.scene.add(m); return m; };
      this.landing = flat(new T.RingGeometry(0.2, 0.27, 40), 0xffffff, 0.9); this.landing.rotation.x = -Math.PI / 2;
      this.targetRing = flat(new T.RingGeometry(0.86, 1, 56), 0xe4ff3a, 0.95); this.targetFill = flat(new T.CircleGeometry(0.86, 56), 0xe4ff3a, 0.22);
      this.targetDot = flat(new T.CircleGeometry(0.2, 32), 0xe4ff3a, 0.9);
      for (const m of [this.targetRing, this.targetFill, this.targetDot]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 1; }
      // the rings that say when to hit: how thick depends on the paddle the ball came from
      this.cues = {}; for (const k in PB.PADDLES) {
        const b = PB.PADDLES[k].ring.bold, c = this.cues[k] = { cue: flat(new T.RingGeometry(1 - 0.115 * b, 1, 72), 0xffffff, 0.95), goal: flat(new T.RingGeometry(1 - 0.05 - 0.13 * b, 1, 72), 0xffffff, 0.95), rim: flat(new T.RingGeometry(0.985, 1 + 0.075 * b, 72), 0x0f2b55, 0.55) };
        for (const n in c) { c[n].material.depthTest = false; c[n].renderOrder = n === 'rim' ? 5 : 6; }
      }
      this.rings = []; for (let i = 0; i < 5; i++) this.rings.push({ m: flat(new T.RingGeometry(0.8, 1, 40), 0xffffff, 1), t: 9 });
      this.marks = []; for (let i = 0; i < 14; i++) { const m = flat(new T.CircleGeometry(0.1, 20), 0xffffff, 0.85); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; this.marks.push(m); }
      const n = this.sparkN = 40; this.sparks = new T.InstancedMesh(new T.TetrahedronGeometry(0.05), new T.MeshBasicMaterial({ color: 0xffffff }), n); this.sparks.frustumCulled = false; this.sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.spark = Array.from({ length: n }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3(), s: 1 })); this.sparkI = 0; this.mTmp = new T.Matrix4(); this.scene.add(this.sparks);
      for (let i = 0; i < n; i++) { this.sparks.setMatrixAt(i, this.mTmp.makeScale(0, 0, 0)); this.sparks.setColorAt(i, new T.Color(1, 1, 1)); }
    }

    makeMachine() {
      const T = root.THREE, b = new PB.Bake(), box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 20), ball = new T.SphereGeometry(1, 14, 10);
      b.add(box, 0xe8477d, 0, 0.62, 0, 0, 0, 0, 0.66, 0.6, 0.6); b.add(box, 0xffffff, 0, 0.62, 0.305, 0, 0, 0, 0.5, 0.42, 0.02); b.add(box, 0x17386b, 0, 0.3, 0, 0, 0, 0, 0.72, 0.1, 0.66);
      for (const s of [-1, 1]) { b.add(cyl, 0x22304a, s * 0.36, 0.16, 0.1, 0, 0, Math.PI / 2, 0.16, 0.08, 0.16); b.add(ball, 0x17386b, s * 0.12, 0.7, 0.32, 0, 0, 0, 0.045, 0.06, 0.02); }
      b.add(cyl, 0xffc531, 0, 1.0, 0.22, Math.PI / 2 - 0.25, 0, 0, 0.11, 0.42, 0.11); b.add(cyl, 0x17386b, 0, 1.05, 0.42, Math.PI / 2 - 0.25, 0, 0, 0.12, 0.05, 0.12);
      b.add(cyl, 0xffffff, 0, 1.12, -0.12, 0, 0, 0, 0.26, 0.4, 0.26);
      for (const [x, z] of [[0, -0.12], [0.13, -0.05], [-0.12, -0.2], [0.05, -0.27], [-0.11, 0.0]]) b.add(ball, 0xe4ff3a, x, 1.34, z, 0, 0, 0, 0.085);
      this.machine = b.mesh(new T.MeshLambertMaterial({ vertexColors: true })); this.machine.castShadow = true; this.machine.visible = false; this.machine.position.set(0, 0, -6.5); this.scene.add(this.machine);
    }

    /* ---------- events ---------- */

    onHit({ side, info, from }) {
      const g = this.game;
      this.strike[side] = { t: g.t, p: from, stroke: info.serve ? 'serve' : info.type === 'smash' ? 'smash' : info.stroke || 'f' };
      const b = this.ballShown, d = b ? Math.hypot(b.x - from.x, b.y - from.y, b.z - from.z) : 0;
      this.shown = b ? { p: { ...b }, t: this.time, dur: clamp(d / 14, 0.075, 0.18) } : null;   // blend from where the ball was last drawn
      if (info.type === 'feed') { this.kick = 1; this.ring(from, 0.5, 0xffffff); return; }
      const strong = side === 0 ? info.power || 0.5 : 0.4;
      this.ring(from, side === 0 ? 0.45 + strong * 0.6 : 0.4, info.perfect ? 0xe4ff3a : TINT[info.paddle] || 0xffffff);
      if (side === 0) { this.burst(from, info.perfect ? 16 : 7 + Math.round(strong * 5), info.perfect ? 0xe4ff3a : 0xffffff, 2 + strong * 3); this.shake = Math.max(this.shake, strong * 0.05 + (info.perfect ? 0.03 : 0)); }
    }
    ring(p, size, color, flat) { const r = this.rings.sort((a, b) => b.t - a.t)[0]; r.t = 0; r.size = size; r.flat = !!flat; r.m.material.color.set(color); r.m.position.set(p.x, flat ? 0.02 : p.y, p.z); r.m.visible = true; }
    dust(p, k) { this.ring({ x: p.x, z: p.z }, 0.16 + 0.3 * k, 0xffffff, true); }
    burst(p, n, color, v) {
      const T = root.THREE, col = new T.Color(color);
      for (let i = 0; i < n; i++) { const j = this.sparkI = (this.sparkI + 1) % this.sparkN, s = this.spark[j]; s.life = 0.35 + Math.random() * 0.25; s.max = s.life; s.p.set(p.x, p.y, p.z); s.v.set((Math.random() - 0.5) * 2, Math.random() * 1.3, (Math.random() - 0.7) * 2).multiplyScalar(v); s.s = 0.7 + Math.random() * 0.9; this.sparks.setColorAt(j, col); }
      this.sparks.instanceColor.needsUpdate = true;
    }
    /** Latest attitude from the phone, or null when there is no phone. */
    setPhone(q) { this.hand(0, q); }
    /** The same for the friend's phone, seen from their end. */
    setFar(q) { this.hand(1, q); }
    hand(i, q) { const h = this.hands[i]; h.to = q; if (!q) h.q = null; }

    /* ---------- every frame ---------- */

    resize() {
      const w = this.canvas.clientWidth || root.innerWidth, h = this.canvas.clientHeight || root.innerHeight;
      this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false);
      this.cam.aspect = w / h; this.w = w; this.h = h;
      this.cam.updateProjectionMatrix();
    }

    camera(dt, menu) {
      const g = this.game, me = g.p[0], T = root.THREE, a = this.cam.aspect;
      const e = this.vE || (this.vE = new T.Vector3()), l = this.vL || (this.vL = new T.Vector3());
      const R = menu && this.region || { x: 0, y: 0, w: this.w, h: this.h }, tan = d => Math.tan(d * Math.PI / 360);
      if (menu) {                                          // frame the court in the part of the picture the menu leaves free
        const t = this.time * 0.07, fov = Math.max(tan(36), tan(46) * R.h / R.w);
        this.cam.fov = Math.atan(fov * this.h / R.h) * 360 / Math.PI;
        e.set(Math.sin(t) * 6 + 2.2, 3.5 + Math.sin(t * 1.7) * 0.5, 11.4); l.set(0, 0.7, -0.6);
      } else {
        // the taller the picture, the higher the camera, so that the length of the court fills it
        const near = clamp((BASE_Z - me.z) / 4.4, 0, 1), up = Math.pow(clamp((1.2 - a) / 0.58, 0, 1), 1.2), wide = clamp((a - 1.2) / 0.7, 0, 1);
        // step back early for a ball that will be met deep, or the ring around it would hang out of the picture
        const pl = g.path && g.path.side === 1 ? g.plan[0] : null, deep = clamp((Math.max(me.z, pl ? pl.p.z : 0) - 7) / 2.4, 0, 1);
        this.cam.fov = a < 0.62 ? Math.atan(tan(48) * 0.62 / a) * 360 / Math.PI : lerp(lerp(46, 38, wide), 48, up);
        e.set(me.x * 0.42, 4.9 + up * 5.85 - near * 0.7, 14 + up - near * 2.7 + deep * (2.2 - up + wide * 1.5)); l.set(me.x * 0.28, 0.28, -0.3 + up * 1.05 - near * 0.8 + deep * (0.4 + up * 1.2));
      }
      const k = this.snap ? 1 : 1 - Math.exp(-dt * (menu ? 1.6 : 3.4 * Math.max(1, g.rate))); this.snap = false;
      const sx = R.x + R.w / 2 - this.w / 2, sy = R.y + R.h / 2 - this.h / 2, off = this.off || (this.off = { x: sx, y: sy });
      off.x += (sx - off.x) * k; off.y += (sy - off.y) * k;
      if (Math.abs(off.x) + Math.abs(off.y) > 0.5) this.cam.setViewOffset(this.w, this.h, -off.x, -off.y, this.w, this.h); else if (this.cam.view) this.cam.clearViewOffset();
      this.eye.lerp(e, k); this.look.lerp(l, k);
      this.shake *= Math.exp(-dt * 11);
      this.cam.position.copy(this.eye).add(this.vS || (this.vS = new T.Vector3())); this.vS.set((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, 0);
      this.cam.lookAt(this.look); this.cam.updateProjectionMatrix();
    }

    figures(dt, ball) {
      const g = this.game;
      this.hands.forEach((h, i) => { if (h.to) h.q = h.q ? slerp(h.q, h.to, 1 - Math.exp(-dt * (i ? 14 : 26))) : h.to.slice(); });
      this.fig[0].setPaddle(g.mode === 'demo' ? 'all' : g.settings.paddle); this.fig[1].setPaddle(g.versus ? g.far.paddle : 'all');
      for (const i of [0, 1]) {
        const p = g.p[i], f = this.fig[i], pl = g.plan[i], st = this.strike[i], q = this.hands[i].q, real = p.human || p.far;      // real: someone swings for this one
        f.group.visible = i === 0 || g.mode === 'match' || g.mode === 'demo' || g.versus;
        if (!f.group.visible) continue;
        let phi = -9, kind = 'f', contact = null, magnet = 0;
        if (st && g.t - st.t < 0.8) { phi = g.t - st.t; kind = st.stroke; contact = st.p; magnet = Math.exp(-Math.pow(phi / 0.075, 2)); }
        if (pl && pl.t - g.t < 0.62 && (phi < -8 || phi > 0.35)) {
          phi = Math.min(g.t - pl.t, real ? -0.18 : 0); kind = pl.kind === 'volley' && pl.p.y > 1.45 ? 'smash' : pl.stroke; contact = pl.p;
          magnet = real ? smooth(-0.35, -0.02, g.t - pl.t) * (q ? 0.35 : 0.2) : Math.exp(-Math.pow(phi / 0.07, 2));
        }
        const serving = (i === 0 && ['serveTap', 'serveArm', 'settle'].includes(g.phase)) || (g.phase === 'cpuServe' && g.score.server === i) || (i === 1 && g.phase === 'farServe');
        let hold = null;
        if (serving && !(i === 0 && g.phase === 'settle')) {
          hold = g.serveSpot(i);
          if (g.phase === 'cpuServe') { phi = Math.min(-0.001, g.t - g.serveAt); kind = 'serve'; contact = hold; magnet = Math.exp(-Math.pow(phi / 0.07, 2)); }
          else if (!q) { phi = g.phase === 'serveArm' ? -0.2 - 0.05 * Math.sin(this.time * 3) : -9; kind = 'serve'; }
          this.held = hold;
        }
        f.update(dt, this.time, { x: p.x, z: p.z, vx: p.vx, vz: p.vz, sgn: p.sgn, hand: p.hand, phi, kind, contact, magnet, hold, phone: q,
          idle: g.phase === 'over' || g.phase === 'dead', lookAt: ball || { x: 0, y: 1.2, z: -p.sgn * 6 } });
      }
    }

    drawBall(i, p, size, dt, spin) {
      const b = this.balls[i]; b.g.visible = b.shade.visible = true;
      b.g.position.set(p.x, Math.max(p.y, size), p.z); b.g.scale.setScalar(size); b.spin += dt * spin; b.b.rotation.set(b.spin, b.spin * 0.3, 0);
      const h = Math.max(0, p.y); b.shade.position.set(p.x, 0.014 + i * 0.0006, p.z); b.shade.scale.setScalar(size * (1.25 + h * 0.32)); b.shade.material.opacity = 0.5 / (1 + h * 0.5);
    }
    ballSize(z) { return BALL_R * lerp(1.95, 2.7, clamp((6 - z) / 13, 0, 1)); }

    render(dt, { menu = false, cue = true } = {}) {
      const g = this.game, T = root.THREE;
      this.time += dt; this.frames++;
      this.camera(dt, menu);
      for (const b of this.balls) b.g.visible = b.shade.visible = false;
      this.held = null;

      /* the ball: exactly where the flight says, eased for an instant after a late hit is rewound */
      let ball = g.ballPos();
      if (ball && this.shown) {
        const u = (this.time - this.shown.t) / this.shown.dur;
        if (u >= 1) this.shown = null; else { const k = smooth(0, 1, u), s = this.shown.p; ball = { x: lerp(s.x, ball.x, k), y: lerp(s.y, ball.y, k), z: lerp(s.z, ball.z, k) }; }
      }
      this.figures(dt, ball && !(g.path && g.path.dead) ? ball : null);
      let n = 0;
      if (ball) { this.drawBall(n++, ball, this.ballSize(ball.z), dt, 9); this.ballShown = ball; }
      else if (this.held) { const h = this.held; this.drawBall(n++, h, this.ballSize(h.z), dt, 0); this.ballShown = { ...h }; } else this.ballShown = null;
      for (const o of g.ghosts.slice(-4)) { const p = pathPos(o.path, g.t); if (n < this.balls.length) this.drawBall(n++, p, this.ballSize(p.z) * clamp((o.until - g.t) / 0.4, 0, 1), dt, 5); }
      this.drawTrail(ball, dt);

      /* aids */
      const pl = g.plan[0], inbound = !!pl && !!g.path && g.path.side === 1 && !g.path.dead, by = inbound && PB.PADDLES[g.path.info.paddle] ? g.path.info.paddle : 'all', aid = PB.PADDLES[by].ring;
      const land = inbound && g.path.land, left = pl ? (pl.t - g.t) / g.rate : 9; this.landing.visible = !!land && g.t < land.t && left < aid.from + 0.35;
      if (this.landing.visible) { const ok = g.path.verdict === 'in', k = clamp((land.t - g.t) / 0.9, 0, 1); this.landing.position.set(land.p.x, 0.012, land.p.z); this.landing.scale.setScalar(1 + k * 0.9); this.landing.material.color.set(ok ? 0xffffff : 0xff5a4a); this.landing.material.opacity = (0.35 + 0.6 * (1 - k)) * (0.35 + 0.65 * aid.bold); }
      const show = cue && inbound && pl.can && left < aid.from && left > aid.to && !g.paused;
      for (const k in this.cues) for (const n in this.cues[k]) this.cues[k][n].visible = show && k === by && (n !== 'rim' || aid.bold > 0.5);
      if (show) {
        const c = this.cues[by], q = this.cam.quaternion, R = 0.21, hot = Math.abs(left) < 0.09, size = R * (1 + Math.max(0, left) * 3.6), born = clamp((aid.from - left) / 0.12, 0, 1), seen = (0.45 + 0.55 * aid.bold) * born;
        for (const m of [c.cue, c.goal, c.rim]) { m.position.set(pl.p.x, pl.p.y, pl.p.z); m.quaternion.copy(q); }
        for (const m of [c.cue, c.goal]) m.material.color.set(hot ? 0xe4ff3a : 0xffffff);
        c.goal.scale.setScalar(R * (hot ? 1.12 : 1)); c.cue.scale.setScalar(size); c.rim.scale.setScalar(size); c.goal.material.opacity = 0.95 * seen; c.cue.material.opacity = seen * clamp(1.5 - left, 0.4, 1); c.rim.material.opacity = 0.55 * c.cue.material.opacity;
      }
      const tg = g.mode === 'serve' && g.target; for (const m of [this.targetRing, this.targetFill, this.targetDot]) m.visible = !!tg;
      if (tg) { const s = tg.r * (1 + Math.sin(this.time * 3.4) * 0.035); this.targetRing.position.set(tg.x, 0.016, tg.z); this.targetFill.position.set(tg.x, 0.0155, tg.z); this.targetDot.position.set(tg.x, 0.0165, tg.z); this.targetRing.scale.setScalar(s); this.targetFill.scale.setScalar(s); this.targetDot.scale.setScalar(s); }
      const marks = (g.mode === 'serve' || g.mode === 'rally') && g.stats ? g.stats.marks : []; this.marks.forEach((m, i) => { const k = marks[marks.length - 1 - i]; m.visible = !!k; if (k) { m.position.set(k.x, 0.013, k.z); m.material.color.set(k.ok ? 0xffffff : 0xff7a66); m.material.opacity = 0.9 - i * 0.055; } });
      this.machine.visible = g.mode === 'rally';
      if (this.machine.visible) { const z = g.feedKind === 'dink' ? -2.75 : -6.5; this.machine.position.z += (z - this.machine.position.z) * (1 - Math.exp(-dt * 6)); this.kick = (this.kick || 0) * Math.exp(-dt * 12); this.machine.rotation.x = -this.kick * 0.12; }

      for (const r of this.rings) { if (r.t > 0.4) { r.m.visible = false; continue; } r.t += dt; const u = clamp(r.t / 0.34, 0, 1); r.m.scale.setScalar(r.size * (0.25 + 0.75 * Math.sqrt(u))); r.m.material.opacity = (1 - u) * 0.9; if (r.flat) r.m.rotation.set(-Math.PI / 2, 0, 0); else r.m.quaternion.copy(this.cam.quaternion); }
      this.spark.forEach((s, i) => { if (s.life <= 0) return; s.life -= dt; s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); const k = Math.max(0, s.life / s.max) * s.s; this.mTmp.makeRotationFromEuler(new T.Euler(s.life * 20, s.life * 13, 0)); this.mTmp.scale(new T.Vector3(k, k, k)); this.mTmp.setPosition(s.p); this.sparks.setMatrixAt(i, this.mTmp); });
      this.sparks.instanceMatrix.needsUpdate = true;
      this.world.crowd.update(dt, this.time);
      this.r.render(this.scene, this.cam);
      this.adapt(dt);
    }

    drawTrail(ball, dt) {
      const pts = this.trailPts, g = this.game, live = ball && g.path && g.phase !== 'cpuServe';
      if (live) pts.unshift({ x: ball.x, y: ball.y, z: ball.z, t: this.time });
      while (pts.length && (pts.length > this.trailN || this.time - pts[pts.length - 1].t > 0.32)) pts.pop();
      if (!live && pts.length) pts.pop();
      const P = this.trailGeo.attributes.position, K = this.trailGeo.attributes.color, cam = this.cam.position, info = g.path && g.path.info, hot = info && info.perfect && g.path.side === 0;
      const tint = (this.tint || (this.tint = new root.THREE.Color())).setHex(hot && info.paddle === 'all' ? 0xe4ff3a : TINT[info && info.paddle] || 0xffffff);
      for (let i = 0; i < this.trailN; i++) {
        const a = pts[Math.min(i, pts.length - 1)] || { x: 0, y: -5, z: 0 }, b = pts[Math.min(i + 1, pts.length - 1)] || a;
        let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; const cx = cam.x - a.x, cy = cam.y - a.y, cz = cam.z - a.z;
        let nx = dy * cz - dz * cy, ny = dz * cx - dx * cz, nz = dx * cy - dy * cx; const n = Math.hypot(nx, ny, nz) || 1, u = i / (this.trailN - 1), w = this.ballSize(a.z) * 0.85 * (1 - u) / n;
        P.setXYZ(i * 2, a.x + nx * w, a.y + ny * w, a.z + nz * w); P.setXYZ(i * 2 + 1, a.x - nx * w, a.y - ny * w, a.z - nz * w);
        const al = pts.length > 2 ? (hot ? 0.92 : 0.75) * (1 - u) * (1 - u) : 0;
        K.setXYZW(i * 2, tint.r, tint.g, tint.b, al); K.setXYZW(i * 2 + 1, tint.r, tint.g, tint.b, al);
      }
      P.needsUpdate = K.needsUpdate = true;
    }

    /** Keep it smooth on older iPads: trade resolution, then shadows, for frame rate. */
    adapt(dt) {
      if (this.frames < 60 || dt > 0.2) return;
      this.slow = this.slow * 0.98 + (dt > 0.0235 ? 0.02 : 0);
      if (this.slow > 0.55 && this.frames - (this.changed || 0) > 90) {
        this.changed = this.frames; this.slow = 0.2;
        if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.resize(); }
        else if (this.r.shadowMap.enabled) { this.sun.castShadow = false; this.r.shadowMap.enabled = false; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
      }
    }
  }
  const BASE_Z = PB.BASE;

  function slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.abs(d);
    if (d > 0.9995) return PB.qNorm(a.map((v, i) => v + (b[i] * s - v) * t));
    const h = Math.acos(d), k = Math.sin(h), p = Math.sin((1 - t) * h) / k, q = Math.sin(t * h) / k * s;
    return a.map((v, i) => v * p + b[i] * q);
  }

  Object.assign(PB, { View });
})(window);
