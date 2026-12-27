// Plays the add-on from the outside, as anglers would: only items, buttons and what is in the water.
import { world, system, ItemStack, GameMode } from '@minecraft/server';
import { spawnSimulatedPlayer } from '@minecraft/server-gametest';
import { SUITE } from './suite.js';

const LASTS = 34;                             // seconds a fish lives on land
const say = (...a) => console.warn('[T]', ...a), wait = t => new Promise(r => system.runTimeout(r, t));
const FISH = 'bass:largemouth', SB = 'bass:smallmouth', RT = 'bass:trout', ANY = { families: ['bass_fish'] }, LURE = 'bass:lure', Y = 120;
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
function stock(p, x, cm, type = FISH) {
  const f = dim.spawnEntity(type, p.at(x)); f.triggerEvent('bass:keep'); system.runTimeout(() => f.setProperty('bass:cm', cm), 2); return f;
}
async function angler(name, p, items) {
  const s = spawnSimulatedPlayer({ dimension: dim, ...p.stand }, name, GameMode.Survival); await wait(10); s.teleport(p.stand, { rotation: { x: 8, y: -90 } });
  items.forEach((id, i) => s.getComponent('minecraft:inventory').container.setItem(i, new ItemStack(id, id === 'bass:rod' ? 1 : 8))); s.selectedSlotIndex = 0; await wait(10);
  s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(10); return s;
}
const lureOf = p => dim.getEntities({ type: LURE }).find(l => Math.abs(l.location.z - p.z) < 6);
const fishIn = p => dim.getEntities(ANY).filter(f => Math.abs(f.location.z - p.z) < 6);
const catches = s => { const c = s.getComponent('minecraft:inventory').container, out = []; for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (/^bass:(smallmouth_|trout_)?catch_/.test(it?.typeId)) out.push({ slot: i, id: it.typeId, n: it.getLore().length, name: it.nameTag, item: it }); } return out; };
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
    const f = fishIn(p).find(f => (stats.bite ? [3, 4, 5] : [4]).includes(f.getProperty('bass:state')) && dist(f.location, l.location) < 2.2), t = system.currentTick;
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
  cmd(`tickingarea add 0 ${Y} 0 40 ${Y} 110 bass110 true`); const ready = () => [0, 20, 40].every(x => [0, 20, 40, 60, 80, 105].every(z => { try { return !!dim.getBlock({ x, y: Y, z }); } catch { return false; } }));
  for (let i = 0; i < 60 && !ready(); i++) await wait(10);
  const P = [0, 1, 2, 3, 4, 5].map(pond); for (const e of [...dim.getEntities(ANY), ...dim.getEntities({ type: 'minecraft:item' })]) e.remove(); await wait(20);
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
      // out of the water, on a rock standing in the pool: only a fish within a block minds
      for (let y = 0; y < 5; y++) dim.setBlockType({ x: 12, y: Y + y, z: p.z }, 'minecraft:stone');
      const top_ = { x: 12.5, y: Y + 5, z: p.z + .5 }, ashore = async off => {
        s.teleport(top_); await wait(10); const f = stock(p, 28, 45); f.teleport({ x: 12.5 + off, y: Y + 4.2, z: p.z + .5 }); let ran = 0, closest = 9;
        for (let i = 0; i < 14; i++) { await wait(1); s.teleport({ ...top_, x: 12.5 + (i % 6 < 3 ? .0 : .3) }); if (f.getProperty('bass:state') === 3) ran++; else closest = Math.min(closest, Math.hypot(f.location.x - s.location.x, f.location.z - s.location.z)); }
        const wet = s.isInWater; f.remove(); return { ran, wet, closest };
      };
      const a = await ashore(2.2), b = await ashore(.9);
      pass('from dry land, a fish two blocks off is not scared', a.ran === 0 && !a.wet, `ran ${a.ran} of 14 ticks, closest ${a.closest.toFixed(1)}, in water ${a.wet}`);
      pass('from dry land, a fish within a block is', b.ran > 0 && !b.wet, `ran ${b.ran} of 14 ticks`);
      for (let y = 0; y < 5; y++) dim.setBlockType({ x: 12, y: Y + y, z: p.z }, 'minecraft:water');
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
  if (SUITE.startsWith('habits')) { const s = spawnSimulatedPlayer({ dimension: dim, x: 38, y: Y + 12, z: 50 }, 'Onlooker', GameMode.Spectator); await wait(10); s.fly(); }          // fish only stir where there are players
  const near = (f, x, z) => Math.hypot(f.location.x - x, f.location.z - z), avg = a => a.reduce((n, x) => n + x, 0) / a.length;
  /** Watches fish for a while: how much of the time each hangs still, and whatever else `look` reports. */
  async function watch(fish, ticks, look) {
    const was = fish.map(f => ({ ...f.location })), rows = fish.map(() => []); let still = 0, n = 0;
    for (let i = 0; i < ticks; i += 5) { await wait(5); fish.forEach((f, k) => { if (!f.isValid) return; const q = f.location; n++; if (dist(q, was[k]) < .05) still++; was[k] = { ...q }; rows[k].push(look(f)); }); }
    return { still: still / n, rows, all: rows.flat() };
  }
  const pct = x => (x * 100).toFixed(0) + '%', part = (a, ok) => a.filter(ok).length / a.length;
  const habits = {
    // both bass move in among a bed of weeds and mostly hang there; smallmouth stay low
    async weeds() {
      const p = P[0]; for (let x = 20; x < 23; x++) for (let z = -1; z < 2; z++) cmd(`setblock ${x} ${Y} ${Math.floor(p.z) + z} seagrass`);
      const fish = [[12, FISH], [13, FISH], [14, SB], [15, SB]].map(([x, t]) => stock(p, x, 32, t)); await wait(400);
      const w = await watch(fish, 900, f => ({ d: near(f, 21.5, p.z), y: f.location.y - Y, sb: f.typeId === SB }));
      pass('bass gather at a weed bed', part(w.all, r => r.d < 4.6) > .8, `${pct(part(w.all, r => r.d < 4.6))} of the time beside it, furthest ${Math.max(...w.all.map(r => r.d)).toFixed(1)}; ` + w.rows.map(r => r.filter((_, i) => i % 9 === 0).map(q => q.d.toFixed(0)).join(' ')).join(' | '));
      pass('and mostly hang still', w.still > .55 && w.still < .98, `still ${pct(w.still)}`);
      const lb = w.all.filter(r => !r.sb), sb = w.all.filter(r => r.sb); pass('smallmouth stay deep', avg(sb.map(r => r.y)) < avg(lb.map(r => r.y)) && part(sb, r => r.y > 3) < .1, `height off the floor: largemouth ${avg(lb.map(r => r.y)).toFixed(1)}, smallmouth ${avg(sb.map(r => r.y)).toFixed(1)}`);
    },
    // a single wooden post is a place to be, within 5 by 5 of it, with short trips out
    async post() {
      const p = P[1], z = Math.floor(p.z); cmd(`fill 22 ${Y} ${z} 22 ${Y + 5} ${z} oak_log`); const fish = [[13, FISH], [15, SB], [17, FISH]].map(([x, t]) => stock(p, x, 32, t)); await wait(400);
      const w = await watch(fish, 900, f => ({ x: f.location.x, z: f.location.z, d: Math.max(Math.abs(f.location.x - 22.5), Math.abs(f.location.z - p.z)) }));
      pass('bass hang around a post', part(w.all, r => r.d < 3.6) > .85, `${pct(part(w.all, r => r.d < 3.6))} of the time within reach, still ${pct(w.still)}`);
      const span = r => Math.max(...r.map(q => Math.hypot(q.x - r[0].x, q.z - r[0].z))); pass('and take trips out and back', w.rows.every(r => span(r) > 1.2), w.rows.map(r => `${span(r).toFixed(1)} away, ${Math.min(...r.map(q => q.d)).toFixed(1)}-${Math.max(...r.map(q => q.d)).toFixed(1)} from the post`).join('; '));
    },
    async pads() {
      const p = P[2], z = Math.floor(p.z); for (let x = 24; x < 27; x++) for (let k = -1; k < 2; k++) cmd(`setblock ${x} ${Y + 5} ${z + k} waterlily`); const fish = [17, 19].map(x => stock(p, x, 32)); await wait(400);
      const w = await watch(fish, 700, f => ({ d: near(f, 25.5, p.z), y: f.location.y - Y })); pass('largemouth sit under lily pads', part(w.all, r => r.d < 4.6) > .8 && avg(w.all.map(r => r.y)) > 2.4, `${pct(part(w.all, r => r.d < 4.6))} beside them, ${avg(w.all.map(r => r.y)).toFixed(1)} off the floor; ` + w.rows.map(r => r.filter((_, i) => i % 6 === 0).map(q => q.d.toFixed(0)).join(' ')).join(' | '));
    },
    // trout never stop, leap on their own, come down in the water, and keep out of the deep
    async trout() {
      const z = 84; cmd(`fill 0 ${Y - 9} ${z} 34 ${Y + 5} ${z + 10} stone`); cmd(`fill 0 ${Y + 6} ${z} 34 ${Y + 14} ${z + 10} air`); cmd(`fill 4 ${Y - 8} ${z + 1} 16 ${Y + 4} ${z + 9} water`); cmd(`fill 17 ${Y + 2} ${z + 1} 32 ${Y + 4} ${z + 9} water`); cmd(`fill 4 ${Y + 5} ${z + 1} 32 ${Y + 5} ${z + 9} air`); await wait(20);
      const p = { z: z + 5.5, at: x => ({ x, y: Y - 2, z: z + 5.5 }) }, fish = [8, 10, 12, 14].map(x => stock(p, x, 34, RT)); let leaps = 0; const up = new Set();
      await wait(200); const w = await watch(fish, 1100, f => { const s = f.getProperty('bass:state'); if (s === 6) { if (!up.has(f.id)) { up.add(f.id); leaps++; } } else up.delete(f.id); return { y: Y + 4.9 - f.location.y, x: f.location.x, s, dry: s !== 6 && !f.isInWater, high: f.location.y - Y - 4.9 }; });
      pass('trout keep swimming', w.still < .04, `still ${pct(w.still)}`); pass('trout leap by themselves', leaps >= 3 && leaps < 20, `${leaps} leaps of 4 fish in 55 s, up to ${Math.max(...w.all.map(r => r.high)).toFixed(1)} blocks`); pass('and land in the water', fish.every(f => f.isValid) && !w.all.some(r => r.dry), `dry ${w.all.filter(r => r.dry).length}`);
      pass('trout keep to 1-4 blocks of water', part(w.all, r => r.y < 4.4) > .97 && part(w.all, r => r.x > 17) > .5, `deepest ${Math.max(...w.all.map(r => r.y)).toFixed(1)}, in the shallow part ${pct(part(w.all, r => r.x > 17))}`);
    },
    // up a stream, up a two-block fall, to the source; four blocks square and one deep is enough to live and leap in
    async stream() {
      const z = 100; cmd(`fill 0 ${Y - 1} ${z} 34 ${Y + 8} ${z + 6} stone`); cmd(`fill 2 ${Y + 4} ${z + 2} 8 ${Y + 8} ${z + 3} air`); cmd(`fill 8 ${Y + 2} ${z + 2} 17 ${Y + 8} ${z + 3} air`); cmd(`fill 2 ${Y + 4} ${z + 2} 2 ${Y + 4} ${z + 3} water`); await wait(220);
      const f = dim.spawnEntity(RT, { x: 13.5, y: Y + 2.1, z: z + 2.5 }); f.triggerEvent('bass:keep'); const trail = []; let best = 99, top = 0, stayed = 0; for (let i = 0; i < 900; i++) { await wait(1); const q = f.location; best = Math.min(best, q.x); top = Math.max(top, q.y - Y); if (q.x < 5 && q.y > Y + 3.8) stayed++; if (i % 30 === 0) trail.push(`${q.x.toFixed(0)}/${(q.y - Y).toFixed(1)}`); }
      pass('a trout swims up the current to its source', best < 3.6 && top >= 4, `reached x ${best.toFixed(1)} (source 2-3), height ${top.toFixed(1)}, near the source ${stayed} of 900 ticks`); say('trail', trail.join(' '));
      cmd(`fill 22 ${Y + 8} ${z + 1} 25 ${Y + 8} ${z + 4} water`); cmd(`fill 20 ${Y + 9} ${z} 28 ${Y + 13} ${z + 6} air`); await wait(10); const g = dim.spawnEntity(RT, { x: 24, y: Y + 8.1, z: z + 3 }); g.triggerEvent('bass:keep'); let dry = 0, leapt = 0; for (let i = 0; i < 1000; i++) { await wait(1); const s = g.getProperty('bass:state'); if (s === 6) leapt++; else if (!g.isInWater) dry++; }
      pass('and lives in 4 by 4 of water one deep', dry < 20 && g.isInWater, `dry ${dry} of 1000 ticks, leaping ${leapt}`);
    },
    // speed of the whole thing with a crowd of fish
    async crowd() { const p = P[4]; for (let i = 0; i < 40; i++) stock(p, 8 + i * .6, 20 + i % 20, [FISH, SB, RT][i % 3]); await wait(100); const t0 = Date.now(), k0 = system.currentTick; await wait(400); const ms = (Date.now() - t0) / (system.currentTick - k0); pass('40 fish keep the server at full speed', ms < 52, `${ms.toFixed(1)} ms per tick (50 is normal)`); for (const f of fishIn(p)) f.remove(); },
  };
  const kinds = {
    async trout() {
      const p = P[0]; for (const x of [12, 15, 18, 21]) stock(p, x, 34, RT); const s = await angler('Fly', p, ['bass:rod', 'bass:lure_fly']); const r = await fishFor(s, p, t => t % 60 < 4, 1300, 'fly'), c = catches(s)[0];
      pass('a fly lands a rainbow trout', r.landed && /^bass:trout_catch_2$/.test(c?.id), `bite ${r.bite} fight ${r.fight} ticks, ${c?.id} "${c?.name}"`);
      if (!c) return; for (const f of fishIn(p)) f.remove(); for (const x of [12, 15, 18, 21]) stock(p, x, 34, FISH); s.getComponent('minecraft:inventory').container.setItem(1, new ItemStack('bass:lure_minnow', 4)); s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(8);
      const q = await fishFor(s, p, TWITCH, 1300, 'second kind'); const all = catches(s); pass('each kind has a slot of its own', q.landed && all.length === 2 && all.every(x => x.n === 1), all.map(x => `${x.id} x${x.n} in ${x.slot}`).join(', '));
    },
    async spoon() { const p = P[1]; for (const x of [12, 15, 18, 21]) stock(p, x, 50, RT); const s = await angler('Spoon', p, ['bass:rod', 'bass:lure_spoon']); const r = await fishFor(s, p, t => t % 50 < 32, 1300, 'spoon'); pass('a spoon lands a big trout', r.landed, `bite ${r.bite} fight ${r.fight} ticks, ${catches(s)[0]?.id}`); if (!r.landed) say('spoon trace', r.line.join(' ')); },
    async smallmouth() { const p = P[2]; for (const x of [12, 15, 18, 21]) stock(p, x, 46, SB); const s = await angler('Grub', p, ['bass:rod', 'bass:lure_grub']); const r = await fishFor(s, p, HOP, 1300, 'grub'); pass('a grub lands a big smallmouth', r.landed && catches(s)[0]?.id === 'bass:smallmouth_catch_3', `bite ${r.bite} fight ${r.fight} ticks, ${catches(s)[0]?.id}`); if (!r.landed) say('grub trace', r.line.join(' ')); },
    // a lure that is not on the list: hardly ever a bite
    async dislike() { const p = P[3]; for (const x of [12, 15, 18, 21]) stock(p, x, 34, RT); const s = await angler('Wrong', p, ['bass:rod', 'bass:lure_popper']); const r = await fishFor(s, p, POP, 700, 'wrong lure'); say('note: trout on a popper for 35 s:', r.bite ? `bite after ${r.bite}` : 'no bite'); },
    async eggs() {
      const p = P[4], ids = [1, 2, 3].flatMap(i => [`bass:smallmouth_egg_${i}`, `bass:trout_egg_${i}`]), s = await angler('Eggs', p, ids), got = []; s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(8);
      for (let i = 0; i < 6; i++) { const had = new Set(fishIn(p).map(f => f.id)); s.selectedSlotIndex = i; await wait(3); s.useItemInSlot(i); await wait(2); s.stopUsingItem(); await wait(6); got.push(...fishIn(p).filter(f => !had.has(f.id)).map(f => [f.typeId, f.getProperty('bass:cm')])); }
      const want = [[SB, 15, 22], [RT, 15, 22], [SB, 28, 38], [RT, 28, 40], [SB, 43, 54], [RT, 47, 63]]; pass('eggs of both new fish', got.length === 6 && got.every(([t, cm], i) => t === want[i][0] && cm >= want[i][1] && cm <= want[i][2]), got.map(g => `${g[0].slice(5)} ${g[1].toFixed(0)}`).join(', '));
    },
    async breeding() {
      const p = P[5]; for (let i = 0; i < 6; i++) stock(p, 8 + i * .8, 36, RT); for (let i = 0; i < 3; i++) stock(p, 8 + i, 36, SB); const s = await angler('Breeder', p, ['bass:feed']); s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(6); let fry = [], fed = 0; const t0 = system.currentTick;
      while (system.currentTick - t0 < 1200 && !fry.length) { if (fed < 4 && (system.currentTick - t0) / 60 >= fed) { fed++; s.useItemInSlot(0); await wait(2); s.stopUsingItem(); } await wait(5); fry = fishIn(p).filter(f => f.getProperty('bass:cm') < 15); if (!fry.some(f => f.typeId === RT)) fry = []; }
      pass('trout can be bred', fry.filter(f => f.typeId === RT).length >= 2, `${fry.map(f => f.typeId.slice(5)).join(', ')} after ${system.currentTick - t0} ticks`);
    },
  };
  await Promise.all(Object.entries({ fishing: tests, keeping: more, land, habits, kinds }[SUITE.split('/')[0]]).filter(([k]) => !SUITE.includes('/') || SUITE.endsWith('/' + k)).map(([k, f]) => f().catch(e => pass(k, false, e + ' ' + e.stack))));
  say('DONE', JSON.stringify(Object.fromEntries(Object.entries(results).filter(([, v]) => typeof v === 'boolean'))));
}
/** Waits in real places, warm and cold, for fish to turn up. run.py finds the places with /locate. */
async function natural() {
  const first = new Map(); world.afterEvents.entitySpawn.subscribe(({ entity: f }) => { try { if (f.isValid && [FISH, SB, RT].includes(f.typeId)) first.set(f.id, dim.getBiome(f.location)); } catch {} });
  cmd('gamerule domobspawning true'); const seen = {}, places = await new Promise(r => { const got = []; system.afterEvents.scriptEventReceive.subscribe(e => { if (e.id !== 'bass:goto') return; if (e.message === 'end') r(got); else got.push(e.message.split(' ')); }); say('READY'); });
  for (let k = 0; k < 6; k++) { try { cmd(`tickingarea remove n${k}`); } catch {} }
  await Promise.all(places.map(async ([name, x, z], k) => {
    const small = o => /** @type {[number, number, number][]} */ ([[-20, -6, 4], [-26, -14, 4], [-14, -20, 4], [-20, 4, 3], [-28, 6, 3], [-14, 10, 3], [-16, 18, 5]].map(([i, j, w]) => [o.x + i, o.z + j, w]));
    const at = { x: +x, y: 74, z: +z }, river = name.includes('river'), cold = /taiga|frozen|hills/.test(name); cmd(`tickingarea add circle ${at.x} 64 ${at.z} 4 m${k} true`); const up = (x, z) => { try { return !!dim.getBiome({ x, y: 70, z }); } catch { return false; } }; for (let i = 0; i < 40 && ![[-48, -48], [48, 48], [-48, 48], [48, -48]].every(([i, j]) => up(at.x + i, at.z + j)); i++) await wait(10);
    const right = (x, z) => { try { return dim.getBiome({ x, y: 70, z }).hasTags(['spawns_cold_variant_farm_animals']) === cold && !dim.getBiome({ x, y: 70, z }).hasTags(['ocean']) ? 1 : 0; } catch { return 0; } };
    let most = -1; const o = { ...at }; if (name !== 'minecraft:river') for (let i = -40; i <= 40; i += 10) for (let j = -40; j <= 40; j += 10) { let n = 0; for (let u = -30; u <= 30; u += 10) for (let w = -30; w <= 30; w += 10) n += right(o.x + i + u, o.z + j + w); if (n > most) { most = n; at.x = o.x + i; at.z = o.z + j; } }
    let g; for (let i = 0; i < 30 && !g; i++) { try { g = dim.getTopmostBlock({ x: at.x + 26, z: at.z }); if (!g.typeId || g.y > 300) g = undefined; } catch { g = undefined; } if (!g) await wait(10); }
    const y = g?.location.y ?? 64, dig = (x0, z0, w, deep) => { cmd(`fill ${x0 - 1} ${y + 1} ${z0 - 1} ${x0 + w} ${y + 14} ${z0 + w} air`); cmd(`fill ${x0 - 1} ${y - deep} ${z0 - 1} ${x0 + w} ${y} ${z0 + w} dirt`); cmd(`fill ${x0} ${y - deep + 1} ${z0} ${x0 + w - 1} ${y} ${z0 + w - 1} water`); };
    if (g && !river) { if (!cold || name.includes('hills')) dig(at.x + 16, at.z - 10, 20, 4); for (const q of small(at)) dig(...q, 1); at.y = y + 6; }          // a lake, and ponds one deep: 4x4, 3x3, 5x5
    const s = spawnSimulatedPlayer({ dimension: dim, ...at }, 'Walker' + k, GameMode.Creative); s.fly(); const here = () => dim.getEntities(ANY).filter(f => Math.hypot(f.location.x - at.x, f.location.z - at.z) < 90), n = { lb: 0, sb: 0, rt: 0 };
    await wait(1100); const all = here(); for (const f of all) n[{ [FISH]: 'lb', [SB]: 'sb', [RT]: 'rt' }[f.typeId]]++;
    const inPond = (f, x0, z0, w) => f.location.x >= x0 && f.location.x <= x0 + w && f.location.z >= z0 && f.location.z <= z0 + w, ponds = river ? [] : small(at).map(q => `${q[2]}:` + (all.filter(f => inPond(f, ...q)).map(f => f.typeId.slice(5, 7)).join('+') || '-'));
    const by = { warm: { lb: 0, sb: 0, rt: 0 }, cold: { lb: 0, sb: 0, rt: 0 } }; for (const f of all) by[(first.get(f.id) ?? dim.getBiome(f.location)).hasTags(['spawns_cold_variant_farm_animals']) ? 'cold' : 'warm'][{ [FISH]: 'lb', [SB]: 'sb', [RT]: 'rt' }[f.typeId]]++;
    seen[name] = { ...n, by, cold, river, ponds }; let tags = ''; try { tags = dim.getBiome({ ...at, y }).id; } catch {}
    say(name, `(${tags})`, at.x, at.z, `${most} of 49 right,`, JSON.stringify(n), river ? '' : `ponds ${ponds.join(' ')};`, all.map(f => `${f.typeId.slice(5, 7)} ${f.getProperty('bass:cm').toFixed(0)}@${(first.get(f.id) ?? dim.getBiome(f.location)).id.slice(10)}${f.isInWater ? '' : ` (dry at ${(f.location.x - at.x).toFixed(1)} ${(f.location.y - y).toFixed(1)} ${(f.location.z - at.z).toFixed(1)} in ${dim.getBlock(f.location).typeId}, below ${dim.getBlock(f.location).below().typeId}, state ${f.getProperty('bass:state')})`}`).join(', '));
  }));
  const v = Object.values(seen), sum = (where, k) => v.reduce((n, o) => n + o.by[where][k], 0), row = w => `largemouth ${sum(w, 'lb')}, smallmouth ${sum(w, 'sb')}, trout ${sum(w, 'rt')}`;
  pass('fish spawn by themselves everywhere', v.every(o => o.lb + o.sb + o.rt > 0)); pass('ordinary biomes: mostly largemouth', sum('warm', 'lb') > sum('warm', 'sb') && sum('warm', 'rt') < sum('cold', 'rt') / 3, row('warm') );
  pass('cold biomes: mostly smallmouth and trout', sum('cold', 'sb') > sum('cold', 'lb') && sum('cold', 'rt') > sum('cold', 'lb'), row('cold')); const p = v.filter(o => !o.river && o.by.cold.rt).flatMap(o => o.ponds); pass('trout turn up in cold ponds one deep, larger than 3 by 3', p.some(q => /^[45].*tr/.test(q)), p.join(' ')); say('DONE');
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch(e => say('CRASH', e, e.stack)), 20));
