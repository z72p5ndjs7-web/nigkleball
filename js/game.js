/* The game itself: rallies, rules, the computer player and the practice modes.
   Nothing here draws or listens; display.js feeds it swings and reads its state.

   Times: `t` is game time in seconds. It runs at `rate` × real time, which is how fast the ball seems to fly,
   and stops while paused.
   Swings arrive with the real moment they happened, which may be a while ago. */
(function (root) {
  'use strict';
  const PB = root.PB;
  const { COURT, clamp, lerp, curve, flight, aim, aimOver, predict, clockOf, clockInv, pathPos, pathVel, posAt,
    apexTime, fallTime, timeAtZ, serviceBox, judgeServe, judgeRally } = PB;

  /* win: how early / late (real seconds) a swing still meets the ball. perfect + soft: how fast the shot
     gets worse with poor timing. assist: 0 raw … 1 forgiving. cpu: the opponent. vs: instead, against a friend. */
  const LEVELS = {
    easy: { win: [0.32, 0.35], perfect: 0.07, soft: 0.16, assist: 0.6, run: 6.4,
      cpu: { v: 3.1, react: 0.34, err: 0.15, power: 0.82, drop: 0.2, approach: 0.2, attack: 0.35, aim: 0.6 }, vs: { assist: 0.45, perfect: 0.06, soft: 0.14, run: 5.4 } },
    mid: { win: [0.27, 0.30], perfect: 0.05, soft: 0.115, assist: 0.4, run: 5.3,
      cpu: { v: 4.0, react: 0.22, err: 0.068, power: 0.95, drop: 0.4, approach: 0.6, attack: 0.65, aim: 0.85 }, vs: { assist: 0.3, perfect: 0.05, soft: 0.12, run: 4.8 } },
    hard: { win: [0.22, 0.24], perfect: 0.04, soft: 0.12, assist: 0.2, run: 4.6,
      cpu: { v: 4.4, react: 0.17, err: 0.052, power: 1.08, drop: 0.55, approach: 0.9, attack: 0.9, aim: 1 }, vs: { assist: 0.15, perfect: 0.045, soft: 0.115, run: 4.4 } }
  };
  /* What the paddle does to the ball. pace: how fast it leaves. arc: 1 = the height the swing gives it, less = flatter.
     margin: metres over the tape. bend: how much it curves when the face is turned. fine: how fast a shot gets worse with
     poor timing (a bending ball asks for more care). safe: how badly a poor shot finds the net (a low ball has less room as it is).
     ring: what the other player gets to time it by: shown from `from` to `to` seconds before the ball arrives (negative:
     after it has), `bold` 0 … 1 how plain it is to see. */
  const PADDLES = {
    all: { pace: 1, arc: 1, margin: 0.16, bend: 0, fine: 1, safe: 1, ring: { from: 1.15, to: -0.12, bold: 1 } },
    spin: { pace: 0.92, arc: 1, margin: 0.16, bend: 1, fine: 1.16, safe: 1, ring: { from: 0.46, to: 0.07, bold: 0.4 } },
    power: { pace: 1.2, arc: 0.72, margin: 0.05, bend: 0, fine: 1, safe: 0.45, ring: { from: 0.8, to: -0.04, bold: 0.7 } }
  };
  const KINDS = Object.keys(PADDLES);
  const LINE = 2.5, BASE = 6.95;          // where a player waits: at the kitchen line, behind the baseline
  const DRILLS = { deep: BASE, dink: LINE, high: 3.9 };   // ball machine: where the player stands for each
  const SHOTS = ['serve', 'dink', 'drop', 'rally', 'volley', 'drive', 'lob', 'smash'], ENDS = ['net', 'long', 'wide', 'short', 'double', 'ace'];
  const DEG = 180 / Math.PI;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /** Degrees the paddle's face (n) is turned away from the path of the swing (v) about the paddle's own length (u).
      null when the swing says nothing about it: edge first, or straight along the handle. */
  function twist(v, n, u) {
    if (!n || !u) return null;
    const a = dot(v, u); if (Math.abs(a) > 0.85) return null;
    const w = v.map((c, i) => c - a * u[i]), k = Math.hypot(...w), c = dot(w, n) / k;
    const s = ((w[1] * n[2] - w[2] * n[1]) * u[0] + (w[2] * n[0] - w[0] * n[2]) * u[1] + (w[0] * n[1] - w[1] * n[0]) * u[2]) / k;
    const deg = Math.atan2(s * (c < 0 ? -1 : 1), Math.abs(c)) * DEG;
    return Math.abs(deg) > 62 ? null : deg;
  }

  /** Launch velocity for a shot meant to land at (tx, tz) after T seconds, as paddle W plays it. */
  function strike(W, from, tx, tz, T, spin, margin, stretch, side) {
    const shot = aimOver(from, tx, tz, W.pace > 1 ? T / W.pace : T, spin, margin, stretch, side);
    return W.pace < 1 ? aim(from, tx, tz, shot.T / W.pace, spin, side) : shot.v;
  }

  /** 11 points, win by two, only the server scores, and the server's score decides the side. */
  class Score {
    constructor(to, first) { this.to = to; this.pts = [0, 0]; this.server = first; this.over = false; }
    get right() { return this.pts[this.server] % 2 === 0; }
    get done() { const [a, b] = this.pts; return Math.max(a, b) >= this.to && Math.abs(a - b) >= 2; }
    award(winner) {
      const scored = winner === this.server;
      if (scored) this.pts[winner]++; else this.server = winner;
      this.over = this.done;
      return { scored, over: this.over };
    }
    /** One point from the end for `side`, on its own serve. */
    gamePoint(side) { const o = 1 - side; return this.server === side && this.pts[side] + 1 >= this.to && this.pts[side] - this.pts[o] >= 1; }
  }

  class Game {
    constructor({ random = Math.random } = {}) {
      this.rnd = random;
      this.on = {};
      this.settings = { level: 'easy', to: 11, hand: 1, gain: 1, drill: 'mix', speed: 1.25, paddle: 'all' };
      this.t = 0; this.real = null; this.clock = []; this.paused = false; this.freeze = 0;
      this.mode = 'idle'; this.phase = 'idle';
      this.calm = true; this.lag = 0.12;           // seconds a swing message may still be on its way
      this.bias = 0;                               // the player's habitual earliness/lateness, learned
      this.az = { f: { b: -28, n: 0, t: 0 }, b: { b: 28, n: 0, t: 0 }, s: { b: -8, n: 0, t: 0 }, sb: { b: 20, n: 0, t: 0 } };  // and usual swing direction (b) and twist (t)
      this.p = [this.makePlayer(0), this.makePlayer(1)];
      this.path = null; this.ghosts = []; this.plan = [null, null];
      this.stats = null; this.score = null; this.last = null; this.planId = 0;
      this.far = { level: 'easy', hand: 1, paddle: 'all', lag: 0.15, rtt: 0.2 };   // the friend's side of a match between two iPads
      this.n = 0; this.item = null; this.newsAt = 0; this.boss = true;
    }
    /** human: swings here. far: swings on another iPad. Neither: the computer. */
    makePlayer(side) {
      return { side, sgn: side ? -1 : 1, hand: 1, x: 0, z: side ? -BASE : BASE, vx: 0, vz: 0, tx: 0, tz: side ? -BASE : BASE, run: 5, human: !side, far: false };
    }
    emit(name, data) { (this.on[name] || []).forEach(f => f(data)); (this.on['*'] || []).forEach(f => f(name, data)); }
    listen(name, f) { (this.on[name] = this.on[name] || []).push(f); return this; }

    get level() { const L = LEVELS[this.settings.level]; return this.versus ? { ...L, ...L.vs } : L; }
    get versus() { return this.mode === 'versus'; }
    /** Two people who both keep getting it back would never finish, so against a friend a long rally heats up: 0 … 1. */
    get heat() { return this.versus ? clamp((this.touches - 4) / 20, 0, 1) : 0; }
    get rate() { return this.mode === 'demo' ? 0.9 : this.settings.speed * (1 + 0.3 * this.heat); }
    /** What this side hits with. */
    get paddle() { return PADDLES[this.settings.paddle] || PADDLES.all; }
    setPhase(p) { if (this.phase !== p) { this.phase = p; this.since = this.t; this.emit('phase', p); } }

    /** Close games are the fun ones: the computer sharpens up when it is behind and eases off when ahead. -1 … 1. */
    get lead() { const p = this.score.pts; return this.mode === 'match' ? clamp((p[0] - p[1]) / 7, -1, 1) : 0; }

    /* ---------- starting and stopping ---------- */

    /** Between two iPads: first = who serves first (0 = this side), to = how many points, boss = this side wins a tie (see callLet). */
    start(mode, { first = 0, to = this.settings.to, boss = true } = {}) {
      this.mode = mode; this.path = null; this.ghosts = []; this.plan = [null, null]; this.last = null; this.paused = false; this.freeze = 0;
      this.p[0].human = mode !== 'demo'; this.p[0].hand = this.settings.hand; this.p[1].hand = 1; this.p[1].far = mode === 'versus';
      this.p[0].run = mode === 'demo' ? 5 : this.level.run;
      this.p[1].run = mode === 'demo' ? 5 : this.level.cpu.v;
      if (mode === 'versus') this.meet({});
      this.score = new Score(to, first); this.n = 0; this.item = null; this.newsAt = this.t; this.boss = boss;
      this.stats = { serves: 0, in: 0, streak: 0, best: 0, top: 0, recent: [], marks: [], targets: 0, balls: 0, hits: 0, rally: 0, longest: 0 };
      this.serveRight = true; this.target = null; this.touches = 0; this.setPhase('starting');
      if (mode === 'match' || mode === 'demo' || mode === 'versus') this.nextServe(0.6);
      if (mode === 'serve') { this.pickTarget(); this.place(0, true, true); this.armAt = this.t + 0.6; this.setPhase('settle'); }
      if (mode === 'rally') { this.queueFeed(1.6, true); this.setPhase('feedWait'); }
    }
    stop() { this.mode = 'idle'; this.path = null; this.ghosts = []; this.plan = [null, null]; this.setPhase('idle'); }
    pause(on) { if (this.mode !== 'idle' && this.paused !== on) { this.paused = on; this.clock = []; this.emit('pause', on); } }

    /** Put a player behind the baseline on the serving or receiving side. */
    place(side, right, jump) {
      const p = this.p[side], x = (right ? 1 : -1) * p.sgn * 1.25;
      p.tx = x; p.tz = p.sgn * BASE;
      if (jump) { p.x = p.tx; p.z = p.tz; p.vx = p.vz = 0; }
    }
    home(side, jump) { const p = this.p[side]; p.tx = 0; p.tz = p.sgn * BASE; if (jump) { p.x = 0; p.z = p.tz; } }

    nextServe(delay) {
      const s = this.score, me = s.server, right = s.right;
      this.place(me, right); this.place(1 - me, right);
      this.touches = 0; this.plan = [null, null];
      if (this.p[me].human) this.setPhase('serveTap');
      else if (this.p[me].far) this.setPhase('farServe');
      else { this.serveAt = this.t + delay + (this.mode === 'demo' ? 0.9 : 1.2); this.setPhase('cpuServe'); }
    }
    /** The player says "ready to serve" (matches only; practice arms itself). */
    ready() { if (this.phase === 'serveTap' && !this.paused) { this.retire(); this.setPhase('serveArm'); } }

    pickTarget() {
      const right = this.serveRight, box = serviceBox(1, right), r = this.rnd;
      this.target = { x: box.cx + (r() - 0.5) * 1.9, z: -lerp(4.3, 5.9, r()), r: 0.62 };
      this.emit('target', this.target);
    }
    setServeSide(right) {
      this.serveRight = right; this.place(0, right); this.pickTarget();
      if (this.phase === 'serveArm') this.setPhase('settle');
      this.armAt = this.t + 0.9;
    }

    /* ---------- clock ---------- */

    /** Advance to `real` (seconds, any fixed origin). */
    update(real) {
      const last = this.real == null ? real : this.real;
      let dt = clamp(real - last, 0, 0.25);
      this.real = real;
      if (this.paused || this.mode === 'idle') return;
      if (this.freeze > 0) { const f = Math.min(this.freeze, dt); this.freeze -= f; dt -= f; }
      const end = this.end = this.t + dt * this.rate;
      while (this.t < end - 1e-9) {              // small steps keep running players and events in order
        const h = Math.min(0.02, end - this.t);
        this.t += h;
        this.step(h);
      }
      this.clock.push([real, this.t]);
      if (this.clock.length > 120) this.clock.shift();
    }
    simAt(real) {
      const c = this.clock;
      if (!c.length) return this.t;
      for (let i = c.length - 1; i > 0; i--) {
        if (real >= c[i - 1][0]) {
          const [r0, s0] = c[i - 1], [r1, s1] = c[i];
          return r1 === r0 ? s1 : s0 + (s1 - s0) * (real - r0) / (r1 - r0);
        }
      }
      return c[0][1] - (c[0][0] - real) * this.rate;
    }
    realAt(sim) { return this.real + this.freeze + (sim - Math.max(this.end || 0, this.t)) / this.rate; }

    step(h) {
      for (const p of this.p) this.move(p, h);
      this.ghosts = this.ghosts.filter(g => this.t < g.until);
      for (const g of this.ghosts) if (g.open) this.runEvents(g.path);
      if (this.path) this.runEvents(this.path);
      for (const side of [0, 1]) {
        const pl = this.plan[side];
        if (!pl) continue;
        if (this.p[side].far) { if (this.t > pl.t + 1.5) this.plan[side] = null; }                 // what becomes of it is for their iPad to say
        else if (!this.p[side].human && this.t >= pl.t) { this.plan[side] = null; if (pl.can) this.cpuHit(side, pl); }
        else if (this.p[side].human && this.t >= pl.t + (this.level.win[1] + this.lag) * this.rate) this.humanMissed(pl);
      }
      switch (this.phase) {
        case 'cpuServe': if (this.t >= this.serveAt) this.cpuServe(); break;
        case 'settle': if (this.t >= this.armAt && this.calm && this.still(0)) { this.retire(); this.setPhase('serveArm'); } break;
        case 'feedWait': if (this.t >= this.feedAt && (this.still(0) || this.t > this.feedAt + 1.5)) this.feed(); break;
        case 'dead': if (this.t >= this.deadUntil) this.afterPoint(); break;
        case 'live':
          // Serve practice: one second after a serve the next ball is in hand, wherever the last one is by then.
          if (this.mode === 'serve' && this.t >= this.armAt) { this.retire(); this.setPhase('serveArm'); }
          // Against a friend something is always decided within a few seconds. If not, a word got lost: play the point again.
          if (this.versus && this.t > this.newsAt + 9) this.callLet();
          break;
      }
    }
    still(side) { const p = this.p[side]; return Math.hypot(p.tx - p.x, p.tz - p.z) < 0.35; }

    move(p, h) {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      const want = Math.min(p.run, d * 7), k = 1 - Math.exp(-h * 11);
      const wx = d > 1e-3 ? dx / d * want : 0, wz = d > 1e-3 ? dz / d * want : 0;
      p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k;
      p.x += p.vx * h; p.z += p.vz * h;
    }

    /* ---------- the ball in play ---------- */

    /** The old ball rolls on by itself while a new one is in hand. open: where it lands is still to be judged. */
    retire() {
      if (this.path) { this.ghosts.push({ path: this.path, until: Math.min(this.path.end, this.t + 2.5) + 0.8, open: this.mode === 'serve' }); this.path = null; }
      this.plan = [null, null];
    }

    launch(side, from, v, spin, info) {
      const f = flight(this.t, from, v, spin, info.side || 0), path = predict(f);
      path.side = side; path.info = info; path.ev = 0; path.dead = false;
      path.serve = !!info.serve;
      path.verdict = info.serve ? judgeServe(path, this.p[side].sgn, info.right) : judgeRally(path, this.p[side].sgn);
      this.path = path; this.plan = [null, null]; this.touches++;
      info.kmh = Math.round(Math.hypot(v.x, v.y, v.z) * this.rate * 3.6); info.paddle = info.paddle || 'all';
      if (this.versus && side === 0) {
        this.say({ k: 'shot', f: [from.x, from.y, from.z].map(r3), v: [v.x, v.y, v.z].map(r3), s: r3(spin), u: r3(info.side || 0), g: KINDS.indexOf(info.paddle), y: SHOTS.indexOf(info.type), b: info.stroke === 'b' ? 1 : 0,
          h: info.kind === 'volley' ? 1 : 0, q: r3(info.q), p: info.perfect ? 1 : 0, w: r3(info.power || 0.5), e: info.serve ? 1 : 0, r: info.right ? 1 : 0 });
      }
      this.emit('hit', { side, info, from, path, human: this.p[side].human });
      return path;
    }

    runEvents(path) {
      const now = clockOf(path, this.t);
      while (path.ev < path.events.length && path.events[path.ev].t <= now) {
        const e = path.events[path.ev++];
        this.emit(e.type, e);
        const by = path.side, to = 1 - by;
        if (path.dead || this.p[to].far) continue;
        if (e.type === 'net' && !e.clip) this.finish(to, 'net', e.p, path);
        else if (e.type === 'bounce' && e.n === 1) {
          if (path.verdict !== 'in') this.finish(to, path.verdict, e.p, path);
          else if (this.mode === 'serve') this.finish(by, 'in', e.p, path);
          else if (this.mode === 'rally' && by === 0) this.finish(by, 'in', e.p, path);
        } else if (e.type === 'bounce' && e.n === 2) {
          const pl = this.plan[to];
          // A swing made in time may still be on its way from the phone, so wait for it.
          if (pl && this.p[to].human) pl.doubled = e.p; else this.finish(by, path.serve ? 'ace' : 'double', e.p, path);
        }
      }
    }

    /** `winner` takes the rally. */
    finish(winner, why, at, path = this.path) {
      path.dead = true; this.plan = [null, null];
      if (this.mode === 'serve') return this.serveDone(why, at, path);
      if (this.mode === 'rally') return this.rallyDone(winner === 0 && path.side === 0, why, at);
      const res = this.mode === 'demo' ? { scored: false, over: false } : this.score.award(winner);
      if (this.mode === 'demo') this.score.server = winner;
      if (this.versus) this.say({ k: 'end', w: winner ? 0 : 1, y: why, at: [at.x, at.z].map(r3), d: res.scored ? 1 : 0 });
      this.pointOver({ winner, why, at, scored: res.scored, over: res.over, touches: this.touches });
    }
    pointOver(last) {
      this.last = last; this.stats.longest = Math.max(this.stats.longest, this.touches);
      this.setPhase('dead'); this.deadUntil = this.t + (last.over ? 1.9 : 1.35);
      this.emit('point', last);
    }
    afterPoint() {
      if (this.score.over) { this.setPhase('over'); this.emit('over', { won: this.score.pts[0] > this.score.pts[1], pts: this.score.pts }); }
      else this.nextServe(0.3);
    }

    /* ---------- planning where to meet the ball ---------- */

    planFor(side, mustBounce) {
      const path = this.path, me = this.p[side], s = me.sgn, now = this.t, opts = [];
      const depth = Math.abs(me.z), f0 = path.segs[0].f, live = path.segs[path.segs.length - 1];
      if (!path.land || path.net) return null;
      if (!mustBounce && depth < 4.4 && path.segs[0].to === path.land.t) {
        const z = s * (Math.max(depth, LINE - 0.1) - 0.4), t = timeAtZ(f0, z);
        if (t && t > now + 0.12 && t < path.land.t - 0.02) {
          const p = posAt(f0, t);
          if (p.y > 0.35 && p.y < 2.3 && Math.abs(p.x) < 4.2) opts.push({ kind: 'volley', t, p });
        }
      }
      if (path.verdict === 'in' && !opts.length) {
        const i = path.events.indexOf(path.land) + 1, seg = path.segs[i];
        if (seg) {
          const f = seg.f, top = apexTime(f), high = posAt(f, top).y;
          let t = high > 1.05 ? fallTime(f, 1.05) : top + 0.03;
          const fence = 9.4;
          if (Math.abs(posAt(f, t).z) > fence) t = Math.min(t, timeAtZ(f, s * fence) || t);
          t = Math.max(Math.min(t, seg.to - 0.08), seg.from + 0.06);
          // A ball that bends away is cut off before it leaves the picture.
          const wide = 4.2; if (Math.abs(posAt(f, t).x) > wide) { let lo = seg.from + 0.06; if (Math.abs(posAt(f, lo).x) < wide) for (let i = 0; i < 12; i++) { const m = (lo + t) / 2; if (Math.abs(posAt(f, m).x) > wide) t = m; else lo = m; } else t = lo; }
          opts.push({ kind: 'ground', t, p: posAt(f, t) });
        }
      }
      if (!opts.length || !live) return null;
      const o = opts[0];
      // Forehand unless the backhand saves a good stretch of running.
      const fx = o.p.x - me.hand * s * 0.62, bx = o.p.x + me.hand * s * 0.55;
      const stroke = Math.abs(fx - me.x) <= Math.abs(bx - me.x) + 0.7 ? 'f' : 'b';
      o.stroke = stroke; o.x = stroke === 'f' ? fx : bx;
      o.z = s * Math.max(Math.abs(o.p.z) + 0.3, o.kind === 'volley' ? COURT.kitchen + 0.16 : 0.9);
      const wait = me.human || me.far ? 0.05 : (this.mode === 'demo' ? 0.12 : this.level.cpu.react);
      const need = Math.hypot(o.x - me.x, o.z - me.z), can = me.run * Math.max(0, o.t - now - wait - 0.12);
      o.stretch = clamp((need - can) / 0.9, 0, 2); o.can = o.stretch < 1; o.id = ++this.planId;
      o.vin = Math.hypot(pathVel(path, o.t).x, pathVel(path, o.t).z);
      return o;
    }
    /** After a hit: the other side gets ready to receive, the hitter recovers. */
    receive(side) {
      const pl = this.planFor(side, this.touches < 3 && this.mode !== 'rally'), me = this.p[side];
      this.plan[side] = pl;
      if (me.far) this.stretch(pl);
      if (!pl) return;
      me.tx = pl.x; me.tz = pl.z;
      if (me.human) this.emit('plan', this.describe(pl));
    }
    describe(pl) {
      const [e, l] = this.level.win;
      return { id: pl.id, t: pl.t, real: this.realAt(pl.t) + this.bias, early: e, late: l, stroke: pl.stroke, kind: pl.kind, can: pl.can };
    }
    recover(side, depth, tx) {
      const me = this.p[side], cur = Math.abs(me.z);
      const up = depth < 2.5 || cur < 4.3 || (!me.human && !me.far && this.touches >= 2 && this.rnd() < (this.mode === 'demo' ? 0.5 : this.level.cpu.approach) && cur < 7.5);
      me.tz = me.sgn * (up ? LINE : BASE); me.tx = clamp(-tx * 0.15, -0.6, 0.6);
    }

    /* ---------- the player's swing ---------- */

    /** Raw swing → intent. v: the paddle's direction of travel, n: its face, u: from the hand to its tip. */
    read(ev, key) {
      const s = Math.max(0, ev.s * this.settings.gain);
      const power = Math.pow(clamp((s - 1.1) / 12.4, 0.01, 1.5), 0.85);
      const az = Math.atan2(ev.v[0], -ev.v[2]) * DEG, el = Math.asin(clamp(ev.v[1], -1, 1)) * DEG;
      const c = this.az[key], d = ((az - c.b + 540) % 360) - 180;
      const aim = clamp(d / 40, -1, 1) * Math.min(1, (c.n + 1) / 3);
      /* Turning the wrist turns the face away from the path of the swing, and the ball bends by that angle. The same turn
         bends it the same way forehand, backhand and serving. With the paddle held up high it is the other way about, because
         there one can see the face turn left or right. A swing across the body adds a little; a few degrees either way are
         only how the phone is held. */
      const tw = twist(ev.v, ev.n, ev.u); let bend = d / 40;
      if (tw != null) {
        const up = clamp((Math.asin(clamp(ev.u[1], -1, 1)) * DEG - 40) / 25, 0, 1);
        bend = (tw - c.t) / 32 * (1 - 2 * up * up * (3 - 2 * up)) + 0.35 * bend;
        if (Math.abs(tw - c.t) < 20) c.t = clamp(c.t + (tw - c.t) * 0.12, -12, 12);
      }
      bend = Math.sign(bend) * clamp((Math.abs(bend) - 0.14) / 0.86, 0, 1);
      if (Math.abs(d) < 80) { c.b = clamp(c.b + d * Math.max(0.15, 1 / (c.n + 1.5)), -100, 100); c.n++; }
      const loft = clamp((el - 12) / 38, -1, 1);
      // Only a face that is square to the swing says anything about spin.
      let spin = 0.35 * clamp(el / 40, -1, 1);
      if (ev.n) {
        const sq = ev.n[0] * ev.v[0] + ev.n[1] * ev.v[1] + ev.n[2] * ev.v[2];
        if (Math.abs(sq) > 0.5) spin = clamp((el - Math.asin(clamp(ev.n[1] * Math.sign(sq), -1, 1)) * DEG) / 50, -1, 1);
      }
      return { power, aim, loft, spin, bend, speed: s };
    }
    strokeOf(ev, hint) {
      return Math.abs(ev.v[0]) > 0.45 ? (ev.v[0] * this.p[0].hand < 0 ? 'f' : 'b') : hint;
    }

    /** ev: {at: real seconds when it happened, s: paddle speed m/s, v, n, u, fwd}. Returns what came of it. */
    swing(ev) {
      if (this.paused || this.mode === 'idle' || this.mode === 'demo') return null;
      if (this.phase === 'serveArm') return this.humanServe(ev);
      const pl = this.plan[0];
      if (!pl) return null;
      const at = this.simAt(ev.at), off = (at - pl.t) / this.rate - this.bias, [e, l] = this.level.win;
      if (off < -e) { if (off > -0.8) this.emit('timing', { off, miss: 'early' }); return 'early'; }
      if (off > l) { this.emit('timing', { off, miss: 'late' }); return 'late'; }
      if (!pl.can) { this.plan[0] = null; this.settleMiss(pl, 'reach'); return 'reach'; }
      this.bias = clamp(this.bias + off * 0.12, -0.12, 0.15);
      return this.humanHit(ev, pl, off, clamp(at, pl.t - e * this.rate, Math.min(this.t, pl.t + l * this.rate)));
    }

    humanHit(ev, pl, off, at) {
      const L = this.level, me = this.p[0], a = L.assist, r = this.rnd, W = this.paddle;
      const stroke = this.strokeOf(ev, pl.stroke), k = this.read(ev, stroke), bend = k.bend * W.bend;
      const from = pathPos(this.path, at);
      from.y = Math.max(from.y, 0.12);
      // Being a moment out costs more the faster the ball comes in (the computer's own mistakes make up for this when it is the opponent).
      const miss = Math.abs(off) * (this.versus ? (1 + 1.6 * this.heat) * clamp(pl.vin / 5, 0.95, 1.9) : 1) * W.fine, perfect = miss <= L.perfect;
      const q = clamp(perfect ? 1 : 1 - (miss - L.perfect) / L.soft, 0, 1) * (1 - 0.4 * pl.stretch);
      const bad = (1 - q) * (1.25 - a);                          // 0 clean … 1 off the frame
      let p = k.power * (q < 0.25 ? 0.82 : 1) * (perfect ? 1.03 : 1);
      if (a > 0.5) p = Math.min(p, 0.98);
      const deep = Math.abs(from.z) > 4.3;

      let depth = curve([[0, 0.9], [0.12, 1.3], [0.24, 2.0], [0.34, 3.2], [0.5, 4.7], [0.7, 5.7], [0.9, 6.25], [1, 6.5], [1.1, 6.95], [1.35, 8]], p);
      let pace = curve([[0, 4.6], [0.2, 6.2], [0.45, 9.2], [0.7, 12.2], [1, 16], [1.3, 18.5]], p), type, spin = k.spin;
      const high = from.y > 1.3;
      if (high && p > 0.42 && k.loft < 0.35) { type = 'smash'; pace *= 1.2; depth = lerp(4.2, 6.1, clamp(p, 0, 1)); spin = Math.max(spin, 0.3); }
      else if (k.loft > 0.55 && p > 0.3) { type = 'lob'; depth = curve([[0.3, 4.6], [0.6, 5.8], [0.9, 6.4], [1.2, 7.4]], p); }
      else if (p < 0.27) type = deep ? 'drop' : 'dink';
      else type = p > 0.62 ? 'drive' : pl.kind === 'volley' ? 'volley' : 'rally';

      const side = (stroke === 'f' ? 1 : -1) * me.hand;                        // early pulls across the body, late pushes away
      const drift = clamp(off / 0.25, -1, 1) * (1 - 0.35 * a) * side * 1.25;
      let tx = from.x * 0.35 + k.aim * 2.05 + drift + bend * 0.7 + (r() - 0.5) * 4 * bad, tz = depth + (r() - 0.45) * 5 * bad;
      const lim = COURT.halfW - 0.22;
      if (Math.abs(tx) > lim) tx = Math.sign(tx) * (lim + (Math.abs(tx) - lim) * (1 - a) * 0.6);
      if (a > 0.5 && q > 0.4) tz = Math.min(tz, COURT.halfL - 0.2);

      const dist = Math.hypot(tx - from.x, tz + Math.abs(from.z));
      // Off-centre contact either pops the ball up or sends it flat.
      const T = (type === 'lob' ? (1.65 + 0.45 * p) * W.arc : dist / pace * (1 + 0.3 * W.arc * Math.max(0, k.loft))) * (1 + (r() - 0.6) * 0.9 * bad);
      // Well-timed shots are lifted over the tape; a poor one keeps the height the swing gave it.
      let margin = lerp(-0.6 * (1.1 - a), 0.16, clamp(q * 1.25, 0, 1));
      if (k.loft < -0.3 && from.y < 1) margin -= (-k.loft - 0.3) * 0.45 * (1 - a);
      margin *= margin > 0 ? W.margin / 0.16 : W.safe;
      const v = strike(W, from, tx, -tz, T, spin, margin, type === 'lob' ? 1.5 : 2.4, bend);
      this.stats.hits++;
      const info = { type, stroke, q, perfect, off, power: p, swing: k.speed, spin, side: bend, paddle: this.settings.paddle, kind: pl.kind };
      this.freeze = p > 0.6 || perfect ? 0.05 : 0.025;
      this.launch(0, from, v, spin, info);
      this.recover(0, tz, tx);
      if (this.mode !== 'rally') this.receive(1);
      return 'hit';
    }

    humanMissed(pl) {
      this.plan[0] = null;
      // A volley let through can still be played off the bounce.
      if (pl.kind === 'volley' && this.path && !this.path.dead && !pl.doubled) {
        const again = this.planFor(0, true);
        if (again) { this.plan[0] = again; this.p[0].tx = again.x; this.p[0].tz = again.z; this.emit('plan', this.describe(again)); return; }
        if (this.path.verdict !== 'in') return;                                 // it is flying out: well left
      }
      this.settleMiss(pl, 'none');
    }
    settleMiss(pl, how) {
      this.emit('whiff', { how });
      if (pl.doubled && this.path && !this.path.dead) this.finish(1, this.path.serve ? 'ace' : 'double', pl.doubled);
    }

    humanServe(ev) {
      const L = this.level, me = this.p[0], a = L.assist, k = this.read(ev, this.strokeOf(ev, 'f') === 'b' ? 'sb' : 's'), r = this.rnd, W = this.paddle, bend = k.bend * W.bend;
      const right = this.mode === 'serve' ? this.serveRight : this.score.right, box = serviceBox(1, right);
      let p = k.power, depth = curve([[0, 0.5], [0.1, 1.5], [0.2, 2.6], [0.35, 4.0], [0.55, 5.3], [0.75, 6.1], [0.9, 6.5], [1, 6.9], [1.3, 8.4]], p);
      let tx = box.cx + k.aim * 1.6 + bend * 0.4 + (r() - 0.5) * 0.3;
      const pull = (v, lo, hi) => (v < lo ? lerp(v, lo, a) : v > hi ? lerp(v, hi, a) : v);
      depth = pull(depth, 2.9, 6.35); tx = pull(tx, box.x0 + 0.3, box.x1 - 0.3);
      const from = this.serveSpot(), dist = Math.hypot(tx - from.x, depth + from.z);
      const pace = curve([[0, 5], [0.3, 8], [0.6, 10.8], [0.9, 13.6], [1.3, 17]], p);
      const T = dist / pace * (1 + 0.45 * W.arc * Math.max(0, k.loft));
      const v = strike(W, from, tx, -depth, T, k.spin * 0.6, p < 0.06 ? -0.4 : W.margin - 0.04, 2.2, bend);
      this.freeze = 0.03;
      const path = this.launch(0, from, v, k.spin * 0.6, { type: 'serve', serve: true, right, stroke: 'f', power: p, swing: k.speed, side: bend, paddle: this.settings.paddle, q: 1 });
      this.stats.top = Math.max(this.stats.top, path.info.kmh);
      this.armAt = this.t + (1 - this.freeze) * this.rate;
      this.setPhase('live');
      if (this.mode !== 'serve') { me.tx = 0; me.tz = BASE + 0.1; this.receive(1); }
      return 'serve';
    }
    /** Where the ball is held out before a serve. */
    serveSpot(side = 0) {
      const p = this.p[side];
      return { x: p.x + p.hand * p.sgn * 0.5, y: 0.82, z: p.z - p.sgn * 0.45 };
    }

    /* ---------- practice ---------- */

    serveDone(why, at, path) {
      const s = this.stats, ok = why === 'in';
      s.serves++; if (ok) s.in++;
      s.streak = ok ? s.streak + 1 : 0; s.best = Math.max(s.best, s.streak);
      const bull = ok && Math.hypot(at.x - this.target.x, at.z - this.target.z) <= this.target.r + 0.1;
      if (bull) s.targets++;
      s.recent.push(ok ? (bull ? 2 : 1) : 0); if (s.recent.length > 12) s.recent.shift();
      if (why !== 'net') { s.marks.push({ x: at.x, z: at.z, ok }); if (s.marks.length > 14) s.marks.shift(); }
      this.emit('serveResult', { ok, why, at, bull, kmh: path.info.kmh, power: path.info.power, depth: Math.abs(at.z) });
      if (bull) this.pickTarget();
    }

    /** Choose the next ball now, so the player is already where it will be played. */
    queueFeed(delay, jump) {
      const d = this.settings.drill, me = this.p[0];
      this.feedKind = d === 'mix' ? ['deep', 'dink', 'deep', 'high'][Math.floor(this.rnd() * 4)] : d;
      this.feedAt = this.t + delay; me.tx = 0; me.tz = DRILLS[this.feedKind];
      if (jump) { me.x = me.tx; me.z = me.tz; me.vx = me.vz = 0; }
    }
    feed() {
      this.retire();
      const kind = this.feedKind, r = this.rnd, from = { x: (r() - 0.5) * 1.2, y: 1.05, z: -6.1 };
      let tx, tz, T;
      if (kind === 'dink') { from.z = -2.3; from.y = 0.75; tx = (r() - 0.5) * 3.4; tz = lerp(1.1, 1.8, r()); T = 0.95; }
      else if (kind === 'high') { tx = (r() - 0.5) * 2.4; tz = lerp(4.8, 5.3, r()); T = lerp(1.65, 1.8, r()); }
      else { tx = (r() - 0.5) * 4.2; tz = lerp(4.6, 5.9, r()); T = lerp(1.15, 1.35, r()); }
      this.touches = 0; this.stats.balls++;
      this.launch(1, from, aimOver(from, tx, tz, T, 0, 0.18).v, 0, { type: 'feed', feed: kind, q: 1 });
      this.setPhase('live');
      this.receive(0);
      if (this.plan[0]) this.plan[0].can = true;
    }
    rallyDone(ok, why, at) {
      const s = this.stats;
      if (ok) s.in++;
      s.streak = ok ? s.streak + 1 : 0; s.best = Math.max(s.best, s.streak);
      s.recent.push(ok ? 1 : 0); if (s.recent.length > 12) s.recent.shift();
      if (this.path.side === 0) { s.top = Math.max(s.top, this.path.info.kmh); if (why !== 'net') { s.marks.push({ x: at.x, z: at.z, ok }); if (s.marks.length > 14) s.marks.shift(); } }
      this.emit('rallyResult', { ok, why, at, missed: this.path.side === 1, kmh: this.path.info.kmh });
      this.queueFeed(1.0); this.setPhase('feedWait');
    }

    /* ---------- a friend on another iPad ---------- */

    /* Two iPads, one court, each seeing it from its own end. The side the ball is flying to has the say: its iPad
       decides whether the ball was hit, missed or out, and the other iPad hears about it a moment later.
       So that nobody pays for the distance, a ball coming in always flies at its true speed, and a ball going out
       is drawn easing off, to arrive over there just when their answer can be here.
       What each side says is an item with a number, and with the whole score: a later one makes up for any that got lost. */

    say(item) {
      const s = this.score;
      this.item = { n: ++this.n, ...item, c: this.touches, sc: s.pts.slice(), sv: s.server === 0 ? 1 : 0 }; this.newsAt = this.t;
      this.emit('item', this.item);
    }
    /** What the friend's iPad has decided, as { n, k, … } seen from their end. True if it was news. It comes over the network: trust nothing. */
    take(it) {
      const num = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : NaN), vec = (v, k, a) => (Array.isArray(v) && v.length === k ? v.map(c => num(c, -a, a)) : [NaN]);
      const sc = vec(it.sc, 2, 99), ok = (...a) => a.flat().every(Number.isFinite);
      if (!this.versus || !Number.isSafeInteger(it.n) || it.n <= this.n || !ok(sc)) return false;
      const s = this.score, set = () => { this.n = it.n; this.newsAt = this.t; s.pts = [Math.max(0, Math.round(sc[1])), Math.max(0, Math.round(sc[0]))]; s.server = it.sv ? 1 : 0; s.over = s.done; };
      if (it.k === 'shot') {
        const f = vec(it.f, 3, 12), v = vec(it.v, 3, 60), spin = num(it.s, -1, 1), type = SHOTS[it.y];
        if (!ok(f, v, spin) || !type) return false;
        set(); this.farShot({ x: -f[0], y: Math.max(0.05, f[1]), z: -f[2] }, { x: -v[0], y: v[1], z: -v[2] }, spin,
          { type, side: -(num(it.u, -1, 1) || 0), paddle: KINDS[it.g] || 'all', stroke: it.b ? 'b' : 'f', kind: it.h ? 'volley' : 'ground', q: num(it.q, 0, 1) || 0, perfect: !!it.p, power: num(it.w, 0, 1.5) || 0.5, serve: !!it.e, right: !!it.r }, Math.round(num(it.c, 1, 999)) || 1);
      } else if (it.k === 'end') {
        const at = vec(it.at, 2, 40);
        if (!ENDS.includes(it.y) || !ok(at)) return false;
        set(); if (this.path) this.path.dead = true; this.plan = [null, null];
        this.pointOver({ winner: it.w ? 1 : 0, why: it.y, at: { x: -at[0], z: -at[1] }, scored: !!it.d, over: s.over, touches: this.touches });
      } else if (it.k === 'let') { set(); this.replay(); } else return false;
      return true;
    }
    farShot(from, v, spin, info, touches) {
      const me = this.p[1], late = this.phase !== 'farServe';
      if (info.serve) { this.retire(); if (late) { this.place(0, info.right, true); this.place(1, info.right, true); } }
      this.touches = touches - 1;
      const path = this.launch(1, from, v, spin, info), land = path.land.p;
      this.setPhase('live');
      if (info.serve) { me.tx = 0; me.tz = -BASE; } else this.recover(1, Math.abs(land.z), land.x);
      this.receive(0);
    }
    /** Play the point again: after a break in the link, neither side should be caught out by a ball in mid-air. */
    replay() { this.retire(); this.nextServe(0.3); }
    /** Either side may call it, even both at once. The number jumps far past anything the other could be saying just now,
        and if both jump to the same thousand, the boss's is the later one. */
    callLet() { this.n = (Math.floor((this.n + 20) / 1000) + 1) * 1000 - (this.boss ? 0 : 1); this.say({ k: 'let' }); this.replay(); }
    /** Back after a reload, with the score as it was. */
    resume({ n, pts, server }) {
      const s = this.score; this.n = n; s.pts = pts; s.server = server; s.over = s.done;
      if (s.over) { this.setPhase('dead'); this.deadUntil = this.t; } else this.replay();
    }

    /** How the friend plays, and how far away they are: their swing takes `lag` to reach their iPad, a word there and back takes `rtt`. */
    meet(o) {
      const f = Object.assign(this.far, o), p = this.p[1];
      if (p.far) { p.run = LEVELS[f.level].vs.run; p.hand = f.hand; }
    }
    /** Slow down the ball just hit, so that it gets to the friend when their answer can get here. */
    stretch(pl) {
      const path = this.path, t = path.segs[0].from, due = pl ? pl.t : (path.net || path.land).t, wait = (this.far.rtt + (pl ? this.far.lag : 0)) * this.rate;
      this.pace(t, t, due, due + wait);
      if (pl) pl.t = clockInv(path, pl.t);
    }
    /** From game time t, when the flight is at p, get it to `to` by game time `by`. */
    pace(t, p, to, by, brisk) {
      const F = Math.max(0.05, to - p), D = Math.max(0.05, by - t);
      this.path.warp = { t, p, F, D, a: clamp(brisk == null ? D / F : brisk * D / F, 0.55, 1.45) };
    }
    /** Where their player is really going to meet it, which they know better than we do. c: seconds into the flight. */
    farPlan({ n, c, x, z, stroke, kind }) {
      const path = this.path, me = this.p[1], old = this.plan[1];
      if (!this.versus || n !== this.n || !path || path.side !== 0 || path.dead || Math.abs((path.told || -9) - c) < 0.03) return;
      const t0 = path.segs[0].from, at = t0 + clamp(c, 0.1, 6), p = clockOf(path, this.t), due = at + (this.far.rtt + this.far.lag) * this.rate;
      path.told = c; me.tx = clamp(x, -6, 6); me.tz = clamp(z, -11, -0.5);
      if (at > p + 0.08 && due > this.t + 0.08) { const v = (clockOf(path, this.t + 0.01) - p) / 0.01; this.pace(this.t, p, at, due, v); }
      this.plan[1] = { ...old, kind, stroke, p: posAt(PB.segAt(path, at).f, at), t: Math.max(this.t, clockInv(path, at)), can: true, id: old ? old.id : ++this.planId };
    }
    /** The same, about this side, for the friend. */
    get planNote() {
      const pl = this.plan[0], path = this.path, me = this.p[0];
      return this.versus && pl && path && path.side === 1 ? { n: this.n, c: pl.t - path.segs[0].from, x: me.tx, z: me.tz, stroke: pl.stroke, kind: pl.kind } : null;
    }

    /* ---------- the computer ---------- */

    cpuServe() {
      const side = this.score.server, me = this.p[side], r = this.rnd, right = this.score.right, box = serviceBox(me.sgn, right), L = this.level.cpu;
      this.retire();
      const bad = this.mode === 'demo' ? 0 : L.err * 0.45, from = this.serveSpot(side);
      let tx = box.cx + (r() - 0.5) * 2 * L.aim, tz = lerp(4.2, 5.9, r());
      if (r() < bad) { if (r() < 0.5) tz = 7.1 + r() * 0.5; else tx = box.xSign * (COURT.halfW + 0.2 + r() * 0.4); }
      const T = Math.hypot(tx - from.x, tz + Math.abs(from.z)) / (lerp(9, 11, r()) * (this.mode === 'demo' ? 1 : L.power));
      this.launch(side, from, aimOver(from, tx, -me.sgn * tz, T, 0.1, 0.14).v, 0.1, { type: 'serve', serve: true, right, stroke: 'f', q: 1 });
      this.setPhase('live');
      me.tx = 0; me.tz = me.sgn * BASE;
      this.receive(1 - side);
    }

    cpuHit(side, pl) {
      const demo = this.mode === 'demo', L = demo ? { ...LEVELS.mid.cpu, err: 0.05, drop: 0.45, power: 0.95 } : this.level.cpu;
      const me = this.p[side], opp = this.p[1 - side], r = this.rnd, from = pathPos(this.path, this.t);
      if (path_out(this.path) && pl.kind === 'volley' && r() < (demo ? 0.9 : 1 - L.err * 4)) return;   // leaves a ball that is going out
      const near = Math.abs(from.z) < 3.6, oppNear = Math.abs(opp.z) < 3.6, k = r();
      const open = (opp.x > 0.2 ? -1 : opp.x < -0.2 ? 1 : r() < 0.5 ? -1 : 1) * (r() < 0.75 ? 1 : -1);
      const wide = (a, b) => open * lerp(a, b, r()) * L.aim;
      let type, tx, tz, pace;
      if (this.touches === 1) { type = 'rally'; tz = lerp(4.6, 6, r()); tx = wide(0.3, 2.1); pace = lerp(8.8, 10.6, r()); }
      else if (from.y > 1.25 && near && r() < L.attack) { type = 'smash'; tz = lerp(4, 5.8, r()); tx = wide(0.8, 2.5); pace = lerp(12, 15, r()); }
      else if (near && oppNear) {
        if (k < 0.74) { type = 'dink'; tz = lerp(1.0, 1.9, r()); tx = wide(0.4, 2.3); pace = lerp(4.6, 5.6, r()); }
        else if (k < 0.9) { type = 'drive'; tz = lerp(4.5, 6, r()); tx = wide(0.1, 1.6); pace = lerp(10, 12.5, r()); }
        else { type = 'lob'; tz = lerp(5, 6.2, r()); tx = wide(0.2, 1.8); }
      } else if (near) {
        if (k < 0.7) { type = 'volley'; tz = lerp(4.6, 6.1, r()); tx = wide(0.6, 2.3); pace = lerp(8.5, 11, r()); }
        else { type = 'dink'; tz = lerp(1.2, 2.2, r()); tx = wide(0.8, 2.4); pace = 5.5; }
      } else if (r() < L.drop) { type = 'drop'; tz = lerp(1.1, 2.0, r()); tx = wide(0.2, 1.8); pace = lerp(7, 8.2, r()); }
      else if (oppNear && k < 0.18) { type = 'lob'; tz = lerp(4.8, 6, r()); tx = wide(0.2, 1.8); }
      else { type = r() < 0.55 ? 'drive' : 'rally'; tz = lerp(4.6, 6.1, r()); tx = wide(0.3, 2.3); pace = type === 'drive' ? lerp(11.5, 14, r()) : lerp(9, 11, r()); }

      const lead = this.lead, last = this.path.info, err = L.err * (lead > 0 ? 1 - 0.45 * lead : 1 - 0.9 * lead) * (1 + 1.7 * pl.stretch + 0.1 * Math.max(0, pl.vin - 7) + (last.perfect ? 0.7 : 0) + (last.paddle === 'spin' ? 0.25 + 0.75 * Math.abs(last.side) : last.paddle === 'power' ? 0.2 : 0));
      let margin = type === 'dink' || type === 'drop' ? 0.12 : 0.2, stretch = 2.6;
      if (r() < err) {
        const e = r();
        if (e < 0.45) { margin = -0.5; stretch = 1.0; } else if (e < 0.8) tz = lerp(7.0, 7.8, r()); else tx = Math.sign(tx || 1) * lerp(3.3, 3.9, r());
      }
      const dist = Math.hypot(tx - from.x, tz + Math.abs(from.z));
      let T = type === 'lob' ? lerp(1.6, 1.9, r()) : dist / (pace * (type === 'dink' || type === 'drop' ? 1 : L.power));
      if (margin < 0) T *= 0.78;
      const spin = type === 'drive' || type === 'smash' ? 0.4 : type === 'dink' ? -0.1 : 0.1;
      this.launch(side, from, aimOver(from, tx, -me.sgn * tz, T, spin, margin, stretch).v, spin, { type, stroke: pl.stroke, kind: pl.kind, q: 0.8 });
      this.recover(side, tz, tx);
      this.receive(1 - side);
    }

    /* ---------- for the screen ---------- */

    ballPos(t = this.t) {
      if (this.path) return pathPos(this.path, t);
      return null;
    }
  }
  const path_out = path => path.verdict !== 'in', r3 = v => Math.round(v * 1000) / 1000;

  root.PB = Object.assign(PB, { Game, Score, LEVELS, PADDLES, twist, LINE, BASE });
})(typeof window !== 'undefined' ? window : globalThis);
