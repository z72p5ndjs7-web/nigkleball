'use strict';
/* What each paddle does to the same swing, and how the ball bends with the paddle's angle. node test/paddles.test.js */
const assert = require('assert');
require('../js/physics.js'); require('../js/motion.js'); require('../js/game.js');
const PB = globalThis.PB, { Game, PADDLES, posAt, apexTime, qRot, qMul, qAxis } = PB;
const mk = seed => { let s = seed * 48271 % 2147483647 || 1; return () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; };
const D = Math.PI / 180, avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** The same ball, the same swing, another paddle. */
function hit(paddle, { seed, level = 'mid', drill = 'mix', s = 6, az = -28, el = 15, off = 0, n = null, u = null, mode = 'rally' }) {
  const g = new Game({ random: mk(seed) }); Object.assign(g.settings, { paddle, level, drill, speed: 1 });
  let now = 10, out = null; g.update(now); g.start(mode); const v = [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)];
  g.listen('hit', e => { if (e.human) out = e; });
  while (!out && now < 30) {
    now += 1 / 120; g.update(now); const pl = g.plan[0];
    if (mode === 'serve' ? g.phase === 'serveArm' : pl && g.t >= pl.t + off) { g.rnd = mk(seed + 5); g.swing({ at: now, s, v, n, u, fwd: 0.8 }); if (!out) return null; }
  }
  const p = out.path, f = p.segs[0].f, top = posAt(f, Math.max(f.t0, Math.min(apexTime(f), p.segs[0].to))).y;
  return { type: out.info.type, side: out.info.side, top, start: Math.hypot(f.v.x, f.v.y, f.v.z), time: p.land.t - f.t0, verdict: p.verdict, path: p, from: out.from };
}

/* the same swings, one after another with each paddle */
const R = mk(3), sum = { all: [], spin: [], power: [] }, flat = { all: 0, spin: 0, power: 0 }; let higher = 0, n = 0;
for (const mode of ['rally', 'serve']) for (let i = 0; i < 500; i++) {
  const o = { mode, seed: i + 1, level: ['easy', 'mid', 'hard'][i % 3], drill: ['deep', 'dink', 'high'][i % 3], s: 1.8 + R() * 11, az: (mode === 'serve' ? -8 : -28) + (R() - 0.5) * 50, el: i % 5 ? 2 + R() * 28 : -10 + R() * 70, off: mode === 'serve' ? 0 : (R() - 0.5) * 0.05 };
  const r = {}; for (const k of ['all', 'spin', 'power']) r[k] = hit(k, o);
  if (!r.all || !r.spin || !r.power) continue;
  n++; for (const k in r) if (r[k].verdict === 'in') flat[k]++;
  if (Object.values(r).every(x => !x.path.touchedNet)) for (const k in r) sum[k].push(r[k]);
  if (r.power.top > r.all.top + 1e-6 || r.power.top > r.spin.top + 1e-6) higher++;
  if (Object.values(r).every(x => !x.path.touchedNet)) assert(r.power.time < r.all.time && r.all.time < r.spin.time, 'power is quickest, spin slowest: ' + ['power', 'all', 'spin'].map(k => r[k].time.toFixed(2)));
}
assert.equal(higher, 0, 'every power shot stays lower than the others');
for (const k in sum) console.log(k.padEnd(6), 'average speed off the paddle', (avg(sum[k].map(r => r.start)) * 3.6).toFixed(0), 'km/h, flight', avg(sum[k].map(r => r.time)).toFixed(2), 's, highest point', avg(sum[k].map(r => r.top)).toFixed(2), 'm, in', (100 * flat[k] / n).toFixed(0) + '%');
const kinds = [...new Set(sum.all.map(r => r.type))];
for (const t of kinds) { const pick = sum.all.map((r, i) => i).filter(i => sum.all[i].type === t), f = (k, w) => avg(pick.map(i => sum[k][i][w])); console.log('  ' + t.padEnd(7), String(pick.length).padStart(3), 'flight', ['power', 'all', 'spin'].map(k => f(k, 'time').toFixed(2)).join(' < '), 's   highest point', ['power', 'all', 'spin'].map(k => f(k, 'top').toFixed(2)).join(' < '), 'm'); }
const T = k => avg(sum[k].map(r => r.time));
console.log('spin flies', (100 * (T('spin') / T('all') - 1)).toFixed(0) + '% longer than normal and', (100 * (T('spin') / T('power') - 1)).toFixed(0) + '% longer than power');
assert(T('spin') / T('all') < 1.12 && T('spin') / T('all') > 1.02, 'spin only a little slower'); assert(T('spin') / T('power') < 1.4 && T('spin') / T('power') > 1.12, 'and clearly slower than power');

/* bending: turn the wrist, forehand, backhand, serve and up high */
const frame = (tipAz, tipEl) => [Math.cos(tipEl * D) * Math.sin(tipAz * D), Math.sin(tipEl * D), -Math.cos(tipEl * D) * Math.cos(tipAz * D)];
const turned = (v, u, deg) => { const a = v[0] * u[0] + v[1] * u[1] + v[2] * u[2], w = v.map((c, i) => c - a * u[i]), k = Math.hypot(...w); return qRot(qAxis(...u, deg * D), w.map(c => c / k)); };
const rows = [];
for (const [name, mode, az, tip] of [['forehand', 'rally', -28, [62, -10]], ['forehand, tip up', 'rally', -28, [62, 25]], ['backhand', 'rally', 28, [-62, -5]], ['serve', 'serve', -8, [10, -65]]]) {
  const u = frame(...tip), v = [Math.sin(az * D) * 0.97, 0.24, -Math.cos(az * D) * 0.97], line = [];
  for (const deg of [-35, -15, 0, 15, 35]) for (const flip of [1, -1]) {               // either side of the phone may face the ball
    const nn = turned(v, u, deg).map(c => c * flip), r = hit('spin', { mode, seed: 4, drill: 'deep', az, el: 14, u, n: nn });
    if (flip > 0) line.push(r.side.toFixed(2)); else assert.equal(line[line.length - 1], r.side.toFixed(2), 'the same with the phone turned round');
    assert.equal(hit('all', { mode, seed: 4, drill: 'deep', az, el: 14, u, n: nn }).side, 0, 'the normal paddle hits straight'); assert.equal(hit('power', { mode, seed: 4, drill: 'deep', az, el: 14, u, n: nn }).side, 0, 'so does the power paddle');
  }
  rows.push(name.padEnd(17) + 'turned -35 -15 0 15 35 degrees: bend ' + line.join(' '));
  const x = line.map(Number); assert(x[0] < -0.5 && x[4] > 0.5 && Math.abs(x[2]) < 0.05 && x[0] < x[1] && x[3] < x[4], name + ' bends by the angle');
}
{ // held up high, the ball goes where one sees the face turn
  const u = frame(20, 80), v = [0, 0, -1], left = turned(v, u, 35), r = hit('spin', { seed: 4, drill: 'high', az: -28, el: 0, u, n: left });
  assert(left[0] < 0 && r.side < 0, 'face to the left, bends left');
}
console.log(rows.join('\n'));

/* the ring that tells the other player when: normal first and plainest, then power, then spin, which also ends first */
const { all, spin, power } = PADDLES;
assert(all.ring.from > power.ring.from && power.ring.from > spin.ring.from, 'who sees it first'); assert(all.ring.from - power.ring.from < power.ring.from - spin.ring.from + 0.02, 'power is only a little later');
assert(all.ring.to < power.ring.to && power.ring.to < spin.ring.to, 'spin ends first'); assert(all.ring.bold > power.ring.bold && power.ring.bold > spin.ring.bold, 'normal is plainest');
console.log('paddles ok');
