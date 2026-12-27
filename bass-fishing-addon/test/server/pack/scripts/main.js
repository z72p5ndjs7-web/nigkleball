// Plays the add-on from the outside, as anglers would: only items, buttons and what is in the water.
import { world, system, ItemStack, GameMode } from '@minecraft/server';
import { spawnSimulatedPlayer } from '@minecraft/server-gametest';
import { SUITE } from './suite.js';

const LASTS = 34;                             // seconds a fish lives on land
const say = (...a) => console.warn('[T]', ...a), wait = t => new Promise(r => system.runTimeout(r, t));
const FISH = 'bass:largemouth', LURE = 'bass:lure', Y = 120;
const results = {}; const pass = (k, ok, note = '') => { results[k] = ok; say(ok ? 'PASS' : 'FAIL', k, note); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
let dim;
const cmd = c => { try { return dim.runCommand(c).successCount; } catch (e) { say('command failed', c, e.message); return 0; } };

/** A pond 28 long, 9 wide, 5 deep, with a bank to stand on at its west end. */
function pond(i) {
  const z = i * 12, a = `0 ${Y - 1} ${z}`;
  cmd(`fill ${a} 34 ${Y + 5} ${z + 10} stone`); cmd(`fill 6 ${Y} ${z + 1} 33 ${Y + 4} ${z + 9} water`); cmd(`fill 0 ${Y + 6} ${z} 34 ${Y + 12} ${z + 10} air`); cmd(`fill 6 ${Y + 5} ${z + 1} 33 ${Y + 5} ${z + 9} air`);
  return { z: z + 5.5, at: x => ({ x, y: Y + 2, z: z + 5.5 }), stand: { x: 4.5, y: Y + 6, z: z + 5.5 } };
}
function stock(p, x, cm) {
  const f = dim.spawnEntity(FISH, p.at(x)); f.triggerEvent('bass:keep'); system.runTimeout(() => f.setProperty('bass:cm', cm), 2); return f;
}
async function angler(name, p, items) {
  const s = spawnSimulatedPlayer({ dimension: dim, ...p.stand }, name, GameMode.Survival); await wait(10); s.teleport(p.stand, { rotation: { x: 8, y: -90 } });
  items.forEach((id, i) => s.getComponent('minecraft:inventory').container.setItem(i, new ItemStack(id, id === 'bass:rod' ? 1 : 8))); s.selectedSlotIndex = 0; await wait(10);
  s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(10); return s;
}
const lureOf = p => dim.getEntities({ type: LURE }).find(l => Math.abs(l.location.z - p.z) < 6);
const fishIn = p => dim.getEntities({ type: FISH }).filter(f => Math.abs(f.location.z - p.z) < 6);
const catches = s => { const c = s.getComponent('minecraft:inventory').container, out = []; for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it?.typeId.startsWith('bass:catch_')) out.push({ slot: i, id: it.typeId, n: it.getLore().length, name: it.nameTag, item: it }); } return out; };
async function cast(s, hold = 18) { s.useItemInSlot(0); await wait(hold); s.stopUsingItem(); await wait(4); }

/** Works the lure and fights whatever takes it, the way the on-screen prompts say to. */
async function fishFor(s, p, style, limit, log, fight = state => state !== 3 && state !== 5) {
  const had = catches(s).reduce((n, c) => n + c.n, 0), caught = () => catches(s).reduce((n, c) => n + c.n, 0) > had;
  const t0 = system.currentTick, stats = { casts: 0, bite: 0, land: 0, tookBiteAt: 0, states: new Set(), line: [] }; let down = false, landed = false;
  // the game refuses a press that comes right after a release, so keep trying until one is taken
  const hold = on => { if (on && !down) { down = s.useItemInSlot(0); } else if (!on && down) { s.stopUsingItem(); down = false; } };
  while (system.currentTick - t0 < limit) {
    if (caught()) { landed = true; break; }
    let l = lureOf(p); if (!l) { hold(false); await wait(3); if (caught()) { landed = true; break; } if (!lureOf(p)) { stats.casts++; await cast(s); await wait(12); } continue; }
    const f = fishIn(p).find(f => f.getProperty('bass:state') >= 3 && dist(f.location, l.location) < 2.2), t = system.currentTick;
    for (const x of fishIn(p)) stats.states.add(x.getProperty('bass:state'));
    if (f) { if (!stats.bite) { stats.bite = t - t0; say(log, 'hooked', f.getProperty('bass:cm').toFixed(1), 'cm after', stats.bite, 'ticks,', (l.location.x - s.location.x).toFixed(1), 'blocks out'); stats.from = l.location.x - s.location.x; } hold(fight(f.getProperty('bass:state'))); }
    else if (stats.bite) { stats.lost = true; break; }
    else hold(style(t));
    if ((t - t0) % 10 === 0) stats.line.push(`${(l.location.x - s.location.x).toFixed(0)}/${(l.location.y - Y).toFixed(1)}${f ? '*' + f.getProperty('bass:state') : ''}`);
    await wait(1);
  }
  hold(false); stats.total = system.currentTick - t0; stats.fight = stats.bite ? stats.total - stats.bite : 0; return { landed, ...stats, states: [...stats.states] };
}
const POP = t => t % 24 < 4, TWITCH = t => t % 40 < 24, HOP = t => t % 44 < 8;

async function run() {
  dim = world.getDimension('overworld'); cmd('gamerule dodaylightcycle false'); cmd('gamerule domobspawning false'); cmd('gamerule randomtickspeed 0'); cmd('time set 6000'); cmd('weather clear');
  if (SUITE === 'natural') return natural();
  cmd(`tickingarea add 0 ${Y} 0 40 ${Y} 80 bass true`); const ready = () => [0, 20, 40].every(x => [0, 20, 40, 60, 80].every(z => { try { return !!dim.getBlock({ x, y: Y, z }); } catch { return false; } }));
  for (let i = 0; i < 60 && !ready(); i++) await wait(10);
  const P = [0, 1, 2, 3, 4, 5].map(pond); for (const e of [...dim.getEntities({ type: FISH }), ...dim.getEntities({ type: 'minecraft:item' })]) e.remove(); await wait(20);
  const tests = {
    // free fish keep swimming, stay in the water and get a size of their own
    async roam() {
      const p = P[4], w = dim.spawnEntity(FISH, p.at(12)); await wait(5); const f0 = { ...w.location }, size = w.getProperty('bass:cm'); let far = 0, dry = 0, turns = 0, yaw = w.getRotation().y;
      for (let i = 0; i < 200; i++) { await wait(1); far = Math.max(far, dist(w.location, f0)); if (!w.isInWater) dry++; const y = w.getRotation().y; if (Math.abs(y - yaw) > 1) turns++; yaw = y; }
      pass('wild fish gets a size', size >= 15 && size !== 20, size.toFixed(1)); pass('fish swims about on its own', far > 1.5 && dry === 0, `furthest ${far.toFixed(1)}, dry ticks ${dry}, turning ticks ${turns}`); w.remove();
    },
    async minnow() {
      const p = P[0]; for (const x of [12, 15, 18, 21]) stock(p, x, 30); const s = await angler('Minnow', p, ['bass:rod', 'bass:lure_minnow']);
      const r = await fishFor(s, p, TWITCH, 1100, 'minnow'); const c = catches(s);
      pass('minnow lands a 30 cm bass', r.landed, `bite ${r.bite} fight ${r.fight} ticks from ${r.from?.toFixed(1)} blocks, casts ${r.casts}, states ${r.states}`); if (!r.landed) say('minnow trace', r.line.join(' '));
      if (!c.length) return; await wait(20); pass('the caught fish left the water', fishIn(p).length === 3, fishIn(p).length); pass('its slot is selected', s.selectedSlotIndex === c[0].slot, `slot ${c[0].slot} selected ${s.selectedSlotIndex} ${c[0].id} "${c[0].name}"`);
      pass('lure is cleaned up', !lureOf(p));
    },
    async empty() {
      const p = P[1], next = P[2]; stock(next, 10, 30); const s = await angler('Nobody', p, ['bass:rod', 'bass:lure_popper', 'bass:lure_minnow']);
      await cast(s); await wait(70); const l = lureOf(p), q = k => l.getProperty('bass:' + k), a = q('ly') * Math.PI / 180, b = q('lp') * Math.PI / 180, e = s.getHeadLocation(), v = s.getViewDirection(), h = Math.hypot(v.x, v.z), o = l.location;
      const d = { x: o.x - Math.sin(a) * Math.cos(b) * q('ll') - e.x, y: o.y - Math.sin(b) * q('ll') - e.y, z: o.z + Math.cos(a) * Math.cos(b) * q('ll') - e.z }, ahead = d.x * v.x + d.y * v.y + d.z * v.z, right = (-d.x * v.z + d.z * v.x) / h, up = -d.x * v.x * v.y / h + d.y * h - d.z * v.z * v.y / h;
      pass('the line ends at the rod tip', Math.hypot(ahead - 2.99, right + .26, up - .39) < .15, `ahead ${ahead.toFixed(2)} right ${right.toFixed(2)} up ${up.toFixed(2)}`);
      const r = await fishFor(s, p, POP, 640, 'empty'); pass('an empty pond never bites', !r.landed && !r.bite && fishIn(p).length === 0, `casts ${r.casts}, 35 s; line ${r.line.slice(0, 14).join(' ')}`);
    },
    // of many wild fish, few are large and hardly any giant
    async odds() {
      const p = P[2], all = []; for (let i = 0; i < 300; i++) { all.push(dim.spawnEntity(FISH, p.at(9 + (i % 40) / 2))); if (i % 30 === 29) await wait(3); } await wait(5);
      const n = [0, 0, 0, 0]; for (const f of all) { const cm = f.getProperty('bass:cm'); n[cm < 24 ? 0 : cm < 38 ? 1 : cm < 54 ? 2 : 3]++; f.remove(); }
      pass('big fish are rare', n[0] > n[1] && n[1] > n[2] * 2 && n[2] > n[3] && n[3] <= 9, `of 300: ${n.join(', ')}`);
    },
    async popper() {
      const p = P[3]; cmd('time set 6000'); for (const x of [13, 17, 21]) stock(p, x, 62); const s = await angler('Popper', p, ['bass:rod', 'bass:lure_popper']);
      const r = await fishFor(s, p, POP, 1100, 'popper'); pass('popper lands a 62 cm bass', r.landed, `bite ${r.bite} fight ${r.fight} ticks from ${r.from?.toFixed(1)} blocks, casts ${r.casts}, states ${r.states}`); if (!r.landed) say('popper trace', r.line.join(' '));
    },
    async grub() {
      const p = P[5]; for (const x of [12, 16, 20]) stock(p, x, 42); const s = await angler('Grub', p, ['bass:rod', 'bass:lure_grub']);
      const r = await fishFor(s, p, HOP, 1100, 'grub'); pass('grub lands a 42 cm bass', r.landed, `bite ${r.bite} fight ${r.fight} ticks from ${r.from?.toFixed(1)} blocks, casts ${r.casts}, states ${r.states}`); if (!r.landed) say('grub trace', r.line.join(' '));
    },
  };
  const more = {
    // five to a slot, the sixth starts another; then let one go, by sneaking
    async stringer() {
      const p = P[0]; for (let x = 9; x < 21; x += 1.5) stock(p, x, 27 + x % 3); const s = await angler('Stringer', p, ['bass:rod', 'bass:lure_minnow']), t0 = system.currentTick; let lost = 0;
      for (let n = 0; n < 6 && system.currentTick - t0 < 2400;) { s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(6); const r = await fishFor(s, p, TWITCH, 900, 'stringer'); if (r.landed) n++; else lost++; await wait(8); }
      const c = catches(s); pass('five fish to a slot', c.length === 2 && Math.max(...c.map(x => x.n)) === 5 && c.reduce((n, x) => n + x.n, 0) === 6, c.map(x => `${x.n} in slot ${x.slot}`).join(', ') + `, ${system.currentTick - t0} ticks for all, ${lost} lost`);
      const full = c.find(x => x.n === 5); if (!full) return; const before = fishIn(p).length; s.selectedSlotIndex = full.slot; s.lookAtLocation({ x: 9, y: Y + 4.8, z: p.z }); await wait(10); s.isSneaking = true; await wait(3); s.useItemInSlot(full.slot); await wait(3); s.stopUsingItem(); await wait(10);
      const after = catches(s).find(x => x.slot === full.slot); pass('releasing puts a living fish back', after?.n === 4 && fishIn(p).length === before + 1, `slot ${full.n} -> ${after?.n}, pond ${before} -> ${fishIn(p).length}`);
      await wait(60); pass('released fish swims on', fishIn(p).every(f => f.isInWater && f.getProperty('bass:state') === 0), fishIn(p).map(f => f.getProperty('bass:state')).join());
    },
    async eggs() {
      const p = P[5], s = await angler('Eggs', p, ['bass:egg_1', 'bass:egg_2', 'bass:egg_3', 'bass:egg_4']), got = []; s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(8);
      for (let i = 0; i < 4; i++) { const had = new Set(fishIn(p).map(f => f.id)); s.selectedSlotIndex = i; await wait(3); s.useItemInSlot(i); await wait(2); s.stopUsingItem(); await wait(6); got.push(fishIn(p).filter(f => !had.has(f.id)).map(f => f.getProperty('bass:cm'))); }
      const want = [[15, 22], [26, 36], [41, 51], [56, 68]], bag = s.getComponent('minecraft:inventory').container; pass('each egg hatches its own size', got.every((g, i) => g.length === 1 && g[0] >= want[i][0] && g[0] <= want[i][1]), got.map(g => g.map(x => x.toFixed(0)).join('+')).join(', ') + `; eggs left ${[0, 1, 2, 3].map(i => bag.getItem(i)?.amount)}`);
      await wait(40); pass('hatched fish swim', fishIn(p).length === 4 && fishIn(p).every(f => f.isInWater), fishIn(p).length);
    },
    async breeding() {
      const p = P[1]; for (let i = 0; i < 8; i++) stock(p, 8 + i * .8, 36); const s = await angler('Breeder', p, ['bass:feed']); s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(6);
      let fry = [], fed = 0; const t0 = system.currentTick;
      while (system.currentTick - t0 < 1000 && !fry.length) { if (fed < 3 && (system.currentTick - t0) / 60 >= fed) { fed++; s.useItemInSlot(0); await wait(2); s.stopUsingItem(); } await wait(5); fry = fishIn(p).filter(f => f.getProperty('bass:cm') < 15); }
      const left = s.getComponent('minecraft:inventory').container.getItem(0)?.amount; pass('fed adults have young', fry.length >= 2, `${fry.length} fry of ${fry.map(f => f.getProperty('bass:cm').toFixed(1))} cm after ${system.currentTick - t0} ticks; food 8 -> ${left}`);
      if (!fry.length) return; const f = fry[0], a = f.getProperty('bass:cm'); await wait(20); world.setAbsoluteTime(world.getAbsoluteTime() + 72000); await wait(260); pass('young grow with time', f.isValid && f.getProperty('bass:cm') > a + 8, `${a.toFixed(1)} -> ${f.isValid && f.getProperty('bass:cm').toFixed(1)} cm in 3 days`);
    },
    async greedy() {
      const p = P[2]; for (const x of [12, 15, 18, 21]) stock(p, x, 62); const s = await angler('Greedy', p, ['bass:rod', 'bass:lure_minnow']); const r = await fishFor(s, p, TWITCH, 1000, 'greedy', () => true);
      await wait(10); const n = s.getComponent('minecraft:inventory').container.getItem(1)?.amount; pass('never giving line to a big fish snaps it', r.lost && n === 7, `fight ${r.fight} ticks, lures left ${n}, landed ${r.landed}`); await wait(40); pass('the fish that got away is still there', fishIn(p).length === 4, fishIn(p).length);
    },
    async lazy() {
      const p = P[3]; for (const x of [12, 15, 18, 21]) stock(p, x, 45); const s = await angler('Lazy', p, ['bass:rod', 'bass:lure_minnow']); const r = await fishFor(s, p, TWITCH, 1000, 'lazy', () => false);
      pass('never reeling loses the fish', !r.landed && r.bite > 0, `after ${r.fight} ticks`); const l = lureOf(p); s.disconnect(); await wait(10); pass('leaving removes the lure', !lureOf(p), `was there: ${!!l}`);
    },
    async trophy() {
      const p = P[4]; for (const x of [14, 17, 20, 23]) stock(p, x, 64); const s = await angler('Trophy', p, ['bass:rod', 'bass:lure_minnow']); const r = await fishFor(s, p, TWITCH, 1200, 'trophy');
      pass('a 64 cm trophy can be landed', r.landed, `bite ${r.bite}, fight ${r.fight} ticks from ${r.from?.toFixed(1)} blocks, item ${catches(s)[0]?.id}`); if (!r.landed) say('trophy trace', r.line.join(' '));
    },
  };
  const bank = (p, dz = 0) => ({ x: 2.5, y: Y + 6, z: p.z + dz }), ashore = p => fishIn(p).filter(f => !f.isInWater);
  const land = {
    // how long a fish lasts out of the water
    async air() {
      const p = P[0], fish = [-2, 0, 2].map(dz => dim.spawnEntity(FISH, bank(p, dz))), t0 = system.currentTick, died = []; let hurt = 0;
      while (system.currentTick - t0 < 1500 && died.length < 3) { await wait(2); for (const f of fish) { if (!f.isValid || f.getComponent('minecraft:health').currentValue <= 0) { if (!died.some(d => d[0] === f)) died.push([f, system.currentTick - t0]); } else if (!hurt && f.getComponent('minecraft:health').currentValue < 10) hurt = system.currentTick - t0; } }
      const s = died.map(d => d[1] / 20); pass('a fish lasts out of water', s.length === 3 && s.every(x => x > LASTS * .9 && x < LASTS * 1.15), `first hurt ${hurt / 20} s, dead after ${s.join(', ')} s`);
    },
    // laid on the ground, picked up again, still the same fish; a fish in the water stays out of reach
    async handling() {
      const p = P[1], s = await angler('Handler', p, ['bass:rod', 'bass:egg_3', 'bass:egg_2']); s.selectedSlotIndex = 1; s.lookAtLocation({ x: 2.5, y: Y + 6, z: p.z - 1 }); await wait(8); s.useItemInSlot(1); await wait(2); s.stopUsingItem(); await wait(12);
      const f = ashore(p)[0]; pass('an egg used on the ground lays a fish there', ashore(p).length === 1, f && Object.values(f.location).map(v => v.toFixed(1)).join()); if (!f) return;
      const cm = f.getProperty('bass:cm'); s.selectedSlotIndex = 3; await wait(3); s.interactWithEntity(f); await wait(8);
      let c = catches(s); pass('a fish on the ground can be picked up', c.length === 1 && !f.isValid && c[0].name.includes(cm.toFixed(1)) && s.selectedSlotIndex === c[0].slot, `${cm.toFixed(1)} cm -> ${c[0]?.name} in slot ${c[0]?.slot}, selected ${s.selectedSlotIndex}`); if (!c.length) return;
      s.lookAtLocation({ x: 2.5, y: Y + 6, z: p.z + 1 }); await wait(8); s.isSneaking = true; await wait(3); s.useItemInSlot(c[0].slot); await wait(3); s.stopUsingItem(); s.isSneaking = false; await wait(15);
      const g = ashore(p)[0]; pass('a held fish can be laid on the ground', !catches(s).length && ashore(p).length === 1 && Math.abs(g.getProperty('bass:cm') - cm) < .1, `${ashore(p).length} on the ground, ${g?.getProperty('bass:cm').toFixed(1)} cm`); if (!g) return;
      s.interactWithEntity(g); await wait(10); c = catches(s); pass('and picked up again', c.length === 1 && c[0].n === 1 && !fishIn(p).length, `${c[0]?.name}`);
      s.selectedSlotIndex = 2; s.lookAtLocation({ x: 8, y: Y + 4.8, z: p.z }); await wait(8); s.useItemInSlot(2); await wait(2); s.stopUsingItem(); await wait(10); const w = fishIn(p)[0]; if (w) s.interactWithEntity(w); await wait(8); pass('a fish in the water cannot be grabbed', !!w?.isValid && catches(s)[0]?.n === 1, `${fishIn(p).length} still swimming`);
      cmd('time set 6000'); s.selectedSlotIndex = 0; s.interactWithEntity(dim.spawnEntity(FISH, bank(p, 1))); await wait(12); pass('picking up with the rod in hand does not cast', catches(s)[0]?.n === 2 && !lureOf(p), `${catches(s)[0]?.n} on the stringer`);
    },
    // people scare fish, and the bigger the fish the faster it gets away; sneaking up on one works
    async shy() {
      const p = P[4], s = await angler('Walker', p, []), top = [], far = []; const here = { x: 12, y: Y + 2.5, z: p.z };
      const meet = async (cm, ticks) => {
        const f = stock(p, 28, cm); await wait(8); f.teleport({ x: 13.8, y: Y + 2, z: p.z }); s.teleport(here); let last = f.location, fast = 0, ran = 0;
        for (let i = 0; i < ticks; i++) { await wait(1); const q = f.location, v = Math.hypot(q.x - last.x, q.z - last.z); last = q; if (i > 1) fast = Math.max(fast, v); if (f.getProperty('bass:state') === 3) ran++; }
        const gone = Math.hypot(last.x - s.location.x, last.z - s.location.z); f.remove(); s.teleport(p.stand); await wait(6); return { fast, gone, ran };
      };
      for (const cm of [18, 30, 45, 62]) { const m = await meet(cm, 30); top.push(m.fast); far.push(m.gone); }
      pass('the bigger the fish, the faster it flees', top.every((v, i) => v > .1 && (!i || v > top[i - 1] * 1.2)), `blocks per tick ${top.map(v => v.toFixed(2))}, away after 1.5 s ${far.map(v => v.toFixed(1))}`);
      s.isSneaking = true; await wait(8); here.x = 11.6; const m = await meet(45, 12); s.isSneaking = false; pass('sneaking does not scare it', m.ran === 0, `ran ${m.ran} of 12 ticks`);
    },
    // the hand net takes a fish out of the water, and only one that is in front of it
    async net() {
      const p = P[3]; stock(p, 7.5, 30); const s = await angler('Netter', p, ['bass:net']); let tries = 0; const far = stock(p, 28, 30);
      const dip = async at => { s.lookAtLocation(at); await wait(3); s.useItemInSlot(0); await wait(3); s.stopUsingItem(); await wait(9); };
      await dip({ x: 14, y: Y + 9, z: p.z }); pass('an empty dip catches nothing', !catches(s).length && fishIn(p).length === 2);
      for (; tries < 40 && !catches(s).length; tries++) { const f = fishIn(p).find(f => f.id !== far.id); if (!f) break; if (tries % 5 === 0) f.teleport({ x: 7.5, y: Y + 4.2, z: p.z }); await wait(1); await dip(f.location); }
      pass('the net scoops a swimming fish', catches(s)[0]?.n === 1 && fishIn(p).length === 1 && s.selectedSlotIndex === 0, `${tries} dips, ${catches(s)[0]?.name}`);
      const g = dim.spawnEntity(FISH, { ...bank(p, 1), x: 3 }); await wait(10); await dip(g.location); pass('and one lying on the ground', catches(s)[0]?.n === 2, `${catches(s)[0]?.n} on the stringer`);
    },
    // a hooked fish that ends up on the bank is landed, not stuck
    async beached() {
      const p = P[2]; for (const x of [9, 12, 15]) stock(p, x, 62); const s = await angler('Bank', p, ['bass:rod', 'bass:lure_minnow']); let moved = 0;
      const r = await fishFor(s, p, TWITCH, 1000, 'beached', state => { if (!moved) { const f = fishIn(p).find(f => f.getProperty('bass:state') >= 3); if (f) { moved = system.currentTick; f.teleport({ x: 1.5, y: Y + 7, z: p.z + 3 }); } } return state !== 3; });
      pass('a fish that jumps ashore is landed', r.landed && r.fight < 80, `fight ${r.fight} ticks`);
    },
  };
  await Promise.all(Object.entries({ fishing: tests, keeping: more, land }[SUITE.split('/')[0]]).filter(([k]) => !SUITE.includes('/') || SUITE.endsWith('/' + k)).map(([k, f]) => f().catch(e => pass(k, false, e + ' ' + e.stack))));
  say('DONE', JSON.stringify(Object.fromEntries(Object.entries(results).filter(([, v]) => typeof v === 'boolean'))));
}
/** Waits by real rivers, swamps and lakes for bass to turn up. run.py finds the places with /locate. */
async function natural() {
  cmd('gamerule domobspawning true'); const seen = {}, places = await new Promise(r => { const got = []; system.afterEvents.scriptEventReceive.subscribe(e => { if (e.id !== 'bass:goto') return; if (e.message === 'end') r(got); else got.push(e.message.split(' ')); }); say('READY'); });
  await Promise.all(places.map(async ([name, x, z], k) => {
    const at = { x: +x, y: 74, z: +z }; cmd(`tickingarea add circle ${at.x} 64 ${at.z} 3 n${k} true`); await wait(60);
    let g; for (let i = 0; i < 30 && !g; i++) { try { g = dim.getTopmostBlock({ x: at.x + 26, z: at.z }); } catch { await wait(10); } }
    if (g && name !== 'minecraft:river') { const y = g.location.y; cmd(`fill ${at.x + 16} ${y + 1} ${at.z - 10} ${at.x + 36} ${y + 14} ${at.z + 10} air`); cmd(`fill ${at.x + 16} ${y - 4} ${at.z - 10} ${at.x + 36} ${y - 4} ${at.z + 10} dirt`); cmd(`fill ${at.x + 16} ${y - 3} ${at.z - 10} ${at.x + 36} ${y} ${at.z + 10} water`); at.y = y + 6; }
    const s = spawnSimulatedPlayer({ dimension: dim, ...at }, 'Walker' + k, GameMode.Creative); s.fly(); let n = 0, t = system.currentTick; const here = () => dim.getEntities({ type: FISH }).filter(f => Math.hypot(f.location.x - at.x, f.location.z - at.z) < 90);
    while (!n && system.currentTick - t < 900) { await wait(10); n = here().length; } await wait(40); const all = here(); seen[name] = all.length;
    say(name, x, z, `${all.length} bass after ${system.currentTick - t} ticks:`, all.map(f => `${f.getProperty('bass:cm').toFixed(1)} cm${f.isInWater ? '' : ' (dry)'}`).join(', '));
  }));
  pass('bass spawn by themselves in fresh water', Object.values(seen).every(Boolean), JSON.stringify(seen)); say('DONE');
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch(e => say('CRASH', e, e.stack)), 20));
