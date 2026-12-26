// Plays the add-on from the outside, as anglers would: only items, buttons and what is in the water.
import { world, system, ItemStack, GameMode } from '@minecraft/server';
import { spawnSimulatedPlayer } from '@minecraft/server-gametest';
import { SUITE } from './suite.js';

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
  const hold = on => { if (on && !down) { s.useItemInSlot(0); down = true; } else if (!on && down) { s.stopUsingItem(); down = false; } };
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
      pass('wild fish gets a size', size >= 25 && size !== 35, size.toFixed(1)); pass('fish swims about on its own', far > 1.5 && dry === 0, `furthest ${far.toFixed(1)}, dry ticks ${dry}, turning ticks ${turns}`); w.remove();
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
      const r = await fishFor(s, p, POP, 700, 'empty'); pass('an empty pond never bites', !r.landed && !r.bite && fishIn(p).length === 0, `casts ${r.casts}, 35 s; line ${r.line.slice(0, 14).join(' ')}`);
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
      const full = c.find(x => x.n === 5); if (!full) return; const before = fishIn(p).length; s.selectedSlotIndex = full.slot; s.lookAtLocation({ x: 8, y: Y + 4.5, z: p.z }); await wait(10); s.isSneaking = true; await wait(3); s.useItemInSlot(full.slot); await wait(3); s.stopUsingItem(); await wait(10);
      const after = catches(s).find(x => x.slot === full.slot); pass('releasing puts a living fish back', after?.n === 4 && fishIn(p).length === before + 1, `slot ${full.n} -> ${after?.n}, pond ${before} -> ${fishIn(p).length}`);
      await wait(60); pass('released fish swims on', fishIn(p).every(f => f.isInWater && f.getProperty('bass:state') === 0), fishIn(p).map(f => f.getProperty('bass:state')).join());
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
  await Promise.all(Object.entries({ fishing: tests, keeping: more }[SUITE]).map(([k, f]) => f().catch(e => pass(k, false, e + ' ' + e.stack))));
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
