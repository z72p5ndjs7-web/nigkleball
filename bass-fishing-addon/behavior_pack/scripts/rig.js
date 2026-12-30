// Hooks that are baited: what is on them, where it comes from, and how the bait behaves in the water.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { BAITS, GULP, HANG, LURES, WORMS, blocksOf } from './config.js';
import { actionBar, add, alive, clamp3, dist, now, quietly, setVelocity, sound, sub, wrap } from './util.js';
import { strung, unhang } from './stringer.js';
import { watched } from './fish.js';

const bagOf = p => p.getComponent('minecraft:inventory')?.container, creative = p => p.getGameMode() === 'Creative';
const inBag = (player, id) => { const bag = bagOf(player); let n = 0; for (let i = 0; bag && i < bag.size; i++) if (bag.getItem(i)?.typeId === id) n += bag.getItem(i).amount; return n; };
const crumbs = player => Number(player.getDynamicProperty('bass:crumbs') ?? 0);
/** How many hooks this bait would still cover. */
const left = (player, b) => creative(player) ? 99 : b.kind ? strung(player, b.kind, b.size).n : inBag(player, b.item) * b.uses + (b.uses > 1 ? crumbs(player) : 0);

/** What goes on the hook: the player's choice, or else the first thing at hand, but never a bluegill nobody asked for. */
export function baitOf(player) {
  const want = player.getDynamicProperty('bass:bait'), b = BAITS.find(b => b.key === want && left(player, b)) ?? (creative(player) && !want ? BAITS[1] : BAITS.find(b => b.food !== 'bluegill' && left(player, b)));
  return b && (b.kind && !creative(player) ? { ...b, cm: strung(player, b.kind, b.size).one?.cm ?? b.cm } : b);
}
export const depthOf = player => HANG[Number(player.getDynamicProperty('bass:deep') ?? HANG.length - 1)] ?? HANG[0];
/** A fish has had it: one fewer in the bag. */
export function useUp(player, b) {
  if (creative(player)) return; if (b.kind) return void unhang(player, b.kind, b.size);
  if (b.uses > 1 && crumbs(player)) return player.setDynamicProperty('bass:crumbs', crumbs(player) - 1);
  const bag = bagOf(player); for (let i = 0; bag && i < bag.size; i++) { const it = bag.getItem(i); if (it?.typeId !== b.item) continue; if (it.amount > 1) { it.amount--; bag.setItem(i, it); } else bag.setItem(i); if (b.uses > 1) player.setDynamicProperty('bass:crumbs', b.uses - 1); return; }
}
export const NO_BAIT = '§eตะขอเปล่า ยังไม่มีเหยื่อ: ใช้ขนมปัง หนอน (ขุดดิน) หรือปลาเล็กที่จับได้';

const open = new Set();
/** Choosing the bait, and for the float how deep it hangs. */
export async function baitMenu(player, k) {
  if (open.has(player.id)) return; open.add(player.id);
  try {
    for (;;) {
      const lure = LURES[k], have = BAITS.filter(b => left(player, b)), on = baitOf(player), float = lure.key === 'float';
      const form = new ActionFormData().title(lure.name.slice(2, -2)).body(have.length ? `เกี่ยวอยู่: §e${on?.name ?? 'ยังไม่ได้เลือก'}§r${float ? `\nเหยื่ออยู่ใต้ทุ่น: §e${depthOf(player).name}§r` : ''}` : NO_BAIT.slice(2));
      for (const b of have) form.button(`${b.name}${creative(player) ? '' : `  (${left(player, b)})`}`, b.icon);
      if (float) form.button('ปรับความลึกใต้ทุ่น', 'textures/items/bass_lure_float'); if (!have.length && !float) form.button('ปิด');
      const { selection } = await form.show(player); if (selection === undefined || !player.isValid) return;
      if (float && selection === have.length) { player.setDynamicProperty('bass:deep', (HANG.indexOf(depthOf(player)) + 1) % HANG.length); continue; }
      const b = have[selection]; if (b) choose(player, b); return;
    }
  } finally { open.delete(player.id); }
}
function choose(player, b) { player.setDynamicProperty('bass:bait', b.key); actionBar(player, `§aเกี่ยว ${b.name} แล้ว§r${b.kind ? ` ปลาที่มากินต้องยาวกว่า ${Math.ceil((baitOf(player)?.cm ?? b.cm) * GULP)} ซม.` : ''}`); quietly(() => player.playSound('random.click', { volume: .5 })); }
// For the tests, whose players cannot press the buttons of a form.
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity: p }) => { if (id === 'bass:bait' && p) { const [key, deep] = message.split(' '); p.setDynamicProperty('bass:bait', key); if (deep) p.setDynamicProperty('bass:deep', Number(deep)); } }, { namespaces: ['bass'] });

// ------------------------------------------------------------------ the bait fish on the hook
/** Puts a live fish on the hook of this line. */
export function hangFish(s) {
  const b = s.bait; if (!b.kind) return;
  const e = quietly(() => s.dim.spawnEntity(/** @type {any} */ (`bass:bait_${b.food}`), s.pos)); if (!e) return; e.setProperty('bass:size', blocksOf(b.kind, b.cm)); s.live = { e, a: Math.random() * 6.28, way: Math.random() < .5 ? -1 : 1 };
}
export function dropFish(s) { if (alive(s.live?.e)) s.live.e.remove(); s.live = undefined; }
/** It circles on the hook in its nose, and faster when something big comes close. */
export function swimFish(s) {
  const l = s.live; if (!l || !alive(l.e)) return; const t = now(), n = blocksOf(s.bait.kind, s.bait.cm), scared = s.phase === 'water' && t % 5 === 0 ? (l.scared = watched(s)) : l.scared;
  if (Math.random() < (scared ? .05 : .012)) l.way *= -1;
  l.a += l.way * (scared ? .17 : .035) + Math.sin(t / 19) * .02; const d = { x: Math.cos(l.a), y: 0, z: Math.sin(l.a) };
  const at = add({ ...s.pos, y: s.pos.y - n * .17 + Math.sin(t / 13) * .04 }, d, -n * .4), to = sub(at, l.e.location);
  if (dist(at, l.e.location) > 1.6) quietly(() => l.e.teleport(at)); else setVelocity(l.e, clamp3(to, .9));
  l.e.setRotation({ x: 0, y: wrap(Math.atan2(-d.x, d.z) * 180 / Math.PI) });
}
world.afterEvents.entityLoad.subscribe(({ entity }) => { if (quietly(() => entity.typeId.startsWith('bass:bait_'))) system.run(() => { if (entity.isValid) entity.remove(); }); });

// ------------------------------------------------------------------ worms
world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation: was }) => {
  if (creative(player) || !/^minecraft:(dirt|coarse_dirt|dirt_with_roots|grass_block|podzol|mycelium|mud|farmland|muddy_mangrove_roots)$/.test(was.type.id) || Math.random() > WORMS.odds) return;
  const p = { x: block.location.x + .5, y: block.location.y + .3, z: block.location.z + .5 }; quietly(() => player.dimension.spawnItem(new ItemStack('bass:worm', 1 + Math.floor(Math.random() * WORMS.most)), p)); sound(player.dimension, 'random.pop', p, .4, 1.4);
});
