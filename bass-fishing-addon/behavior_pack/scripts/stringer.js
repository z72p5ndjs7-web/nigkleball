// Caught fish: up to five live in one inventory slot, and the one on top is lifted by the lip.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { NET, PER_SLOT, SCOOP, SPECIES, TWO_HANDS, blocksOf, clamp, heldId, label, readId, sizeOf, weigh } from './config.js';
import { actionBar, add, aim, alive, blockAt, isWater, now, quietly, sound, splash, sub, waterAhead } from './util.js';
import { flee, forgetFish, isBusy, isFish, isHooked, near, readFish, smallNear, spawnFish } from './fish.js';

const bagOf = p => p.getComponent('minecraft:inventory')?.container;
const kindIn = item => readId(item?.typeId, 'catch')?.kind;
export const isCatch = item => !!kindIn(item);
export const readSlot = item => { const kind = kindIn(item); return kind ? JSON.parse(String(item.getDynamicProperty('bass:fish') ?? '[]')).map(f => ({ kind, ...f })) : []; };
const pack = f => ({ cm: +f.cm.toFixed(2), gp: +f.gp.toFixed(2), sex: f.sex, ...(f.name ? { name: f.name } : {}) });

/** The item for these fish; the first is the one in the hand. */
function itemFor(fish) {
  if (!fish.length) return undefined;
  const top = fish[0], kind = SPECIES[top.kind], item = new ItemStack(heldId(top.kind, top.cm), 1);
  item.setDynamicProperty('bass:fish', JSON.stringify(fish.map(pack)));
  item.nameTag = `§r§f${top.name ?? kind.name} ${top.cm.toFixed(1)} ซม. §7(${fish.length}/${PER_SLOT})`;
  item.setLore(fish.map((f, i) => `§r${i ? '§7' : '§e'}${i + 1}. ${f.name ? f.name + ' ' : ''}${label(f)}`));
  return item;
}
/** Puts a fish on the stringer, with others of its kind. Returns the slot, or -1 when the inventory is full. */
export function stow(player, fish) {
  const bag = bagOf(player); if (!bag) return -1;
  const slots = [...Array(bag.size).keys()], at = slots.find(i => { const n = readSlot(bag.getItem(i)); return n.length > 0 && n.length < PER_SLOT && n[0].kind === fish.kind; }) ?? slots.find(i => !bag.getItem(i)) ?? -1;
  if (at >= 0) bag.setItem(at, itemFor([fish, ...readSlot(bag.getItem(at))]));
  return at;
}
/** How many fish the player carries, or only those in the hand. */
export function countCatch(player, inHand = false) {
  const bag = bagOf(player); if (!bag) return 0; if (inHand) return readSlot(bag.getItem(player.selectedSlotIndex)).length;
  let n = 0; for (let i = 0; i < bag.size; i++) n += readSlot(bag.getItem(i)).length; return n;
}
/** Takes one fish off the stringer: the one in the hand, or else the first in the inventory. */
export function unstow(player) {
  const bag = bagOf(player); if (!bag) return undefined;
  for (const i of [player.selectedSlotIndex, ...Array(bag.size).keys()]) { const [f, ...rest] = readSlot(bag.getItem(i)); if (f) { bag.setItem(i, itemFor(rest)); return f; } }
  return undefined;
}
/** How many fish of this kind and size hang on the player's stringers, and one of them. */
export function strung(player, kind, size) {
  const bag = bagOf(player); let n = 0, one; for (let i = 0; bag && i < bag.size; i++) for (const f of readSlot(bag.getItem(i))) if (f.kind === kind && sizeOf(kind, f.cm) === size) { n++; one ??= f; } return { n, one };
}
/** Takes such a fish off the stringer for good. */
export function unhang(player, kind, size) {
  const bag = bagOf(player); for (let i = 0; bag && i < bag.size; i++) { const fish = readSlot(bag.getItem(i)), k = fish.findIndex(f => f.kind === kind && sizeOf(kind, f.cm) === size); if (k >= 0) { fish.splice(k, 1); bag.setItem(i, itemFor(fish)); return true; } }
  return false;
}
export function showCatch(player, fish) {
  const kind = SPECIES[fish.kind], best = Number(player.getDynamicProperty(kind.best) ?? 0), record = fish.cm > best;
  if (record) player.setDynamicProperty(kind.best, fish.cm);
  // in the chat corner, top left: a title would lie right across the fish in hand
  player.sendMessage(`§f${kind.name}  §7${kind.sizes[sizeOf(fish.kind, fish.cm)].name}  §e${fish.cm.toFixed(1)} ซม.  §f${weigh(fish)}${record && best ? '  §6สถิติใหม่!' : ''}`);
  quietly(() => player.playSound(record ? 'random.levelup' : 'random.orb'));
}

// ------------------------------------------------------------------ release
/** Into the water, or onto the ground, wherever the player is looking. */
function putDown(player) {
  const spot = aim(player); if (spot) return spot;
  const water = waterAhead(player, 6); if (water) return { p: water, wet: true };
  const v = player.getViewDirection(), n = Math.hypot(v.x, v.z) || 1, q = player.location, ahead = { x: q.x + v.x / n * 1.4, y: q.y + .1, z: q.z + v.z / n * 1.4 };
  return { p: blockAt(player.dimension, ahead)?.isAir ? ahead : { ...q, y: q.y + .1 }, wet: false };
}
export function release(player, count) {
  const bag = bagOf(player), slot = player.selectedSlotIndex, fish = readSlot(bag?.getItem(slot)); if (!bag || !fish.length) return;
  const { p, wet } = putDown(player), out = fish.slice(0, count), size = `${out[0].cm.toFixed(1)} ซม.`; let n = 0;
  for (const f of out) {
    const e = quietly(() => spawnFish(player.dimension, add(p, { x: Math.random() * .4 - .2, y: 0, z: Math.random() * .4 - .2 }), f)); if (!e) break;
    n++; if (wet) flee(e, player.location, 1200);
  }
  if (!n) return; bag.setItem(slot, itemFor(fish.slice(n))); picked.set(player.id, now());
  if (wet) splash(player.dimension, add(p, { x: 0, y: .6, z: 0 }), .3 + .6 * blocksOf(out[0].kind, out[0].cm), .7); else sound(player.dimension, 'mob.fish.flop', p, 1);
  actionBar(player, n > 1 ? `§aปล่อยปลา${wet ? 'คืนน้ำ' : 'ลงบนพื้น'} ${n} ตัว` : `§aปล่อยปลา ${size} ${wet ? 'คืนน้ำแล้ว' : 'ลงบนพื้นแล้ว'}`);
}

// ------------------------------------------------------------------ picking a fish up off the ground
const picked = new Map();                     // player id -> when they last lifted or laid down a fish
/** The same tap also reaches the item in the hand: let it pass. */
export const markHandled = player => { picked.set(player.id, now()); };
export const justPicked = player => now() - (picked.get(player.id) ?? -99) < 6;
/** Moves a living fish onto the player's stringer. Returns the slot, or -1 when there is no room. */
function collect(player, target, verb) {
  const fish = readFish(target), slot = stow(player, fish); if (slot < 0) { actionBar(player, '§eช่องเก็บของเต็ม'); return -1; }
  forgetFish(target); target.remove(); sound(player.dimension, 'mob.fish.flop', player.location, .8);
  actionBar(player, `§a${verb}ปลา ${fish.cm.toFixed(1)} ซม. ขึ้นมาแล้ว`); return slot;
}
function pickUp(player, target) {
  if (!alive(target) || !isFish(target) || target.isInWater || isBusy(target) || justPicked(player)) return;
  picked.set(player.id, now()); const slot = collect(player, target, 'หยิบ');
  if (slot >= 0 && slot < 9 && !holdsNet(player)) { player.selectedSlotIndex = slot; system.runTimeout(() => { if (player.isValid) lift(player); }, 2); }
}
world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => pickUp(player, target));
// The fish itself also reports being handled, without saying by whom: take whoever is looking at it.
world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity, eventId }) => {
  if (eventId !== 'bass:handled') return;
  system.run(() => { if (!alive(entity)) return; const who = entity.dimension.getPlayers({ location: entity.location, maxDistance: 8 }).map(p => ({ p, off: offAim(p, entity).side })).sort((a, b) => a.off - b.off)[0]; if (who) pickUp(who.p, entity); });
}, { entityTypes: Object.values(SPECIES).map(s => s.type) });

// ------------------------------------------------------------------ the hand net
const holdsNet = player => quietly(() => bagOf(player)?.getItem(player.selectedSlotIndex)?.typeId) === NET;
export const carriesNet = player => { const bag = bagOf(player); for (let i = 0; bag && i < bag.size; i++) if (bag.getItem(i)?.typeId === NET) return true; return false; };
/** How far a fish is along the player's line of sight, and how far off to its side. */
function offAim(player, f) {
  const e = player.getHeadLocation(), v = player.getViewDirection(), d = sub({ ...f.location, y: f.location.y + .15 }, e), along = d.x * v.x + d.y * v.y + d.z * v.z;
  return { along, side: Math.sqrt(Math.max(0, d.x * d.x + d.y * d.y + d.z * d.z - along * along)) + (along < 0 ? 9 : 0) };
}
const holds = f => { const { kind, cm } = readFish(f), n = blocksOf(kind, cm); return SCOOP.wild[n <= .3 ? 0 : n <= .6 ? 1 : n <= .9 ? 2 : 3]; };
const scooped = new Map();                    // one press can arrive through several events
export function scoop(player, struck) {
  if (now() - (scooped.get(player.id) ?? -99) < 8) return; scooped.set(player.id, now());
  const dim = player.dimension, seen = struck ? [{ f: struck }] : [...near(dim, player.getHeadLocation(), SCOOP.reach + 1), ...smallNear(dim, player.getHeadLocation(), SCOOP.reach + 1)]
    .map(f => ({ f, ...offAim(player, f) })).filter(o => o.along > 0 && o.along < SCOOP.reach && o.side < SCOOP.width).sort((a, b) => a.side - b.side);
  const f = seen.find(o => !isHooked(o.f))?.f, spot = f?.location ?? aim(player)?.p;
  sound(dim, f && !f.isInWater ? 'random.pop' : 'random.splash', spot ?? player.location, .7, 1.2); if (spot && isWater(dim, spot)) splash(dim, add(spot, { x: 0, y: .3, z: 0 }), .45);
  if (!f) return actionBar(player, '§7ไม่มีปลาในกระชอน เล็งให้ตรงตัวปลาแล้วตักใหม่');
  if (f.isInWater && !f.getDynamicProperty('bass:kept') && Math.random() > holds(f)) { flee(f, player.location, 400); return actionBar(player, '§eปลาดิ้นหลุดจากกระชอน'); }
  collect(player, f, 'ตัก');
}
world.afterEvents.playerLeave.subscribe(({ playerId }) => { picked.delete(playerId); scooped.delete(playerId); });
const open = new Set();
export async function menu(player) {
  if (open.has(player.id) || justPicked(player)) return;
  const slot = player.selectedSlotIndex, fish = readSlot(bagOf(player)?.getItem(slot)); if (!fish.length) return;
  open.add(player.id);
  try {
    const form = new ActionFormData().title(SPECIES[fish[0].kind].name).body(fish.map((f, i) => `${i ? '   ' : '§e▶ '}${i + 1}. ${label(f)}§r`).join('\n'));
    const where = putDown(player).wet ? 'ลงน้ำ' : 'บนพื้น';
    form.button(`ปล่อยตัวที่ถืออยู่${where}`); if (fish.length > 1) form.button('ยกตัวถัดไป').button(`ปล่อยทั้งหมด ${fish.length} ตัว${where}`);
    const { selection } = await form.show(player);
    if (selection === undefined || !player.isValid || player.selectedSlotIndex !== slot || !isCatch(bagOf(player)?.getItem(slot))) return;
    if (selection === 1) { const f = readSlot(bagOf(player)?.getItem(slot)); f.push(...f.splice(0, 1)); bagOf(player)?.setItem(slot, itemFor(f)); lift(player); }
    else release(player, selection === 0 ? 1 : PER_SLOT);
  } finally { open.delete(player.id); }
}

// ------------------------------------------------------------------ the raised arms other players see
const quoted = ids => ids.map(id => `'${id}'`).join(', ');
const inOne = quoted(Object.entries(SPECIES).flatMap(([k, s]) => Array.from({ length: k === 'lb' ? 6 : s.sizes.length }, (_, i) => `${s.catch}${i + 1}`)));
const inTwo = quoted(Object.values(SPECIES).flatMap(s => s.sizes.flatMap((z, i) => (s.sizes[i + 1]?.from ?? 999) > TWO_HANDS && s.promise[2][1] >= TWO_HANDS ? [`${s.catch}${i + 1}_two`] : [])));
export function lift(player) {
  const item = bagOf(player)?.getItem(player.selectedSlotIndex), two = item?.typeId.endsWith('_two'), [f] = two ? readSlot(item) : [];
  const pose = f ? `cradle_${clamp(Math.round(blocksOf(f.kind, f.cm) * 16 / .9375), 8, 24)}` : 'lift';          // the longer the fish, the wider the arms
  quietly(() => player.playAnimation(`animation.largemouth_bass.player_${pose}`, { controller: 'bass_lift', blendOutTime: .2, stopExpression: `!query.is_item_name_any('slot.weapon.mainhand', 0, ${f ? inTwo : inOne})` }));
}
/** Fish caught with an older version may sit in another item than they would now: move them over. */
function refit(player) {
  const bag = bagOf(player), slot = player.selectedSlotIndex, item = bag?.getItem(slot), fish = readSlot(item);
  if (bag && fish.length && item?.typeId !== heldId(fish[0].kind, fish[0].cm)) bag.setItem(slot, itemFor(fish));
}
world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player, itemStack }) => {
  if (!isCatch(itemStack)) return;
  quietly(() => refit(player));
  lift(player); quietly(() => player.playSound('mob.fish.flop', { volume: .6 }));
});
system.runInterval(() => {                    // refresh for players who joined or came into view since
  for (const p of world.getAllPlayers()) if (isCatch(quietly(() => bagOf(p)?.getItem(p.selectedSlotIndex)))) { quietly(() => refit(p)); lift(p); }
}, 100);
