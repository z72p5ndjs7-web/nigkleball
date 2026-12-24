'use strict';
// Random players: angles, speeds, pauses at the back of the swing, left-handers, sloppy calibration.
require('../js/motion.js');
const { MotionReader, SwingDetector } = globalThis.PB;
const IMU = require('./imu-sim.js');
let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const base = { ...IMU.STROKES };
const N = +process.argv[2] || 250, stats = {}, CTX = process.argv[3] || 'none';
const HZ = +process.argv[4] || 60;
console.log('context:', CTX, HZ + ' Hz');
for (const name of ['forehand', 'backhand', 'serve', 'dink', 'wandForehand', 'smash', 'punch']) {
  const st = stats[name] = { n: 0, ok: 0, none: 0, early: 0, extra: 0, dt: [] };
  for (let i = 0; i < N; i++) {
    const power = rnd(0.55, 1.6), left = rnd(0, 1) < 0.3, pause = name === 'punch' || name === 'dink' ? 0 : rnd(0, 1) < 0.4 ? rnd(0.05, 0.5) : 0, off = rnd(-30, 30);
    IMU.STROKES.test = () => {
      const k = base[name](power).map((r, j) => r.map((v, c) => (c === 0 ? v : c <= 4 ? v + rnd(-12, 12) : c === 5 ? v + rnd(-15, 15) : v)));
      const back = name === 'punch' ? 1 : 2;
      if (pause) { const hold = [...k[back]]; k.splice(back + 1, 0, hold); for (let j = back + 1; j < k.length; j++) k[j] = [k[j][0] + pause, ...k[j].slice(1)]; }
      const scale = rnd(0.85, 1.25);
      const out = k.map(r => [r[0] * scale, ...r.slice(1)]);
      return left ? out.map(r => [r[0], -r[1], r[2], -r[3], r[4], -r[5], r[6]]) : out;
    };
    const keys = IMU.STROKES.test(); IMU.STROKES.test = () => keys;
    const from = keys[(name === 'punch' ? 1 : 2) + (pause ? 1 : 0)][0], to = keys[(name === 'punch' ? 2 : 3) + (pause ? 1 : 0)][0];
    const platform = rnd(0, 1) < 0.5 ? 'ios' : 'android', heading = rnd(-180, 180), hz = HZ;
    const got = [], det = new SwingDetector(s => got.push(s)), rd = new MotionReader({ ios: platform === 'ios', onSample: s => det.push(s) });
    const pre = IMU.simulate('still', { platform, heading: heading + off, seed: i, until: 0.4, hz });
    for (const s of pre.samples) { rd.orientation(s.orientation, s.t); rd.motion(s.motion, s.t); }
    rd.calibrate(); got.length = 0; det.hand = left ? -1 : 1;
    // same body heading, but the calibration pose was `off` degrees askew
    const sim = IMU.simulate('test', { platform, heading, seed: i + 5, strike: [from, to], hz });
    if (CTX === 'ball') { const best = 3 + sim.truth.t + rnd(-0.09, 0.09); det.expect(best - 0.24, best, best + 0.26); }
    if (CTX === 'serve') det.serving = true;
    for (const s of sim.samples) { rd.orientation(s.orientation, 3 + s.t); rd.motion(s.motion, 3 + s.t); }
    if (CTX === 'ball') { const w = det.win, inside = got.filter(g => g.t >= w.from && g.t <= w.to); got.length = 0; got.push(...inside.slice(0, 1)); }  // the game takes the first swing in the window
    if (CTX === 'serve') got.length = Math.min(1, got.length);   // ... and one serve per ball
    st.n++; for (const g of got) st.dt.push(g.late);
    const ts = got.map(g => g.t - 3), hit = ts.filter(t => t > from + 0.02 && t < to + 0.02);
    if (hit.length === 1 && ts.length === 1) { st.ok++; } else if (!hit.length) st.none++; 
    if (ts.some(t => t <= from + 0.02)) st.early++; else if (ts.some(t => t > to + 0.02) || hit.length > 1) st.extra++;
  }
  const L = st.dt.sort((a, b) => a - b); console.log(name.padEnd(13), 'clean', (100 * st.ok / st.n).toFixed(0) + '%', ' missed', st.none, ' wind-up counted', st.early, ' extra after', st.extra, L.length ? ' told after ms, median ' + Math.round(L[L.length >> 1] * 1000) + ' worst tenth ' + Math.round(L[Math.floor(L.length * 0.9)] * 1000) : '');
}
