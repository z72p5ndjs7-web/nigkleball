/* The phone as a golf club: from its attitude and turning rate to one struck ball. Pure logic, no DOM.

   The player grips the phone's lower end, so the phone's top edge points down the shaft towards the ball.
   Standing still like that is the address, and it settles everything a swing is measured against:

     - the target line: square to the shaft as seen from above, and where the phone's screen or back faces;
     - the club: from then on the phone is treated as clamped to the grip of a real club lying correctly
       behind the ball, however the phone happened to be held.

   Because every shot starts from its own address, slow drift of the phone's compass never adds up.

   Range world: x right, y up, -z to the target. Club body: y down the shaft, z out of the face.
   Quaternions are [w, x, y, z]. */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const { qMul, qConj, qNorm, qRot, qAxis } = PB;
  const D = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  function slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.abs(d);
    if (d > 0.9995) return qNorm(a.map((v, i) => v + (b[i] * s - v) * t));
    const h = Math.acos(d), k = Math.sin(h), p = Math.sin((1 - t) * h) / k, q = Math.sin(t * h) / k * s;
    return a.map((v, i) => v * p + b[i] * q);
  }
  /** Quaternion of a rotation whose columns are the given axes. */
  function qAxes(X, Y, Z) {
    const t = X[0] + Y[1] + Z[2]; let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s]; }
    else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [(Y[2] - Z[1]) / s, s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s]; }
    else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Z[0] - X[2]) / s, (Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s]; }
    else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(X[1] - Y[0]) / s, (Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4]; }
    return qNorm(q);
  }

  /** The club at address: shaft down and away from the player at its lie angle, face square to the target. */
  const shaftAt = (lie, hand) => [Math.cos(lie * D) * hand, -Math.sin(lie * D), 0];
  function addressPose(lie, hand) { const Y = shaftAt(lie, hand), Z = [0, 0, -1]; return qAxes(cross(Y, Z), Y, Z); }

  /** Where the shaft is round the swing: 0 at the ball, negative on the way back, positive past it. */
  function phase(shaft, lie, hand) { return Math.atan2(-shaft[2], dot(shaft, shaftAt(lie, hand))); }

  /* How a turning rate becomes a club head speed. A phone has no head to throw, so hands turn it at
     something like 20 rad/s where a driver would be moving at 95 mph. */
  const LEVER = 2.1, PUTT = 1.05;

  class ClubTracker {
    /** onState(name): 'seek' find the address, 'ready' ball may be struck, 'swing', 'done' just struck.
        onHit(h): {speed, face, path, loft, aoa, lean (° toe up), back, tempo:[back, down], at} */
    constructor({ onState = () => {}, onHit = () => {} } = {}) {
      this.onState = onState; this.onHit = onHit;
      this.hand = 1; this.club = { kind: 'iron', lie: 62, mph: 90 }; this.gain = 1;
      this.state = 'seek'; this.C = null; this.K = null; this.line = null;
      this.still = null; this.up = null; this.prev = null; this.u = 0; this.trail = [];
    }
    set(state) { if (state !== this.state) { this.state = state; this.onState(state); } }
    setClub(club) { if (club !== this.club) { this.club = club; if (this.q0) this.fix(this.q0); } }
    setHand(hand) { if (hand !== this.hand) { this.hand = hand; this.line = null; this.C = null; this.q0 = null; this.set('seek'); } }

    /** Held up and steady, or laid on a table: the player is reading the screen, not swinging. A pause at the top is given longer. */
    idle(s, tip, turn) {
      if (tip[1] < -0.15 || turn > 1.4) { this.up = null; return; }
      if (this.up == null) this.up = s.t;
      if (this.state !== 'seek' && s.t - this.up > (this.state === 'swing' && this.u < -0.6 ? 2.5 : 0.8)) this.set('seek');
    }

    /** Club attitude in the range's world, or null before the first address. */
    pose(q) { return this.C ? qNorm(qMul(qMul(this.C, q), this.grip)) : null; }

    /** Take attitude q as the address. False if the phone is not pointing at the ground. */
    fix(q) {
      const tip = qRot(q, [0, 1, 0]), z = qRot(q, [0, 0, 1]);
      if (tip[1] > -0.3) return false;
      const flat = (x, y) => { const n = Math.hypot(x, y); return n > 1e-6 ? [x / n, 0, y / n] : null; };
      const side = flat(tip[2] * this.hand, -tip[0] * this.hand), reach = Math.hypot(tip[0], tip[2]), square = Math.hypot(z[0], z[2]) > 0.5 ? flat(z[0], z[2]) : null;
      let T = reach > 0.26 ? side : this.line || square || side;      // held almost upright, the shaft says little about direction
      if (!T) return false;
      if (square) { const k = dot(square, T); if (Math.abs(k) > 0.8) T = flat(T[0] + square[0] * Math.sign(k), T[2] + square[2] * Math.sign(k)); }
      this.line = T; this.q0 = q;
      this.C = qAxis(0, 1, 0, Math.atan2(T[0], -T[2]));                // turns the target line onto -z
      this.K = addressPose(this.club.lie, this.hand);
      this.grip = qNorm(qMul(qConj(qMul(this.C, q)), this.K));
      this.u = 0; this.trail = []; this.top = null; this.away = null;
      return true;
    }

    /** s: {t, q, w} from the MotionReader; tq: when q itself was measured. */
    push(s, tq = s.t) {
      const turn = Math.hypot(...s.w), tip = qRot(s.q, [0, 1, 0]);
      this.rates = [...(this.rates || []), [s.t, s.w]].slice(-4); this.idle(s, tip, turn);

      /* address: pointing down and still */
      if (turn < (this.state === 'ready' ? 0.22 : 0.38) && tip[1] < -0.35) {      // once ready, a slow takeaway must not pass for standing still
        if (this.still == null) this.still = s.t;
        const held = s.t - this.still, wait = this.state === 'swing' ? 1.1 : this.state === 'done' ? 0.7 : 0.5;
        if (held > wait) { this.still = s.t - wait + 0.25; if (this.fix(s.q)) this.set('ready'); this.prev = null; }
      } else this.still = null;
      if (!this.C) return;

      const Q = this.pose(s.q);
      if (this.prev && tq <= this.prev.t) { return; }                  // the same attitude again
      const shaft = qRot(Q, [0, 1, 0]), a = phase(shaft, this.club.lie, this.hand), p = this.prev;
      const now = this.prev = { t: tq, q: s.q, Q, a, shaft };
      this.Q = Q;
      if (!p) return;
      const step = wrap(a - p.a);
      if (Math.hypot(shaft[2], dot(shaft, shaftAt(this.club.lie, this.hand))) > 0.25) this.u = clamp(this.u + step, -5.6, 5.6);   // near the axis the angle means nothing
      if (this.state === 'seek' || this.state === 'done') return;

      /* the way back */
      this.trail.push([tq, this.u, -shaft[2]]); while (this.trail.length && tq - this.trail[0][0] > 4) this.trail.shift();
      if (this.state === 'ready') {
        if (Math.abs(a) < 0.1) this.away = tq;
        if (Math.abs(a) > (this.club.kind === 'putter' ? 0.05 : 0.2) || Math.abs(shaft[0] - this.shaft0[0]) > 0.35) this.set('swing');
      }
      if (this.state !== 'swing') return;

      /* through the ball: the shaft comes back past where it stood, moving at the target */
      const putter = this.club.kind === 'putter';
      if (p.a < 0 && a >= 0 && step > 0 && step < 1.9 && p.a > -1.7) {
        const k = -p.a / (a - p.a), t = p.t + (tq - p.t) * k;
        const back = Math.max(...this.trail.filter(e => t - e[0] < 2.6).map(e => -e[2]));     // how far the shaft pointed away from the target
        const h = this.strike(slerp(p.q, s.q, k), t);
        if (back > (putter ? 0.05 : 0.25) && h.rate > (putter ? 0.45 : 2.4) && h.along > 0.6) return this.fire(h, t);
      }
      /* walked off, or lifted the phone to look at it */
      if (tq - (this.away || tq) > 6) this.set('seek');
    }
    get shaft0() { return shaftAt(this.club.lie, this.hand); }

    /** The gyro's reading at time t, between the samples round it. */
    rateAt(t) {
      const r = this.rates; let i = r.length - 1;
      while (i > 0 && r[i - 1][0] >= t) i--;
      if (i === 0) return r[0][1];
      return mix(r[i - 1][1], r[i][1], clamp((t - r[i - 1][0]) / (r[i][0] - r[i - 1][0] || 1), 0, 1));
    }

    /** Everything about the club at the moment it meets the ball. */
    strike(q, t) {
      const Q = this.pose(q), shaft = qRot(Q, [0, 1, 0]), face = qRot(Q, [0, 0, 1]);
      const w = qRot(qMul(this.C, q), this.rateAt(t)), v = cross(w, shaft), rate = Math.hypot(...v) || 1e-6;
      const lie = Math.atan2(-shaft[1], shaft[0] * this.hand) / D;
      return {
        rate, along: -v[2] / rate, Q,
        face: Math.atan2(face[0], -face[2]) / D, loft: Math.asin(clamp(face[1], -1, 1)) / D,
        path: Math.atan2(v[0], -v[2]) / D, aoa: Math.asin(clamp(v[1] / rate, -1, 1)) / D,
        lean: this.club.lie - lie
      };
    }

    fire(h, t) {
      const low = this.trail.reduce((m, e) => (e[1] < m[1] ? e : m), [t, 0]);
      const start = this.trail.filter(e => e[0] < low[0] && e[1] > -0.12).pop() || this.trail[0];
      const lever = this.club.kind === 'putter' ? PUTT : LEVER * this.club.mph / 113;
      this.set('done');
      this.onHit({
        at: t, speed: h.rate * lever * this.gain, rate: h.rate, face: h.face, path: h.path, loft: h.loft, aoa: h.aoa, lean: h.lean,
        back: -low[1] / D, tempo: [Math.max(0, low[0] - start[0]), Math.max(0.01, t - low[0])]
      });
    }
  }

  Object.assign(PB, { ClubTracker, addressPose, shaftAt, phase, slerp, qAxes });
})(typeof window !== 'undefined' ? window : globalThis);
