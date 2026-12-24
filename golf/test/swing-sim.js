/* A simulated golfer with a phone in their hands. Gives the numbers a browser would report in deviceorientation
   and devicemotion, in the iOS or the Android sign convention, and the true state of the club at the ball. */
(function (root) {
  'use strict';
  const PB = root.PB, { qMul, qConj, qNorm, qRot, qAxis, addressPose, shaftAt, phase } = PB;
  const D = Math.PI / 180, jerk = u => { u = Math.max(0, Math.min(1, u)); return u * u * u * (10 - 15 * u + 6 * u * u); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  /** keys: [time, round the swing °, forearm roll °, plane tilt °]. */
  const SWINGS = {
    full: k => [[0, 0, 0, 0], [1.2, 0, 0, 0], [2.1, -235, 80, 8], [2.2, -235, 80, 8], [2.2 + 0.62 / k, 215, -100, -8], [3.6, 215, -100, -8], [4.8, 0, 0, 0], [6.2, 0, 0, 0]],
    half: k => [[0, 0, 0, 0], [1.2, 0, 0, 0], [1.9, -110, 40, 3], [1.9 + 0.5 / k, 100, -40, -3], [3.2, 100, -40, -3], [4.2, 0, 0, 0], [5.6, 0, 0, 0]],
    chip: k => [[0, 0, 0, 0], [1.2, 0, 0, 0], [1.8, -42, 8, 0], [1.8 + 0.5 / k, 45, -8, 0], [2.8, 45, -8, 0], [3.6, 0, 0, 0], [5, 0, 0, 0]],
    putt: k => [[0, 0, 0, 0], [1.2, 0, 0, 0], [1.9, -14, 0, 0], [1.9 + 0.7 / k, 16, 0, 0], [3, 16, 0, 0], [3.8, 0, 0, 0], [5, 0, 0, 0]],
    waggle: () => [[0, 0, 0, 0], [1.2, 0, 0, 0], [1.6, -12, 5, 0], [2.0, 4, -3, 0], [2.4, -10, 4, 0], [2.8, 0, 0, 0], [5, 0, 0, 0]],
    look: () => [[0, 0, 0, 0], [1.2, 0, 0, 0], [2.0, 4, 10, 120], [3.4, -5, 5, 118], [4.1, 0, 0, 0], [6, 0, 0, 0]],
    pause: () => [[0, 0, 0, 0], [1.2, 0, 0, 0], [2.1, -200, 80, 8], [4.0, -200, 80, 8], [4.6, 215, -100, -8], [5.6, 215, -100, -8], [6.8, 0, 0, 0], [8.2, 0, 0, 0]],
    read: () => [[0, 0, 0, 0], [1.2, 0, 0, 0], [2.0, 4, 10, -112], [6, 0, 5, -108]],
    table: () => [[0, 0, 0, 0], [1.2, 0, 0, 0], [2.2, 0, 0, -62], [6, 0, 0, -62]],
    still: () => [[0, 0, 0, 0], [4, 0, 0, 0]]
  };

  /** o.err: {face, path, loft} ° built into the swing. o.grip: how the phone sits in the hands, [roll, tilt] °. */
  function simulate(name, { power = 1, hand = 1, lie = 62, platform = 'ios', heading = 0, hz = 60, noise = 1, seed = 1, err = {}, grip = [0, 0] } = {}) {
    let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 2;
    const keys = SWINGS[name](power), end = keys[keys.length - 1][0], K = addressPose(lie, hand), s0 = shaftAt(lie, hand), T = [0, 0, -1], N = cross(s0, T);
    const hold = qMul(qAxis(0, 1, 0, grip[0] * D), qAxis(0, 0, 1, grip[1] * D)), yaw = qAxis(0, 1, 0, heading * D);
    const at = t => {
      let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++;
      const a = keys[i - 1], b = keys[i], u = jerk((t - a[0]) / (b[0] - a[0])), v = a.map((x, j) => x + (b[j] - x) * u);
      const on = jerk((t - 1.2) / 0.5) * (1 - jerk((t - end + 1.5) / 0.5));                       // the errors come and go with the swing
      const f = (err.face || 0) * on * D, pth = (err.path || 0) * on * D, lf = (err.loft || 0) * on * D;
      let q = qMul(qAxis(...N, v[1] * D), qMul(K, qAxis(0, 1, 0, v[2] * D * hand)));
      q = qMul(qAxis(0, 0, 1, -v[3] * D * hand), q);                                                // tilt the plane about the target line
      return qNorm(qMul(qAxis(0, 1, 0, -pth), qMul(qAxis(0, 1, 0, -f), qMul(qAxis(1, 0, 0, lf), q))));
    };
    const h = 4e-4, rate = t => { const d = qMul(at(t + h), qConj(at(t - h))), k = (d[0] < 0 ? -2 : 2) / (2 * h); return [d[1] * k, d[2] * k, d[3] * k]; };      // world
    /* the truth: the first time the shaft comes back past its address with some pace */
    let truth = null;
    for (let t = 1.3; t < end && !truth; t += 0.0005) {
      const y0 = qRot(at(t - 0.0005), [0, 1, 0]), y = qRot(at(t), [0, 1, 0]), a0 = phase(y0, lie, hand), a = phase(y, lie, hand);
      if (a0 < 0 && a >= 0 && a - a0 < 0.5) {
        const w = rate(t), v = cross(w, y), n = Math.hypot(...v), f = qRot(at(t), [0, 0, 1]);
        if (n > 0.4) truth = { t, rate: n, face: Math.atan2(f[0], -f[2]) / D, path: Math.atan2(v[0], -v[2]) / D, loft: Math.asin(f[1]) / D, aoa: Math.asin(v[1] / n) / D };
      }
    }
    const samples = [];
    for (let t = 0.01; t < end; t += 1 / hz) {
      const q = qMul(yaw, qMul(at(t), qConj(hold))), X = qRot(q, [1, 0, 0]), Y = qRot(q, [0, 1, 0]), Z = qRot(q, [0, 0, 1]);
      const E = [[X[0], Y[0], Z[0]], [-X[2], -Y[2], -Z[2]], [X[1], Y[1], Z[1]]];
      const beta = Math.asin(Math.max(-1, Math.min(1, E[2][1]))), alpha = Math.atan2(-E[0][1], E[1][1]), gamma = Math.atan2(-E[2][0], E[2][2]);
      const w = qRot(qConj(q), qRot(yaw, rate(t))), up = qRot(qConj(q), [0, 9.81, 0]), sg = platform === 'ios' ? -1 : 1, j = n => n * noise * rnd(), G = 1 / D;
      samples.push({ t, orientation: { alpha: alpha * G + j(0.3), beta: beta * G + j(0.3), gamma: gamma * G + j(0.3) },
        motion: { acceleration: { x: j(0.3), y: j(0.3), z: j(0.3) }, accelerationIncludingGravity: { x: sg * up[0] + j(0.3), y: sg * up[1] + j(0.3), z: sg * up[2] + j(0.3) },
          rotationRate: { alpha: w[0] * G + j(2.5), beta: w[1] * G + j(2.5), gamma: w[2] * G + j(2.5) }, interval: 1000 / hz } });
    }
    return { samples, truth, duration: end };
  }
  root.GOLFER = { simulate, SWINGS };
  if (typeof module !== 'undefined') module.exports = root.GOLFER;
})(typeof window !== 'undefined' ? window : globalThis);
