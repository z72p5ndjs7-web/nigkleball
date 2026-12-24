/* Court geometry and ball flight.
   Every flight is a closed-form curve (gravity + linear drag), so the game can ask
   "where was the ball 120 ms ago?" at no cost. That is what makes a swing message that
   arrives late over the network still hit the ball at the moment the player really swung.

   Axes: x to the right, y up, z towards the near player. The net stands at z = 0. Metres, seconds. */
(function (root) {
  'use strict';

  const COURT = {
    halfW: 3.048,     // 20 ft wide
    halfL: 6.706,     // 44 ft long
    kitchen: 2.134,   // 7 ft non-volley zone
    netMid: 0.864,    // 34 in at the centre
    netPost: 0.914,   // 36 in at the posts
    postX: 3.35
  };
  const BALL_R = 0.037, G = 9.81, DRAG = 0.42;
  const CURVE = 7.6;         // m/s² sideways for a ball with all the sidespin a paddle can give

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  /** Piecewise-linear lookup in [[x, y], ...]. */
  function curve(table, x) {
    if (x <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) {
      const [x1, y1] = table[i], [x0, y0] = table[i - 1];
      if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
    return table[table.length - 1][1];
  }

  const netHeight = x => lerp(COURT.netMid, COURT.netPost, clamp(Math.abs(x) / COURT.halfW, 0, 1));

  /** spin: +1 heavy topspin (dips, kicks forward) … -1 heavy slice (floats, skids low). */
  const gravityFor = spin => G * (1 + 0.28 * spin);

  /** side: sidespin, -1 … 1. The ball bends towards -x or +x the whole way. */
  function flight(t0, p, v, spin = 0, side = 0) {
    return { t0, p, v, spin, side, g: gravityFor(spin), c: CURVE * side, k: DRAG };
  }
  function posAt(f, t) {
    const s = t - f.t0, e = (1 - Math.exp(-f.k * s)) / f.k, q = f.g / f.k, c = f.c / f.k;
    return { x: f.p.x + (f.v.x - c) * e + c * s, y: f.p.y + (f.v.y + q) * e - q * s, z: f.p.z + f.v.z * e };
  }
  function velAt(f, t) {
    const d = Math.exp(-f.k * (t - f.t0)), q = f.g / f.k, c = f.c / f.k;
    return { x: (f.v.x - c) * d + c, y: (f.v.y + q) * d - q, z: f.v.z * d };
  }
  function apexTime(f) {
    if (f.v.y <= 0) return f.t0;
    const q = f.g / f.k;
    return f.t0 + Math.log((f.v.y + q) / q) / f.k;
  }
  /** When the ball, on its way down, passes height h. */
  function fallTime(f, h) {
    let lo = apexTime(f), hi = lo + 0.2;
    if (posAt(f, lo).y <= h) return lo;
    while (posAt(f, hi).y > h && hi - lo < 12) hi += 0.3;
    for (let i = 0; i < 36; i++) {
      const m = (lo + hi) / 2;
      if (posAt(f, m).y > h) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  }
  /** When the ball reaches depth z, or null if it never does. */
  function timeAtZ(f, z) {
    if (!f.v.z) return null;
    const e = (z - f.p.z) / f.v.z;
    if (e < 0 || e * f.k >= 0.999) return null;
    return f.t0 - Math.log(1 - f.k * e) / f.k;
  }

  /** Launch velocity that lands the ball at (tx, tz) after T seconds: a bending ball sets out to the other side first. */
  function aim(p, tx, tz, T, spin = 0, side = 0) {
    const k = DRAG, q = gravityFor(spin) / k, c = CURVE * side / k, e = (1 - Math.exp(-k * T)) / k;
    return { x: (tx - p.x - c * T) / e + c, y: (BALL_R - p.y + q * T) / e - q, z: (tz - p.z) / e };
  }
  /** Height of the ball's underside above the tape as it crosses the net (Infinity if it does not cross). */
  function clearance(f) {
    const t = timeAtZ(f, 0);
    if (t === null || Math.sign(f.p.z) === Math.sign(f.v.z)) return Infinity;
    const p = posAt(f, t);
    if (Math.abs(p.x) > COURT.postX) return Infinity;
    return p.y - BALL_R - netHeight(p.x);
  }
  /** Like aim(), but lifts the ball until it clears the tape by `margin`, up to `stretch` times slower. */
  function aimOver(p, tx, tz, T, spin, margin, stretch = 1.9, side = 0) {
    const clears = t => clearance(flight(0, p, aim(p, tx, tz, t, spin, side), spin, side)) >= margin;
    let low = T, time = T;
    while (!clears(time) && time < T * stretch) { low = time; time *= 1.06; }
    if (time > T && clears(time)) for (let i = 0; i < 6; i++) { const m = (low + time) / 2; if (clears(m)) time = m; else low = m; }
    return { v: aim(p, tx, tz, time, spin, side), T: time };
  }

  function bounceFlight(f, t) {
    const p = posAt(f, t), v = velAt(f, t), s = f.spin;
    const fr = clamp(0.77 + 0.13 * s, 0.6, 0.95), er = 0.67 - 0.09 * Math.max(0, -s) + 0.03 * Math.max(0, s);
    // Sidespin grips the court: the ball carries on round the bend, but not so far that nobody could get there.
    const x = clamp(v.x * fr + f.side * 0.5, -3.2, 3.2);
    return flight(t, { x: p.x, y: BALL_R, z: p.z }, { x: f.side ? x : v.x * fr, y: Math.max(0.2, -v.y * er), z: v.z * fr }, s * 0.3, f.side * 0.35);
  }

  const inCourt = p => Math.abs(p.x) <= COURT.halfW + BALL_R && Math.abs(p.z) <= COURT.halfL + BALL_R;

  /** The whole future of a struck ball until it dies: flights plus the net/bounce events between them. */
  function predict(first) {
    const segs = [], events = [];
    let f = first, bounces = 0, touchedNet = false;
    for (let i = 0; i < 9; i++) {
      const tGround = fallTime(f, BALL_R);
      const tNet = timeAtZ(f, 0);
      const crosses = tNet !== null && tNet > f.t0 + 1e-6 && tNet < tGround && Math.sign(f.p.z) !== Math.sign(f.v.z);
      if (crosses) {
        const p = posAt(f, tNet), gap = p.y - BALL_R - netHeight(p.x);
        if (Math.abs(p.x) < COURT.postX && gap < 0) {
          const v = velAt(f, tNet), from = Math.sign(f.p.z) || 1;
          segs.push({ from: f.t0, to: tNet, f });
          touchedNet = true;
          // Clipping the tape lets the ball trickle over; anything lower drops back.
          const clip = gap > -0.045 && bounces === 0;
          events.push({ t: tNet, type: 'net', p, clip });
          f = clip
            ? flight(tNet, { x: p.x, y: netHeight(p.x) + BALL_R + 0.01, z: -from * 0.03 },
                { x: v.x * 0.45, y: 1.1, z: v.z * 0.22 }, 0)
            : flight(tNet, { x: p.x, y: p.y, z: from * 0.06 },
                { x: v.x * 0.15, y: Math.min(0.3, v.y * 0.1), z: -v.z * 0.07 }, 0);
          continue;
        }
      }
      segs.push({ from: f.t0, to: tGround, f });
      const p = posAt(f, tGround);
      events.push({ t: tGround, type: 'bounce', p: { x: p.x, y: BALL_R, z: p.z }, n: ++bounces, speed: Math.abs(velAt(f, tGround).y) });
      if (bounces >= 5) break;
      f = bounceFlight(f, tGround);
    }
    const land = events.find(e => e.type === 'bounce');
    const net = events.find(e => e.type === 'net' && !e.clip) || null;
    return { segs, events, land, net, touchedNet, end: segs[segs.length - 1].to };
  }
  function segAt(path, t) {
    for (const s of path.segs) if (t < s.to) return s;
    return path.segs[path.segs.length - 1];
  }

  /* A path may run on a slower clock of its own, `path.warp`: from game time t (when the flight itself is at p)
     it covers F seconds of flight in D seconds, easing off on the way. a: how briskly it sets out (1 = evenly).
     Only the ball on its way to a friend's iPad flies like this; see "a friend on another iPad" in game.js. */
  function clockOf(path, t) {
    const w = path.warp;
    if (!w) return t;
    if (t <= w.t) return w.p + t - w.t;
    const u = (t - w.t) / w.D;
    return w.p + w.F * (u < 1 ? w.a * u - (w.a - 1) * u * u : 1 + (2 - w.a) * (u - 1));
  }
  /** The game time at which a path's own clock reads p. */
  function clockInv(path, p) {
    const w = path.warp;
    if (!w) return p;
    const x = (p - w.p) / w.F, k = w.a - 1;
    if (x <= 0) return w.t + p - w.p;
    return w.t + w.D * (x >= 1 ? 1 + (x - 1) / (2 - w.a) : Math.abs(k) < 1e-6 ? x : (w.a - Math.sqrt(w.a * w.a - 4 * k * x)) / (2 * k));
  }
  const pathPos = (path, t) => { const p = clockOf(path, t); return posAt(segAt(path, p).f, Math.min(p, path.end)); };
  const pathVel = (path, t) => { const p = clockOf(path, t); return p >= path.end ? { x: 0, y: 0, z: 0 } : velAt(segAt(path, p).f, p); };

  /** Where a serve must land. fromSide: +1 near player, -1 far player. right: served from the right-hand court. */
  function serviceBox(fromSide, right) {
    const xSign = (right ? 1 : -1) * fromSide * -1;       // cross-court, seen in world x
    return {
      x0: Math.min(0, xSign * COURT.halfW), x1: Math.max(0, xSign * COURT.halfW),
      zNear: -fromSide * COURT.kitchen, zFar: -fromSide * COURT.halfL,
      cx: xSign * COURT.halfW / 2, xSign
    };
  }
  /** 'in', or why the serve is a fault. */
  function judgeServe(path, fromSide, right) {
    if (path.net) return 'net';
    const p = path.land.p, box = serviceBox(fromSide, right), depth = -fromSide * p.z;
    if (depth <= 0) return 'net';
    if (depth <= COURT.kitchen + BALL_R) return 'short';
    if (depth > COURT.halfL + BALL_R) return 'long';
    if (p.x < box.x0 - BALL_R || p.x > box.x1 + BALL_R) return 'wide';
    return 'in';
  }
  function judgeRally(path, fromSide) {
    if (path.net) return 'net';
    const p = path.land.p, depth = -fromSide * p.z;
    if (depth <= 0) return 'net';
    if (depth > COURT.halfL + BALL_R) return 'long';
    if (Math.abs(p.x) > COURT.halfW + BALL_R) return 'wide';
    return 'in';
  }

  root.PB = Object.assign(root.PB || {}, {
    COURT, BALL_R, G, DRAG, clamp, lerp, curve, netHeight, flight, posAt, velAt, apexTime, fallTime, timeAtZ,
    aim, aimOver, clearance, bounceFlight, inCourt, predict, clockOf, clockInv, pathPos, pathVel, segAt, serviceBox, judgeServe, judgeRally
  });
})(typeof window !== 'undefined' ? window : globalThis);
