'use strict';
const assert = require('assert');
require('../js/motion.js');
const { MotionReader, SwingDetector } = globalThis.PB;
const { simulate } = require('./imu-sim.js');

function run(name, o) {
  const swings = [], det = new SwingDetector(s => swings.push(s));
  const rd = new MotionReader({ ios: o.guess ? o.guess === 'ios' : o.platform === 'ios', onSample: s => det.push(s) });
  let t0 = 0;
  // stand still, facing the screen and looking at the phone, then calibrate
  const pre = simulate('still', o);
  for (const s of pre.samples) { if (!o.noOrientation) rd.orientation(s.orientation, s.t); rd.motion(s.motion, s.t); }
  assert(rd.calibrate(), 'calibrates'); t0 = pre.duration; swings.length = 0;
  let peak = 0;
  const sim = simulate(name, o);
  for (const s of sim.samples) { if (!o.noOrientation) rd.orientation(s.orientation, t0 + s.t); rd.motion(s.motion, t0 + s.t); peak = Math.max(peak, det.speed); }
  return { swings: swings.map(s => ({ ...s, t: s.t - t0 })), truth: sim.truth, peak, rd };
}
const deg = Math.acos;
let worst = { t: 0, a: 0 }, rows = [];
for (const platform of ['ios', 'android']) for (const heading of [0, 73, -140]) for (const [name, powers] of Object.entries({
  forehand: [0.6, 1, 1.5], backhand: [0.6, 1, 1.5], serve: [0.6, 1, 1.4], dink: [0.8, 1.2], wandForehand: [0.7, 1.2], smash: [0.8, 1.2], punch: [1, 1.4] })) {
  let last = 0;
  for (const power of powers) {
    const r = run(name, { platform, heading, power, seed: heading + power * 10 + 300 });
    assert.equal(r.swings.length, 1, `${platform} ${name} x${power} @${heading}: ${r.swings.length} swings ${JSON.stringify(r.swings.map(s => [s.t.toFixed(2), s.s.toFixed(1), s.fwd.toFixed(2)]))}`);
    const s = r.swings[0], dt = s.t - r.truth.t;
    const ang = deg(Math.min(1, s.v[0] * r.truth.dir[0] + s.v[1] * r.truth.dir[1] + s.v[2] * r.truth.dir[2])) * 57.3;
    if (heading === 0) rows.push([platform, name, power, 'speed', s.s.toFixed(1), 'true', r.truth.speed.toFixed(1), 'dt ms', (dt * 1000).toFixed(0), 'reported after', (s.late * 1000).toFixed(0), 'angle', ang.toFixed(0), 'fwd', s.fwd.toFixed(2)].join(' '));
    worst.t = Math.max(worst.t, Math.abs(dt)); worst.a = Math.max(worst.a, ang);
    assert(s.s > last, `${name}: harder swings read faster`); last = s.s;
  }
}
console.log(rows.join('\n'));
console.log('worst timing error ms', (worst.t * 1000).toFixed(0), 'worst direction error', worst.a.toFixed(0));
for (const n of ['still', 'fidget']) for (const platform of ['ios', 'android']) { const r = run(n, { platform, heading: 20 }); assert.equal(r.swings.length, 0, n + ' makes no swing'); console.log(n, 'peak speed', r.peak.toFixed(2)); }
// wrong platform guess and the old axis order are both corrected from the data
{ const r = run('forehand', { platform: 'android', guess: 'ios', heading: 10, power: 1 }); assert.equal(r.rd.sign, 1); assert.equal(r.swings.length, 1); }
{ const det = []; const o = { platform: 'ios', heading: 0, power: 1, order: 'zxy' }; let r = run('fidget', o); r = run('forehand', o); console.log('axis order learned:', r.rd.order); assert.equal(r.rd.order, 'zxy'); }
// no deviceorientation events at all: our own fusion still finds the stroke
for (const n of ['forehand', 'serve', 'backhand']) { const r = run(n, { platform: 'ios', heading: 0, power: 1, noOrientation: true }); assert.equal(r.swings.length, 1, n + ' without orientation: ' + r.swings.length); }
console.log('motion ok');
