// Plays the add-on from the outside, as anglers would: only items, buttons and what is in the water.
import { BlockVolume, world, system, ItemStack, GameMode } from '@minecraft/server';
import { spawnSimulatedPlayer } from '@minecraft/server-gametest';
import { SUITE } from './suite.js';

const LASTS = 34;                             // seconds a fish lives on land
const say = (...a) => console.warn('[T]', ...a), wait = t => new Promise(r => system.runTimeout(r, t));
const FISH = 'bass:largemouth', SB = 'bass:smallmouth', RT = 'bass:trout', BG = 'bass:bluegill', BT = 'bass:brown_trout', PB = 'bass:peacock', GD = 'bass:dorado', GM = 'bass:mahseer', AR = 'bass:arowana', BM = 'bass:barramundi', CP = 'bass:carp', ANY = { families: ['bass_fish'] }, LURE = 'bass:lure', Y = 120;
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
const fishIn = p => [...dim.getEntities(ANY), ...(p.small ? dim.getEntities({ families: ['bass_bait'] }) : [])].filter(f => Math.abs(f.location.z - p.z) < 6);
const catches = s => { const c = s.getComponent('minecraft:inventory').container, out = []; for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (/^bass:(smallmouth_|trout_|brown_|peacock_|dorado_|mahseer_|arowana_|barramundi_|carp_|bluegill_|shiner_|minnow_)?catch_/.test(it?.typeId)) out.push({ slot: i, id: it.typeId, n: it.getLore().length, name: it.nameTag, item: it }); } return out; };
async function cast(s, hold = 18) { s.useItemInSlot(0); await wait(hold); s.stopUsingItem(); await wait(4); }

// ------------------------------------------------------------------ the bass boat, on a lake 60 by 40 and 5 deep
async function boating() {
  cmd(`tickingarea add 0 ${Y} 0 64 ${Y} 44 bassboat true`); for (let i = 0; i < 60; i++) { try { if ([0, 16, 32, 48, 64].every(x => [0, 16, 32, 44].every(z => dim.getBlock({ x, y: Y, z })))) break; } catch { } await wait(10); }
  cmd(`fill 0 ${Y - 1} 0 64 ${Y + 4} 44 stone`); cmd(`fill 0 ${Y + 5} 0 64 ${Y + 12} 44 air`); cmd(`fill 2 ${Y} 2 62 ${Y + 4} 42 water`); // what an earlier run left behind can load well after its blocks, so sweep more than once
  for (let n = 0; n < 4; n++) { for (const t of ['bass:boat', 'bass:helm', LURE, 'minecraft:item']) for (const e of dim.getEntities({ type: t })) { if (t === 'bass:boat') say('left over boat', JSON.stringify(e.location)); e.remove(); } for (const e of dim.getEntities(ANY)) e.remove(); await wait(20); }
  const stand = { x: 1.5, y: Y + 5, z: 22.5 }, stick = (x, y) => cmd(`scriptevent bass:stick ${x} ${y}`), free = () => cmd('scriptevent bass:stick'), boat = () => dim.getEntities({ type: 'bass:boat' })[0], helm = () => dim.getEntities({ type: 'bass:helm' })[0];
  const decks = () => { let n = 0; const p = boat()?.location ?? stand; for (let x = -6; x < 7; x++) for (let z = -6; z < 7; z++) try { if (dim.getBlock({ x: p.x + x, y: Y + 5, z: p.z + z })?.typeId === 'bass:deck') n++; } catch { } return n; };
  const all = () => { let n = 0; for (let x = 0; x < 65; x++) for (let z = 0; z < 45; z++) if (dim.getBlock({ x, y: Y + 5, z })?.typeId === 'bass:deck') n++; return n; };
  const s = spawnSimulatedPlayer({ dimension: dim, ...stand }, 'Skipper', GameMode.Survival), bag = s.getComponent('minecraft:inventory').container; await wait(40); for (const t of ['bass:boat', 'bass:helm']) for (const e of dim.getEntities({ type: t })) { say('left over', t, JSON.stringify(e.location)); e.remove(); } await wait(10); s.teleport(stand, { rotation: { x: 25, y: -90 } });
  bag.setItem(0, new ItemStack('bass:rod')); bag.setItem(1, new ItemStack('bass:lure_minnow', 8)); bag.setItem(2, new ItemStack('bass:boat_item')); s.selectedSlotIndex = 2; await wait(10); s.lookAtLocation({ x: 6, y: Y + 5, z: 22.5 }); await wait(6); for (let i = 0; i < 5 && !boat(); i++) { s.useItemInSlot(2); await wait(3); s.stopUsingItem(); await wait(15); } await wait(45);
  const b = boat(); pass('the boat goes on the water', !!b && !bag.getItem(2), b && `${b.location.x.toFixed(1)},${(b.location.y - Y).toFixed(2)},${b.location.z.toFixed(1)} yaw ${b.getRotation().y.toFixed(0)}`); if (!b) return say('DONE');
  pass('it has a helm and a deck', !!helm() && decks() >= 10, `deck cells ${decks()}, helm ${helm() && JSON.stringify(helm().location)}`);
  const local = q => { const a = b.getRotation().y * Math.PI / 180, dx = q.location.x - b.location.x, dz = q.location.z - b.location.z; return { r: -Math.cos(a) * dx - Math.sin(a) * dz, a: -Math.sin(a) * dx + Math.cos(a) * dz, y: q.location.y - b.location.y }; }, show = q => { const l = local(q); return `right ${l.r.toFixed(2)} ahead ${l.a.toFixed(2)} up ${l.y.toFixed(2)}`; };
  // over the water from the bank: walk aboard
  if (SUITE === 'boat/well') return livewell(s, b, bag, helm, show);
  if (SUITE !== 'boat/fish') { s.interactWithEntity(helm()); await wait(6); }
  const riding = q => !!q.getComponent('minecraft:riding');
  if (SUITE === 'boat/fish') {
    s.teleport({ x: b.location.x, y: b.location.y + .7, z: b.location.z }); await wait(20); pass('people can stand on the deck', !s.isInWater && s.isOnGround, show(s));
    for (const x of [18, 21, 24, 27]) { const f = dim.spawnEntity(FISH, { x, y: Y + 2, z: 22.5 }); f.triggerEvent('bass:keep'); system.runTimeout(() => f.setProperty('bass:cm', 32), 2); }
    s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 6, z: 22.5 }); await wait(8); const r = await fishFor(s, { z: 22.5, }, TWITCH, 1500, 'deck'); await wait(10);
    pass('a bass can be landed from the deck', r.landed, `casts ${r.casts}, bite ${r.bite}, fight ${r.fight}; ${r.line.slice(0, 20).join(' ')}`); pass('still aboard afterwards', !s.isInWater, show(s));
    return say('DONE');
  }
  pass('tapping the seat takes the wheel', riding(s), show(s)); say('seat', show(s), 'helm', show(helm())); const y0 = b.location.y;
  // turn the bow down the lake first
  const run = async (ticks, x, y) => { stick(x, y); const p = b.location; let top = 0, last = p, high = 0; for (let i = 0; i < ticks; i++) { await wait(1); const q = b.location; top = Math.max(top, Math.hypot(q.x - last.x, q.z - last.z)); high = Math.max(high, Math.abs(q.y - y0)); last = q; } return { top, high, went: Math.hypot(last.x - p.x, last.z - p.z), yaw: b.getRotation().y }; };
  const slow = await run(90, 0, 1); pass('slow is about 5 blocks a second', slow.top > .22 && slow.top < .28 && slow.high < .1, `${(slow.top * 20).toFixed(1)}/s, went ${slow.went.toFixed(1)}, off level ${slow.high.toFixed(2)}; deck cells left ${all()}`); pass('no deck is left behind while driving', all() === 0);
  const y1 = b.getRotation().y, right = await run(25, -1, 1); const d = ((right.yaw - y1 + 540) % 360) - 180; pass('pushing right turns right', d > 15, `${d.toFixed(0)} degrees in 25 ticks`); await run(25, 1, 1);
  const jump = () => cmd('scriptevent bass:gear'); jump(); await wait(3); const g = await run(70, 0, 1); pass('jump changes to flat out: about 14 a second', g.top > .6 && g.top < .76, `${(g.top * 20).toFixed(1)}/s after ${g.went.toFixed(0)} blocks, at ${b.location.x.toFixed(0)},${b.location.z.toFixed(0)}`);
  await run(120, 0, 1); pass('the bank stops it', b.location.x < 62 && b.location.x > 40 && Math.abs(b.location.y - y0) < .1, `at ${b.location.x.toFixed(1)},${b.location.z.toFixed(1)}`);
  const back = await run(60, 0, -1); pass('it backs off the bank', back.went > 2, back.went.toFixed(1)); const turned = await run(90, 1, 1); say('turning', turned.went.toFixed(1), b.location.x.toFixed(0), b.location.z.toFixed(0));
  await run(40, 0, 0); jump(); await wait(50); pass('the third speed is drifting, with the deck out', Number(b.getProperty('bass:go')) === 0 && decks() > 10 && riding(s), `deck cells ${decks()}`); free();
  // up from the seat
  b.getComponent('minecraft:rideable').ejectRider(s); await wait(20); pass('getting up leaves you standing on the deck', !riding(s) && !s.isInWater && s.isOnGround, `${show(s)}; deck cells ${decks()}`);
  for (const q of [b, s]) q.teleport({ x: q.location.x - b.location.x * (q === b ? 1 : 0) + (q === b ? 32 : 0), y: q.location.y, z: q === b ? 22 : q.location.z }); s.teleport({ x: b.location.x, y: b.location.y + .7, z: b.location.z }); await wait(40);
  const p0 = b.location, l0 = local(s); let worst = 0; for (let i = 0; i < 400; i++) { await wait(1); const l = local(s); worst = Math.max(worst, Math.hypot(l.r - l0.r, l.a - l0.a)); } const w = Math.hypot(b.location.x - p0.x, b.location.z - p0.z);
  pass('it drifts and carries whoever stands still', w > 2.5 && worst < .5 && !s.isInWater, `drifted ${w.toFixed(1)} in 20 s, slipped ${worst.toFixed(2)}`);
  const to = (r, a) => { const y = b.getRotation().y * Math.PI / 180; return { x: b.location.x - Math.sin(y) * a - Math.cos(y) * r, y: b.location.y + .6, z: b.location.z + Math.cos(y) * a - Math.sin(y) * r }; }; let dry = true; const at = [];
  for (const [r, a] of [[0, 2.4], [.7, 0], [-.7, -.8], [0, -2.4], [0, 1]]) { s.moveToLocation(to(r, a), { speed: 1 }); for (let i = 0; i < 40; i++) { await wait(1); dry &&= !s.isInWater; } at.push(show(s)); } pass('walking all over the deck stays dry', dry, at.join(' | '));
  // at anchor: it holds its place with somebody standing on it, and with nobody at the wheel
  s.teleport(to(0, 1)); await wait(10); s.lookAtEntity(helm()); await wait(8); s.interactWithEntity(helm()); await wait(8); for (let i = 0; i < 3; i++) { jump(); await wait(12); } b.getComponent('minecraft:rideable').ejectRider(s); await wait(20); s.teleport(to(0, 1)); await wait(30);
  const p1 = b.location, l1 = local(s); let off = 0, slid = 0; for (let i = 0; i < 300; i++) { await wait(1); off = Math.max(off, Math.hypot(b.location.x - p1.x, b.location.z - p1.z)); const l = local(s); slid = Math.max(slid, Math.hypot(l.r - l1.r, l.a - l1.a)); }
  pass('at anchor it stays put', off < .1 && slid < .1 && !s.isInWater && !riding(s) && decks() > 10, `moved ${off.toFixed(3)}, slipped ${slid.toFixed(3)} in 15 s`);
  s.lookAtEntity(helm()); await wait(8); s.interactWithEntity(helm()); await wait(8); const held = await run(30, 0, 1); jump(); await wait(3); const off2 = await run(40, 0, 1); pass('sitting down leaves the anchor down, changing speed takes it up', held.went < .1 && off2.went > 2, `${held.went.toFixed(2)}, then ${off2.went.toFixed(1)}`); free(); await wait(70);
  const flick = async (y, n = 2) => { for (let i = 0; i < n; i++) { stick(0, y); await wait(3); stick(0, 0); await wait(3); } }, fast = async () => { b.teleport({ x: 32, y: b.location.y, z: 22 }); await wait(4); return (await run(45, 0, 1)).top * 20; }; await flick(1); await wait(16); const f1 = await fast(); free(); await wait(20); await flick(-1); await wait(16); const f2 = await fast(); free(); await wait(40); await flick(-1); await wait(20); const f3 = await fast(); free(); await wait(20); await flick(1); await wait(20); await flick(1, 1); await wait(20); await flick(1, 1); await wait(20); const f4 = await fast(); free(); await wait(70);
  pass('two quick strokes of the stick change speed, slow single ones do not', f1 > 8 && f2 < 6.5 && f3 < 1.5 && f4 > 3 && f4 < 6.5, `faster ${f1.toFixed(1)}, slower ${f2.toFixed(1)}, drifting ${f3.toFixed(1)}, back to slow ${f4.toFixed(1)}`);
  b.getComponent('minecraft:rideable').ejectRider(s); await wait(20);
  // a guest aboard is taken along
  const g2 = spawnSimulatedPlayer({ dimension: dim, ...to(0, 2) }, 'Guest', GameMode.Survival); await wait(10); g2.teleport(to(0, 2)); await wait(10); g2.lookAtLocation(to(0, 9)); s.lookAtEntity(helm()); await wait(8); s.interactWithEntity(helm()); await wait(8); pass('back to the wheel', riding(s), show(s)); await run(50, 0, 1); pass('guests are seated when it sets off', riding(g2) && Math.hypot(g2.location.x - b.location.x, g2.location.z - b.location.z) < 3.5, show(g2)); free(); await wait(60);
  b.getComponent('minecraft:rideable').ejectRider(g2); b.getComponent('minecraft:rideable').ejectRider(s); await wait(30); s.selectedSlotIndex = 5; const h = helm(); s.lookAtEntity(h); await wait(5); for (let i = 0; i < 3; i++) { s.attackEntity(h); await wait(11); } await wait(10);
  let has = false; for (let i = 0; i < bag.size; i++) has ||= bag.getItem(i)?.typeId === 'bass:boat_item'; pass('three punches pack it up', !boat() && !helm() && has && all() === 0, `boat ${!!boat()}, item ${has}, deck cells ${all()}`);
  dim.setBlockType({ x: 30, y: Y + 5, z: 30 }, 'bass:deck'); await wait(120); pass('a stray piece of deck clears itself away', dim.getBlock({ x: 30, y: Y + 5, z: 30 }).isAir); say('DONE');
}

// ------------------------------------------------------------------ the live well in the deck
async function livewell(s, b, bag, helm, show) {
  const hatch = () => dim.getEntities({ type: 'bass:hatch' }), shown = () => dim.getEntities({ families: ['bass_show'] }), fish = () => shown().filter(e => e.typeId !== 'bass:well'), press = async (n, t = 24) => { cmd(`scriptevent bass:well ${n}`); await wait(t); };
  const slots = () => { let n = 0; for (let i = 0; i < bag.size; i++) if (/catch_/.test(bag.getItem(i)?.typeId ?? '')) n += bag.getItem(i).getLore().length; return n; }, hand = async id => { for (let i = 0; i < 9; i++) if (id ? bag.getItem(i)?.typeId.startsWith(id) : !bag.getItem(i)) { s.selectedSlotIndex = i; break; } await wait(4); };
  const give = async (...a) => { for (const m of a) cmd(`scriptevent bass:stock ${m}`); await wait(4); }, clear = () => { for (let i = 0; i < bag.size; i++) if (/catch_/.test(bag.getItem(i)?.typeId ?? '')) bag.setItem(i); };
  s.teleport({ x: b.location.x, y: b.location.y + .7, z: b.location.z }); await wait(40); pass('there is one lid on the deck', hatch().length === 1, `${hatch().length}; ${hatch()[0] && show(hatch()[0])}; standing ${show(s)}`);
  const tap = async () => { s.lookAtEntity(hatch()[0]); await wait(6); s.interactWithEntity(hatch()[0]); await wait(14); };
  await give('lb 61.2 2', 'shiner 11 5', 'bg 24 5'); await hand('bass:catch_'); await tap(); const n1 = slots(); pass('a fish in the hand goes in, one at a time', n1 === 11 && !shown().length, `carrying ${n1}`);
  // the camera call itself, which the add-on never lets fail loudly
  try { s.camera.setCamera('minecraft:free', { location: { x: 1, y: Y + 20, z: 1 }, rotation: { x: 0, y: 0 }, easeOptions: { easeTime: .45, easeType: 'InOutSine' } }); s.camera.setFov({ fov: 50 }); s.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: .15, holdTime: .45, fadeOutTime: .3 } }); s.camera.clear(); pass('the camera takes its orders', true); } catch (e) { pass('the camera takes its orders', false, e.message); }
  await hand('bass:rod'); await tap(); pass('without a fish in the hand the lid opens', shown().length === 2 && fish()[0]?.typeId === 'bass:well_largemouth_bass' && fish()[0].getProperty('bass:size') === 1, shown().map(e => `${e.typeId} ${(e.location.y - b.location.y).toFixed(1)} up, turned ${e.getRotation().y}`).join('; '));
  pass('on the whole tank', fish()[0].getProperty('bass:front') === 0); await press(5); pass('and one at a time from there', fish()[0].getProperty('bass:front') === 1);
  for (let i = 0; i < 6; i++) await press(4); pass('more fish go in from the bag', fish().length === 7 && slots() === 5, `shown ${fish().length}, carrying ${slots()}`);
  await press(5); const spread = fish().map(e => ['x', 'y', 'z'].map(k => Number(e.getProperty(/** @type {any} */ (`bass:${k}`))).toFixed(0)).join(',')); pass('the whole tank: every fish in a place of its own', new Set(spread).size === 7 && fish().every(e => e.getProperty('bass:front') === 0), spread.join(' ')); await press(5);
  await press(0); const lead = fish().find(e => e.getProperty('bass:front') === 1); pass('the arrows change the fish in front', fish().filter(e => e.getProperty('bass:front') === 1).length === 1 && !!lead, lead?.typeId);
  const n0 = slots(); await press(2); pass('a fish can be lifted out', slots() === n0 + 1 && fish().length === 6, `carrying ${slots()}, shown ${fish().length}`);
  const wild = () => [...dim.getEntities(ANY), ...dim.getEntities({ families: ['bass_bait'] })], w0 = wild().length; await press(3); pass('and let go beside the boat', wild().length === w0 + 1 && fish().length === 5 && wild().every(e => e.isInWater), `fish in the lake ${w0} then ${wild().length}, shown ${fish().length}`);
  await press(6); await wait(20); const gone = shown().length; await tap(); pass('shutting the lid clears the tank away, and the fish are still there next time', !gone && fish().length === 5, `left ${gone}, then ${fish().length}`);
  // all at once: letting go asks first, and a full bag leaves the rest where they are
  const n9 = slots(); await press(3); pass('letting all go asks first', fish().length === 5); await press(2); pass('all of them come up at once', !fish().length && slots() === n9 + 5, `shown ${fish().length}, carrying ${slots()}`); for (let i = 0; i < 6; i++) await press(4, 6); await wait(20);
  const w1 = wild().length, n2 = fish().length; await press(3); await press(3); pass('and all go over the side at once', n2 === 6 && !fish().length && wild().length === w1 + 6 && wild().every(e => e.isInWater), `shown ${n2} then ${fish().length}, fish in the lake ${w1} then ${wild().length}`);
  for (let i = 0; i < 4; i++) await press(4, 6); const spare = []; for (let i = 0; i < bag.size; i++) if (!bag.getItem(i)) { bag.setItem(i, new ItemStack('minecraft:dirt', 1)); spare.push(i); } const n3 = fish().length, room = slots(); await press(2); pass('a full bag leaves the rest in the well', fish().length + slots() === n3 + room && fish().length < n3 + 1, `shown ${n3} then ${fish().length}, carrying ${room} then ${slots()}`); for (const i of spare) bag.setItem(i); await press(2); await wait(20);
  // full: twenty and no more
  clear(); await give('lb 60 5', 'rt 50 5', 'sb 45 5', 'bg 24 5', 'minnow 7 5'); for (let i = 0; i < 22; i++) await press(4, 4); await wait(20); pass('it holds twenty and no more', fish().length === 20 && slots() === 5, `shown ${fish().length}, still carrying ${slots()}`);
  const box = fish().map(e => ({ l: Number(e.getProperty('bass:size')) * 8, x: Number(e.getProperty('bass:x')), y: Number(e.getProperty('bass:y')), w: Number(e.getProperty('bass:sway')) })); pass('all twenty stay inside the glass', box.length === 20 && box.every(q => Math.abs(q.x) + q.w + q.l <= 28.5 && Math.abs(q.y) < 11.5), `widest ${Math.max(...box.map(q => Math.abs(q.x) + q.w + q.l)).toFixed(1)}`);
  s.teleport({ x: 1.5, y: Y + 5, z: 10.5 }); await wait(30); pass('walking away shuts it', !shown().length); s.teleport({ x: b.location.x, y: b.location.y + .7, z: b.location.z }); await wait(20);
  await hand('bass:minnow_catch'); await tap(); pass('a full well turns fish away', slots() === 5 && !shown().length, `carrying ${slots()}`);
  // packed up and put down again, the fish come along
  clear(); await hand('bass:lure'); const h = helm(); s.lookAtEntity(h); await wait(5); for (let i = 0; i < 3; i++) { s.attackEntity(h); await wait(11); } await wait(20);
  let at = -1; for (let i = 0; i < bag.size; i++) if (bag.getItem(i)?.typeId === 'bass:boat_item') at = i; pass('packing up the boat takes the fish along', at >= 0 && /20/.test(bag.getItem(at).getLore().join()) && !hatch().length, `slot ${at}, lids ${hatch().length}, ${at >= 0 && bag.getItem(at).getLore()}`);
  const it = bag.getItem(at); bag.setItem(at); bag.setItem(2, it); s.teleport({ x: 1.5, y: Y + 5, z: 22.5 }, { rotation: { x: 25, y: -90 } }); s.selectedSlotIndex = 2; await wait(20); s.lookAtLocation({ x: 6, y: Y + 5, z: 22.5 }); await wait(6); const boats = () => dim.getEntities({ type: 'bass:boat' }); for (let i = 0; i < 5 && !boats().length; i++) { s.useItemInSlot(2); await wait(3); s.stopUsingItem(); await wait(15); }
  await wait(30); if (boats()[0]) { b = boats()[0]; s.teleport({ x: b.location.x, y: b.location.y + .7, z: b.location.z }); await wait(20); s.selectedSlotIndex = 0; await wait(4); await tap(); } pass('and puts them back', boats().length === 1 && fish().length === 20 && hatch().length === 1 && !bag.getItem(2), `boats ${boats().length}, shown ${fish().length}`); say('DONE');
}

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
  if (SUITE === 'natural') return natural(); if (SUITE === 'warm') return warm();
  if (SUITE.startsWith('lake')) return /river|east/.test(SUITE) ? river() : lake();
  if (SUITE.split('/')[0] === 'boat') return boating();
  cmd(`tickingarea add 0 ${Y} 0 40 ${Y} 110 bass110 true`); const ready = () => [0, 20, 40].every(x => [0, 20, 40, 60, 80, 105].every(z => { try { return !!dim.getBlock({ x, y: Y, z }); } catch { return false; } }));
  for (let i = 0; i < 60 && !ready(); i++) await wait(10);
  const P = [0, 1, 2, 3, 4, 5].map(pond); for (const e of [...dim.getEntities(ANY), ...dim.getEntities({ families: ['bass_bait'] }), ...dim.getEntities({ type: 'minecraft:item' })]) e.remove(); await wait(20);
  const spawnBait = async (p, kind, x, n = 7) => { const s = await angler('Feeder' + Math.floor(p.z), p, [`bass:${kind}_egg`]); await pour(s, p, x, n); return s; };
  const pour = async (s, p, x, n) => { s.lookAtLocation({ x, y: Y + 4.6, z: p.z }); await wait(6); for (let i = 0; i < n; i++) { s.useItemInSlot(0); await wait(3); s.stopUsingItem(); await wait(9); } };        // one fish to an egg
  const baitIn = p => dim.getEntities({ families: ['bass_bait'] }).filter(f => Math.abs(f.location.z - p.z) < 6);
  const spread = all => { const n = all.length || 1, c = all.reduce((o, f) => ({ x: o.x + f.location.x / n, y: o.y + f.location.y / n, z: o.z + f.location.z / n }), { x: 0, y: 0, z: 0 }); return { c, r: all.reduce((o, f) => o + dist(f.location, c), 0) / n }; };
  const schools = {
    // fish let out one at a time find each other; the school stays together, keeps moving and stays wet
    async together() {
      for (const e of dim.getEntities({ families: ['bass_bait'] })) e.remove(); const rows = [];
      await Promise.all([[P[0], 'shiner'], [P[1], 'minnow']].map(async ([p, kind]) => {
        await spawnBait(p, kind, 8); const all = baitIn(p), n = all.length, a = spread(all).c; let wide = 0, dry = 0, far = 0, blind = 0; for (let i = 0; i < 60; i++) { await wait(10); const q = baitIn(p), o = spread(q); if (i > 5) wide += o.r / 54; dry += q.filter(f => !f.isInWater).length; far = Math.max(far, dist(o.c, a)); blind += n - q.length; }
        rows.push(kind); pass(`each ${kind} egg is one ${kind}`, n === 7 && all.every(f => f.typeId === 'bass:' + kind), `${n} fish`); pass(`${kind}s stay together, on the move and in the water`, wide < 1.8 && far > 2.5 && !dry && !blind, `${wide.toFixed(2)} from the middle on average, travelled ${far.toFixed(1)}, dry ${dry}, lost ${blind}`);
      }));
    },
    // two schools of different kinds in one pond never mix
    async apart() {
      const p = P[2]; await spawnBait(p, 'shiner', 9); const s = dim.getPlayers({ name: 'Feeder' + Math.floor(p.z) })[0]; s.getComponent('minecraft:inventory').container.setItem(0, new ItemStack('bass:minnow_egg', 8)); await wait(20); await pour(s, p, 9, 7); await wait(400);
      const all = baitIn(p), a = all.filter(f => f.typeId === 'bass:shiner'), b = all.filter(f => f.typeId === 'bass:minnow'); pass('schools of two kinds stay two schools', a.length > 5 && b.length > 5 && spread(a).r < 2 && spread(b).r < 2, `shiners ${a.length} within ${spread(a).r.toFixed(1)}, minnows ${b.length} within ${spread(b).r.toFixed(1)}, ${dist(spread(a).c, spread(b).c).toFixed(1)} apart`);
    },
    // big fish hunt them, small ones do not; the school scatters and comes together again
    async hunt() {
      const p = P[3], q = P[4]; await Promise.all([spawnBait(p, 'shiner', 9), spawnBait(q, 'minnow', 9)]); const big = [16, 19].map(x => stock(p, x, 45)); stock(q, 14, 18); stock(q, 17, 19); await wait(5); const n = baitIn(p).length, m = baitIn(q).length; let chased = 0, wide = 0, was = 0, small = 0, eaten = 0, last = n, back = 0;
      for (let i = 0; i < 1200; i++) { await wait(1); const st = big.map(f => f.getProperty('bass:state')); const now_ = st.some(v => v === 2 || v === 3); if (now_ && !was) chased++; was = now_; const all = baitIn(p); if (all.length < last) { eaten += last - all.length; last = all.length; } if (i % 5 === 0) { const r = spread(all).r; wide = Math.max(wide, r); if (wide > 1.6 && r < 1.1) back++; small += fishIn(q).filter(f => f.getProperty('bass:state') > 0).length; } }
      pass('big bass charge the school', chased >= 1, `${chased} charges in a minute`); pass('and catch some', eaten >= 1, `${n} -> ${last}`); pass('the school scatters and gathers again', wide > 1.3 && (back > 0 || spread(baitIn(p)).r < 1.6), `up to ${wide.toFixed(1)} from the middle, ${spread(baitIn(p)).r.toFixed(1)} at the end`); pass('small bass leave them alone', small === 0 && baitIn(q).length === m, `${baitIn(q).length} of ${m}`);
      await wait(1300); pass('fish that were let out are not replaced by themselves', baitIn(p).length <= last, `${last} -> ${baitIn(p).length}`);
      pass('the hunters go back to their own business', big.every(f => f.isValid && f.isInWater));
    },
  };
  const look = async (all, ticks, f) => { const out = []; for (let i = 0; i < ticks; i += 10) { await wait(10); for (const e of all()) if (e.isValid) out.push(f(e)); } return out; }, share = (a, ok) => a.filter(ok).length / Math.max(1, a.length), per = x => (x * 100).toFixed(0) + '%';
  const deep = (z) => { cmd(`fill 0 ${Y - 9} ${z} 34 ${Y + 5} ${z + 10} stone`); cmd(`fill 0 ${Y + 6} ${z} 34 ${Y + 12} ${z + 10} air`); cmd(`fill 6 ${Y - 8} ${z + 1} 33 ${Y + 4} ${z + 9} water`); cmd(`fill 6 ${Y + 5} ${z + 1} 33 ${Y + 5} ${z + 9} air`); return { z: z + 5.5, at: x => ({ x, y: Y - 4, z: z + 5.5 }), stand: { x: 4.5, y: Y + 6, z: z + 5.5 } }; };
  const gill = {
    // bluegill keep in groups of six at most, near cover, and hardly move
    async group() {
      const p = P[0], z = Math.floor(p.z); cmd(`fill 13 ${Y} ${z} 13 ${Y + 5} ${z} oak_log`); cmd(`fill 28 ${Y} ${z} 28 ${Y + 5} ${z} oak_log`); const fish = [8, 9, 10, 10.5, 11, 24, 25, 26, 31, 32].map(x => stock(p, x, 16, BG)); await wait(500); const was = new Map(); let still = 0, n = 0, wide = 0;
      const all = await look(() => fish, 700, f => { const q = f.location, o = was.get(f.id); n++; if (o && dist(o, q) < .08) still++; was.set(f.id, { ...q }); return { d: Math.min(Math.hypot(q.x - 13.5, q.z - p.z), Math.hypot(q.x - 28.5, q.z - p.z)), dry: !f.isInWater }; });
      const a = fish.filter(f => f.location.x < 20).length; pass('bluegill gather at the posts', share(all, r => r.d < 3.6) > .8 && !all.some(r => r.dry), `${per(share(all, r => r.d < 3.6))} of the time, ${a} and ${10 - a}`); pass('and hang still', still / n > .7, per(still / n)); pass('no more than six to a group', a <= 6 && a >= 4, `${a} and ${10 - a}`);
    },
    async jig() { const p = P[1]; for (const x of [10, 12, 14, 16]) stock(p, x, 16, BG); const s = await angler('Jig', p, ['bass:rod', 'bass:lure_jig']), r = await fishFor(s, p, HOP, 1100, 'jig'), c = catches(s)[0]; pass('a micro jig lands a bluegill', r.landed && c?.id === 'bass:bluegill_catch_2', `bite ${r.bite} fight ${r.fight} ticks, casts ${r.casts}, ${c?.id} "${c?.name}"`); if (!r.landed) say('jig trace', r.line.join(' ')); },
    async bug() {
      const p = { ...P[2], small: true }; const s = await angler('Bug', p, ['bass:rod', 'bass:lure_bug', 'bass:shiner_egg']); s.selectedSlotIndex = 2; for (const x of [9, 10, 11, 12, 13, 14]) dim.spawnEntity('bass:shiner', p.at(x)).triggerEvent('bass:keep'); s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(20);
      const r = await fishFor(s, p, t => t % 60 < 4, 1300, 'bug'), c = catches(s)[0]; pass('a small fly lands a shiner', r.landed && c?.id === 'bass:shiner_catch_1', `bite ${r.bite} fight ${r.fight} ticks, casts ${r.casts}, ${c?.id} "${c?.name}"`); if (!r.landed) return say('bug trace', r.line.join(' '));
      await wait(15); pass('and it goes to the hand', s.selectedSlotIndex === c.slot, `slot ${c.slot}`);
    },
    // full-size lures: small fish and most bluegill never look at them
    async big() { const p = { ...P[3], small: true }; for (const x of [10, 12, 14, 16]) { stock(p, x, 16, BG); dim.spawnEntity('bass:minnow', p.at(x + 1)).triggerEvent('bass:keep'); } const s = await angler('Big', p, ['bass:rod', 'bass:lure_minnow']), r = await fishFor(s, p, TWITCH, 1100, 'big lure'); pass('they leave big lures alone', !r.bite && !r.states.includes(1), `55 s, casts ${r.casts}, states ${r.states}`); },
    // bigger fish run them off
    async chased() {
      const p = P[4]; const bass = [16, 18, 20].map(x => stock(p, x, 45)), g = [15, 17, 19, 21].map(x => stock(p, x, 20, BG)); let charges = 0, bolted = 0, a = 0, b = 0; for (let i = 0; i < 1600; i++) { await wait(1); const c = bass.filter(f => f.getProperty('bass:state') === 3).length, d = g.filter(f => f.isValid && f.getProperty('bass:state') === 3).length; if (c > a) charges++; if (d > b) bolted++; a = c; b = d; }
      pass('bass run the bluegill off', charges > 0 && bolted > 0, `${charges} charges, bolted ${bolted} times in 80 s`); pass('but do not eat grown or kept ones', g.every(f => f.isValid));
    },
    async deep() {
      const p = deep(84); await wait(20); for (const x of [14, 18, 22]) stock({ at: q => ({ x: q, y: Y - 3, z: p.z }) }, x, 45); const s = await angler('Deep', p, ['bass:rod', 'bass:lure_deep']); const f0 = fishIn(p); for (const f of f0) f.teleport({ x: 32, y: Y - 7, z: p.z }); let low = 999, held = 0; const path = []; await cast(s); await wait(30); s.useItemInSlot(0); for (let i = 0; i < 130; i++) { await wait(1); const l = lureOf(p); if (!l || l.location.y < Y - 9) break; low = Math.min(low, l.location.y); if (l.location.y < Y - 2.6) held++; if (i % 6 === 0) path.push(`${l.location.x.toFixed(0)}/${(Y + 4.9 - l.location.y).toFixed(1)}`); } s.stopUsingItem();
      pass('the deep minnow dives eight blocks', Y + 4.9 - low > 7.2 && Y + 4.9 - low < 8.8, `${(Y + 4.9 - low).toFixed(1)} down, ${held} ticks below 7.5; ${path.join(' ')}`); s.selectedSlotIndex = 1; await wait(8); s.selectedSlotIndex = 0; await wait(8); for (const [i, f] of fishIn(p).entries()) f.teleport({ x: 12 + i * 4, y: Y - 2, z: p.z });
      const r = await fishFor(s, p, t => t % 70 < 50, 1100, 'deep minnow'); pass('and lands a bass', r.landed, `bite ${r.bite} fight ${r.fight} ticks, casts ${r.casts}`); if (!r.landed) say('deep trace', r.line.join(' '));
    },
  };
  const small = {
    // on dry land: an egg, a pick-up, a release; then back into the water
    async land() {
      const p = P[0], s = await angler('Hands', p, ['bass:shiner_egg', 'bass:minnow_egg', 'bass:bluegill_egg_1']), all = () => dim.getEntities({ families: ['bass_bait'] }).filter(f => Math.abs(f.location.z - p.z) < 6), ground = { x: 2.5, y: Y + 6, z: p.z }; await wait(5);
      const use = async (slot, at) => { s.selectedSlotIndex = slot; s.lookAtLocation(at); await wait(8); s.useItemInSlot(slot); await wait(3); s.stopUsingItem(); await wait(8); };
      await use(0, ground); await wait(20); const f = all()[0]; pass('a shiner egg works on dry land, one fish', all().length === 1 && !f?.isInWater, f && JSON.stringify(f.location)); if (!f) return; await wait(300); pass('it stays alive ashore', f.isValid && f.getComponent('minecraft:health')?.currentValue > 0);
      s.selectedSlotIndex = 5; s.lookAtEntity(f); await wait(6); s.interactWithEntity(f); await wait(10); let c = catches(s); pass('it can be picked up', c[0]?.id === 'bass:shiner_catch_1' && !all().length, c.map(x => x.name).join());
      s.selectedSlotIndex = c[0]?.slot ?? 5; s.lookAtLocation(ground); await wait(10); s.isSneaking = true; await wait(3); s.useItemInSlot(s.selectedSlotIndex); await wait(3); s.stopUsingItem(); s.isSneaking = false; await wait(12); pass('and laid down on the ground', all().length === 1 && !all()[0].isInWater && !catches(s).length, `${all().length} fish`);
      const g = all()[0]; if (g) { s.selectedSlotIndex = 6; await wait(8); s.lookAtEntity(g); await wait(6); s.interactWithEntity(g); await wait(10); } c = catches(s); s.selectedSlotIndex = c[0]?.slot ?? 5; s.lookAtLocation({ x: 8, y: Y + 4.8, z: p.z }); await wait(10); s.isSneaking = true; await wait(3); s.useItemInSlot(s.selectedSlotIndex); await wait(3); s.stopUsingItem(); s.isSneaking = false; await wait(100);
      pass('and set free in the water, where it swims', all().length === 1 && all()[0].isInWater, JSON.stringify(all()[0]?.location)); await use(1, { x: 8, y: Y + 4.6, z: p.z }); pass('a minnow egg in water, one fish', all().filter(q => q.typeId === 'bass:minnow').length === 1); await use(2, ground); pass('a bluegill egg on land', fishIn(p).some(q => q.typeId === BG && !q.isInWater));
    },
    async net() { const p = { ...P[1], small: true }, s = await angler('Net', p, ['bass:net']); let n = 0; for (; n < 25 && !catches(s).length; n++) { let f = fishIn(p)[0] ?? dim.spawnEntity('bass:minnow', { x: 7.5, y: Y + 4.3, z: p.z }); f.triggerEvent('bass:keep'); if (n % 4 === 0) f.teleport({ x: 7.5, y: Y + 4.3, z: p.z }); await wait(1); s.lookAtLocation(f.location); await wait(3); s.useItemInSlot(0); await wait(3); s.stopUsingItem(); await wait(9); } pass('the net takes small fish too', catches(s)[0]?.id === 'bass:minnow_catch_1', `${n} dips`); },
    // schools rest by timber, weeds and lily pads, like the largemouth
    async cover() {
      const sets = [[P[2], 'shiner', 'a post', z => cmd(`fill 20 ${Y} ${z} 20 ${Y + 5} ${z} oak_log`)], [P[3], 'shiner', 'lily pads', z => { for (let x = 19; x < 22; x++) for (let k = -1; k < 2; k++) cmd(`setblock ${x} ${Y + 5} ${z + k} waterlily`); }], [P[4], 'shiner', 'weeds', z => { for (let x = 19; x < 22; x++) for (let k = -1; k < 2; k++) cmd(`setblock ${x} ${Y} ${z + k} seagrass`); }], [P[5], 'minnow', 'a log on the bottom', z => cmd(`fill 19 ${Y} ${z} 22 ${Y} ${z} birch_log`)]];
      await Promise.all(sets.map(async ([p, kind, name, put]) => { put(Math.floor(p.z)); for (let i = 0; i < 7; i++) dim.spawnEntity('bass:' + kind, { ...p.at(11 + i * .2), y: Y + 3 }).triggerEvent('bass:keep'); const s = await angler('W' + Math.floor(p.z), p, []); await wait(700); const all = await look(() => baitIn(p), 900, f => ({ d: Math.hypot(f.location.x - 20.5, f.location.z - p.z), dry: !f.isInWater })); pass(`${kind}s keep to ${name}`, share(all, r => r.d < 5) > .75 && !all.some(r => r.dry), `${per(share(all, r => r.d < 5))} of the time within 5, ${s.isValid}`); }));
    },
  };
  // where largemouth and smallmouth would rather be: timber high up, timber deep down, lily pads, weeds
  const taste = { async choice() {
    const p = P[0], q = P[1]; for (const o of [p, q]) { const z = Math.floor(o.z); cmd(`fill 10 ${Y} ${z} 10 ${Y + 5} ${z} oak_log`); for (let x = 19; x < 22; x++) for (let k = -1; k < 2; k++) { cmd(`setblock ${x} ${Y + 5} ${z + k} waterlily`); cmd(`setblock ${x + 9} ${Y} ${z + k} seagrass`); } }
    const lb = [15, 16, 24, 25, 15, 25, 16, 24].map(x => stock(p, x, 32)), sb = [15, 16, 24, 25, 15, 25, 16, 24].map(x => stock(q, x, 32, SB)); await wait(500); const where = f => { const x = f.location.x; return Math.abs(x - 10.5) < 4 ? 0 : Math.abs(x - 20.5) < 4.2 ? 1 : Math.abs(x - 29.5) < 4.2 ? 2 : 3; }, count = async all => { const n = [0, 0, 0, 0]; (await look(() => all, 1300, where)).forEach(k => n[k]++); return n; };
    const [a, b] = await Promise.all([count(lb), count(sb)]), t = a.reduce((x, y) => x + y), u = b.reduce((x, y) => x + y); say('wood, pads, weeds, open: largemouth', a.map(v => per(v / t)).join(' '), 'smallmouth', b.map(v => per(v / u)).join(' ')); pass('largemouth use all three', a.slice(0, 3).filter(v => v / t > .08).length === 3); pass('smallmouth go for the wood', b[0] / u > .6 && b[0] / u > a[0] / t, `${per(b[0] / u)} against ${per(a[0] / t)}`);
  } };
  const wood = {
    // wood in any shape draws both bass: a fallen trunk, a pier overhead, planks along the bank
    async trunk() { const p = P[0], z = Math.floor(p.z); cmd(`fill 22 ${Y} ${z} 27 ${Y} ${z} spruce_log`); await draw(p, 'a trunk lying on the bottom', f => Math.max(21 - f.location.x, f.location.x - 29, 0) + Math.max(z - 1 - f.location.z, f.location.z - z - 2, 0)); },
    async pier() { const p = P[1], z = Math.floor(p.z); cmd(`fill 24 ${Y + 6} ${z - 1} 28 ${Y + 6} ${z + 1} oak_planks`); await draw(p, 'a pier overhead, without posts', f => Math.max(24 - f.location.x, f.location.x - 29, 0) + Math.max(z - 1 - f.location.z, f.location.z - z - 2, 0)); },
    async bank() { const p = P[2], z = Math.floor(p.z) - 5; cmd(`fill 23 ${Y + 1} ${z} 28 ${Y + 4} ${z} cherry_planks`); await draw(p, 'planks along the bank', f => Math.max(23 - f.location.x, f.location.x - 29, 0) + Math.max(f.location.z - z - 2, 0)); },
    async choice() { const p = P[3], z = Math.floor(p.z); cmd(`fill 13 ${Y} ${z} 13 ${Y + 5} ${z} stone`); cmd(`fill 23 ${Y} ${z} 23 ${Y + 5} ${z} birch_log`); const fish = [16, 17, 18, 19, 20].map(x => stock(p, x, 32)); await wait(700); let w = 0, k = 0; for (let i = 0; i < 30; i++) { await wait(10); for (const f of fish) { if (Math.abs(f.location.x - 23.5) < 4) w++; else if (Math.abs(f.location.x - 13.5) < 4) k++; } } pass('wood beats stone', w > k, `${w} by the wood, ${k} by the stone`); },
  };
  async function draw(p, name, off) { const fish = [stock(p, 12, 32), stock(p, 14, 32, SB)]; await wait(600); let near = 0, n = 0; const all = [0, 0]; for (let i = 0; i < 50; i++) { await wait(10); fish.forEach((f, k) => { n++; if (off(f) < 2.9) { near++; all[k]++; } }); } pass(`both bass gather at ${name}`, all.every(v => v > 38), `largemouth ${all[0] * 2}%, smallmouth ${all[1] * 2}% of the time`); }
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
      pass('from 45 cm it takes both hands', c[0].id === (cm >= 45 ? 'bass:catch_3_two' : 'bass:catch_3'), `${cm.toFixed(1)} cm: ${c[0].id}`);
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
  if (/^(fresh|trout|newcomers|tackle)/.test(SUITE)) { cmd('tickingarea remove fresh'); await wait(5); cmd(`tickingarea add 0 ${Y} 116 47 ${Y} 255 fresh true`); let ready = 0; for (let i = 0; i < 80 && !ready; i++) { try { for (const x of [1, 24, 46]) for (const z of [118, 135, 150, 167, 183, 200, 216, 232, 250]) dim.spawnEntity('bass:lure', { x, y: Y + 8, z }).remove(); ready = 1; } catch { } await wait(10); } if (!ready) say('the far pools never loaded'); for (const f of dim.getEntities(ANY)) if (f.location.z > 112) f.remove(); }
  if (/^(habits|wood|gill|taste|fresh|trout|newcomers|tackle)/.test(SUITE)) { const s = spawnSimulatedPlayer({ dimension: dim, x: 38, y: Y + 12, z: 50 }, 'Onlooker', GameMode.Spectator); await wait(10); s.fly(); }          // fish only stir where there are players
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
      pass('trout keep swimming', w.still < .04, `still ${pct(w.still)}`); pass('trout leap by themselves', leaps >= 3 && leaps < 20, `${leaps} leaps of 4 fish in 55 s, up to ${Math.max(...w.all.map(r => r.high)).toFixed(1)} blocks`); pass('and land in the water', fish.every(f => f.isValid) && !w.all.some(r => r.dry), `dry ${w.all.filter(r => r.dry).length}: ${w.rows.map(l => l.map((r, i) => r.dry ? `${i}@${r.high.toFixed(1)}/${r.x.toFixed(0)}` : 0).filter(Boolean)).join(' | ')}`);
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
  /** A pool of its own, `deep` deep, filled in front of the row of ponds. */
  async function pool(z, w, deep, l = 44) {
    for (let y = -deep - 1; y < 9; y += 6) cmd(`fill 0 ${Y + y} ${z} ${l} ${Math.min(Y + 9, Y + y + 5)} ${z + w} ${y > 0 ? 'air' : 'sandstone'}`); cmd(`fill 0 ${Y} ${z} ${l} ${Y} ${z + w} sandstone`); cmd(`fill 0 ${Y + 1} ${z} ${l} ${Y + 9} ${z + w} air`);
    for (let y = -deep + 1; y < 1; y += 4) cmd(`fill 1 ${Y + y} ${z + 1} ${l - 1} ${Math.min(Y, Y + y + 3)} ${z + w - 1} water`); await wait(10); return { z: z + w / 2, deep, l };
  }
  const drop = (type, x, y, z, cm) => { const f = dim.spawnEntity(type, { x, y, z }); f.triggerEvent('bass:keep'); system.runTimeout(() => f.setProperty('bass:cm', cm), 2); return f; };
  const speeds = async (fish, ticks) => { const was = fish.map(f => f.location), yaw = fish.map(f => f.getRotation().y), out = fish.map(() => []); for (let i = 0; i < ticks; i++) { await wait(1); fish.forEach((f, k) => { const q = f.location, r = f.getRotation().y; out[k].push({ v: Math.hypot(q.x - was[k].x, q.z - was[k].z), y: ((r - yaw[k] + 540) % 360) - 180, s: f.getProperty('bass:state'), dry: !f.isInWater }); was[k] = q; yaw[k] = r; }); } return out; };
  const apart = fish => { const c = fish.reduce((a, f) => ({ x: a.x + f.location.x / fish.length, z: a.z + f.location.z / fish.length }), { x: 0, z: 0 }); return Math.max(...fish.map(f => Math.hypot(f.location.x - c.x, f.location.z - c.z))); };
  const fresh = {
    // round and round without a stop: speed holds through the turns, and the turns have no jerks in them
    async glide() {
      const p = await pool(120, 20, 5), set = [[RT, 34], [BT, 34], [GD, 46], [GM, 44]], fish = set.flatMap(([t, cm], k) => [0, 1].map(i => drop(t, 10 + k * 6 + i, Y - 2, p.z + i, cm))); await wait(120); const log = await speeds(fish, 700);
      set.forEach(([t], k) => { const rows = [...log[k * 2], ...log[k * 2 + 1]].filter(r => r.s === 0), mean = avg(rows.map(r => r.v)), turning = rows.filter(r => Math.abs(r.y) > 2.5), jerk = [log[k * 2], log[k * 2 + 1]].flatMap(l => l.slice(1).map((r, i) => Math.abs(r.y - l[i].y))).sort((a, b) => a - b);
        pass(`${t.slice(5)} keeps its speed in turns`, mean > .05 && avg(turning.map(r => r.v)) > mean * .82 && part(rows, r => r.v < mean * .4) < .04 && jerk[Math.floor(jerk.length * .97)] < 3.5, `speed ${mean.toFixed(3)}, turning ${avg(turning.map(r => r.v)).toFixed(3)} (${pct(turning.length / rows.length)} of the time), nearly stopped ${pct(part(rows, r => r.v < mean * .4))}, change of turn 97% under ${jerk[Math.floor(jerk.length * .97)].toFixed(1)} deg/tick`); });
      const dry = log.flat().filter(r => r.dry && r.s !== 6); pass('nobody is left dry', dry.length < 8, `${dry.length} ticks: ` + log.map((l, k) => `${fish[k].typeId.slice(5, 8)} ${l.map((r, i) => r.dry && r.s !== 6 ? i + ':' + r.s : 0).filter(Boolean).slice(0, 8)}`).join(' | ')); say('slow at', log.map((l, k) => { const m = avg(l.map(r => r.v)); return `${fish[k].typeId.slice(5, 8)} ${l.map((r, i) => r.v < m * .4 && r.s === 0 ? i : 0).filter(Boolean).filter((_, i) => i % 6 === 0).slice(0, 12)} leap ${l.map((r, i) => r.s === 6 && l[i - 1]?.s !== 6 ? i : 0).filter(Boolean)}`; }).join(' | ')); for (const f of fish) f.remove();
    },
    // schools: dorado up to seven and loose, small mahseer up to ten, big ones up to five
    async schools() {
      const p = await pool(145, 24, 5), gd = Array.from({ length: 7 }, (_, i) => drop(GD, 8 + i % 4, Y - 2, p.z - 2 + i % 3, 44)), gm = Array.from({ length: 6 }, (_, i) => drop(GM, 32 + i % 3, Y - 3.5, p.z - 1 + i % 3, 42)); await wait(300); const a = [], b = [];
      for (let i = 0; i < 60; i++) { await wait(10); a.push(apart(gd)); b.push(apart(gm)); } pass('dorado keep together, loosely', avg(a) < 5.5 && avg(a) > 1.2, `spread ${avg(a).toFixed(1)}, at most ${Math.max(...a).toFixed(1)}`); pass('mahseer keep together', avg(b) < 4.5, `spread ${avg(b).toFixed(1)}, at most ${Math.max(...b).toFixed(1)}`);
      pass('mahseer keep to the bottom', avg(gm.map(f => f.location.y - Y + 4)) < 1.6, gm.map(f => (f.location.y - Y + 4).toFixed(1)).join(' ')); for (const f of [...gd, ...gm]) f.remove();
    },
    // one half of the pool full of boulders, the other bare
    async rocks() {
      const p = await pool(172, 16, 4), z = Math.floor(p.z); for (const [x, k] of [[30, -4], [33, 2], [36, -2], [38, 4], [32, -1], [40, 0]]) cmd(`fill ${x} ${Y - 3} ${z + k} ${x + 1} ${Y - 1} ${z + k + 1} stone`); const fish = [RT, RT, BT, BT, GD, GD, GM, GM].map((t, i) => drop(t, 20 + i % 3, Y - 2, p.z + i % 4 - 2, t === GD || t === GM ? 44 : 34)); await wait(500);
      const w = await watch(fish, 900, f => ({ x: f.location.x, t: f.typeId })); say('mahseer x', w.rows.slice(-2).map(r => r.filter((_, i) => i % 10 === 0).map(q => q.x.toFixed(0)).join(' ')).join(' | ')); for (const t of [RT, BT, GD, GM]) { const r = w.all.filter(q => q.t === t); say('in the rocky third', t.slice(5), pct(part(r, q => q.x > 26))); } const fond = w.all.filter(q => q.t !== GD); pass('they keep to the rocks', part(fond, r => r.x > 26) > .6, `${pct(part(fond, r => r.x > 26))} of the time in the rocky 40%`); for (const f of fish) f.remove();
    },
    // under a cliff ten deep: brown trout below the rainbows
    async deep() {
      const p = await pool(192, 14, 10), z = Math.floor(p.z); cmd(`fill 1 ${Y - 9} ${z + 5} 43 ${Y} ${z + 6} stone`); const fish = [RT, RT, RT, BT, BT, BT].map((t, i) => drop(t, 18 + i, Y - 3, p.z - 2, 34)); await wait(300); const w = await watch(fish, 700, f => ({ y: Y + .9 - f.location.y, bt: f.typeId === BT }));
      const a = avg(w.all.filter(r => !r.bt).map(r => r.y)), b = avg(w.all.filter(r => r.bt).map(r => r.y)); pass('brown trout live deeper than rainbows', b > a + 1.5 && b > 3.5, `rainbow ${a.toFixed(1)}, brown ${b.toFixed(1)} blocks down`); for (const f of fish) f.remove();
    },
    // peacock bass in among mangrove roots, five to a group
    async roots() {
      const p = await pool(210, 16, 4), z = Math.floor(p.z); for (const [x, k] of [[32, -2], [34, 1], [36, -1], [33, 3], [37, 2]]) cmd(`fill ${x} ${Y - 3} ${z + k} ${x} ${Y + 1} ${z + k} mangrove_roots`); const fish = Array.from({ length: 5 }, (_, i) => drop(PB, 20 + i % 3, Y - 2, p.z + i % 3, 42)); await wait(500);
      const w = await watch(fish, 700, f => ({ x: f.location.x, z: f.location.z })); pass('peacock bass live among mangrove roots', part(w.all, r => r.x > 28.5 && r.x < 41) > .8, `${pct(part(w.all, r => r.x > 28.5 && r.x < 41))} of the time, still ${pct(w.still)}, spread ${apart(fish).toFixed(1)}`); for (const f of fish) f.remove();
    },
    async crowd() { const p = await pool(230, 20, 5); const fish = Array.from({ length: 40 }, (_, i) => drop([GD, GM, PB, BT][i % 4], 4 + i % 36, Y - 2, p.z + i % 5, 24 + i)); await wait(100); const t0 = Date.now(), k0 = system.currentTick; await wait(300); const ms = (Date.now() - t0) / (system.currentTick - k0); pass('40 of the new fish keep the server at full speed', ms < 52, `${ms.toFixed(1)} ms per tick`); for (const f of fish) f.remove(); },
  };
  const trout = {
    // trout: eight rainbows or six browns swim the same way, but not in a tight bunch
    async loose() {
      const p = await pool(120, 20, 7), rt = Array.from({ length: 8 }, (_, i) => drop(RT, 8 + i % 4, Y - 2, p.z - 2 + i % 4, [20, 34, 54][i % 3])), q = await pool(150, 20, 9), bt = Array.from({ length: 6 }, (_, i) => drop(BT, 8 + i % 3, Y - 5, q.z - 2 + i % 3, [20, 34, 54][i % 3])); await wait(260); const log = [[], []], same = [[], []], alike = f => { const r = f.map(o => o.getRotation().y * Math.PI / 180); return Math.hypot(avg(r.map(Math.cos)), avg(r.map(Math.sin))); };
      for (let i = 0; i < 110; i++) { await wait(10); [rt, bt].forEach((f, k) => { log[k].push(apart(f)); same[k].push(alike(f)); }); }
      ['rainbows', 'browns'].forEach((n, k) => pass(`${n} swim in a loose school`, avg(log[k]) > 2.2 && avg(log[k]) < 8 && avg(same[k]) > .6, `furthest from the middle ${avg(log[k]).toFixed(1)} (${Math.min(...log[k]).toFixed(1)} to ${Math.max(...log[k]).toFixed(1)}), heading alike ${avg(same[k]).toFixed(2)}`)); for (const f of [...rt, ...bt]) f.remove();
    },
    // two piles of logs on the bottom, one overgrown
    async bare() {
      const p = await pool(172, 18, 8), z = Math.floor(p.z); for (const x of [12, 31]) for (const k of [-2, 0, 2]) cmd(`fill ${x} ${Y - 7} ${z + k} ${x + 2} ${Y - 5} ${z + k} oak_log`); for (let x = 9; x < 18; x++) for (let k = -4; k < 5; k++) cmd(`setblock ${x} ${Y - 7} ${z + k} seagrass`);
      let n = 0; for (let x = 9; x < 18; x++) for (let k = -4; k < 5; k++) if (dim.getBlock({ x, y: Y - 7, z: z + k })?.typeId.includes('seagrass')) n++; const fish = [0, 1, 2, 3].map(i => drop(BT, 22 + i % 2, Y - 4, p.z + i - 2, 34)); await wait(400);
      const w = await watch(fish, 1200, f => ({ x: f.location.x })), a = part(w.all, r => r.x > 26), b = part(w.all, r => r.x < 19); pass('brown trout prefer bare timber', a > b + .1, `${pct(a)} near the bare logs, ${pct(b)} near the overgrown ones (${n} sea grass)`); for (const f of fish) f.remove();
    },
    // the bigger the arowana, the slower
    async slow() {
      const p = await pool(192, 20, 5), fish = [20, 45, 85].map((cm, i) => drop(AR, 6 + i * 15, Y - 1, p.z, cm)); await wait(160); const v = (await speeds(fish, 600)).map(l => avg(l.filter(r => r.s === 0).map(r => r.v))); pass('big arowana swim slower', v[0] > v[1] * 1.1 && v[1] > v[2] * 1.1 && v[2] > .03, v.map(x => x.toFixed(3)).join(' > ')); for (const f of fish) f.remove();
    },
    // wild trout do not live in ponds
    async ponds() {
      const a = await pool(215, 12, 3), z = 236; cmd(`fill 18 ${Y - 3} ${z} 28 ${Y} ${z + 9} stone`); cmd(`fill 18 ${Y + 1} ${z} 28 ${Y + 4} ${z + 9} air`); cmd(`fill 20 ${Y - 1} ${z + 2} 24 ${Y} ${z + 6} water`); await wait(20); const at = { x: 22.5, y: Y - .6, z: z + 4.5 }, wild = [RT, BT].map(t => dim.spawnEntity(t, at)), kept = drop(RT, at.x, at.y, at.z, 30), lake = dim.spawnEntity(RT, { x: 20, y: Y - 1, z: a.z }); await wait(40);
      pass('wild trout are taken out of a pond, others stay', wild.every(f => !f.isValid) && kept.isValid && lake.isValid, `wild ${wild.map(f => f.isValid)}, put there ${kept.isValid}, in the lake ${lake.isValid}`); for (const f of [kept, lake]) if (f.isValid) f.remove();
    },
  };
  const hook = (i, name, lure, style, type, cm, item, more) => async () => { const p = P[i]; for (const x of [12, 15, 18, 21]) stock(p, x, cm, type); const s = await angler(name, p, ['bass:rod', 'bass:lure_' + lure]); let leaps = 0, up = false; const id = system.runInterval(() => { const on = fishIn(p).some(f => f.getProperty('bass:state') === 5); if (on && !up) leaps++; up = on; });
    const r = await fishFor(s, p, style, 1500, name); system.clearRun(id); pass(`${name} takes a ${lure}`, r.landed && catches(s)[0]?.id === item, `bite ${r.bite} fight ${r.fight} ticks, leapt ${leaps} times, ${catches(s)[0]?.id} "${catches(s)[0]?.name}"`); if (!r.landed) say(name, 'trace', r.line.join(' ')); if (more) more(leaps, r); };
  const hooks = {
    pb: hook(0, 'peacock', 'popper', POP, PB, 44, 'bass:peacock_catch_2'), gd: hook(1, "dorado", "spoon", t => t % 50 < 32, GD, 72, "bass:dorado_catch_3_two", n => pass('a dorado leaps a lot', n >= 3, `${n} times`)), gm: hook(2, 'mahseer', 'spoon', t => t % 50 < 32, GM, 85, 'bass:mahseer_catch_4_two'),
    bt: hook(3, 'brown trout', 'minnow', TWITCH, BT, 34, 'bass:brown_catch_2'), jig: hook(4, 'jigged peacock', 'grub', HOP, PB, 44, 'bass:peacock_catch_2'),
    async eggs() {
      const p = P[5], want = [['brown_egg_1', BT, 15, 22], ['brown_egg_3', BT, 50, 74], ['peacock_egg_2', PB, 36, 50], ['peacock_egg_3', PB, 58, 80], ['dorado_egg_1', GD, 22, 32], ['dorado_egg_3', GD, 65, 90], ['mahseer_egg_2', GM, 38, 52], ['mahseer_egg_4', GM, 82, 99]], s = await angler('Eggs', p, want.map(w => 'bass:' + w[0])), got = []; s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(8);
      for (let i = 0; i < want.length; i++) { const had = new Set(fishIn(p).map(f => f.id)); s.selectedSlotIndex = i; await wait(3); s.useItemInSlot(i); await wait(2); s.stopUsingItem(); await wait(6); got.push(...fishIn(p).filter(f => !had.has(f.id)).map(f => [f.typeId, f.getProperty('bass:cm')])); }
      pass('eggs of the new fish', got.length === want.length && got.every(([t, cm], i) => t === want[i][1] && cm >= want[i][2] - .1 && cm <= want[i][3] + .1), got.map(g => `${g[0].slice(5)} ${g[1].toFixed(0)}`).join(', '));
    },
  };
  // hooks baited with bread, worms and small fish
  const bagged = (s, id) => { const c = s.getComponent('minecraft:inventory').container; let n = 0; for (let i = 0; i < c.size; i++) if (c.getItem(i)?.typeId === id) n += c.getItem(i).amount; return n; }, still = () => false;
  const baited = (s, key, deep = 3) => s.runCommand(`scriptevent bass:bait ${key} ${deep}`), hooked = p => dim.getEntities({ families: ['bass_hooked'] }).filter(e => Math.abs(e.location.z - p.z) < 6);
  const rigTest = (i, name, rig, food, key, type, cm, want) => async () => {
    const p = P[i]; for (const x of [12, 15, 18, 21]) stock(p, x, cm, type); const s = await angler(name, p, ['bass:rod', 'bass:lure_' + rig, food]); baited(s, key); const had = bagged(s, food), seen = []; const id = system.runInterval(() => { const l = lureOf(p); if (l) seen.push([l.location.y - Y, l.getProperty('bass:hang')]); }, 20);
    const r = await fishFor(s, p, still, 1700, name); system.clearRun(id); pass(`${name}: ${key} on a ${rig}`, r.landed && catches(s)[0]?.id === want, `bite ${r.bite} fight ${r.fight} casts ${r.casts}, ${catches(s)[0]?.id}, ${food} ${had} to ${bagged(s, food)}, y/hang ${seen.slice(2, 9).map(q => q.map(v => v.toFixed(1)).join('/')).join(' ')}`); if (!r.landed) say(name, 'trace', r.line.join(' '));
    await wait(10); pass(`${name}: the bait is used up`, bagged(s, food) === had - 1 && !hooked(p).length, `${had} to ${bagged(s, food)}`);
  };
  const rigs = {
    a: rigTest(0, 'float carp', 'float', 'minecraft:bread', 'bread', CP, 44, 'bass:carp_catch_2'), b: rigTest(1, 'lead carp', 'sinker', 'bass:worm', 'worm', CP, 44, 'bass:carp_catch_2'), c: rigTest(2, 'worm trout', 'hook', 'bass:worm', 'worm', RT, 34, 'bass:trout_catch_2'),
    // a big bluegill on the hook: only the big bass can take it
    async big() {
      const p = P[3], small = [11, 13, 15, 17, 19].map(x => stock(p, x, 26)), large = [16, 21].map(x => stock(p, x, 62)); const s = await angler('Big bait', p, ['bass:rod', 'bass:lure_hook']); s.setGameMode(GameMode.Creative); await wait(3); baited(s, 'bg2'); let gap = 0, seen = 0; const id = system.runInterval(() => { const h = hooked(p)[0], l = lureOf(p); if (h && l && l.isInWater) { seen++; gap = Math.max(gap, dist(h.location, l.location)); } }, 5);
      const r = await fishFor(s, p, still, 1700, 'bluegill bait'); system.clearRun(id); const c = catches(s)[0]; pass('a bluegill on the hook brings only big bass', r.landed && c?.id === 'bass:largemouth_catch_4_two' || r.landed && /_two$/.test(c?.id), `bite ${r.bite} fight ${r.fight}, ${c?.id} "${c?.name}"`); pass('the bait fish stays on the hook', seen > 5 && gap < 1.4, `seen ${seen}, at most ${gap.toFixed(2)} away`); await wait(10); pass('no bait fish is left behind', !hooked(p).length);
    },
    // a minnow caught with the net, then used as bait from the stringer
    async live() {
      const p = { ...P[4], small: true }, s = await angler('Live bait', p, ['bass:net']); for (let n = 0; n < 25 && !catches(s).length; n++) { let f = fishIn(p)[0] ?? dim.spawnEntity('bass:minnow', { x: 7.5, y: Y + 4.3, z: p.z }); f.triggerEvent('bass:keep'); if (n % 4 === 0) f.teleport({ x: 7.5, y: Y + 4.3, z: p.z }); await wait(1); s.lookAtLocation(f.location); await wait(3); s.useItemInSlot(0); await wait(3); s.stopUsingItem(); await wait(9); }
      const got = catches(s)[0]?.id; for (const f of fishIn(p)) f.remove(); const c = s.getComponent('minecraft:inventory').container; c.setItem(0, new ItemStack('bass:rod')); c.setItem(8, new ItemStack('bass:lure_float', 1)); s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); for (const x of [12, 15, 18, 21]) stock(p, x, 44, BM); await wait(10); baited(s, 'minnow', 1);
      const r = await fishFor(s, P[4], still, 900, 'live minnow'), all = catches(s); pass('a netted minnow catches a barramundi', got === 'bass:minnow_catch_1' && r.bite && all.length === 1 && all[0].id === 'bass:barramundi_catch_2', `bite ${r.bite} fight ${r.fight}, ${all.map(x => x.id).join()}`);
    },
    // nothing to put on: no cast; earth gives worms
    async bare() {
      const p = P[5], s = await angler('Bare', p, ['bass:rod', 'bass:lure_sinker']); await cast(s); await wait(10); pass('an empty hook is not cast', !lureOf(p)); const eggs = [['arowana_egg_1', AR, 23, 32], ['arowana_egg_3', AR, 54, 70], ['barramundi_egg_2', BM, 36, 52], ['barramundi_egg_3', BM, 66, 90], ['carp_egg_1', CP, 20, 35], ['carp_egg_3', CP, 61, 85]], c = s.getComponent('minecraft:inventory').container, got = []; eggs.forEach((e, i) => c.setItem(i, new ItemStack('bass:' + e[0], 2))); s.lookAtLocation({ x: 10, y: Y + 4.5, z: p.z }); await wait(8);
      for (let i = 0; i < eggs.length; i++) { const was = new Set(fishIn(p).map(f => f.id)); s.selectedSlotIndex = i; await wait(3); s.useItemInSlot(i); await wait(2); s.stopUsingItem(); await wait(6); got.push(...fishIn(p).filter(f => !was.has(f.id)).map(f => [f.typeId, f.getProperty('bass:cm')])); } pass('eggs of the three', got.length === eggs.length && got.every((g, i) => g[0] === eggs[i][1]), got.map(g => `${g[0].slice(5)} ${g[1].toFixed(0)}`).join(', '));
      let dug = 0; for (let i = 0; i < 60; i++) { cmd(`setblock 3 ${Y + 6} ${Math.floor(p.z)} dirt`); await wait(1); s.selectedSlotIndex = 8; s.breakBlock({ x: 3, y: Y + 6, z: Math.floor(p.z) }); for (let k = 0; k < 30; k++) { await wait(1); if (dim.getBlock({ x: 3, y: Y + 6, z: Math.floor(p.z) })?.isAir) { dug++; break; } } } await wait(20); const loose = dim.getEntities({ type: 'minecraft:item' }).filter(e => e.getComponent('minecraft:item').itemStack.typeId === 'bass:worm').length; pass('digging turns up worms', bagged(s, 'bass:worm') + loose > 0, `${bagged(s, 'bass:worm')} worms from ${dug} blocks`);
    },
  };
  const newcomers = {
    // carp swim in fives a block off the bottom at most, all over the water; arowana each to a place of its own; barramundi in one school
    async school() {
      const p = await pool(195, 16, 5), fish = [0, 1, 2, 3, 4].map(i => drop(CP, 12 + i, Y - 2, p.z + i % 3, 50)); await wait(240); const w = await watch(fish, 900, f => ({ x: f.location.x, y: f.location.y - (Y - 4) }));
      const n = Math.min(...w.rows.map(r => r.length)); let tight = 0; for (let i = 0; i < n; i++) { const xs = w.rows.map(r => r[i].x).sort((a, b) => a - b); if (xs[4] - xs[0] < 7) tight++; }
      pass('carp keep to the bottom block', part(w.all, r => r.y < 1.35) > .9, `highest ${Math.max(...w.all.map(r => r.y)).toFixed(1)}, ${pct(part(w.all, r => r.y < 1.35))} within a block`); pass('five of them together', tight / n > .7, pct(tight / n)); const xs = w.all.map(r => r.x); pass('and go all over the water', Math.max(...xs) - Math.min(...xs) > 14, `${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} blocks`); for (const f of fish) f.remove();
    },
    async alone() {
      const p = await pool(220, 18, 5), z = Math.floor(p.z); for (const [x, k] of [[8, 0], [38, 0]]) cmd(`fill ${x} ${Y - 3} ${z + k} ${x} ${Y + 1} ${z + k} mangrove_roots`); for (const [x, k] of [[23, -4], [24, -4], [23, -3], [24, -3], [25, -4], [25, -3]]) cmd(`setblock ${x} ${Y + 1} ${z + k} waterlily`);
      cmd(`fill 30 ${Y - 4} ${z + 4} 30 ${Y - 3} ${z + 4} oak_log`); const fish = [0, 1].map(i => drop(AR, 20 + i * 4, Y - 1, p.z, 55)); await wait(500); const w = await watch(fish, 900, f => ({ x: f.location.x, z: f.location.z, by: Math.min(near(f, 8.5, z + .5), near(f, 38.5, z + .5), near(f, 24.5, z - 2.5)) })), n = Math.min(...w.rows.map(r => r.length)); let far = 0; for (let i = 0; i < n; i++) if (Math.hypot(w.rows[0][i].x - w.rows[1][i].x, w.rows[0][i].z - w.rows[1][i].z) > 6) far++;
      pass('arowana live apart', far / n > .6, pct(far / n)); pass('by roots and lily pads', part(w.all, r => r.by < 6.5) > .6, pct(part(w.all, r => r.by < 6.5))); for (const f of fish) f.remove();
    },
    // carp nose along the bottom; arowana never rest and keep near the top; barramundi hang by the roots
    async carp() { const p = await pool(120, 16, 5), fish = [0, 1, 2, 3].map(i => drop(CP, 12 + i, Y - 2, p.z + i, 50)); await wait(300); let feed = 0, n = 0, low = 0; for (let i = 0; i < 120; i++) { await wait(10); for (const f of fish) { n++; if (f.getProperty('bass:state') === 7) { feed++; if (f.location.y < Y - 3) low++; } } } pass('carp feed on the bottom', feed / n > .1 && feed / n < .8 && low / feed > .85, `${pct(feed / n)} of the time, ${pct(low / feed)} of it near the floor at ${Y - 4}, y ${fish.map(f => (f.location.y - Y).toFixed(1)).join(' ')}`); for (const f of fish) f.remove(); },
    async arowana() { const p = await pool(145, 18, 5), fish = [0, 1, 2].map(i => drop(AR, 12 + i * 3, Y - 1, p.z + i, 55)); await wait(150); const log = await speeds(fish, 600), all = log.flat(), slow = part(all, q => q.v < .012), top = avg(fish.map(f => Y + .9 - f.location.y)); pass('arowana never stop swimming', slow < .03, `${pct(slow)} of ticks slow, mean ${avg(all.map(q => q.v * 20)).toFixed(2)} blocks/s`); pass('and stay near the top', top < 2.6, top.toFixed(1)); for (const f of fish) f.remove(); },
    async barramundi() { const p = await pool(170, 16, 4), z = Math.floor(p.z); for (const [x, k] of [[32, -2], [34, 1], [36, -1], [33, 3], [37, 2]]) cmd(`fill ${x} ${Y - 3} ${z + k} ${x} ${Y + 1} ${z + k} mangrove_roots`); const fish = [0, 1, 2, 3].map(i => drop(BM, 20 + i, Y - 2, p.z + i % 3, 44)); await wait(500); const w = await watch(fish, 600, f => ({ x: f.location.x })); pass('barramundi live among mangrove roots', part(w.all, r => r.x > 28.5 && r.x < 41) > .7, pct(part(w.all, r => r.x > 28.5 && r.x < 41))); for (const f of fish) f.remove(); },
  };
  // the red large minnow and the crankbait, the eggs that let out a school, and how dorado and mahseer keep company
  const tackle = {
    async schooleggs() {
      await Promise.all([[P[0], 'shiner', 6, 9], [P[1], 'minnow', 7, 10]].map(async ([p, kind, from, to]) => {
        const s = await angler('School' + Math.floor(p.z), p, [`bass:${kind}_school_egg`]); s.lookAtLocation({ x: 10, y: Y + 4.6, z: p.z }); await wait(8); s.useItemInSlot(0); await wait(3); s.stopUsingItem(); await wait(10);
        const n = baitIn(p).length; await wait(400); const all = baitIn(p), bag = s.getComponent('minecraft:inventory').container;
        pass(`one ${kind} school egg lets out a school`, n >= from && n <= to && all.every(f => f.typeId === 'bass:' + kind && f.isInWater) && all.length === n && spread(all).r < 2, `${n} fish, ${spread(all).r.toFixed(1)} from the middle, eggs left ${bag.getItem(0)?.amount}`);
      }));
    },
    async small() { const p = P[2]; for (const x of [12, 15, 18, 21]) stock(p, x, 30, FISH); const s = await angler('Too big', p, ['bass:rod', 'bass:lure_big']); const r = await fishFor(s, p, TWITCH, 700, 'big lure, small fish'); pass('small bass cannot take the large minnow', !r.bite && !catches(s).length, r.bite ? `bite after ${r.bite}` : 'no bite in 35 s'); },
    async large() { const p = P[3]; for (const x of [12, 15, 18, 21]) stock(p, x, 48, FISH); const s = await angler('Just right', p, ['bass:rod', 'bass:lure_big']); const r = await fishFor(s, p, TWITCH, 1300, 'big lure, big fish'); pass('a big bass takes the large minnow', !!r.bite, `bite ${r.bite} fight ${r.fight} ${catches(s)[0]?.id}`); },
    async crank() { const p = P[4]; for (const x of [12, 15, 18, 21]) stock(p, x, 48, FISH); const s = await angler('Crank', p, ['bass:rod', 'bass:lure_crank']); const r = await fishFor(s, p, TWITCH, 1300, 'crankbait'); pass('a big bass takes the crankbait', !!r.bite, `bite ${r.bite} fight ${r.fight} ${catches(s)[0]?.id}`); },
    async ranks() {                          // three likings that are easy to get wrong: a small fly for trout, a jig for mahseer and for barramundi
      if (!SUITE.includes('/')) await wait(600); for (const p of [P[0], P[1]]) for (const f of baitIn(p)) f.remove();        // the school eggs have these ponds first
      await Promise.all([[P[0], RT, 'bug', t => t % 60 < 4, 34], [P[1], GM, 'grub', HOP, 45], [P[5], BM, 'grub', HOP, 45]].map(async ([p, type, lure, style, cm]) => {
        for (const x of [12, 15, 18, 21]) stock(p, x, cm, type); const s = await angler('Rank' + Math.floor(p.z), p, ['bass:rod', 'bass:lure_' + lure]), r = await fishFor(s, p, style, 1300, lure); pass(`a ${type.slice(5)} takes the ${lure}`, !!r.bite, `bite ${r.bite} fight ${r.fight}`);
      }));
    },
    async dive() {
      const p = deep(84), s = await angler('Diver', p, ['bass:rod', 'bass:lure_crank']), bag = s.getComponent('minecraft:inventory').container, got = {};
      for (const lure of ['crank', 'big', 'minnow']) {
        bag.setItem(1, new ItemStack('bass:lure_' + lure)); await wait(30); s.lookAtLocation({ x: 30, y: Y + 7, z: p.z }); await wait(6); await cast(s); for (let i = 0; i < 80 && !lureOf(p)?.isInWater; i++) await wait(2); await wait(10);
        let low = 0; s.useItemInSlot(0); for (let i = 0; i < 100; i++) { await wait(2); const l = lureOf(p); if (!l) break; if (l.location.x > 9) low = Math.max(low, Y + 5 - l.location.y); if (l.location.x < 9) break; } s.stopUsingItem(); got[lure] = low;
        s.useItemInSlot(0); for (let i = 0; i < 200 && lureOf(p); i++) await wait(3); s.stopUsingItem(); await wait(30);
      }
      pass('the crankbait dives to four blocks, the large minnow to three', got.crank > 3.4 && got.crank < 4.8 && got.big > 2.5 && got.big < 3.6 && got.minnow > 1.9 && got.minnow < 2.9, Object.entries(got).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
    },
    async dorado() {
      const p = await pool(195, 22, 5), fish = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => drop(GD, 16 + i % 5 * .8, Y - 2, p.z - 1 + (i < 5 ? 0 : 1.2), [28, 48, 72][i % 3])); await wait(600);
      let n = 0, mid_ = 0, top = 0, together = 0, m = 0; for (let i = 0; i < 80; i++) { await wait(10); for (const f of fish) { const d = (Y + 1 - f.location.y) / 5; n++; if (d > .25 && d < .8) mid_++; if (d < .2) top++; } const c = spread(fish); together += fish.filter(f => dist(f.location, c.c) < 9).length / fish.length; m++; }
      pass('ten dorado keep together in mid water', mid_ / n > .7 && top / n < .12 && together / m > .75, `mid water ${(mid_ / n * 100).toFixed(0)}%, near the top ${(top / n * 100).toFixed(0)}%, ${(together / m * 100).toFixed(0)}% within 9 of the middle`);
    },
    async pace() {
      const a = await pool(150, 12, 5), b = await pool(170, 12, 5); await wait(200); const little = drop(GD, 20, Y - 2, a.z, 28), big = drop(GD, 20, Y - 2, b.z, 75); await wait(120);
      const log = await speeds([little, big], 500), pace = log.map(l => avg(l.filter(q => q.s === 0 && !q.dry).map(q => q.v)));
      pass('a big dorado cruises slower than a small one, but not slowly', pace[1] < pace[0] * .82 && pace[1] > .05, `small ${(pace[0] * 20).toFixed(2)}, big ${(pace[1] * 20).toFixed(2)} blocks a second`);
    },
    async mahseer() {
      const p = await pool(120, 22, 5), fish = []; for (let i = 0; i < 20; i++) fish.push(drop(GM, 16 + i % 5 * .8, Y - 3, p.z - 2 + Math.floor(i / 5) * 1.1, [26, 45][i % 2])); await wait(700);
      let together = 0, m = 0; for (let i = 0; i < 60; i++) { await wait(10); const c = spread(fish); together += fish.filter(f => dist(f.location, c.c) < 10).length; m++; }
      pass('twenty mahseer keep together', together / m > 15 && fish.every(f => f.isValid && f.isInWater), `${(together / m).toFixed(1)} of 20 within 10 of the middle`);
    },
  };
  const kinds = {
    async trout() {
      const p = P[0]; for (const x of [12, 15, 18, 21]) stock(p, x, 34, RT); const s = await angler('Fly', p, ['bass:rod', 'bass:lure_fly']); const r = await fishFor(s, p, t => t % 60 < 4, 1300, 'fly'), c = catches(s)[0];
      pass('a fly lands a rainbow trout', r.landed && /^bass:trout_catch_2$/.test(c?.id), `bite ${r.bite} fight ${r.fight} ticks, ${c?.id} "${c?.name}"`);
      if (!c) return; for (const f of fishIn(p)) f.remove(); for (const x of [12, 15, 18, 21]) stock(p, x, 34, FISH); s.getComponent('minecraft:inventory').container.setItem(1, new ItemStack('bass:lure_minnow', 4)); s.selectedSlotIndex = 0; s.lookAtLocation({ x: 24, y: Y + 5, z: p.z }); await wait(8);
      const q = await fishFor(s, p, TWITCH, 1300, 'second kind'); const all = catches(s); pass('each kind has a slot of its own', q.landed && all.length === 2 && all.every(x => x.n === 1), all.map(x => `${x.id} x${x.n} in ${x.slot}`).join(', '));
    },
    async spoon() { const p = P[1]; for (const x of [12, 15, 18, 21]) stock(p, x, 50, RT); const s = await angler('Spoon', p, ['bass:rod', 'bass:lure_spoon']); const r = await fishFor(s, p, t => t % 50 < 32, 1300, 'spoon'); pass('a spoon lands a big trout', r.landed, `bite ${r.bite} fight ${r.fight} ticks, ${catches(s)[0]?.id}`); if (!r.landed) say('spoon trace', r.line.join(' ')); },
    async smallmouth() { const p = P[2]; for (const x of [12, 15, 18, 21]) stock(p, x, 46, SB); const s = await angler('Grub', p, ['bass:rod', 'bass:lure_grub']); const r = await fishFor(s, p, HOP, 1300, 'grub'); pass('a grub lands a big smallmouth', r.landed && catches(s)[0]?.id === 'bass:smallmouth_catch_3_two', `bite ${r.bite} fight ${r.fight} ticks, ${catches(s)[0]?.id}`); if (!r.landed) say('grub trace', r.line.join(' ')); },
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
  await Promise.all(Object.entries({ fishing: tests, keeping: more, land, habits, kinds, fresh, trout, hooks, rigs, newcomers, schools, wood, gill, small, taste, tackle }[SUITE.split('/')[0]]).filter(([k]) => !SUITE.includes('/') || SUITE.endsWith('/' + k)).map(([k, f]) => f().catch(e => pass(k, false, e + ' ' + e.stack))));
  say('DONE', JSON.stringify(Object.fromEntries(Object.entries(results).filter(([, v]) => typeof v === 'boolean'))));
}
/** Waits in real places, warm and cold, for fish to turn up. run.py finds the places with /locate. */
// ---- the finished map (run.py ... --map file.mcworld); plan coordinates as in map/design.py
const at = (x, z, y) => ({ x: -609 - x + .5, y, z: -2085 - z + .5 }), RIVER = [[478, 520], [520, 478], [566, 452], [596, 408], [560, 372], [500, 384], [462, 352], [486, 306], [544, 288], [560, 244], [512, 216], [448, 236], [400, 262], [356, 242]];
async function lake() {
  const spots = { 'big lake': [235, 480, 1], 'east bay': [480, 600, 1], stream: [262, 240, 0], 'lower stream': [300, 335, 0], 'forest lake': [300, 62, 0], river: [540, 290, 0], 'new river': [740, 285, 2], lagoon: [975, 300, 3], cliff: [135, 575, 4] }, sum = {}, home = {};
  cmd('gamerule domobspawning true'); await Promise.all(Object.entries(spots).map(async ([name, [x, z, warm]], k) => {
    const o = at(x, z, 82); cmd(`tickingarea add circle ${o.x | 0} 62 ${o.z | 0} 3 k${k} true`); await wait(60); const s = spawnSimulatedPlayer({ dimension: dim, ...o }, 'Guest' + k, GameMode.Creative); s.fly(); await wait(1300);
    const near = q => dim.getEntities({ ...q, location: o, maxDistance: 85 }), n = {}; for (const f of [...near(ANY), ...near({ families: ['bass_bait'] })]) { const t = f.typeId.slice(5); n[t] = (n[t] ?? 0) + 1; if (!f.isInWater) n.dry = (n.dry ?? 0) + 1; if (/largemouth|smallmouth/.test(t)) { const l = f.location, box = new BlockVolume({ x: l.x - 3, y: l.y - 6, z: l.z - 3 }, { x: l.x + 3, y: l.y + 6, z: l.z + 3 }), has = q => { try { return dim.getBlocks(box, q, true).getCapacity() > 0; } catch { return false; } }; const k = has({ includeTypes: ['minecraft:spruce_log', 'minecraft:dark_oak_log', 'minecraft:stripped_spruce_log', 'minecraft:oak_log', 'minecraft:spruce_planks'] }) ? 'wood' : has({ includeTypes: ['minecraft:waterlily'] }) ? 'pads' : has({ includeTypes: ['minecraft:kelp', 'minecraft:seagrass'] }) ? 'weeds' : 'open'; home[t] ??= {}; home[t][k] = (home[t][k] ?? 0) + 1; } } sum[name] = n; say(name, JSON.stringify(n), dim.getBiome(at(x, z, 63)).id);
    if (warm > 1) return pass(`${name}: the right fish are there`, warm === 2 ? n.dorado > 0 && n.mahseer > 0 : warm === 3 ? n.peacock > 0 && n.dorado > 0 && n.mahseer > 0 : n.trout > 0 || n.brown_trout > 0, JSON.stringify(n));
    pass(`${name}: the right fish are there`, warm ? n.largemouth > 0 && !(n.trout > 0) : n.trout > 0 && !(n.largemouth > 2), JSON.stringify(n)); }));
  const g = Object.values(sum).reduce((a, n) => ({ shiner: a.shiner + (n.shiner ?? 0), minnow: a.minnow + (n.minnow ?? 0) }), { shiner: 0, minnow: 0 }); pass('small fish turn up too', g.shiner > 0 && g.minnow > 0, JSON.stringify(g)); say('bass keep within three blocks of', JSON.stringify(home)); say('DONE');
}
const EAST = [[546, 258], [585, 276], [628, 284], [672, 268], [716, 284], [762, 280], [806, 300], [850, 292], [892, 302], [950, 300]];          // the second river, down the middle and out into the lagoon
/** Somebody takes a boat up the narrow half of the river, and out from the first pier. */
async function river() {
  const east = SUITE === 'lake/east', ROUTE = east ? EAST : RIVER, start = east ? 0 : 4, bend = []; for (let i = start; i < ROUTE.length - 1; i++) { const [p, q, r, u] = [Math.max(i - 1, 0), i, i + 1, Math.min(i + 2, ROUTE.length - 1)].map(k => ROUTE[k]); for (let t = 0; t < 1; t += .125) { const f = k => .5 * (2 * q[k] + (r[k] - p[k]) * t + (2 * p[k] - 5 * q[k] + 4 * r[k] - u[k]) * t * t + (3 * q[k] - p[k] - 3 * r[k] + u[k]) * t ** 3); bend.push(at(f(0), f(1), 63)); } }
  const way = bend, a = way[0], b = way[1]; ROUTE.slice(start).forEach(([x, z], i) => { const q = at(x, z, 62); cmd(`tickingarea add circle ${q.x | 0} 62 ${q.z | 0} 2 r${i} true`); }); await wait(80); const yaw = Math.atan2(-(b.x - a.x), b.z - a.z) * 180 / Math.PI; const boat = dim.spawnEntity('bass:boat', { ...a, y: 62.88 }, { initialRotation: yaw }); boat.setRotation({ x: 0, y: yaw });
  const s = spawnSimulatedPlayer({ dimension: dim, ...a, y: 65 }, 'Skipper', GameMode.Creative); await wait(80); const helm = dim.getEntities({ type: 'bass:helm', location: a, maxDistance: 9 })[0]; say('helm', !!helm, 'boat tags', new ItemStack('minecraft:oak_boat').getTags().join()); s.interactWithEntity(helm); await wait(8); pass('at the wheel', !!s.getComponent('minecraft:riding')); let k = 1, stuck = 0, went = 0, last = boat.location;
  for (let t = 0; t < 1750 && k < way.length; t++) { const p = boat.location, q = way[k]; if (Math.hypot(q.x - p.x, q.z - p.z) < 4) { k++; continue; } const want = Math.atan2(-(q.x - p.x), q.z - p.z) * 180 / Math.PI, off = ((want - boat.getRotation().y + 540) % 360) - 180; cmd(`scriptevent bass:stick ${off > 6 ? -1 : off < -6 ? 1 : 0} 1`); await wait(1); const m = Math.hypot(boat.location.x - last.x, boat.location.z - last.z); went += m; if (m < .05) stuck++; last = boat.location; }
  pass('the boat fits up the river', went > 200 && stuck < 200, `${went.toFixed(0)} blocks, ${k} of ${way.length} marks, stuck ${stuck} ticks, at plan ${(-609 - last.x).toFixed(0)},${(-2085 - last.z).toFixed(0)} y ${last.y.toFixed(2)}`); say('DONE');
}
/** Warm country and hills: do the fish that come in groups turn up there? In each place a lake is dug with a narrow run of water beside it. */
const isWet = p => { try { return dim.getBlock(p).isLiquid; } catch { return 'unloaded'; } };
async function warm() {
  const places = await new Promise(r => { const got = []; system.afterEvents.scriptEventReceive.subscribe(e => { if (e.id !== 'bass:goto') return; if (e.message === 'end') r(got); else got.push(e.message.split(' ')); }); say('READY'); }); cmd('gamerule domobspawning true'); cmd('tickingarea remove_all'); const all = {};
  await Promise.all(places.map(async ([name, x, z], k) => {
    const o = { x: +x + 8, y: 100, z: +z + 8 }; cmd(`tickingarea add circle ${o.x} 64 ${o.z} 3 w${k} true`); for (let i = 0, g = 999; i < 90 && g > 300; i++) { await wait(10); try { g = dim.getTopmostBlock({ x: o.x + 40, z: o.z })?.y ?? 999; } catch { } }
    await wait(60); const y = 63, X = o.x + 14, box = (a, b, c, d, id, low, high) => cmd(`fill ${X + a} ${y + low} ${o.z + b} ${X + c} ${y + high} ${o.z + d} ${id}`); for (const [b, d] of [[-24, -9], [-8, 8], [9, 24]]) { box(-2, b, 22, d, 'air', 1, 20); box(-2, b, 22, d, 'air', 21, 40); box(-2, b, 22, d, 'dirt', -5, 0); } box(0, -14, 20, 4, 'water', -4, 0); box(8, 5, 13, 23, 'water', -4, 0);
    const s = spawnSimulatedPlayer({ dimension: dim, x: X - 8, y: 90, z: o.z }, 'Rover' + k, GameMode.Creative); s.fly(); const n = {}; for (let i = 0; i < 20; i++) { await wait(60); } for (const f of dim.getEntities({ ...ANY, location: { ...o, y: 63 }, maxDistance: 80 })) { const t = f.typeId.slice(5); n[t] = (n[t] ?? 0) + 1; } all[name.slice(10)] = n; say(name, 'water at the pool', isWet({ x: X + 6, y: y - 1, z: o.z - 5 }), dim.getBiome({ ...o, y: 63 }).id, dim.getBiome({ ...o, y: 63 }).getTags().join(), JSON.stringify(n));
  }));
  pass('peacock bass in the jungle and the mangroves', ['jungle', 'mangrove_swamp'].every(k => !all[k] || all[k].peacock > 0)); pass('dorado in warm running water', ['jungle', 'savanna', 'mangrove_swamp'].some(k => all[k]?.dorado > 0)); pass('mahseer in the hills', all.extreme_hills?.mahseer > 0); pass('none of them in the wrong country', !(all.extreme_hills?.peacock > 0) && !(all.savanna?.peacock > 0) && !(all.savanna?.trout > 0)); say('DONE');
}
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
    if (g && !river) { dig(at.x + 16, at.z - 10, 20, 4); for (const q of small(at)) dig(...q, 1); at.y = y + 6; }          // a lake, and ponds one deep: 4x4, 3x3, 5x5
    const s = spawnSimulatedPlayer({ dimension: dim, ...at }, 'Walker' + k, GameMode.Creative); s.fly(); const here = () => dim.getEntities(ANY).filter(f => [FISH, SB, RT].includes(f.typeId) && Math.hypot(f.location.x - at.x, f.location.z - at.z) < 90), n = { lb: 0, sb: 0, rt: 0 };
    await wait(1100); const all = here(); for (const f of all) n[{ [FISH]: 'lb', [SB]: 'sb', [RT]: 'rt' }[f.typeId]]++;
    const inPond = (f, x0, z0, w) => f.location.x >= x0 && f.location.x <= x0 + w && f.location.z >= z0 && f.location.z <= z0 + w && f.location.y > y - 1.3, ponds = river ? [] : small(at).map(q => `${q[2]}:` + (all.filter(f => inPond(f, ...q)).map(f => f.typeId.slice(5, 7)).join('+') || '-'));
    const by = { warm: { lb: 0, sb: 0, rt: 0 }, cold: { lb: 0, sb: 0, rt: 0 } }; for (const f of all) by[(first.get(f.id) ?? dim.getBiome(f.location)).hasTags(['spawns_cold_variant_farm_animals']) ? 'cold' : 'warm'][{ [FISH]: 'lb', [SB]: 'sb', [RT]: 'rt' }[f.typeId]]++;
    seen[name] = { ...n, by, cold, river, ponds }; let tags = ''; try { tags = dim.getBiome({ ...at, y }).id; } catch {}
    say(name, `(${tags})`, at.x, at.z, `${most} of 49 right,`, JSON.stringify(n), river ? '' : `ponds ${ponds.join(' ')};`, all.map(f => `${f.typeId.slice(5, 7)} ${f.getProperty('bass:cm').toFixed(0)}@${(first.get(f.id) ?? dim.getBiome(f.location)).id.slice(10)}${f.isInWater ? '' : ` (dry at ${(f.location.x - at.x).toFixed(1)} ${(f.location.y - y).toFixed(1)} ${(f.location.z - at.z).toFixed(1)} in ${dim.getBlock(f.location).typeId}, below ${dim.getBlock(f.location).below().typeId}, state ${f.getProperty('bass:state')})`}`).join(', '));
  }));
  const v = Object.values(seen), sum = (where, k) => v.reduce((n, o) => n + o.by[where][k], 0), row = w => `largemouth ${sum(w, 'lb')}, smallmouth ${sum(w, 'sb')}, trout ${sum(w, 'rt')}`;
  pass('fish spawn by themselves everywhere', v.every(o => o.lb + o.sb + o.rt > 0)); pass('ordinary biomes: mostly largemouth', sum('warm', 'lb') > sum('warm', 'sb') && sum('warm', 'rt') < sum('cold', 'rt') / 3, row('warm') );
  pass('cold biomes: mostly smallmouth and trout', sum('cold', 'sb') > sum('cold', 'lb') && sum('cold', 'rt') > sum('cold', 'lb'), row('cold')); const p = v.filter(o => !o.river && o.by.cold.rt).flatMap(o => o.ponds); pass('no trout in cold ponds', p.length > 0 && !p.some(q => /tr|br/.test(q)), p.join(' ')); say('DONE');
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch(e => say('CRASH', e, e.stack)), 20));
