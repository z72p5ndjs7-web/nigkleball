// Caught fish: up to five live in one inventory slot, and the one on top is lifted by the lip.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { CATCH, PER_SLOT, handClass, kilos, label } from './config.js';
import { actionBar, add, puff, quietly, sound, waterAhead } from './util.js';
import { flee, spawnFish } from './fish.js';

const bagOf = p => p.getComponent('minecraft:inventory')?.container;
export const isCatch = item => !!item && item.typeId.startsWith(CATCH);
export const readSlot = item => isCatch(item) ? JSON.parse(String(item.getDynamicProperty('bass:fish') ?? '[]')) : [];
const pack = f => ({ cm: +f.cm.toFixed(2), gp: +f.gp.toFixed(2), sex: f.sex, ...(f.name ? { name: f.name } : {}) });

/** The item for these fish; the first is the one in the hand. */
function itemFor(fish) {
  if (!fish.length) return undefined;
  const top = fish[0], item = new ItemStack(CATCH + handClass(top.cm), 1);
  item.setDynamicProperty('bass:fish', JSON.stringify(fish.map(pack)));
  item.nameTag = `§r§f${top.name ?? 'Largemouth Bass'} ${top.cm.toFixed(1)} ซม. §7(${fish.length}/${PER_SLOT})`;
  item.setLore(fish.map((f, i) => `§r${i ? '§7' : '§e'}${i + 1}. ${f.name ? f.name + ' ' : ''}${label(f)}`));
  return item;
}
/** Puts a fish on the stringer. Returns the slot, or -1 when the inventory is full. */
export function stow(player, fish) {
  const bag = bagOf(player); if (!bag) return -1;
  const slots = [...Array(bag.size).keys()], at = slots.find(i => { const n = readSlot(bag.getItem(i)).length; return n > 0 && n < PER_SLOT; }) ?? slots.find(i => !bag.getItem(i)) ?? -1;
  if (at >= 0) bag.setItem(at, itemFor([fish, ...readSlot(bag.getItem(at))]));
  return at;
}
export function showCatch(player, fish) {
  const best = Number(player.getDynamicProperty('bass:best') ?? 0), record = fish.cm > best;
  if (record) player.setDynamicProperty('bass:best', fish.cm);
  player.onScreenDisplay.setTitle('§fLargemouth Bass', { fadeInDuration: 4, stayDuration: 60, fadeOutDuration: 12, subtitle: `§e${fish.cm.toFixed(2)} ซม. §f${kilos(fish.cm).toFixed(2)} กก.${record && best ? '  §6สถิติใหม่!' : ''}` });
  quietly(() => player.playSound(record ? 'random.levelup' : 'random.orb'));
}

// ------------------------------------------------------------------ release
export function release(player, count) {
  const bag = bagOf(player), slot = player.selectedSlotIndex, fish = readSlot(bag?.getItem(slot)); if (!bag || !fish.length) return;
  const p = waterAhead(player); if (!p) return actionBar(player, '§eหันหน้าไปหาน้ำใกล้ ๆ ก่อน แล้วค่อยปล่อย');
  const out = fish.splice(0, count); bag.setItem(slot, itemFor(fish));
  for (const f of out) { const e = spawnFish(player.dimension, add(p, { x: Math.random() * .4 - .2, y: 0, z: Math.random() * .4 - .2 }), f); flee(e, player.location, 1200); }
  sound(player.dimension, 'random.splash', p, .7, 1.1); puff(player.dimension, 'bass:splash', add(p, { x: 0, y: .6, z: 0 }));
  actionBar(player, out.length > 1 ? `§aปล่อยปลาคืนน้ำ ${out.length} ตัว` : `§aปล่อยปลา ${out[0].cm.toFixed(1)} ซม. คืนน้ำแล้ว`);
}
const open = new Set();
export async function menu(player) {
  if (open.has(player.id)) return;
  const slot = player.selectedSlotIndex, fish = readSlot(bagOf(player)?.getItem(slot)); if (!fish.length) return;
  open.add(player.id);
  try {
    const form = new ActionFormData().title('Largemouth Bass').body(fish.map((f, i) => `${i ? '   ' : '§e▶ '}${i + 1}. ${label(f)}§r`).join('\n'));
    form.button('ปล่อยตัวที่ถืออยู่'); if (fish.length > 1) form.button('ยกตัวถัดไป').button(`ปล่อยทั้งหมด ${fish.length} ตัว`);
    const { selection } = await form.show(player);
    if (selection === undefined || !player.isValid || player.selectedSlotIndex !== slot || !isCatch(bagOf(player)?.getItem(slot))) return;
    if (selection === 1) { const f = readSlot(bagOf(player)?.getItem(slot)); f.push(...f.splice(0, 1)); bagOf(player)?.setItem(slot, itemFor(f)); lift(player); }
    else release(player, selection === 0 ? 1 : PER_SLOT);
  } finally { open.delete(player.id); }
}

// ------------------------------------------------------------------ the raised arm other players see
const held = [1, 2, 3, 4, 5, 6].map(i => `'${CATCH}${i}'`).join(', ');
export function lift(player) {
  quietly(() => player.playAnimation('animation.largemouth_bass.player_lift', { controller: 'bass_lift', blendOutTime: .2, stopExpression: `!query.is_item_name_any('slot.weapon.mainhand', 0, ${held})` }));
}
world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player, itemStack }) => {
  if (!isCatch(itemStack)) return;
  lift(player); quietly(() => player.playSound('mob.fish.flop', { volume: .6 }));
});
system.runInterval(() => {                    // refresh for players who joined or came into view since
  for (const p of world.getAllPlayers()) if (isCatch(quietly(() => bagOf(p)?.getItem(p.selectedSlotIndex)))) lift(p);
}, 100);
