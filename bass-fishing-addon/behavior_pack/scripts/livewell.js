// The live well in the boat's deck: up to twenty fish of any kind, seen swimming in a lit tank. The tank and its fish
// are only there while somebody looks: put up in the air over the boat, with that player's camera in front of them.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData, FormCancelationReason, uiManager } from '@minecraft/server-ui';
import { BOAT_ITEM, SPECIES, WELL, blocksOf, clamp, weigh } from './config.js';
import { actionBar, add, alive, dist, isWater, now, puff, quietly, sound } from './util.js';
import { flee, spawnFish } from './fish.js';
import { countCatch, stow, unstow } from './stringer.js';

const TANK = 'bass:well', SHOWN = Object.fromEntries(Object.entries(SPECIES).map(([k, s]) => [k, `bass:well_${s.model}`]));
/** @type {Map<string, any>} player id -> what they are looking at */
const looks = new Map();

// ------------------------------------------------------------------ the fish kept on a boat
const load = holder => { try { return JSON.parse(String(holder.getDynamicProperty('bass:well') ?? '[]')).filter(f => SPECIES[f.kind]); } catch { return []; } };
const save = (holder, fish) => holder.setDynamicProperty('bass:well', fish.length ? JSON.stringify(fish) : undefined);
const plain = f => ({ kind: f.kind, cm: +f.cm.toFixed(2), gp: +f.gp.toFixed(2), sex: f.sex, ...(f.name ? { name: f.name } : {}) });
/** The boat as an item, with its fish still in it. */
export function packed(boat) {
  const item = new ItemStack(BOAT_ITEM, 1), fish = load(boat); if (!fish.length) return { item, n: 0 };
  save(item, fish); item.setLore([`§r§7ปลาในช่องเก็บ ${fish.length} ตัว`]); return { item, n: fish.length };
}
/** Moves the fish of a boat item onto the boat it has just become. In creative the item stays, but empty. */
export function unpack(player, boat) {
  const bag = player.getComponent('minecraft:inventory')?.container, item = bag?.getItem(player.selectedSlotIndex); if (item?.typeId !== BOAT_ITEM) return;
  const fish = load(item); if (!fish.length) return; save(boat, fish); save(item, []); item.setLore([]); bag.setItem(player.selectedSlotIndex, item);
}

// ------------------------------------------------------------------ the tank
/** Where each fish keeps to, in sixteenths of a block from the middle: small ones near the glass so that none is hidden. */
function lane(slot, long) {
  const x = ((slot * 3 % 4) - 1.5) * 11 + (slot % 3 - 1) * 3, room = 27 - long * 8;
  return { x: clamp(x, -room + 3, room - 3), y: 8.5 - slot % 5 * 4 - slot % 4 * .5, z: long < .3 ? 5 - slot * 7 % 9 * .8 : 1 - slot * 11 % 26 * .4, sway: Math.max(3, Math.min(5 + slot % 3 * 2, room - Math.abs(clamp(x, -room + 3, room - 3)))) };
}
const set = (e, o) => { for (const k in o) quietly(() => e.setProperty(`bass:${k}`, o[k])); };
function show(l, f, above) {
  const long = blocksOf(f.kind, f.cm), used = new Set(l.shown.map(s => s.slot)); let slot = 0; while (used.has(slot)) slot++;
  const e = quietly(() => l.dim.spawnEntity(/** @type {any} */ (SHOWN[f.kind]), l.at, { initialRotation: 0 })); if (!e) return;
  const home = lane(slot, long); set(e, { size: long, seed: slot, ...home, y: above ? 18 : home.y, front: 0 }); l.shown.push({ f, e, slot, long, home });
}
/** Out of the way of the one in front: towards the back wall, above it or below. */
const behind = h => ({ ...h, y: h.y * .55 + (h.y > 0 ? 4 : -4.5), z: Math.min(-7, -9 + h.z * .3), front: 0 });
/** Sends every fish to its place for what is being looked at, and the camera with them. */
function arrange(l) {
  l.shown.forEach((s, i) => {
    if (!alive(s.e)) return; if (!l.all && i === l.i) return set(s.e, { x: 0, y: .5, z: 5, sway: 0, front: 1 });
    set(s.e, l.all ? { ...s.home, front: 0 } : behind(s.home));
  });
  const one = !l.all && l.shown[l.i], far = one ? Math.max(.62, one.long * 1.75) + .31 : WELL.far;
  quietly(() => l.player.camera.setCamera('minecraft:free', { location: add(l.at, { x: 0, y: -far * .07, z: -far }), rotation: { x: 0, y: 0 }, easeOptions: l.begun ? { easeTime: .45, easeType: 'InOutSine' } : undefined }));
  if (!l.begun) quietly(() => l.player.camera.setFov({ fov: WELL.fov })); l.begun = true;
}
function leave(l, i, up) {
  const [s] = l.shown.splice(i, 1); l.i = clamp(l.i, 0, Math.max(0, l.shown.length - 1)); if (!s) return undefined;
  save(l.boat, l.shown.map(q => plain(q.f))); if (alive(s.e)) { set(s.e, { y: up ? 24 : -24 }); system.runTimeout(() => { if (alive(s.e)) s.e.remove(); }, 16); } return s.f;
}

// ------------------------------------------------------------------ the buttons
const name = f => f.name ?? SPECIES[f.kind].name, OFF = 'off', SHUT = 6;
function words(l) {
  const n = l.shown.length, one = !l.all && l.shown[l.i], kilos = l.shown.reduce((k, s) => k + WELL.kilos(s.f), 0);
  const bar = Array.from({ length: WELL.room }, (_, i) => i >= n ? '§8■' : one && i === l.i ? '§6■' : '§b■').join('');
  const text = !n ? 'ยังไม่มีปลา' : one ? `${name(one.f)}\n§b${one.f.cm.toFixed(1)} ซม.  ${weigh(one.f)}  ${one.f.sex ? 'เมีย' : 'ผู้'}` : `ทั้งหมด ${n} ตัว\n§bน้ำหนักรวม ${kilos < .1 ? `${Math.round(kilos * 1000)} กรัม` : `${kilos.toFixed(2)} กก.`}`;
  const carried = countCatch(l.player), many = one && n > 1, whole = l.all && n;
  return { title: `ช่องเก็บปลา ${n}/${WELL.room}  ${bar}`, text: l.note ? `${text}\n§e${l.note}` : text,
    buttons: [many ? '<' : OFF, many ? '>' : OFF, one ? 'หยิบขึ้นมา' : whole ? 'หยิบทั้งหมด' : OFF, one ? 'ปล่อยลงน้ำ' : whole ? l.sure ? 'ยืนยันปล่อย' : 'ปล่อยทั้งหมด' : OFF, carried && n < WELL.room ? `ใส่ปลา (${carried})` : OFF, n ? l.all ? 'ดูทีละตัว' : 'ดูทั้งช่อง' : OFF, 'ปิดฝา'] };
}
/** What a button does. Returns false when it shuts the lid. */
function press(l, button) {
  if (button === SHUT) return false;
  const n = l.shown.length, one = l.shown[l.i], { sure } = l; l.note = ''; l.sure = false;
  if (l.all && n && button === 2) {                                            // as many as there is room for in the bag
    let got = 0; while (l.shown.length && stow(l.player, l.shown[0].f) >= 0) { leave(l, 0, true); got++; }
    l.note = !l.shown.length ? `หยิบขึ้นมาทั้งหมด ${got} ตัวแล้ว` : got ? `หยิบได้ ${got} ตัว ช่องเก็บของเต็ม` : 'ช่องเก็บของเต็ม'; if (got) splash(l.boat);
  } else if (l.all && n && button === 3) {                                     // cannot be undone, so it takes a second press
    if (!sure) { l.sure = true; l.note = `ปล่อยทั้ง ${n} ตัวลงน้ำ? กดอีกครั้งเพื่อยืนยัน`; return true; }
    let gone = 0; while (l.shown.length && setFree(l, l.shown[0].f, gone)) { leave(l, 0, true); gone++; } l.note = gone ? `ปล่อย ${gone} ตัวลงน้ำแล้ว` : 'ไม่มีน้ำข้างเรือให้ปล่อย';
  } else if (button === 0 && n) l.i = (l.i + n - 1) % n; else if (button === 1 && n) l.i = (l.i + 1) % n;
  else if (button === 2 && one) { if (stow(l.player, one.f) < 0) l.note = 'ช่องเก็บของเต็ม'; else { leave(l, l.i, true); l.note = `หยิบ ${name(one.f)} ขึ้นมาแล้ว`; splash(l.boat); } }
  else if (button === 3 && one) { if (setFree(l, one.f)) { leave(l, l.i, true); l.note = `ปล่อย ${name(one.f)} ลงน้ำแล้ว`; } else l.note = 'ไม่มีน้ำข้างเรือให้ปล่อย'; }
  else if (button === 4 && n < WELL.room) { const f = unstow(l.player); if (f) { show(l, f, true); l.i = l.shown.length - 1; save(l.boat, l.shown.map(q => plain(q.f))); l.note = `ใส่ ${name(f)} แล้ว`; splash(l.boat); } }
  else if (button === 5) l.all = !l.all;
  return true;
}
/** Over the side. `turn`: how many went before it just now; they go in on both sides, and only the first few splash. */
function setFree(l, f, turn = 0) {
  const p = l.boat.location, a = l.boat.getRotation().y * Math.PI / 180, spots = [-1.9, 1.9, -2.6, 2.6].map(r => ({ x: p.x - Math.cos(a) * r, y: p.y - .6, z: p.z - Math.sin(a) * r })).filter(q => isWater(l.boat.dimension, q)), spot = spots[turn % (spots.length || 1)];
  const e = spot && quietly(() => spawnFish(l.boat.dimension, spot, f)); if (!e) return false; flee(e, p, 1200); if (turn < 4) sound(l.boat.dimension, 'random.splash', p, .7, 1.1); if (turn < 4) puff(l.boat.dimension, 'bass:splash', add(spot, { x: 0, y: .6, z: 0 })); return true;
}
const splash = boat => sound(boat.dimension, 'random.splash', boat.location, .4, 1.5);

// ------------------------------------------------------------------ opening and shutting
export const peeking = player => looks.has(player.id);
/** Tapping the lid: a fish in the hand goes in, otherwise the lid opens. */
export function tapWell(player, boat, plainForm = player.isSneaking) {
  if (looks.has(player.id) || now() - (tapped.get(player.id) ?? -99) < 8) return; tapped.set(player.id, now());
  if ([...looks.values()].some(l => l.boat.id === boat.id)) return actionBar(player, '§eมีคนเปิดช่องเก็บปลาอยู่');
  if (countCatch(player, true)) {
    const fish = load(boat); if (fish.length >= WELL.room) return actionBar(player, `§eช่องเก็บปลาเต็มแล้ว ${WELL.room} ตัว`);
    const f = unstow(player); if (!f) return; save(boat, [...fish, plain(f)]); splash(boat); return actionBar(player, `§aใส่ ${name(f)} ${f.cm.toFixed(1)} ซม. แล้ว  §f${fish.length + 1}/${WELL.room}`);
  }
  const at = { ...boat.location, y: Math.min(boat.location.y + WELL.up, boat.dimension.heightRange.max - 8) };
  /** @type {any} */ const l = { player, boat, dim: boat.dimension, at, plainForm, i: 0, all: true, sure: false, note: '', shown: [], from: player.location }; looks.set(player.id, l);
  sound(l.dim, 'open.barrel', boat.location, .8, 1.2); quietly(() => player.setDynamicProperty('bass:peek', true));
  quietly(() => player.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: .15, holdTime: .45, fadeOutTime: .3 } }));
  for (const e of quietly(() => l.dim.getEntities({ families: ['bass_show'], location: at, maxDistance: 3 })) ?? []) e.remove();                                                                  // an older tank, left standing here
  l.tank = quietly(() => l.dim.spawnEntity(/** @type {any} */ (TANK), at, { initialRotation: 0 })); for (const f of load(boat)) show(l, f, false);
  system.runTimeout(() => { if (looks.get(player.id) === l) { arrange(l); ask(l); } }, 5);
}
const tapped = new Map();
async function ask(l) {
  let busy = 0;
  while (looks.get(l.player.id) === l) {
    const w = words(l), form = new ActionFormData().title((l.plainForm ? '' : 'bass_well:') + w.title).body(w.text), map = [];
    w.buttons.forEach((b, i) => { if (l.plainForm && b === OFF) return; form.button(b); map.push(i); });
    let r; try { r = await form.show(l.player); } catch { break; } if (looks.get(l.player.id) !== l) return;
    if (r.cancelationReason === FormCancelationReason.UserBusy && busy++ < 40) { await new Promise(go => system.runTimeout(() => go(undefined), 5)); continue; }
    if (r.selection === undefined || !alive(l.boat) || !press(l, map[r.selection])) break; busy = 0; arrange(l);
  }
  shut(l);
}
function shut(l) {
  if (looks.get(l.player.id) !== l) return; looks.delete(l.player.id); const { player } = l;
  if (player.isValid) {
    tapped.set(player.id, now()); quietly(() => uiManager.closeAllForms(player)); quietly(() => player.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0, holdTime: .15, fadeOutTime: .3 } }));
    quietly(() => player.camera.clear()); quietly(() => player.setDynamicProperty('bass:peek', undefined)); sound(l.dim, 'close.barrel', player.location, .8, 1.2);
  }
  system.runTimeout(() => { for (const e of [l.tank, ...l.shown.map(s => s.e)]) if (alive(e)) e.remove(); }, 2);
}
/** Shuts the well of this boat, if anyone has it open. */
export function shutWell(boat) { for (const l of [...looks.values()]) if (l.boat.id === boat.id) shut(l); }
let rounds = 0;
system.runInterval(() => {                    // lost its boat or its player, or the player is no longer beside it
  for (const l of [...looks.values()]) if (!l.player.isValid || !alive(l.boat) || l.player.dimension.id !== l.dim.id || dist(l.player.location, l.boat.location) > 5) shut(l);
  if (rounds++ % 10) return; const mine = new Set([...looks.values()].flatMap(l => [l.tank, ...l.shown.map(s => s.e)].filter(alive).map(e => e.id)));          // left standing when the world was closed
  for (const dim of new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension])).values()) for (const e of quietly(() => dim.getEntities({ families: ['bass_show'] })) ?? []) if (!mine.has(e.id) && ![...looks.values()].some(l => dist(l.at, e.location) < 1)) e.remove();
}, 10);
world.afterEvents.entityHurt.subscribe(({ hurtEntity }) => { const l = looks.get(hurtEntity.id); if (l) shut(l); }, { entityTypes: ['minecraft:player'] });
world.afterEvents.playerSpawn.subscribe(({ player }) => { if (player.getDynamicProperty('bass:peek')) { player.setDynamicProperty('bass:peek', undefined); quietly(() => player.camera.clear()); } });
world.afterEvents.playerLeave.subscribe(({ playerId }) => { const l = looks.get(playerId); tapped.delete(playerId); if (l) shut(l); });
// For the tests, whose players cannot press the buttons of a form: "bass:well 2" presses the third, and "bass:stock lb 60 5" hands everyone five fish of 60 cm.
system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
  if (id === 'bass:stock') { const [kind, cm, n] = message.split(' '); if (SPECIES[kind]) for (const p of world.getAllPlayers()) for (let i = 0; i < Number(n); i++) stow(p, { kind, cm: Number(cm), gp: Number(cm), sex: i % 2 }); }
  if (id === 'bass:well') for (const l of [...looks.values()]) if (press(l, Number(message))) arrange(l); else shut(l);
});
