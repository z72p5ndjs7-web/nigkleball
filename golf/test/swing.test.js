'use strict';
const assert = require('assert');
require('../../js/motion.js'); require('../js/clubs.js'); require('../js/swing.js');
const { MotionReader, ClubTracker, clubOf } = globalThis.PB;
const { simulate } = require('./swing-sim.js');

function run(name, o = {}) {
  const club = clubOf(o.club || '7i'), hits = [], states = [];
  const tr = new ClubTracker({ onHit: h => hits.push(h), onState: s => states.push(s) });
  tr.setClub(club); tr.setHand(o.hand || 1);
  const rd = new MotionReader({ ios: o.platform !== 'android', onSample: s => tr.push(s, s.t - rd.tq > 0.5 ? s.t : rd.tq) });
  const sim = simulate(name, { lie: club.lie, ...o });
  for (const s of sim.samples) { if (!o.noOrientation) rd.orientation(s.orientation, s.t); rd.motion(s.motion, s.t); }
  return { hits, states, truth: sim.truth, tr };
}
const worst = { face: 0, path: 0, loft: 0, rate: 0, t: 0 }; let n = 0;
for (const platform of ['ios', 'android']) for (const hand of [1, -1]) for (const heading of [0, 75, -150]) for (const grip of [[0, 0], [25, 6], [90, -8], [180, 0]])
  for (const [name, powers] of [['full', [0.8, 1, 1.3]], ['half', [0.8, 1.2]], ['chip', [0.8, 1.2]]]) {
    let last = 0;
    for (const power of powers) for (const err of [{}, { face: 6 }, { face: -8, path: 4 }, { path: -6, loft: 5 }]) {
      const id = `${platform} hand ${hand} @${heading} grip ${grip} ${name} x${power} ${JSON.stringify(err)}`;
      const r = run(name, { platform, hand, heading, grip, power, err, seed: ++n });
      assert.equal(r.hits.length, 1, id + ': ' + r.hits.length + ' hits ' + r.states);
      const h = r.hits[0], T = r.truth;
      // The aim is read off the shaft, so a phone tilted in the hands turns face and path together; what bends the ball is the difference.
      const off = Math.abs((h.face - h.path) - (T.face - T.path)), all = Math.max(Math.abs(h.face - T.face), Math.abs(h.path - T.path));
      worst.face = Math.max(worst.face, off); worst.path = Math.max(worst.path, all); worst.loft = Math.max(worst.loft, Math.abs(h.loft - T.loft)); worst.t = Math.max(worst.t, Math.abs(h.at - T.t) * 1000); worst.rate = Math.max(worst.rate, Math.abs(h.rate / T.rate - 1) * 100);
      if (!err.face && !err.path && !err.loft) { assert(h.speed > last, id + ': harder swings are faster'); last = h.speed; }
    }
  }
console.log(n, 'swings. worst: face against path', worst.face.toFixed(1) + '°, either alone', worst.path.toFixed(1) + '°, loft', worst.loft.toFixed(1) + '°, speed', worst.rate.toFixed(1) + '%, timing', worst.t.toFixed(1), 'ms');
for (const p of [0.7, 1, 1.5]) { const r = run('putt', { club: 'pt', power: p }); assert.equal(r.hits.length, 1, 'putt'); console.log('putt x' + p, r.hits[0].speed.toFixed(2), 'm/s', 'face', r.hits[0].face.toFixed(1)); }
for (const k of ['waggle', 'look', 'still']) for (const club of ['7i', '1w']) { const r = run(k, { club, heading: 20 }); assert.equal(r.hits.length, 0, k + ' is not a swing'); assert(r.states.includes('ready')); assert.equal(r.tr.state, 'ready', k + ' ends ready'); }
for (const k of ['read', 'table']) for (const hand of [1, -1]) { const r = run(k, { hand }); assert.equal(r.hits.length, 0, k); assert.equal(r.tr.state, 'seek', k + ' frees the buttons'); }
for (const hand of [1, -1]) assert.equal(run('pause', { hand }).hits.length, 1, 'a two second pause at the top still counts');
{ const r = run('full', { noOrientation: true }); assert.equal(r.hits.length, 1, 'without orientation events'); console.log('own fusion: face', r.hits[0].face.toFixed(1), 'true', r.truth.face.toFixed(1)); }
{ const r = run('full', {}); const h = r.hits[0]; console.log('full:', JSON.stringify(h, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), 'true', JSON.stringify(r.truth, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), r.states.join(' ')); assert(h.back > 200 && h.back < 250); assert(Math.abs(h.tempo[0] - 0.9) < 0.25); }
console.log('swing ok');
