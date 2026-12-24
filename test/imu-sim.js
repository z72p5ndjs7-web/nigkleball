/* A simulated arm holding a phone. Produces the same numbers a browser would report in
   devicemotion / deviceorientation, in either the iOS or the Android sign convention. */
(function (root) {
  'use strict';
  const D = Math.PI / 180;
  const dir = (az, el) => [Math.cos(el * D) * Math.sin(az * D), Math.sin(el * D), -Math.cos(el * D) * Math.cos(az * D)];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const jerk = u => u * u * u * (10 - 15 * u + 6 * u * u);

  // keys: [time, armAz, armEl, tipAz, tipEl, roll, push]
  const STROKES = {
    forehand: k => [[0, 30, -45, 0, 30, 60, 0], [0.25, 30, -45, 0, 30, 60, 0], [0.75, 115, -40, 140, -15, 85, 0], [0.75 + 0.40 / k, -25, -5, -55, 15, 95, 0], [1.05 + 0.40 / k, -25, -5, -55, 15, 95, 0], [1.75 + 0.40 / k, 30, -45, 0, 30, 60, 0], [2.4 + 0.4 / k, 30, -45, 0, 30, 60, 0]],
    backhand: k => [[0, 30, -45, 0, 30, 60, 0], [0.25, 30, -45, 0, 30, 60, 0], [0.75, -60, -45, -120, -10, 95, 0], [0.75 + 0.40 / k, 55, -10, 70, 15, 85, 0], [1.05 + 0.40 / k, 55, -10, 70, 15, 85, 0], [1.75 + 0.40 / k, 30, -45, 0, 30, 60, 0], [2.4 + 0.4 / k, 30, -45, 0, 30, 60, 0]],
    serve: k => [[0, 15, -70, 10, -20, 0, 0], [0.3, 15, -70, 10, -20, 0, 0], [0.9, 15, -140, 10, -160, 0, 0], [0.9 + 0.45 / k, 10, 0, 5, 35, 0, 0], [1.2 + 0.45 / k, 10, 0, 5, 35, 0, 0], [2.0 + 0.45 / k, 15, -70, 10, -20, 0, 0], [2.6 + 0.45 / k, 15, -70, 10, -20, 0, 0]],
    dink: k => [[0, 30, -50, 40, -10, 80, 0], [0.3, 30, -50, 40, -10, 80, 0], [0.65, 42, -58, 62, -25, 80, -0.08], [0.65 + 0.34 / k, 18, -38, 22, 2, 80, 0.12], [1.2 + 0.34 / k, 18, -38, 22, 2, 80, 0.12], [2 + 0.34 / k, 30, -50, 40, -10, 80, 0]],
    wandForehand: k => [[0, 20, -40, 0, 20, 0, 0], [0.3, 20, -40, 0, 20, 0, 0], [0.75, 30, -40, 60, 10, 0, 0], [0.75 + 0.32 / k, 10, -35, -65, 10, 0, 0], [1.05 + 0.32 / k, 10, -35, -65, 10, 0, 0], [1.75 + 0.32 / k, 20, -40, 0, 20, 0, 0], [2.4, 20, -40, 0, 20, 0, 0]],
    smash: k => [[0, 25, -20, 0, 60, 0, 0], [0.3, 25, -20, 0, 60, 0, 0], [0.8, 20, 70, 10, 165, 0, 0], [0.8 + 0.36 / k, 5, -25, 0, -45, 0, 0], [1.1 + 0.36 / k, 5, -25, 0, -45, 0, 0], [1.9 + 0.36 / k, 25, -20, 0, 60, 0, 0], [2.5 + 0.36 / k, 25, -20, 0, 60, 0, 0]],
    punch: k => [[0, 20, -35, 20, 45, 0, 0], [0.4, 20, -35, 20, 45, 0, 0], [0.4 + 0.26 / k, 20, -30, 15, 35, 0, 0.42], [0.9 + 0.26 / k, 20, -30, 15, 35, 0, 0.42], [1.8, 20, -35, 20, 45, 0, 0], [2.3, 20, -35, 20, 45, 0, 0]],
    still: () => [[0, 20, -40, 0, 50, 0, 0], [3, 20, -40, 0, 50, 0, 0]],
    fidget: () => [[0, 20, -40, 0, 30, 0, 0], [0.7, 28, -44, 14, 20, 12, 0.03], [1.4, 15, -38, -12, 40, -8, 0], [2.2, 24, -42, 8, 25, 5, 0.04], [3, 20, -40, 0, 30, 0, 0]]
  };

  function pose(keys, t) {
    let i = 1;
    while (i < keys.length - 1 && t > keys[i][0]) i++;
    const a = keys[i - 1], b = keys[i], u = jerk(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1))));
    const k = a.map((v, j) => v + (b[j] - v) * u);
    const arm = dir(k[1], k[2]);
    const y = dir(k[3], k[4]);
    const up = [-Math.sin(k[4] * D) * Math.sin(k[3] * D), Math.cos(k[4] * D), Math.sin(k[4] * D) * Math.cos(k[3] * D)];
    const side = cross(y, up), r = k[5] * D;
    const z = up.map((c, j) => c * Math.cos(r) + side[j] * Math.sin(r)), x = cross(y, z);
    return { hand: [0.2 + 0.6 * arm[0], 1.4 + 0.6 * arm[1], 0.6 * arm[2] - k[6]], R: [x, y, z] };   // R: body axes in world
  }
  const yaw = (v, c, s) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];

  /** Samples: [{t, orientation:{alpha,beta,gamma}, motion:{...}}], plus the true strike: {t, dir, speed}. */
  function simulate(name, { power = 1, platform = 'ios', heading = 0, hz = 60, noise = 1, seed = 1, order = 'xyz', strike = null, until = Infinity, wrist = 0 } = {}) {
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 2;
    const keys = STROKES[name](power).map(k => k.map((v, i) => (i === 5 ? v + wrist : v))), end = Math.min(until, keys[keys.length - 1][0]), h = 5e-4;
    const c = Math.cos(heading * D), sn = Math.sin(heading * D);
    const at = t => { const p = pose(keys, t); return { hand: yaw(p.hand, c, sn), R: p.R.map(v => yaw(v, c, sn)) }; };
    const kin = t => {
      const a = at(t - h), b = at(t), d = at(t + h);
      const acc = [0, 1, 2].map(i => (a.hand[i] - 2 * b.hand[i] + d.hand[i]) / (h * h));
      const vel = [0, 1, 2].map(i => (d.hand[i] - a.hand[i]) / (2 * h));
      const dR = b.R.map((_, j) => [0, 1, 2].map(i => (d.R[j][i] - a.R[j][i]) / (2 * h)));
      const dt3 = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const w = [dt3(dR[1], b.R[2]), dt3(dR[2], b.R[0]), dt3(dR[0], b.R[1])];        // body rates
      const body = v => b.R.map(ax => dt3(ax, v));
      const head = [0, 1, 2].map(i => vel[i] + dR[1][i] * 0.4);                        // paddle head velocity, world
      return { R: b.R, w, a: body(acc), up: body([0, 9.81, 0]), head };
    };
    const out = [];
    let best = { speed: 0 };
    for (let t = 0.01; t < end - 0.01; t += 1 / hz) {
      const k = kin(t), [X, Y, Z] = k.R, E = [[X[0], Y[0], Z[0]], [-X[2], -Y[2], -Z[2]], [X[1], Y[1], Z[1]]]; // game → earth
      const beta = Math.asin(Math.max(-1, Math.min(1, E[2][1]))), alpha = Math.atan2(-E[0][1], E[1][1]), gamma = Math.atan2(-E[2][0], E[2][2]);
      const j = n => n * noise * rnd(), sg = platform === 'ios' ? -1 : 1, G = 180 / Math.PI;
      const a = k.a.map(v => sg * (v + j(0.25))), g = k.a.map((v, i) => sg * (v + k.up[i] + j(0.25))), w = k.w.map(v => v * G + j(2.5));
      const rate = order === 'xyz' ? { alpha: w[0], beta: w[1], gamma: w[2] } : { alpha: w[2], beta: w[0], gamma: w[1] };
      out.push({ t: t + j(0.0015), orientation: { alpha: alpha * G + j(0.3), beta: beta * G + j(0.3), gamma: gamma * G + j(0.3) },
        motion: { acceleration: { x: a[0], y: a[1], z: a[2] }, accelerationIncludingGravity: { x: g[0], y: g[1], z: g[2] }, rotationRate: rate, interval: 1000 / hz } });
    }
    const k0 = name === 'punch' ? 1 : 2, [from, to] = strike || (keys.length > 4 ? [keys[k0][0], keys[k0 + 1][0]] : [0, 0]);
    for (let t = from; t < to; t += 0.004) {
      const v = kin(t).head, sp = Math.hypot(...v);
      if (sp > best.speed) best = { t, speed: sp, dir: yaw(v, c, -sn).map(x => x / sp) };
    }
    return { samples: out, truth: best, duration: end };
  }
  root.IMU = { simulate, STROKES };
  if (typeof module !== 'undefined') module.exports = root.IMU;
})(typeof window !== 'undefined' ? window : globalThis);
