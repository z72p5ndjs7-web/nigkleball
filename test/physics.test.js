'use strict';
const assert = require('assert');
require('../js/physics.js');
const { COURT, BALL_R, flight, posAt, velAt, aim, aimOver, clearance, predict, pathPos, judgeServe, judgeRally, serviceBox, fallTime, timeAtZ } = globalThis.PB;
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);

// 1. closed form equals brute-force integration
{
  const f = flight(0, { x: 0, y: 1, z: 6 }, { x: 1, y: 4, z: -12 }, 0.5);
  let p = { ...f.p }, v = { ...f.v }; const h = 1e-5;
  for (let t = 0; t < 0.8 - 1e-9; t += h) {
    p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
    v.x -= f.k * v.x * h; v.z -= f.k * v.z * h; v.y -= (f.g + f.k * v.y) * h;
  }
  const q = posAt(f, 0.8);
  near(q.x, p.x, 1e-3, 'x'); near(q.y, p.y, 1e-3, 'y'); near(q.z, p.z, 1e-3, 'z');
  near(velAt(f, 0.8).y, v.y, 1e-3, 'vy');
}
// 2. the solver lands where asked, for every height, spin and time
for (let i = 0; i < 2000; i++) {
  const r = (a, b) => a + Math.random() * (b - a);
  const p = { x: r(-3, 3), y: r(0.2, 2.2), z: r(1.5, 8) }, tx = r(-3, 3), tz = -r(0.6, 6.7), T = r(0.6, 2), s = r(-1, 1);
  const f = flight(3, p, aim(p, tx, tz, T, s), s);
  const t = fallTime(f, BALL_R), q = posAt(f, t);
  near(t, 3 + T, 2e-3, 'flight time'); near(q.x, tx, 0.02, 'tx'); near(q.z, tz, 0.02, 'tz');
  near(posAt(f, timeAtZ(f, 0)).z, 0, 1e-6, 'net crossing');
}
// 3. aimOver clears the net
for (let i = 0; i < 2000; i++) {
  const r = (a, b) => a + Math.random() * (b - a);
  const p = { x: r(-3, 3), y: r(0.3, 1.2), z: r(1.9, 8) }, tx = r(-3, 3), tz = -r(1, 6.5);
  const a = aimOver(p, tx, tz, 0.5, 0, 0.15, 6);
  assert(clearance(flight(0, p, a.v, 0)) >= 0.15, 'clears');
  const path = predict(flight(0, p, a.v, 0));
  assert(!path.net, 'no net'); near(path.land.p.z, tz, 0.03, 'lands');
}
// 4. a flat ball hits the net, falls on the hitter's side, and is a fault
{
  const p = { x: 0, y: 0.6, z: 6 }, path = predict(flight(0, p, { x: 0, y: 0.5, z: -14 }, 0));
  assert(path.net && path.land.p.z > 0, 'falls back'); assert.equal(judgeRally(path, 1), 'net');
}
// 5. service boxes are cross-court for both ends
assert(serviceBox(1, true).cx < 0 && serviceBox(1, false).cx > 0, 'near end');
assert(serviceBox(-1, true).cx > 0 && serviceBox(-1, false).cx < 0, 'far end');
const serveTo = (x, z) => { const p = { x: 1.2, y: 0.8, z: 7 }; return judgeServe(predict(flight(0, p, aimOver(p, x, z, 1.1, 0, 0.1, 3).v, 0)), 1, true); };
assert.equal(serveTo(-1.5, -5), 'in'); assert.equal(serveTo(1.5, -5), 'wide'); assert.equal(serveTo(-1.5, -7.2), 'long'); assert.equal(serveTo(-1.5, -1.6), 'short');
// 6. the path is continuous across events and ends
{
  const p = { x: 0, y: 0.8, z: 7 }, path = predict(flight(0, p, aim(p, 1, -5, 1.1, 0), 0));
  for (const e of path.events) { const a = pathPos(path, e.t - 1e-5), b = pathPos(path, e.t + 1e-5); near(a.y, b.y, 0.01, 'y'); near(a.z, b.z, 0.05, 'z'); }
  const b1 = path.events.filter(e => e.type === 'bounce'); console.log('bounces at', b1.map(e => e.t.toFixed(2)).join(' '), 'apex after 1st:', posAt(path.segs[1].f, globalThis.PB.apexTime(path.segs[1].f)).y.toFixed(2));
}
// 7. a ball with sidespin bends the way it should and still lands where it was sent
for (let i = 0; i < 1000; i++) {
  const r = (a, b) => a + Math.random() * (b - a), side = r(-1, 1), p = { x: r(-3, 3), y: r(0.3, 1.6), z: r(2, 8) }, tx = r(-2.8, 2.8), tz = -r(2, 6.4), T = r(0.7, 1.5), s = r(-1, 1);
  const f = flight(0, p, aim(p, tx, tz, T, s, side), s, side), q = posAt(f, T), m = posAt(f, timeAtZ(f, (p.z + tz) / 2)), straight = (p.x + tx) / 2;
  near(q.x, tx, 1e-6, 'lands at tx'); near(q.z, tz, 1e-6, 'lands at tz'); near(q.y, BALL_R, 1e-6, 'on the ground');
  if (Math.abs(side) > 0.05) assert.equal(Math.sign(m.x - straight), -Math.sign(side), 'bows out before it bends in');
  if (Math.abs(side) > 0.9 && T > 1) assert(Math.abs(m.x - straight) > 0.7, 'and visibly so: ' + Math.abs(m.x - straight));
  const v0 = velAt(f, 0.5), h = 1e-5, a = posAt(f, 0.5 - h), b = posAt(f, 0.5 + h); near(v0.x, (b.x - a.x) / (2 * h), 1e-4, 'speed matches the path');
}
console.log('physics ok');
