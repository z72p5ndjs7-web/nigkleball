// A simulated player keeps koi in ponds built for the purpose, and looks at what the fish really do.
import { world, system, GameMode, ItemStack } from '@minecraft/server';
import { spawnSimulatedPlayer } from '@minecraft/server-gametest';
import { SUITE } from './suite.js';
const Y = 20, wait = n => new Promise(r => system.runTimeout(r, n)), say = (...a) => console.warn('[T]', ...a), pass = (name, ok, note = '') => say(ok ? 'pass' : 'FAIL', name, note);
let dim; const cmd = c => dim.runCommand(c), fish = () => dim.getEntities({ type: 'koi:koi' }), pellets = () => dim.getEntities({ type: 'koi:pellets' }), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), size = f => f.getProperty('koi:size');
const mid = all => all.reduce((m, f) => ({ x: m.x + f.location.x / all.length, z: m.z + f.location.z / all.length }), { x: 0, z: 0 });
async function ground() {
  cmd(`tickingarea add 0 ${Y} 0 47 ${Y} 47 koi true`); for (let i = 0; i < 80; i++) { try { if ([0, 16, 32, 47].every(x => [0, 16, 32, 47].every(z => dim.getBlock({ x, y: Y, z })))) break; } catch { } await wait(10); }
  cmd(`fill 0 ${Y - 1} 0 47 ${Y + 3} 47 stone`); cmd(`fill 0 ${Y + 4} 0 47 ${Y + 10} 47 air`); for (let i = 0; i < 3; i++) { for (const e of [...fish(), ...pellets()]) e.remove(); await wait(10); }
}
/** A pond from a to b (in x and z), `deep` blocks deep, its surface level with the ground. */
const pond = (x0, z0, x1, z1, deep) => cmd(`fill ${x0} ${Y + 4 - deep} ${z0} ${x1} ${Y + 3} ${z1} water`);
async function keeper(at, mode = GameMode.Survival) {
  const s = spawnSimulatedPlayer({ dimension: dim, x: at.x, y: Y + 4, z: at.z }, 'Keeper', mode), bag = s.getComponent('minecraft:inventory').container; await wait(20); s.teleport({ x: at.x, y: Y + 4, z: at.z }); await wait(5);
  return { s, bag, async use(id, p, n = 1) { bag.setItem(0, new ItemStack(id, 16)); s.selectedSlotIndex = 0; for (let i = 0; i < n; i++) { s.lookAtLocation(p); await wait(4); s.useItemInSlot(0); await wait(2); s.stopUsingItem(); await wait(8); } return bag.getItem(0)?.amount ?? 0; } };
}
/** Watches the fish for so many ticks, or until `look` says true. */
async function watch(ticks, look) { for (let t = 0; t < ticks; t += 5) { if (look(fish(), t) === true) return; await wait(5); } }

const suites = {
  async school() {
    pond(4, 4, 43, 27, 3); const k = await keeper({ x: 15.5, z: 3.5 }); let left = 0;
    for (const b of ['kohaku', 'showa', 'tancho', 'ogon']) left += await k.use(`koi:${b}_bag`, { x: 15.5, y: Y + 3.9, z: 7.5 }, 4); await wait(20); const all = fish();
    pass('sixteen young fish from sixteen bags', all.length === 16 && left === 48 && all.every(f => size(f) < .31), `${all.length} fish, ${left} bags left, sizes ${all.map(f => size(f).toFixed(2)).join(' ')}`);
    const looks = new Set(all.map(f => ['ground', 'hi', 'sumi', 'turned'].map(p => f.getProperty('koi:' + p)).join())); pass('no two alike', looks.size === 16, looks.size);
    all.forEach((f, i) => f.setProperty('koi:size', .3 + .06 * i)); await wait(300);
    let out = 0, n = 0, low = 0, spread = 0, was = new Map(), jump = 0, wide = 0, box = [], spots = [], over = 0, samples = 0, speed = 0, sink = 0; const where = [];
    await watch(1900, (now, t) => {
      const m = mid(now); where.push(m);
      for (const f of now) { const p = f.location; n++; if (!f.isInWater) out++; if (f.getProperty('koi:act') === 2) { low++; if (was.get(f.id)?.act !== 2) sink++; if (p.y - Y - 1 > .25) over++; } const o = was.get(f.id); if (o) { const d = flat(o, p); jump = Math.max(jump, d); speed += d / 5; } was.set(f.id, { x: p.x, z: p.z, act: f.getProperty('koi:act') }); spread += flat(p, m); }
      // the square that held them over the last ten seconds
      box.push(now.map(f => f.location)); if (box.length > 40) box.shift(); if (box.length === 40) { const xs = box.flat().map(p => p.x).sort((a, b) => a - b), zs = box.flat().map(p => p.z).sort((a, b) => a - b), cut = Math.floor(xs.length * .02), w = Math.max(xs[xs.length - 1 - cut] - xs[cut], zs[zs.length - 1 - cut] - zs[cut]); samples++; if (w <= 7) { wide++; const c = { x: (xs[cut] + xs[xs.length - 1 - cut]) / 2, z: (zs[cut] + zs[zs.length - 1 - cut]) / 2 }; if (!spots.length || flat(spots.at(-1), c) > 4) spots.push(c); } }
    });
    pass('never out of the water', out === 0, `${out} of ${n}`); pass('swims at an easy pace', speed / n > .015 && speed / n < .06 && jump < .8, `${(speed / n * 20).toFixed(2)} blocks a second, at most ${(jump * 4).toFixed(2)}`); pass('keeps together', spread / n < 3.4, `${(spread / n).toFixed(2)} blocks from the middle`);
    pass('circles inside 7 by 7 for a good part of the time', wide / samples > .3, `${(wide / samples * 100).toFixed(0)}% of ten-second spells`); const gone = Math.max(...where.map(m => flat(m, spots[0] ?? m))); pass('moves on to another spot', gone > 5, `${gone.toFixed(1)} blocks from the first, circled at ${spots.map(c => `${c.x.toFixed(1)},${c.z.toFixed(1)}`).join(' > ')}`); pass('now and then one feeds off the bottom', sink > 0 && sink < 40 && over < low * .1, `${sink} times`);
  },
  async food() {
    pond(8, 8, 18, 18, 2); const k = await keeper({ x: 13.5, z: 7.5 }), at = { x: 13.5, y: Y + 3.9, z: 11.5 };
    await k.use('koi:showa_bag', at, 4); await wait(100); const before = fish().map(size), sum = a => a.reduce((x, y) => x + y, 0); pass('four fry', before.length === 4, before.map(x => x.toFixed(2)).join(' '));
    const left = await k.use('koi:food', at); await wait(3); const e = pellets()[0], top = e && e.location.y - Y; pass('a handful lies on the water', pellets().length === 1 && left === 15 && Math.abs(top - 3.88) < .02, `${pellets().length}, ${left} left, at ${top?.toFixed(2)}, pellets ${e?.getProperty('koi:left')?.toString(2)}`);
    let fed = 0, high = 1e9, t0; await watch(700, (now, t) => { for (const f of now) if (f.getProperty('koi:act') === 1) { fed++; high = Math.min(high, Y + 3.88 - f.location.y); } if (!pellets().length) { t0 = t; return true; } }); const after = fish().map(size);
    pass('they come up and eat it all', fed > 0 && t0 !== undefined, `gone after ${(t0 / 20).toFixed(0)} s, mouths at most ${high.toFixed(2)} under`); pass('and grow', sum(after) - sum(before) > .28, `${after.map(x => x.toFixed(2)).join(' ')}`);
    // on and on until grown: a full fish waits a minute, so wind its size on instead
    const f = fish()[0]; f.setProperty('koi:size', 1.19); await k.use('koi:food', at, 2); await watch(400, () => !pellets().length); pass('never beyond full size', fish().every(x => size(x) <= 1.2001), fish().map(x => size(x).toFixed(2)).join(' '));
    await wait(20); const hp = f.getComponent('minecraft:health'); k.s.teleport({ x: f.location.x, y: Y + 4, z: f.location.z }); const was = hp.currentValue; f.applyDamage(3, { cause: 'entityAttack', damagingEntity: k.s }); await wait(3); pass('a tap does not hurt them', hp.currentValue === was, `${was} -> ${hp.currentValue}`);
    k.s.isSneaking = true; await wait(3); f.applyDamage(3, { cause: 'entityAttack', damagingEntity: k.s }); await wait(3); pass('hitting while sneaking does', hp.currentValue < was, hp.currentValue); k.s.isSneaking = false;
    k.s.teleport({ x: 13.5, y: Y + 4, z: 7.5 }); k.s.setGameMode(GameMode.Creative); k.s.isSneaking = true; await wait(5); await k.use('koi:ogon_bag', at); k.s.isSneaking = false; pass('a grown one when sneaking in creative', fish().some(x => size(x) > 1.19 && x.getProperty('koi:hi') === -1 && x.getProperty('koi:ground') > 0));
    cmd(`summon koi:koi 13 ${Y + 3} 13`); await wait(5); pass('a summoned one gets a marking', fish().every(x => x.getProperty('koi:hi') >= 0 || x.getProperty('koi:ground') > 0), fish().length);
    cmd(`fill 8 ${Y + 2} 8 18 ${Y + 3} 18 air`); await wait(60); pass('left dry they lie on the ground', fish().length > 0 && fish().every(x => !x.isInWater && x.location.y < Y + 2.3)); pond(8, 8, 18, 18, 2); await wait(100); const p = fish().map(x => x.location); await wait(60); pass('and swim off when the water is back', fish().filter((x, i) => flat(x.location, p[i]) > .5).length >= fish().length - 1);
  },
  async light() {
    pond(8, 8, 18, 18, 2); const k = await keeper({ x: 13.5, z: 7.5 }), at = { x: 13.5, y: Y + 3.9, z: 11.5 }, sizes = () => fish().map(f => `${f.id}:${size(f)}`).sort().join();
    await k.use('koi:showa_bag', at, 4); await wait(100); const before = sizes(), left = await k.use('koi:light_food', at); await wait(3); pass('a handful of the other food', pellets().length === 1 && pellets()[0].getProperty('koi:look') === 1 && left === 15);
    let bites = 0, gone = false; let t0 = 0, sunk = 0, n = 0; await watch(800, (now, t) => { t0 = t; for (const f of now) { if (f.getProperty('koi:act') === 1) { bites++; n++; if (Y + 3.88 - f.location.y > .4) sunk++; } } return gone = !pellets().length; }); pass('they eat it all, and soon', bites > 0 && gone && t0 < 500, `gone after ${Math.round(t0 / 20)} s`); pass('and stay up while they eat', sunk <= n * .02, `${sunk} of ${n}`); pass('and none grows', sizes() === before, fish().map(f => size(f).toFixed(2)).join(' '));
    for (const f of fish().slice(2)) f.remove(); let gone2 = 0; for (let i = 0; i < 2; i++) { await k.use('koi:light_food', at); await watch(700, () => !pellets().length); if (!pellets().length) gone2++; } pass('two fish eat twenty more and are never full', gone2 === 2);
    await k.use('koi:food', at); await watch(800, () => sizes() !== before && !pellets().length); pass('while the first kind still makes them grow', sizes() !== before, fish().map(f => size(f).toFixed(2)).join(' '));
    pass('feeding at the surface does them no harm', fish().every(f => f.getComponent('minecraft:health').currentValue === 10));
  },
  async shy() {
    pond(8, 8, 18, 18, 2); const k = await keeper({ x: 13.5, z: 7.5 }), put = (x, z, len) => { const f = dim.spawnEntity('koi:koi', { x, y: Y + 3.3, z }); system.runTimeout(() => f.setProperty('koi:size', len), 3); return f; };
    const skin = f => { const [g, h, s] = ['koi:ground', 'koi:hi', 'koi:sumi'].map(w => Number(f.getProperty(w))); return s >= 0 ? 25 + (h - 12) * 12 + s : h >= 22 ? h - 5 : h >= 0 ? 5 + h : g - 1; }, dressed = () => fish().every(f => f.getProperty('koi:skin') === skin(f) && f.getProperty('koi:side') === (f.getProperty('koi:turned') ? 1 : 0));
    const all = [...Array(8)].map((_, i) => put(10 + i % 4 * 2, 10 + Math.floor(i / 4) * 4, .3 + .1 * i)); await wait(1); for (const f of all) f.setProperty('koi:skin', 0); await wait(30); pass('each shows the picture of its marking, older ones too', dressed(), fish().map(f => f.getProperty('koi:skin')).join(' '));
    const off = []; for (let i = 0; i < 16; i++) { const f = all[i % 8], p = f.location; k.s.teleport({ x: p.x, y: Y + 2.1, z: p.z }); await wait(3); const wet = k.s.isInWater; await wait(27); off.push(wet ? flat(f.location, k.s.location) : 0); k.s.teleport({ x: 13.5, y: Y + 4, z: 7.5 }); await wait(30); }
    pass('darts off from someone in the same water', off.every(d => d > .8), off.map(d => d.toFixed(1)).join(' ')); pass('but only a little way', off.every(d => d < 4.5)); pass('and never out of the water', fish().length === 8 && fish().every(f => f.isInWater));
    for (const f of fish()) f.remove(); await wait(12); let quick = 0, near = 9; for (let i = 0; i < 6; i++) { const f = put(11 + i, 8.5, 1.1); await wait(14); for (let n = 0; n < 12; n++) { const p = f.location; k.s.teleport({ x: p.x, y: Y + 4, z: 7.7 }); await wait(3); near = Math.min(near, flat(f.location, k.s.location)); quick = Math.max(quick, flat(f.location, p) / 3); } f.remove(); await wait(11); } pass('stays calm beside someone on land', quick < .06, `${quick.toFixed(3)} a tick, as near as ${near.toFixed(1)}`);
  },
  async net() {
    pond(8, 8, 18, 18, 2); const k = await keeper({ x: 13.5, z: 7.5 }), hold = (i, item) => { k.bag.setItem(i, item); k.s.selectedSlotIndex = i; }, press = async p => { k.s.lookAtLocation(p); await wait(4); k.s.useItemInSlot(k.s.selectedSlotIndex); await wait(2); k.s.stopUsingItem(); await wait(10); };
    const WORN = ['koi:ground', 'koi:hi', 'koi:sumi', 'koi:turned', 'koi:size'], looks = f => WORN.map(w => f.getProperty(w)).join(), bags = () => [...Array(k.bag.size).keys()].filter(i => k.bag.getItem(i)?.typeId.endsWith('_catch')), chase = async f => { for (let i = 0; i < 30 && f.isValid; i++) { const p = f.location; k.s.teleport({ x: Math.min(18, Math.max(8, p.x)), y: Y + 4, z: 7.5 }); if (p.z < 10) await press({ ...p, y: p.y + .15 }); else await wait(20); } };
    hold(0, new ItemStack('bass:net', 1)); await press({ x: 13.5, y: Y + 3.9, z: 9.5 }); pass('empty water gives nothing', !bags().length && k.bag.getItem(0)?.typeId === 'bass:net');
    for (const [kind, name] of [['showa', 'ส้มโอ'], ['kohaku', ''], ['tancho', ''], ['ogon', '']]) {
      hold(1, new ItemStack(`koi:${kind}_bag`, 1)); await press({ x: 13.5, y: Y + 3.9, z: 9.5 }); await wait(5); const f = fish()[0]; if (!f) { pass(`${kind} let out`, false); continue; }
      f.setProperty('koi:size', .87); if (name) f.nameTag = name; await wait(3); const was = looks(f); hold(0, new ItemStack('bass:net', 1)); await chase(f); const at = bags()[0], item = at === undefined ? undefined : k.bag.getItem(at); pass(`${kind} is netted`, !fish().length && item?.typeId === `koi:${kind}_catch` && bags().length === 1, item?.nameTag);
      if (!item || at === undefined) continue; k.s.teleport({ x: 13.5, y: Y + 4, z: 7.5 }); k.s.selectedSlotIndex = at; await press({ x: 13.5, y: Y + 3.9, z: 9.5 }); await wait(5); const g = fish()[0]; pass(`and is the same fish when let go`, fish().length === 1 && looks(g) === was && g.nameTag === name && !bags().length, `${was} -> ${g && looks(g)}`); for (const e of fish()) e.remove(); await wait(5);
    }
    const near = () => dim.spawnEntity('koi:koi', { x: 13.5, y: Y + 3.2, z: 9 }); let f = near(); await wait(3); k.s.selectedSlotIndex = 0; k.s.attackEntity(f); await wait(5); pass('a tap on the fish nets it too', !f.isValid && bags().length === 1);
    for (let i = 1; i < k.bag.size; i++) k.bag.setItem(i, new ItemStack('minecraft:stone', 1)); f = near(); await wait(3); k.s.attackEntity(f); await wait(5); pass('with no room it stays in the pond', f.isValid && fish().length === 1);
    for (const e of fish()) e.remove(); for (let i = 1; i < k.bag.size; i++) k.bag.setItem(i); const b = dim.spawnEntity('bass:bluegill', { x: 13.5, y: Y + 3.2, z: 9 }); await wait(5); k.s.selectedSlotIndex = 0; for (let i = 0; i < 12 && b.isValid; i++) { k.s.attackEntity(b); await wait(12); } pass('fish of the other add-on are still netted as before', !b.isValid && !bags().length, k.bag.getItem(1)?.typeId);
  },
  async ponds() {
    pond(2, 2, 13, 13, 1); pond(16, 2, 30, 13, 2); pond(2, 18, 5, 21, 2); cmd(`fill 20 ${Y + 2} 6 22 ${Y + 3} 8 stone`);                   // one block deep; next to it one with an island; and a tiny one
    const k = await keeper({ x: 15, z: 15 }), put = (x, z, n, len) => { for (let i = 0; i < n; i++) { const f = dim.spawnEntity('koi:koi', { x: x + (i % 3) * .6, y: Y + 3.1, z: z + Math.floor(i / 3) * .6 }); system.runTimeout(() => f.setProperty('koi:size', len), 3); } };
    put(6, 6, 6, 1.1); put(25, 6, 6, 1); put(3.4, 19.4, 2, .6); await wait(200); const home = new Map(fish().map(f => [f.id, f.location.z > 15 ? 2 : f.location.x < 15 ? 0 : 1])); let out = 0, strayed = 0, n = 0, still = 0; const was = new Map();
    await watch(1500, (now, t) => { for (const f of now) { const p = f.location; n++; if (!f.isInWater) out++; if ((p.z > 15 ? 2 : p.x < 15 ? 0 : 1) !== home.get(f.id)) strayed++; if (t % 200 === 0) { const o = was.get(f.id); if (o && flat(o, p) < .15 && f.getProperty('koi:act') !== 2) still++; was.set(f.id, { ...p }); } } });
    pass('all there', fish().length === 14, fish().length); pass('never out of the water', out === 0, `${out} of ${n}`); pass('each in its own pond', strayed === 0, strayed); pass('none stuck', still <= 2, still);
  },
};
system.afterEvents.scriptEventReceive.subscribe(() => { });
world.afterEvents.worldLoad.subscribe(async () => { try { dim = world.getDimension('overworld'); cmd('gamerule domobspawning false'); await ground(); await suites[SUITE](); say('DONE'); } catch (e) { say('CRASH', e, e.stack); } });
