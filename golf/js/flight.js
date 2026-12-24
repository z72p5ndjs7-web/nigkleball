/* From the club's blow to where the ball comes to rest. Pure arithmetic: no DOM, so it runs in tests too.

   World: metres, x right, y up, -z towards the target; the ball starts at the origin.
   Angles are in degrees. Sideways angles are positive to the right, whichever hand the player uses. */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const D = Math.PI / 180, G = 9.81, R = 0.02135, M = 0.04593, AREA = Math.PI * R * R, AIR = 1.19;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Drag and lift against the spin ratio S = rw/v, fitted so that the twelve TrackMan tour averages
     come out right in carry, height and landing angle (test/flight.test.js checks them). */
  const AERO = { cd0: 0.29, cd1: 0.047, cl0: 0.525, cl1: 0.248, fast: 0.27, decay: 25 };
  const drag = (S, v) => AERO.cd0 - AERO.fast * clamp((v - 45) / 45, -0.6, 0.6) + AERO.cd1 * S;      // thin air at speed, thicker when slow
  const lift = S => AERO.cl0 * S / (AERO.cl1 + S);

  /** How much of the face's angle, against the path's, decides where the ball starts. */
  const FACE = { wood: 0.85, hybrid: 0.8, iron: 0.77, wedge: 0.75, putter: 0.9 };

  /** What the club did → how the ball leaves.
      hit: {speed (m/s), face, path (° right), loft (° added), aoa (° added)} */
  function launch(club, hit) {
    const k = FACE[club.kind], ref = club.mph * PB.MPH, V = Math.max(0, hit.speed);
    const face = clamp(hit.face || 0, -40, 40), path = clamp(hit.path || 0, -30, 30), dLoft = clamp(hit.loft || 0, -25, 25), dAoa = clamp(hit.aoa || 0, -10, 10);
    const aoa = club.aoa + dAoa;
    const loft0 = (club.launch - (1 - k) * club.aoa) / k;                    // loft at impact on a normal shot
    const loft = club.kind === 'putter' ? clamp(loft0 + dLoft, 0, 6) : clamp(loft0 + dLoft, 3, 70);
    const spin0 = loft0 - club.aoa, spinLoft = Math.max(4, loft - aoa), turn = face - path;
    // More loft or a glancing blow turns speed into spin.
    const smash = clamp(club.smash * (1 - 0.006 * (spinLoft - spin0)) * (1 - 0.0004 * turn * turn), 0.5, club.kind === 'putter' ? 1.65 : 1.5);
    const ball = V * smash, up = club.kind === 'putter' ? 0 : Math.max(1.5, k * loft + (1 - k) * aoa), side = path + k * turn;
    const rpm = club.kind === 'putter' ? 0 : clamp(club.spin * (V / ref) * (spinLoft / spin0), 300, 13000);
    const axis = club.kind === 'putter' ? 0 : clamp(Math.atan2(Math.sin(turn * D), Math.sin(Math.max(spinLoft, 8) * D)) / D, -60, 60);  // tilt: + curves right
    return { ball, up, side, rpm, axis, smash, loft, aoa, face, path, loft0 };
  }

  /** The whole journey, worked out at once. path: [t, x, y, z, ...] every 1/60 s until the ball lies still. */
  function fly(L, { putter = false } = {}) {
    const dt = 1 / 240, path = [];
    let x = 0, y = putter ? R : 0.03, z = 0, t = 0;
    const cu = Math.cos(L.up * D);
    let vx = L.ball * cu * Math.sin(L.side * D), vy = L.ball * Math.sin(L.up * D), vz = -L.ball * cu * Math.cos(L.side * D);
    // The spin axis lies across the start line, tilted by `axis`; backspin lifts.
    const h = L.side * D, a = L.axis * D, w0 = L.rpm * 2 * Math.PI / 60;
    const sx = Math.cos(a) * Math.cos(h), sy = -Math.sin(a), sz = Math.cos(a) * Math.sin(h);
    let w = w0, carry = null, land = 0, apex = 0, hang = 0, hops = 0, rolling = putter, n = 0;
    const K = AIR * AREA / (2 * M);
    const acc = (ax, ay, az, om) => {
      const v = Math.hypot(ax, ay, az) || 1e-6, S = Math.min(0.9, R * om / v), cd = K * drag(S, v) * v, cl = K * lift(S) * v;
      return [-cd * ax + cl * (sy * az - sz * ay), -G - cd * ay + cl * (sz * ax - sx * az), -cd * az + cl * (sx * ay - sy * ax)];
    };
    const mark = () => path.push(t, x, Math.max(y, R), z);
    mark();
    while (t < 40) {
      if (!rolling) {
        const p = acc(vx, vy, vz, w), q = acc(vx + p[0] * dt / 2, vy + p[1] * dt / 2, vz + p[2] * dt / 2, w);      // midpoint
        x += (vx + p[0] * dt / 2) * dt; y += (vy + p[1] * dt / 2) * dt; z += (vz + p[2] * dt / 2) * dt;
        vx += q[0] * dt; vy += q[1] * dt; vz += q[2] * dt; w *= 1 - dt / AERO.decay;
        if (y > apex) apex = y;
        if (y <= R && vy < 0) {
          const along = Math.hypot(vx, vz) || 1e-6, down = -vy;
          if (carry == null) { carry = [x, z]; hang = t; land = Math.atan2(down, along) / D; }
          y = R; hops++;
          // Turf: some of the fall comes back, and it grips the ball until backspin and slide are used up.
          const e = clamp(0.4 - 0.013 * down, 0.1, 0.4), grip = 0.5 * (1 + e) * down, roll = (5 * along - 2 * R * w) / 7;
          const next = along - roll > grip ? along - grip : roll;
          w = Math.max(0, w - (along - next) * 2.5 / R);
          vx *= next / along; vz *= next / along; vy = e * down;
          if (vy < 0.45 || hops > 12) { vy = 0; rolling = true; }
        }
      } else {
        const v = Math.hypot(vx, vz), slow = (putter ? 0.62 : 3.4) * dt;
        if (v <= slow) { t += dt; break; }
        vx -= vx / v * slow; vz -= vz / v * slow; x += vx * dt; z += vz * dt; y = R;
      }
      t += dt; if (++n % 4 === 0) mark();
    }
    mark();
    if (carry == null) { carry = [0, 0]; hang = 0; }
    return { path, time: t, carry: Math.hypot(...carry), total: Math.hypot(x, z), side: x, ahead: -z, apex, hang, land, carryAt: carry };
  }

  /** Where the ball is `t` seconds after the blow. */
  function at(path, t) {
    const n = path.length / 4; let lo = 0, hi = n - 1;
    if (t >= path[hi * 4]) return [path[hi * 4 + 1], path[hi * 4 + 2], path[hi * 4 + 3]];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m * 4] <= t) lo = m; else hi = m; }
    const a = lo * 4, b = hi * 4, k = clamp((t - path[a]) / (path[b] - path[a] || 1), 0, 1);
    return [1, 2, 3].map(i => path[a + i] + (path[b + i] - path[a + i]) * k);
  }

  /** What to call the ball's flight. hand: 1 right-handed, -1 left-handed. */
  function shape(L, F, hand = 1) {
    const s = L.side * hand, c = L.axis * hand;
    const start = s > 2.5 ? 'push' : s < -2.5 ? 'pull' : '', bend = c > 16 ? 'slice' : c > 5 ? 'fade' : c < -16 ? 'hook' : c < -5 ? 'draw' : '';
    const NAME = { push: 'พุช', pull: 'พูล', slice: 'สไลซ์', fade: 'เฟด', hook: 'ฮุค', draw: 'ดรอว์' };
    return [start, bend].filter(Boolean).map(k => NAME[k]).join(' ') || 'ตรง';
  }

  Object.assign(PB, { launch, fly, flyAt: at, shape, AERO, BALL_R: R });
})(typeof window !== 'undefined' ? window : globalThis);
