'use strict';
const assert = require('assert');
require('../js/clubs.js'); require('../js/words.js'); require('../js/flight.js');
const PB = globalThis.PB, { YD, MPH } = PB, yd = m => m / YD;
const hit = (id, o = {}) => { const c = PB.clubOf(id), L = PB.launch(c, { speed: c.mph * MPH * (o.power || 1), ...o }); return { L, F: PB.fly(L, { putter: c.kind === 'putter' }) }; };

/* TrackMan's PGA Tour averages: carry and height in yards, landing angle */
const TOUR = { '1w': [275, 32, 38], '3w': [243, 30, 43], '5w': [230, 31, 47], '3h': [225, 29, 47], '3i': [212, 27, 46], '4i': [203, 28, 48], '5i': [194, 31, 49], '6i': [183, 30, 50], '7i': [172, 32, 50], '8i': [160, 31, 50], '9i': [148, 30, 51], pw: [136, 29, 52] };
let worst = 0;
for (const [id, [carry, high, land]] of Object.entries(TOUR)) {
  const { F } = hit(id), off = yd(F.carry) / carry - 1; worst = Math.max(worst, Math.abs(off));
  assert(Math.abs(off) < 0.04, `${id} carries ${yd(F.carry).toFixed(0)}, tour ${carry}`); assert(Math.abs(yd(F.apex) - high) < 4, id + ' height'); assert(Math.abs(F.land - land) < 7, id + ' landing angle');
  assert(F.total > F.carry && yd(F.total - F.carry) < 30, id + ' rolls a sensible way');
}
console.log('carry against the tour: worst', (worst * 100).toFixed(1) + '%');
const far = PB.CLUBS.filter(c => c.kind === 'iron' || c.kind === 'wedge').map(c => hit(c.id).F.carry); for (let i = 1; i < far.length; i++) assert(far[i] < far[i - 1], 'more loft, less carry');
for (const c of PB.CLUBS) { let last = 0; for (const power of [0.2, 0.5, 0.8, 1, 1.15]) { const { F } = hit(c.id, { power }); assert(F.total > last, c.id + ' harder goes further'); last = F.total; assert(F.path.every(Number.isFinite) && F.time < 39, c.id); assert(Math.abs(F.side) < 0.01, c.id + ' square is straight'); } }
/* face and path */
for (const id of ['1w', '7i', 'sw']) {
  const open = hit(id, { face: 5 }), shut = hit(id, { face: -5 }), push = hit(id, { face: 4, path: 4 });
  assert(open.F.side > 3 && open.L.axis > 0 && Math.abs(open.F.side + shut.F.side) < 0.01, id + ' mirror'); assert(Math.abs(push.L.axis) < 0.01 && push.F.side > 0, id + ' a push flies straight, off to the right');
  const draw = hit(id, { face: 2, path: 5 }), mid = PB.flyAt(draw.F.path, draw.F.hang * 0.25); assert(draw.L.axis < 0 && mid[0] > 0, id + ' a draw starts right and bends left');
}
assert.equal(PB.shape(hit('7i', { face: 5 }).L, 0, 1), 'พุช เฟด'); assert.equal(PB.shape(hit('7i', { face: -5 }).L, 0, -1), 'พุช เฟด'); assert.equal(PB.shape(hit('7i').L), 'ตรง');
assert(hit('7i', { loft: 6 }).F.apex > hit('7i').F.apex && hit('7i', { loft: -8 }).F.apex < hit('7i').F.apex);
/* a putt */
for (const [v, lo, hi] of [[1.2, 2, 4], [2.5, 9, 16]]) { const { F, L } = hit('pt', { speed: v }); assert(F.total > lo && F.total < hi, `putt ${v} m/s rolls ${F.total.toFixed(1)} m`); assert.equal(L.up, 0); }
/* nonsense in, a ball that still lands */
for (const o of [{ face: 90, path: -90, loft: 60, aoa: 60 }, { speed: 0 }, { loft: -60 }, { speed: 75, face: 40 }]) { const { F } = hit('7i', o); assert(F.path.every(Number.isFinite) && F.time < 41); }
console.log('flight ok');
