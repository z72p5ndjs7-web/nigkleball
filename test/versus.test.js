'use strict';
/* Two iPads playing each other over a simulated network: delay, jitter, lost messages, breaks.
   node test/versus.test.js [matches per setting] */
const assert = require('assert');
require('../js/physics.js'); require('../js/motion.js'); require('../js/game.js');
const PB = globalThis.PB, { Game, clockOf, clockInv, predict, flight } = PB;
const mk = seed => { let s = seed * 48271 % 2147483647 || 1; return () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; };
const gauss = r => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.28318 * r());
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), pct = (a, k) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] || 0;

// a path's own clock: starts at natural speed, arrives when told, never runs backwards, and can be read both ways
for (const [F, wait] of [[1.1, 0.1], [1.0, 0.45], [0.5, 1.2], [1.3, 0]]) {
  const path = predict(flight(5, { x: 0, y: 1, z: 5 }, { x: 0, y: 4, z: -12 }));
  path.warp = { t: 5, p: 5, F, D: F + wait, a: Math.min(1.45, 1 + wait / F) };
  assert(Math.abs(clockOf(path, 5 + F + wait) - (5 + F)) < 1e-9, 'arrives on time');
  for (let t = 5, last = -1; t < 9; t += 0.01) { const p = clockOf(path, t); assert(p > last, 'forwards only'); last = p; assert(Math.abs(clockInv(path, p) - t) < 1e-6, 'and back'); }
}

/** A spin player turns the wrist up to 40 degrees either way; everyone else hits nearly flat. */
let wristR = Math.random;
function wrist(paddle, stroke, az, el) {
  const u = [stroke === 'b' ? -0.97 : 0.97, -0.1, -0.2], v = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], a = v[0] * u[0] + v[1] * u[1] + v[2] * u[2], w = v.map((c, i) => c - a * u[i]), k = Math.hypot(...w);
  const deg = paddle === 'spin' ? (wristR() - 0.5) * 80 : (wristR() - 0.5) * 16; return { u, n: PB.qRot(PB.qAxis(...u.map(c => c / Math.hypot(...u)), deg / 57.3), w.map(c => c / k)) };
}
function match({ seed = 1, lat = 0.08, jit = 0.04, loss = 0, lag = 0.13, skill = [0.09, 0.09], levels = ['easy', 'easy'], paddles = ['all', 'all'], speed = 1.25, to = 11, minutes = 40, breaks = 0 } = {}) {
  wristR = mk(seed * 31); const r = mk(seed), wire = [], log = { jumps: [], waits: [], points: 0, lets: 0, touches: [], echo: 0, clash: 0, over: [null, null], why: {}, plans: 0, cant: 0, wide: [], seen: [] };
  let now = 0, down = false;
  const S = [0, 1].map(i => {
    const g = new Game({ random: mk(seed * 7 + i) }), s = { i, g, q: [], clock: 100 + i * 777.7, frame: 0, sent: 0, tap: 0 };
    Object.assign(g.settings, { level: levels[i], paddle: paddles[i], speed, to });
    const send = m => { if (!down && r() >= loss) wire.push({ to: 1 - i, at: now + lat + r() * jit, m: JSON.parse(JSON.stringify(m)) }); };
    s.stream = () => { const p = g.p[0]; send({ item: g.item, plan: g.planNote, g: [p.tx, p.tz] }); s.sent = now; };
    g.listen('item', it => { send({ item: it }); s.stream(); });
    g.listen('plan', p => { log.plans++; if (!p.can) log.cant++; log.wide.push(Math.abs(g.plan[0].p.x)); log.seen.push(p.real - now - s.clock);
      s.stream(); const hand = p.stroke === 'b' ? 1 : -1, az = (28 * hand + 22 * gauss(r)) / 57.3, el = (16 + 14 * gauss(r)) / 57.3, at = now + (p.real - (now + s.clock)) - g.bias + 0.02 + skill[i] * gauss(r);
      s.q.push({ due: at + lag, ev: { at: at + s.clock, s: 3 + 8 * r(), v: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], ...wrist(paddles[i], p.stroke, az, el), fwd: 0.8 } }); });
    s.serve = () => s.q.push({ due: now + 0.5 + lag, ev: { at: now + 0.5 + s.clock, s: 5 + 4 * r(), v: [0.1, 0.35, -0.93], n: null } });
    g.listen('phase', p => { s.tap = now; if (p === 'serveArm') s.serve(); });
    g.listen('point', e => { if (!i) { log.why[e.why] = (log.why[e.why] || 0) + 1; log.points++; log.touches.push(e.touches); } });
    g.listen('hit', e => { s.tap = now; if (e.side === 1 && e.info.type !== 'serve' && s.ball) { const b = s.ball, f = e.from; log.jumps.push(Math.hypot(b.x - f.x, b.y - f.y, b.z - f.z)); } });
    g.listen('over', e => { log.over[i] = e.won; });
    g.lag = lag + 0.05; g.update(s.clock); g.meet({ level: levels[1 - i], lag, rtt: 2 * lat + jit });
    return s;
  });
  S[0].g.start('versus', { first: 0, to, boss: true }); S[1].g.start('versus', { first: 1, to, boss: false });
  const breakAt = Array.from({ length: breaks }, (_, k) => 14 + k * 23 + r() * 9);
  while (now < minutes * 60 && log.over.includes(null)) {
    now += 1 / 120;
    if (breakAt.length && now > breakAt[0]) {                         // everything stops for three seconds; then whoever had a ball in the air calls a let, often both at once
      breakAt.shift(); down = true; wire.length = 0; S.forEach(s => { s.g.pause(true); s.q.length = 0; }); const back = now + 3; while (now < back) now += 1 / 120;
      down = false; for (const s of S) { s.g.pause(false); if (s.g.phase === 'live') { s.g.callLet(); log.lets++; } if (s.g.phase === 'serveArm') s.serve(); }
    }
    for (let k = 0; k < wire.length; k++) if (wire[k].at <= now) {
      const { to, m } = wire.splice(k--, 1)[0], g = S[to].g;
      if (m.item) g.take(m.item);
      if (m.plan) { const was = g.path && g.path.told; g.farPlan(m.plan); if (g.path && g.path.told !== was) log.echo++; }
    }
    for (const s of S) {
      const g = s.g;
      if (g.phase === 'serveTap' && now - s.tap > 0.7) g.ready();
      while (s.q.length && s.q[0].due <= now) g.swing(s.q.shift().ev);
      s.q.sort((a, b) => a.due - b.due);
      if (now >= s.frame) { s.frame = now + 1 / 60 + (r() - 0.5) * 0.004; g.update(now + s.clock); s.ball = g.ballPos(); }
      if (now - s.sent > 0.07) s.stream();
      for (const p of g.p) assert(Number.isFinite(p.x + p.z) && Math.abs(p.x) < 8 && Math.abs(p.z) < 11.5, 'player on court');
    }
    // both numbered the same thing differently: that must never happen
    const [a, b] = S.map(s => s.g); if (a.n === b.n && a.n > 0 && a.item && b.item && a.item.n === b.item.n) log.clash++;
    assert(now - Math.max(S[0].tap, S[1].tap) < 60, `stuck: ${a.phase}/${b.phase} n ${a.n}/${b.n} seed ${seed}`);
  }
  const [a, b] = S.map(s => s.g);
  assert(!log.over.includes(null), 'match ends'); assert.deepEqual(a.score.pts, [...b.score.pts].reverse(), 'same score on both'); assert.notEqual(log.over[0], log.over[1], 'one winner'); assert.equal(log.clash, 0, 'one voice at a time');
  assert.equal(log.over[0], a.score.pts[0] > a.score.pts[1]);
  return { log, time: now, pts: a.score.pts, stats: S.map(s => s.g.stats) };
}

const N = +process.argv[2] || 6, part = process.argv[3] || '';
for (const [name, o] of [
  ['direct link, same room  ', { lat: 0.012, jit: 0.01, lag: 0.07 }],
  ['claude.ai, usual        ', { lat: 0.08, jit: 0.05 }],
  ['claude.ai, slow         ', { lat: 0.2, jit: 0.1, lag: 0.22 }],
  ['one message in five lost', { lat: 0.09, jit: 0.08, loss: 0.2 }],
  ['link breaks four times  ', { lat: 0.08, jit: 0.05, loss: 0.03, breaks: 4 }],
  ['easy against hard       ', { lat: 0.08, jit: 0.05, levels: ['easy', 'hard'], skill: [0.12, 0.07] }],
  ['spin against power      ', { lat: 0.08, jit: 0.05, paddles: ['spin', 'power'], levels: ['mid', 'mid'] }],
  ['spin against spin       ', { lat: 0.08, jit: 0.05, paddles: ['spin', 'spin'], levels: ['mid', 'mid'] }],
  ['power against normal    ', { lat: 0.08, jit: 0.05, paddles: ['power', 'all'], levels: ['mid', 'mid'], speed: 1.55 }]
].filter(x => x[0].includes(part))) {
  const J = [], T = [], P = [], touch = [], wide = [], seen = []; let plans = 0, cant = 0; let won = 0, lets = 0, echo = 0;
  for (let seed = 1; seed <= N; seed++) { const m = match({ ...o, seed }); J.push(...m.log.jumps); T.push(m.time / 60); P.push(m.log.points); touch.push(...m.log.touches); won += m.log.over[0]; lets += m.log.lets; echo += m.log.echo; wide.push(...m.log.wide); seen.push(...m.log.seen); plans += m.log.plans; cant += m.log.cant; }
  console.log(name, `| ${N} matches, first side won ${won} | ${avg(T).toFixed(1)} min, ${avg(P).toFixed(0)} rallies of ${avg(touch).toFixed(1)} | ball drawn off by ${(avg(J) * 100).toFixed(0)} cm on average, ${(pct(J, 0.95) * 100).toFixed(0)} cm at worst (95%)${lets ? ' | lets ' + lets : ''} | out of reach ${(100 * cant / plans).toFixed(1)}%, met up to ${pct(wide, 0.99).toFixed(1)} m from the middle, ${avg(seen).toFixed(2)} s after it was hit`);
  if (!o.loss && !o.breaks) assert(avg(J) < 0.75, 'the ball is near the friend\'s paddle when they hit it');
}
console.log('versus ok');
module.exports = { match };
