// Runs the school in ponds made of numbers and checks what it does. usage: node test/school.mjs
import { columnOf, School, RULES, SWIM, FEED, GRAZE } from '../behavior_pack/scripts/school.js';
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647; let bad = 0;
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'pass' : 'FAIL', name, note); };
function pond(wet, deep = 3) { const top = deep - .12; return { wet: (x, y, z) => y >= 0 && y < deep && wet(Math.floor(x), Math.floor(z)), column: (x, y, z) => y >= 0 && y < deep && wet(Math.floor(x), Math.floor(z)) ? { top, floor: 0 } : undefined }; }
function run(name, wet, { n = 8, deep = 3, ticks = 24000, at = [0, 0], food = false, seed = 7, len = i => .35 + .1 * (i % 9), still = false } = {}) {
  const random = seeded(seed), water = pond(wet, deep), foods = [], eaten = [], sips = []; const s = new School(water, { random, foods, on: { eat: f => eaten.push(f), sip: f => sips.push(f) } }), R = { apart: {}, homes: new Set(), dry: 0, out: 0, circling: 0, grazes: 0, wide: 0, samples: 0, fast: 0, spin: 0, moves: 0, stays: [], eaten, close: 0 };
  for (let i = 0; i < n; i++) s.add({ x: at[0] + .5 + random() * .8, y: deep - .8, z: at[1] + .5 + random() * .8, yaw: random() * 360 - 180, len: len(i) });
  let was, since = 0, settled = 0;
  for (let t = 1; t <= ticks; t++) {
    if (food && t % 2400 === 600) foods.push({ x: s.middle.x, z: s.middle.z, y: deep - .12, pellets: [...Array(10)].map((_, i) => ({ x: s.middle.x + Math.cos(i * 2.4) * .3 * Math.sqrt(i), z: s.middle.z + Math.sin(i * 2.4) * .3 * Math.sqrt(i) })).filter(p => wet(Math.floor(p.x), Math.floor(p.z))), t }); for (const q of foods) if (t - q.t > 900 || q.pellets.every(p => p.gone)) q.gone = true; for (let i = foods.length; i--;) if (foods[i].gone) foods.splice(i, 1);
    s.tick(t); if (s.home) { const k = s.home.x + ',' + s.home.z; if (k !== was) { if (was) { R.moves++; R.stays.push(t - since); } was = k; R.homes.add(k); } if (s.way) { settled = t; since = t; } }
    for (const f of s.fish) {
      const act = f.act; const nx = f.x + f.vx, ny = f.y + f.vy, nz = f.z + f.vz; if (water.wet(nx, Math.max(ny, 0) + .1, nz)) { f.x = nx; f.z = nz; } else { R.dry++; const h = Math.max(ny, 0) + .1; if (water.wet(nx, h, f.z)) f.x = nx; else if (water.wet(f.x, h, nz)) f.z = nz; }        // along the bank, as in the game
      f.y = Math.max(0, ny);
      R.fast = Math.max(R.fast, Math.hypot(f.vx, f.vy, f.vz)); R.spin = Math.max(R.spin, Math.abs(f.spin)); if (act === GRAZE && f.was !== GRAZE) R.grazes++; f.was = act;
      if (s.home && !s.way && t - settled > 200) { R.samples++; if (Math.abs(f.x - s.home.x) <= RULES.area && Math.abs(f.z - s.home.z) <= RULES.area) R.circling++; }
    }
    if (n > 2 && t % 20 === 0 && s.cells && !(food && s.foods.length)) { const m = s.middle, d = s.fish.reduce((a, f) => a + Math.hypot(f.x - m.x, f.z - m.z), 0) / n, kind = s.way ? t < s.wait ? '' : 'moving' : t - settled > 200 ? s.loose ? 'loose' : 'circling' : ''; if (kind) { const q = R.apart[kind] ??= [0, 0, 0]; q[0]++; q[1] += d; q[2] += s.fish.reduce((a, f) => a + Math.min(...s.fish.filter(o => o !== f).map(o => Math.hypot(o.x - f.x, o.z - f.z))), 0) / n; } }
    if (t % 20 === 0) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const a = s.fish[i], b = s.fish[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < .12 * (a.len + b.len) && Math.abs(a.y - b.y) < .1 * (a.len + b.len)) R.close++; }
  }
  R.inside = R.circling / Math.max(1, R.samples); return R;
}
const lake = (x, z) => Math.hypot(x / 14, z / 10) < 1, tiny = (x, z) => x >= 0 && x < 4 && z >= 0 && z < 4, bent = (x, z) => (x >= 0 && x < 20 && z >= 0 && z < 6) || (x >= 14 && x < 20 && z >= 0 && z < 20), rocky = (x, z) => lake(x, z) && !(x % 5 === 0 && z % 5 === 0 && x);
const all = {};
for (const [name, wet, o] of [['lake', lake, {}], ['lake with food', lake, { food: true }], ['shallow lake', lake, { deep: 1 }], ['bent pond', bent, { at: [3, 2] }], ['rocky lake', rocky, { at: [1, 1] }], ['crowd', lake, { n: 24 }], ['one fry', lake, { n: 1, len: () => .2 }], ['fry with food', lake, { n: 4, len: () => .2, food: true }], ['grown ones with food', lake, { n: 4, len: () => 1.2, food: true }], ['tiny pond', tiny, { n: 4, at: [1, 1], food: true }]]) {
  const r = run(name, wet, o), minutes = (o?.ticks ?? 24000) / 1200; console.log(`-- ${name}: ${r.moves} moves, ${r.homes.size} spots, ${(r.inside * 100).toFixed(1)}% of the time inside 7x7, ${r.grazes} turns at the bottom in ${minutes} min, ${r.eaten.length} pellets, bumps into the bank ${r.dry}, touching ${r.close}, top speed ${r.fast.toFixed(3)}, turn ${r.spin.toFixed(1)}`);
  console.log('  ', Object.entries(r.apart).map(([k, [c, d, e]]) => `${k} ${c} s: ${(d / c).toFixed(2)} from the middle, ${(e / c).toFixed(2)} to the next fish`).join('; '));
  const mean = (k, i) => r.apart[k][i] / r.apart[k][0]; if (r.apart.moving) { for (const k of ['loose', 'circling']) for (let i = 0; i < 3; i++) (all[k] ??= [0, 0, 0])[i] += r.apart[k]?.[i] ?? 0; ok('spreads out', mean('loose', 1) > 1.75, mean('loose', 1).toFixed(2)); ok('gathers to move on', mean('moving', 1) < .65 * mean('loose', 1)); }
  if (name !== 'tiny pond') { ok('moves on', r.moves >= 8, r.moves); ok('stays differ', new Set(r.stays.map(x => Math.round(x / 50))).size > 3); ok('circles inside 7x7', r.inside > .97, r.inside.toFixed(3)); } else ok('stays put in a small pond', r.inside > .97);
  ok('keeps off the bank', r.dry < 24000 * .002 * (o?.n ?? 8), r.dry); ok('feeds off the bottom, but seldom', r.grazes > 0 && r.grazes < .6 * minutes * (o?.n ?? 8), r.grazes); if (o?.food) ok('eats', r.eaten.length >= 40, r.eaten.length);
}
// a school circles for a minute or so in twenty, too little to compare within one run
{ const m = (k, i) => all[k][i] / all[k][0]; ok('circling they are closer together than spread out', m('loose', 1) > 1.25 * m('circling', 1) && m('loose', 2) > 1.25 * m('circling', 2), `${m('circling', 1).toFixed(2)} against ${m('loose', 1).toFixed(2)} from the middle, ${m('circling', 2).toFixed(2)} against ${m('loose', 2).toFixed(2)} to the next fish`); }
// rings on the water: fry must be right at the surface, grown ones only in the top block, and neither makes many
for (const [name, len] of [['fry', .2], ['middling koi', .7], ['grown koi', 1.2]]) {
  const random = seeded(9), rings = [], s = new School(pond(lake), { random, on: { ripple: f => rings.push(3 - .12 - f.y) } }); let n = 0, high = 0; for (let i = 0; i < 8; i++) s.add({ x: random() * 2 - 1, y: 2, z: random() * 2 - 1, yaw: random() * 360 - 180, len });
  for (let t = 1; t <= 36000; t++) { s.tick(t); for (const f of s.fish) { f.x += f.vx; f.y = Math.max(0, f.y + f.vy); f.z += f.vz; n++; if (3 - .12 - f.y < .88) high++; } }
  const limit = len === .2 ? .14 : len === 1.2 ? .88 : .51, each = rings.length / 8 / 30; ok(`${name} stir the water from near enough, now and then`, Math.max(...rings) <= limit && each > .1 && each < 4, `${each.toFixed(2)} a minute each, from ${Math.min(...rings).toFixed(2)} to ${Math.max(...rings).toFixed(2)} below the surface; in the top block ${(high / n * 100).toFixed(0)}% of the time`);
}
{ const s = new School(pond(lake), { random: seeded(11) }); let n = 0; for (let i = 0; i < 5000; i++) { s.mood(); if (!s.loose) n++; } ok('circles one time in five', Math.abs(n / 5000 - .2) < .02, n / 5000); }
// someone wades into the middle of the school, or stands on the bank
for (const wading of [true, false]) {
  const random = seeded(5), people = [], s = new School(pond(lake), { random, people }), at = { x: 0, y: 1.6, z: 0 }; for (let i = 0; i < 8; i++) s.add({ x: random() * 2 - 1, y: 2, z: random() * 2 - 1, yaw: random() * 360 - 180, len: .3 + .1 * i }); let close = 0, n = 0, most = 0, darts = 0;
  for (let t = 1; t < 2400; t++) {
    if (t === 200 && wading) people.push(at); if (t > 200 && s.home && t % 200 === 0) Object.assign(at, { x: s.home.x + 2, z: s.home.z }); s.tick(t);
    for (const f of s.fish) { f.x += f.vx; f.z += f.vz; f.y += f.vy; if (t > 260) { n++; if (t < f.dart) darts++; if (Math.hypot(f.x - at.x, f.z - at.z) < .5) close++; most = Math.max(most, Math.hypot(f.x - s.middle.x, f.z - s.middle.z)); } }
  }
  if (wading) { ok('shies from someone in the water', darts > 0 && close / n < .01, `${(100 * darts / n).toFixed(1)}% of the time darting, ${(100 * close / n).toFixed(2)}% right beside them`); ok('but only a little way', most < 8 && darts / n < .25, most.toFixed(1)); } else ok('not from someone on land', !darts);
}
// the food that does not fill them
{ const w = pond(lake), foods = [], random = seeded(3); let eaten = 0; const s = new School(w, { random, foods, on: { eat: () => eaten++ } }), lay = (t, fills) => foods.splice(0, 9, { x: s.middle.x, z: s.middle.z, y: 3 - .12, fills, pellets: [...Array(10)].map((_, i) => ({ x: s.middle.x + Math.cos(i * 2.4) * .3 * Math.sqrt(i), z: s.middle.z + Math.sin(i * 2.4) * .3 * Math.sqrt(i) })) });
  for (const f of [0, 1]) s.add({ x: f * .5, y: 2, z: 0, yaw: 0, len: .6 }); const feast = (fills, from) => { eaten = 0; for (let t = from; t < from + 1000; t++) { if (!foods.length || foods[0].pellets.every(p => p.gone)) lay(t, fills); s.tick(t); for (const f of s.fish) { f.x += f.vx; f.y += f.vy; f.z += f.vz; } } foods.length = 0; return eaten; };
  const a = feast(true, 1), b = feast(false, 1100); ok('two fish are full after twelve pellets', a === 12, a); ok('but still eat the food that does not fill', b > 30, b); }
{ const w = pond(lake); ok('fry right under the surface is still in the water', !!columnOf(w, { x: .5, y: 3 - .12 - .06, z: .5 })); ok('a fish on the floor is too', !!columnOf(w, { x: .5, y: -.01, z: .5 })); ok('one on the bank is not', !columnOf(w, { x: 40.5, y: 1, z: .5 })); }
process.exit(bad ? 1 : 0);
