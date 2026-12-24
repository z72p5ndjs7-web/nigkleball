/* Phone as paddle: turns raw gyroscope, accelerometer and orientation readings into
   (1) the paddle's attitude in the game world and (2) clean "swing" events.

   Game world: x right, y up, -z towards the screen the player is facing.
   Phone body: x right edge, y top edge (the paddle's tip), z out of the screen (the paddle's face).
   Quaternions are [w, x, y, z]; vectors are [x, y, z]. Pure logic: no DOM, so it runs in tests too. */
(function (root) {
  'use strict';

  const RAD = Math.PI / 180;
  const qMul = (a, b) => [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const qConj = q => [q[0], -q[1], -q[2], -q[3]];
  const qAxis = (x, y, z, ang) => { const s = Math.sin(ang / 2); return [Math.cos(ang / 2), x * s, y * s, z * s]; };
  const qNorm = q => { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  function qRot(q, v) {
    const u = [q[1], q[2], q[3]], c = cross(u, v), d = cross(u, c);
    return [v[0] + 2 * (q[0] * c[0] + d[0]), v[1] + 2 * (q[0] * c[1] + d[1]), v[2] + 2 * (q[0] * c[2] + d[2])];
  }

  /* ---------- reading the sensors ---------- */

  class MotionReader {
    /** onSample({t, q, w, a}): seconds, calibrated attitude, rad/s and m/s² in the phone's body frame. */
    constructor({ ios = false, onSample = () => {} } = {}) {
      this.onSample = onSample;
      this.raw = null;               // attitude before calibration
      this.cal = [1, 0, 0, 0];       // yaw that makes "towards the screen" -z
      this.tq = -9; this.tm = null;
      this.prev = null; this.fromEuler = null;
      // Browsers disagree on two conventions, so both are measured instead of trusted:
      this.sign = ios ? -1 : 1;      // iOS reports acceleration with the opposite sign
      this.signScore = this.sign * 0.4;
      this.order = 'xyz';            // rotationRate.alpha/beta/gamma = x/y/z (or z/x/y in old drafts)
      this.err = { xyz: 0, zxy: 0, n: 0 };
    }

    /** deviceorientation: degrees. */
    orientation(e, t) {
      if (e.alpha == null && e.beta == null && e.gamma == null) return;
      const q = qMul(qMul(qAxis(0, 0, 1, (e.alpha || 0) * RAD), qAxis(1, 0, 0, (e.beta || 0) * RAD)), qAxis(0, 1, 0, (e.gamma || 0) * RAD));
      const g = qNorm(qMul(qAxis(1, 0, 0, -Math.PI / 2), q));   // earth z-up → game y-up
      if (this.prev && t > this.prev.t) {
        const dt = t - this.prev.t, d = qMul(qConj(this.prev.q), g), s = (d[0] < 0 ? -2 : 2) / dt;
        this.fromEuler = dt < 0.1 ? [d[1] * s, d[2] * s, d[3] * s] : null;
      }
      this.prev = { q: g, t };
      this.raw = g; this.tq = t;
    }

    /** devicemotion: m/s² and degrees per second. */
    motion(e, t) {
      const dt = this.tm == null ? 0.016 : Math.min(0.1, Math.max(0.001, t - this.tm));
      this.tm = t;
      const r = e.rotationRate || {}, ag = e.accelerationIncludingGravity, al = e.acceleration;
      const A = (r.alpha || 0) * RAD, B = (r.beta || 0) * RAD, C = (r.gamma || 0) * RAD;
      this.learnOrder(A, B, C);
      const w = this.order === 'xyz' ? [A, B, C] : [B, C, A];
      const grav = ag && ag.x != null ? [ag.x, ag.y, ag.z] : null;

      if (t - this.tq > 0.5) this.fuse(w, grav, dt);            // no orientation events: use our own fusion
      if (!this.raw) return;

      if (grav) {                                              // which way does this browser say "up" is?
        const up = qRot(qConj(this.raw), [0, 1, 0]);
        const k = Math.max(-1, Math.min(1, dot(grav, up) / 9.81));
        this.signScore += (k - this.signScore) * 0.03;
        if (Math.abs(this.signScore) > 0.3) this.sign = Math.sign(this.signScore);
      }
      let a = null;
      if (al && al.x != null) a = [al.x * this.sign, al.y * this.sign, al.z * this.sign];
      else if (grav) {                                         // no linear acceleration: subtract gravity ourselves
        const up = qRot(qConj(this.raw), [0, 9.81, 0]);
        a = [grav[0] * this.sign - up[0], grav[1] * this.sign - up[1], grav[2] * this.sign - up[2]];
      }
      this.onSample({ t, q: qMul(this.cal, this.raw), w, a });
    }

    /** Compare the gyro with the attitude's own rate of change to learn the axis order. */
    learnOrder(A, B, C) {
      const f = this.fromEuler;
      if (!f || len(f) < 1.2 || len(f) > 9) return;
      const e = this.err, n = len(f);
      e.xyz = e.xyz * 0.97 + Math.hypot(A - f[0], B - f[1], C - f[2]) / n;
      e.zxy = e.zxy * 0.97 + Math.hypot(B - f[0], C - f[1], A - f[2]) / n;
      if (++e.n > 25) this.order = e.zxy < e.xyz * 0.6 ? 'zxy' : e.xyz < e.zxy * 0.6 ? 'xyz' : this.order;
    }

    /** Complementary filter: integrate the gyro, let gravity pull the tilt back. */
    fuse(w, grav, dt) {
      if (!this.raw) {
        if (!grav) return;
        const u = grav.map(c => c * this.sign), n = len(u) || 1, up = [u[0] / n, u[1] / n, u[2] / n];
        const ax = cross(up, [0, 1, 0]), s = len(ax), c = up[1];   // body "up" → world y
        this.raw = s < 1e-4 ? (c > 0 ? [1, 0, 0, 0] : [0, 1, 0, 0]) : qAxis(ax[0] / s, ax[1] / s, ax[2] / s, Math.atan2(s, c));
      }
      let c = [0, 0, 0];
      if (grav) {
        const m = len(grav);
        if (Math.abs(m - 9.81) < 1.5) {
          const seen = grav.map(x => x * this.sign / m), want = qRot(qConj(this.raw), [0, 1, 0]);
          c = cross(seen, want).map(x => x * 1.5);
        }
      }
      const r = [w[0] + c[0], w[1] + c[1], w[2] + c[2]], n = len(r);
      if (n > 1e-6) this.raw = qNorm(qMul(this.raw, qAxis(r[0] / n, r[1] / n, r[2] / n, n * dt)));
    }

    /** The player is facing the screen, looking at the phone: take that heading as straight ahead.
        Uses the tip and the back of the phone together, so any tilt from flat to upright works. */
    calibrate() {
      if (!this.raw) return false;
      const tip = qRot(this.raw, [0, 1, 0]), back = qRot(this.raw, [0, 0, -1]);
      const x = tip[0] + back[0], z = tip[2] + back[2];
      if (Math.hypot(x, z) < 0.15) return false;
      this.cal = qAxis(0, 1, 0, Math.atan2(x, -z));
      return true;
    }
  }

  /* ---------- finding the swing ---------- */

  const LEVER = 0.55;      // metres from the wrist's pivot to the middle of the paddle face
  const HAND = 0.6;        // weight of the hand's own travel, integrated from the accelerometer
  const TAU = 0.3;         // that integral forgets within a third of a second, so it cannot drift

  /* Movement comes in lobes: wind-up, stroke, follow-through, return to ready. Each has one speed peak.
     The detector finds every peak and keeps only strokes:
       - a stroke travels towards the screen, or straight across right after a wind-up the other way;
       - a wind-up travels away from the screen and is remembered as evidence for the stroke that follows;
       - a sideways flick with no wind-up waits a moment, in case it turns out to be one itself;
       - the slow return after a stroke is dropped.
     When the game has said when the ball arrives (expect), that settles the doubtful cases at once. */
  class SwingDetector {
    constructor(onSwing) {
      this.onSwing = onSwing || (() => {});
      this.min = 1.7;      // slowest paddle speed (m/s) that counts as a stroke
      this.win = null;
      this.serving = false; // set while a serve is awaited
      this.hand = 1;        // 1 right-handed, -1 left-handed
      this.reset();
    }
    reset() {
      this.t = null; this.arm = [0, 0, 0]; this.v = [0, 0, 0]; this.speed = 0;
      this.up = false; this.low = 0; this.top = null; this.prevLobe = null; this.held = null;
      this.fired = null; this.calmSince = null; this.across = null;
    }
    /** The ball will be in reach from `from` to `to`, ideally at `best` (all on this phone's clock). */
    expect(from, best, to) { this.win = { from, best, to }; }
    /** Seconds the paddle has been held still. */
    calm(t) { return this.calmSince == null ? 0 : t - this.calmSince; }

    push(s) {
      const dt = this.t == null ? 0.016 : Math.min(0.05, Math.max(0.001, s.t - this.t));
      this.t = s.t;
      const tip = qRot(s.q, [0, 1, 0]), face = qRot(s.q, [0, 0, 1]), turn = len(s.w);
      const spin = cross(qRot(s.q, s.w), tip);                 // gyro: how fast the tip is being swept round
      let lever = LEVER + 0.25;
      if (s.a) {                                               // accelerometer: how fast the hand itself travels
        lever = LEVER;
        const a = qRot(s.q, s.a), still = turn < 0.8 && len(a) < 1.2, k = Math.exp(-dt / (still ? 0.06 : TAU));
        for (let i = 0; i < 3; i++) this.arm[i] = Math.max(-7, Math.min(7, (this.arm[i] + a[i] * dt) * k));
      }
      const raw = [0, 1, 2].map(i => spin[i] * lever + this.arm[i] * HAND);
      const v = this.v = raw.map((c, i) => this.v[i] + (c - this.v[i]) * (1 - Math.exp(-dt / 0.012)));
      const speed = len(v), was = this.speed;
      this.speed = speed;

      if (speed < 0.8) { if (this.calmSince == null) this.calmSince = s.t; } else if (speed > 1.1) this.calmSince = null;

      // Drawn back for a backhand: the tip rests across the body and points away from the net.
      if (speed < 1.2 && -tip[0] * this.hand > 0.5 && -tip[2] < 0.35) this.across = s.t;

      if (this.held) {                                         // was that sideways flick only a wind-up?
        const h = this.held;
        if (speed > Math.max(1.2, h.s * 0.45) && dot(v, h.v) / speed < -0.2) { this.held = null; this.prevLobe = h; }
        else if (s.t > h.until) { this.held = null; if (this.serving && this.across != null && s.t - this.across < 0.15) this.prevLobe = h; else this.fire(h, s.t); }
      }

      if (!this.up) {
        this.low = Math.min(this.low, speed);
        if (speed > 0.9 && speed > this.low * 1.12 + 0.35) { this.up = true; this.top = null; }
      }
      if (this.up) {
        if (!this.top || speed > this.top.s) {
          this.top = { t: s.t, s: speed, v: v.map(c => c / speed), n: face, y: tip, fwd: -v[2] / speed, a: was, dt };
        } else {
          const p = this.top;
          if (p.b == null) {                                   // first sample past the top: place the peak between samples
            p.b = speed;
            const d = p.a - 2 * p.s + p.b;
            if (d < -1e-6) p.t += Math.max(-0.5, Math.min(0.5, (p.a - p.b) / (2 * d))) * p.dt;
          }
          if (speed < p.s * 0.93 || s.t - p.t > 0.035) {
            this.up = false; this.low = speed; this.top = null;
            this.judge(p, s.t);
          }
        }
      }
    }

    judge(p, now) {
      const f = this.fired, w = this.win, back = this.prevLobe, lat = Math.abs(p.fwd) < 0.25;
      const due = !!w && p.t >= w.from && p.t <= w.to;
      const against = (q, age) => !!q && p.t - q.t < age && dot(q.v, p.v) < -0.2;
      // Something already reported turns out to have been the wind-up: a stronger stroke came straight back.
      const redo = against(f, 1) && p.s > f.s * 1.15;
      const wound = redo || (against(back, 0.9) && back.s > 1);
      const recent = !!f && p.t - f.t < 1.6 && !redo;
      const drop = () => { if (!f || p.t - f.t > 0.5) this.prevLobe = p; };
      if (p.s < (due ? this.min * 0.62 : this.min)) return p.s > 1 ? drop() : undefined;
      if (recent && p.t - f.t < 0.35) return;                               // still the same stroke
      if (recent && !due && p.s < f.s * 0.55) return;                       // drifting back to ready
      if (this.serving) {                                                   // nothing to time it by, so look at where it comes from
        const across = -p.v[0] * this.hand;                                 // from the paddle side over to the other
        if (p.fwd > 0.6) return this.fire(p, now);
        if (across < 0.3 && p.fwd > -0.3 && ((this.across != null && p.t - this.across < 0.8) || (wound && back && back.drawn))) return this.fire(p, now);
        if ((across > 0.35 && p.fwd > -0.7) || (wound && across > -0.1 && p.fwd > -0.3)) {
          if (-p.y[0] * this.hand < 0.3 || redo || (wound && back.s > 1.5)) return this.fire(p, now);
          p.drawn = true; this.held = p; p.until = now + 0.4; return;       // round the far side of the body: perhaps drawing back for a backhand
        }
        return drop();
      }
      if (p.fwd >= 0.25 || (wound && p.fwd > -0.5)) return this.fire(p, now);
      if (lat && due && p.t > w.best - 0.04) return this.fire(p, now);
      if (lat && !recent) { this.held = p; p.until = now + 0.2; return; }
      drop();
    }

    fire(p, now) {
      this.fired = p; this.prevLobe = null; this.held = null;
      this.onSwing({ t: p.t, s: p.s, v: p.v, n: p.n, y: p.y, fwd: p.fwd, late: now - p.t });
    }
  }

  root.PB = Object.assign(root.PB || {}, { MotionReader, SwingDetector, qMul, qConj, qAxis, qNorm, qRot });
})(typeof window !== 'undefined' ? window : globalThis);
