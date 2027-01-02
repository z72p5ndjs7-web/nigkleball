// The koi in the game: how one is born, where its school is, and what happens to food thrown on the water. How they swim is in school.js.
import { world, system, GameMode, ItemStack, MolangVariableMap } from '@minecraft/server';
import { KINDS, NAMES, bagId, deal, skinOf } from './looks.js';
import { columnOf, School, RULES, SWIM, SMALL, GROWN, grown } from './school.js';

const KOI = 'koi:koi', BAG = 'koi:full_bag', PELLETS = 'koi:pellets', LAND = 3;      // LAND: the koi:act of one that lies out of the water
// The two kinds of food: one makes them grow and fills them, of the other they never have enough. `look` is which picture the pellets wear, in the order of the texture list in tools/gen_pack.py.
const FOODS = { 'koi:food': { grows: true, look: 0 }, 'koi:light_food': { grows: false, look: 1 } };

const now = () => system.currentTick, any = n => Math.floor(Math.random() * n), alive = e => !!e && e.isValid;
/** Runs `f`, leaving out only the error a script gets when a chunk or an entity has unloaded. */
const quietly = f => { try { return f(); } catch { return undefined; } };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ------------------------------------------------------------------ the water, as the school wants to know it
class Water {
  constructor(dim) { this.dim = dim; this.seen = new Map(); this.until = 0; }
  wet(x, y, z) {
    if (now() > this.until) { this.seen.clear(); this.until = now() + 40; }                       // what it remembers is at most two seconds old
    const c = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }, k = `${c.x},${c.y},${c.z}`; let w = this.seen.get(k);
    if (w === undefined) { const b = quietly(() => this.dim.getBlock(c)); w = !!b && (b.typeId === 'minecraft:water' || b.typeId === 'minecraft:flowing_water' || b.isWaterlogged); this.seen.set(k, w); }
    return w;
  }
  /** Height of the surface above this spot and of the floor below it. Undefined on dry ground. */
  column(x, y, z) {
    if (!this.wet(x, y, z)) return undefined; let top = Math.floor(y), low = top;
    for (let i = 0; i < 24 && this.wet(x, top + 1, z); i++) top++; for (let i = 0; i < 40 && this.wet(x, low - 1, z); i++) low--; return { top: top + .88, floor: low };
  }
}
const places = new Map();     // dimension id -> its water, its schools and the food in it
const placeOf = dim => { let p = places.get(dim.id); if (!p) places.set(dim.id, p = { dim, water: new Water(dim), schools: [], foods: [], people: [] }); return p; };

// ------------------------------------------------------------------ birth
const WORN = ['koi:ground', 'koi:hi', 'koi:sumi', 'koi:turned'];
const wear = (e, look) => { WORN.forEach((k, i) => e.setProperty(k, look[i])); e.setProperty('koi:skin', skinOf(look)); e.setProperty('koi:side', look[3] ? 1 : 0); };
/** Gives a fish its marking: the one it had before, or for a new fish one that no other koi near it wears, if there is one left. */
function dress(e, kind, size, look) {
  const near = new Set((quietly(() => e.dimension.getEntities({ type: KOI, location: e.location, maxDistance: 24 })) ?? []).filter(o => o.id !== e.id).map(o => WORN.map(k => o.getProperty(k)).join())), worn = !!look;
  for (let i = 0; i < 60 && !worn && (!look || near.has(look.join())); i++) look = deal(kind);
  wear(e, look);
  e.setProperty('koi:size', size); e.setDynamicProperty('koi:kind', kind);
}
// from the spawn egg or a command: any variety, a young one
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => { if (alive(e) && e.typeId === KOI && !e.getDynamicProperty('koi:kind')) dress(e, NAMES[any(NAMES.length)], SMALL + Math.random() * .1); });

// ------------------------------------------------------------------ food on the water
const ring = (dim, p, size) => quietly(() => { const v = new MolangVariableMap(); v.setFloat('variable.size', size); dim.spawnParticle('koi:ring', p, v); });
/** Where the pellets of one handful lie. tools/gen_pack.py builds the model of them by the same rule. */
const SPREAD = [...Array(10)].map((_, i) => ({ x: Math.cos(i * 2.4) * .32 * Math.sqrt(i), z: Math.sin(i * 2.4) * .32 * Math.sqrt(i) }));
function scatter(dim, at, { grows, look }) {
  const place = placeOf(dim), c = place.water.column(at.x, at.y, at.z); if (!c || place.foods.filter(f => Math.hypot(f.x - at.x, f.z - at.z) < 8).length >= 6) return false;
  const e = quietly(() => dim.spawnEntity(PELLETS, { x: at.x, y: c.top, z: at.z })); if (!e) return false; quietly(() => e.setRotation({ x: 0, y: 0 }));
  const food = { x: at.x, z: at.z, y: c.top, e, until: now() + 900, grows, fills: grows, left: 0, pellets: [] };
  SPREAD.forEach((o, i) => { const p = { x: at.x + o.x, z: at.z + o.z, bit: 2 ** i }; if (place.water.wet(p.x, c.top - .5, p.z)) { food.pellets.push(p); food.left += p.bit; } });
  e.setProperty('koi:left', food.left); e.setProperty('koi:look', look); place.foods.push(food); ring(dim, { x: at.x, y: c.top + .04, z: at.z }, .6); quietly(() => dim.playSound('random.splash', at, { volume: .25, pitch: 1.9 })); return true;
}
const on = {
  eat(f, p, food) {
    const e = f.e; food.left -= p.bit; if (alive(food.e)) food.e.setProperty('koi:left', food.left);
    if (food.grows) { f.len = grown(e.getProperty('koi:size')); e.setProperty('koi:size', f.len); } ring(e.dimension, { x: p.x, y: food.y + .05, z: p.z }, .15 + .35 * f.len); quietly(() => e.dimension.playSound('random.splash', { x: p.x, y: food.y, z: p.z }, { volume: .12 + .12 * f.len, pitch: 2.1 - .5 * f.len }));
    if (food.fills && f.ate === RULES.food.fill - 1) quietly(() => e.dimension.spawnParticle('minecraft:heart_particle', { x: f.x, y: food.y + .5, z: f.z }));                                  // full
  },
  ripple: (f, x, z) => ring(f.e.dimension, { x, y: f.c.top + .04, z }, .1 + .4 * f.len),
  sip: (f, x, y, z) => void quietly(() => f.e.dimension.spawnParticle('koi:silt', { x, y, z })),
};

// ------------------------------------------------------------------ what the player holds
/** The water a player points at, or else the nearest water in front of them. */
function aim(player, reach = 10) {
  const water = placeOf(player.dimension).water, hit = quietly(() => player.getBlockFromViewDirection({ includeLiquidBlocks: true, maxDistance: reach })), b = hit?.block.location;
  if (hit && b) { const p = { x: b.x + clamp01(hit.faceLocation.x), y: b.y + .5, z: b.z + clamp01(hit.faceLocation.z) }; if (water.wet(p.x, p.y, p.z)) return p; }
  const v = player.getViewDirection(), n = Math.hypot(v.x, v.z) || 1, p = player.location;
  for (let d = .5; d < reach; d += .5) for (let y = 1; y > -6; y--) { const q = { x: p.x + v.x / n * d, y: Math.floor(p.y) + y + .5, z: p.z + v.z / n * d }; if (water.wet(q.x, q.y, q.z)) return q; }
  return undefined;
}
const clamp01 = v => Math.min(.95, Math.max(.05, v));
const bagOf = player => player.getComponent('minecraft:inventory')?.container;
const used = new Map();       // one tap can arrive through several events
function use(player, id, at) {
  const [, kind] = /^koi:(\w+)_bag$/.exec(id ?? '') ?? [], full = FULL.test(id ?? ''); if (!FOODS[id] && !KINDS[kind] && !full || now() - (used.get(player.id) ?? -99) < 5) return; used.set(player.id, now());
  if (full) return void release(player, id);
  const bag = bagOf(player), i = player.selectedSlotIndex, item = bag?.getItem(i), free = player.getGameMode() === GameMode.Creative, dim = player.dimension, p = at ?? aim(player); if (!p) return void player.onScreenDisplay.setActionBar('หันหน้าไปทางน้ำแล้วใช้อีกครั้ง');
  if (FOODS[id]) { if (!scatter(dim, p, FOODS[id])) return; }
  else if (!letGo(dim, p, true, { kind, size: free && player.isSneaking ? GROWN : SMALL + Math.random() * .1 })) return;
  if (free || !bag || item?.typeId !== id) return; if (item.amount > 1) { item.amount--; bag.setItem(i, item); } else bag.setItem(i);
}
/** Puts a koi into the water at p, or down on the ground there. */
function letGo(dim, p, wet, { kind, size, look, name }) {
  const c = wet && placeOf(dim).water.column(p.x, p.y, p.z); if (wet && !c) return undefined;
  const e = quietly(() => dim.spawnEntity(KOI, c ? { x: p.x, y: Math.max(c.floor + .1, c.top - .6), z: p.z } : p)); if (!e) return undefined; dress(e, kind, size, look); if (name) e.nameTag = name;
  if (c) { quietly(() => dim.playSound('random.splash', p, { volume: .4, pitch: 1.5 })); ring(dim, { x: p.x, y: c.top + .04, z: p.z }, .5); }
  else { e.setProperty('koi:act', LAND); e.setRotation({ x: 0, y: Math.random() * 360 - 180 }); quietly(() => dim.playSound('mob.fish.flop', p, { volume: .7 })); }
  return e;
}
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => use(source, itemStack?.typeId));
world.afterEvents.playerInteractWithBlock.subscribe(({ player, itemStack }) => use(player, itemStack?.typeId));

// ------------------------------------------------------------------ koi in clear bags
// A koi gets into one when it is picked up off the ground, when an empty bag is used on it, or with the hand net of the Bass Fishing add-on, where a world has both.
const NET = 'bass:net', EMPTY = 'koi:clear_bag', SCOOP = { reach: 4.5, width: 1.1 }, CALLED = { kohaku: 'Kohaku', showa: 'Showa', tancho: 'Tancho', ogon: 'Ogon' };
const FULL = /^koi:(bagged_\w+|(\w+)_catch)$/;                                           // ..._catch: what the net gave before 1.5.0
/** The koi in this item. `own`: the bag was the player's, who gets it back. */
function inBag(item) { const [, , old] = FULL.exec(item?.typeId ?? '') ?? [], was = item?.getDynamicProperty('koi:fish'); return was ? { kind: old, ...JSON.parse(String(was)) } : old ? { kind: old, size: SMALL } : undefined; }
function bagged(fish) {
  const item = new ItemStack(bagId(fish.look, fish.size), 1); item.setDynamicProperty('koi:fish', JSON.stringify(fish));
  item.nameTag = `§r§f${fish.name || CALLED[fish.kind]} §7${fish.size.toFixed(2)} บล็อก`; item.setLore(['§r§7ใช้กับน้ำ: ปล่อยปลา', '§r§7ใช้กับพื้น: วางทั้งถุง', '§r§7ย่อแล้วใช้กับพื้น: วางตัวปลา']); return item;
}
const FACES = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
/** Where a bag, or the koi out of it, goes: the water or the ground the player looks at, else the nearest water in front of them, else the ground before their feet. */
function setDown(player) {
  const water = placeOf(player.dimension).water, hit = quietly(() => player.getBlockFromViewDirection({ includeLiquidBlocks: true, maxDistance: 6 })), b = hit?.block.location;
  if (hit && b) {
    const f = hit.faceLocation, p = { x: b.x + clamp01(f.x), y: b.y + .5, z: b.z + clamp01(f.z) }; if (water.wet(p.x, p.y, p.z)) return { p, wet: true };
    const [i, j, k] = FACES[hit.face], q = { x: i ? b.x + .5 + i * .85 : p.x, y: b.y + (j < 0 ? -.55 : j + .05), z: k ? b.z + .5 + k * .85 : p.z }; return { p: q, wet: water.wet(q.x, q.y, q.z) };
  }
  const near = aim(player, 6); if (near) return { p: near, wet: true };
  const v = player.getViewDirection(), n = Math.hypot(v.x, v.z) || 1, at = player.location, q = { x: at.x + v.x / n * 1.4, y: at.y + .1, z: at.z + v.z / n * 1.4 }; return { p: quietly(() => player.dimension.getBlock(q)?.isAir) ? q : { ...at, y: at.y + .1 }, wet: false };
}
function release(player, id) {
  const bag = bagOf(player), i = player.selectedSlotIndex, item = bag?.getItem(i), fish = item?.typeId === id && inBag(item); if (!bag || !fish) return;
  const { p, wet } = setDown(player), whole = !wet && !player.isSneaking, name = fish.name || CALLED[fish.kind]; if (!(whole ? stand(player, p, fish) : letGo(player.dimension, p, wet, fish))) return;
  bag.setItem(i); if (fish.own && !whole) bag.addItem(new ItemStack(EMPTY, 1)); scooped.set(player.id, now() + 4); player.onScreenDisplay.setActionBar(wet ? `§aปล่อย ${name} ลงน้ำแล้ว` : whole ? `§aวางถุง ${name} แล้ว §7แตะที่ถุงเพื่อยก` : `§aวาง ${name} บนพื้นแล้ว`);
}
/** Sets the whole bag down on the ground, its side to the player. A long one turns to fit where there are walls. */
function stand(player, p, fish) {
  const dim = player.dimension, long = fish.size >= .8, room = yaw => [-.85, .85].every(k => { const a = yaw * Math.PI / 180, b = quietly(() => dim.getBlock({ x: p.x - Math.sin(a) * k, y: p.y + .2, z: p.z + Math.cos(a) * k })); return !b || b.isAir || b.isLiquid; });
  let yaw = player.getRotation().y - 90; if (long && !room(yaw) && room(yaw + 90)) yaw += 90; if (yaw < -180) yaw += 360;
  const e = quietly(() => dim.spawnEntity(BAG, p, { initialRotation: yaw })); if (!e) return undefined; fish.look ??= deal(fish.kind);
  e.setRotation({ x: 0, y: yaw }); e.setProperty('koi:size', fish.size); e.setProperty('koi:skin', skinOf(fish.look)); e.setProperty('koi:shape', (long ? 2 : 0) + (fish.look[3] ? 1 : 0)); if (long) e.triggerEvent('koi:is_long'); if (fish.name) e.nameTag = fish.name;
  e.setDynamicProperty('koi:fish', JSON.stringify(fish)); quietly(() => dim.playSound('random.splash', p, { volume: .25, pitch: 1.7 })); return e;
}
/** Takes a bag off the ground again, into the hand if it is free. */
function lift(player, e) {
  const fish = quietly(() => JSON.parse(String(e.getDynamicProperty('koi:fish')))), bag = bagOf(player), i = player.selectedSlotIndex; if (!fish || !bag) return;
  const slot = !bag.getItem(i) ? i : [...Array(bag.size).keys()].find(k => !bag.getItem(k)); if (slot === undefined) return void player.onScreenDisplay.setActionBar('§eช่องเก็บของเต็ม');
  bag.setItem(slot, bagged(fish)); const at = e.location; e.remove(); used.set(player.id, now() + 5); if (slot < 9) player.selectedSlotIndex = slot; quietly(() => player.dimension.playSound('random.splash', at, { volume: .25, pitch: 1.4 })); player.onScreenDisplay.setActionBar(`§aยกถุง ${fish.name || CALLED[fish.kind]} แล้ว`);
}
const scooped = new Map();    // when they last caught or let go of one
/** Moves a koi into a bag in the player's inventory. `tool` is what they caught it with, nothing for the bare hand. */
function take(player, f, tool) {
  const kind = String(f.getDynamicProperty('koi:kind')), bag = bagOf(player), dim = player.dimension, i = player.selectedSlotIndex; if (!KINDS[kind] || !bag) return;
  const tell = text => system.runTimeout(() => { if (player.isValid) player.onScreenDisplay.setActionBar(text); }, 2);              // after the other add-on has said that its net is empty
  const held = bag.getItem(i), own = tool === EMPTY && player.getGameMode() !== GameMode.Creative, slot = !held || own && held.amount === 1 ? i : [...Array(bag.size).keys()].find(k => !bag.getItem(k)); if (slot === undefined) return void tell('§eช่องเก็บของเต็ม');
  const fish = { kind, size: f.getProperty('koi:size'), look: WORN.map(k => f.getProperty(k)), ...(f.nameTag ? { name: f.nameTag } : {}), ...(own ? { own } : {}) }, at = f.location, c = columnOf(placeOf(dim).water, at);
  if (own && held && held.amount > 1) { held.amount--; bag.setItem(i, held); } bag.setItem(slot, bagged(fish)); f.remove(); used.set(player.id, now() + 5); if (slot < 9 && tool !== NET) player.selectedSlotIndex = slot;
  if (c) { ring(dim, { x: at.x, y: c.top + .04, z: at.z }, .6); quietly(() => dim.playSound('random.splash', at, { volume: .5, pitch: 1.3 })); } else quietly(() => dim.playSound('mob.fish.flop', at, { volume: .7 }));
  tell(`§a${tool === NET ? 'ตัก' : 'จับ'} ${fish.name || CALLED[kind]} ${fish.size.toFixed(2)} บล็อก ใส่ถุงแล้ว`);
}
const justDone = player => now() - (scooped.get(player.id) ?? -99) < 8;
/** With the net or an empty bag: takes the koi the player aims at, or struck. Where there is no koi the other add-on answers for its net. */
function scoop(player, tool, struck) {
  if (justDone(player)) return; scooped.set(player.id, now());
  const eye = player.getHeadLocation(), v = player.getViewDirection();
  const aimed = f => { const p = f.location, d = { x: p.x - eye.x, y: p.y + .15 - eye.y, z: p.z - eye.z }, along = d.x * v.x + d.y * v.y + d.z * v.z; return { f, along, side: Math.sqrt(Math.max(0, d.x ** 2 + d.y ** 2 + d.z ** 2 - along ** 2)) }; };
  const f = struck ?? [KOI, BAG].flatMap(type => player.dimension.getEntities({ type, location: eye, maxDistance: SCOOP.reach + 1 })).map(aimed).filter(o => o.along > 0 && o.along < SCOOP.reach && o.side < SCOOP.width).sort((a, b) => a.side - b.side)[0]?.f;
  if (f?.typeId === BAG) lift(player, f); else if (f) take(player, f, tool); else if (tool === EMPTY) player.onScreenDisplay.setActionBar('§7ไม่มีปลาใกล้พอ เล็งให้ตรงตัวปลาแล้วใช้อีกครั้ง');
}
const inHand = player => bagOf(player)?.getItem(player.selectedSlotIndex)?.typeId, catches = id => id === NET || id === EMPTY;
/** A player reached out for this bag, or this koi: into a bag with it if it lies on the ground, or if they hold something to catch it with. */
function pickUp(player, f) {
  if (!alive(f) || f.typeId !== KOI && f.typeId !== BAG || justDone(player)) return; const tool = inHand(player); if (catches(tool)) return void scoop(player, tool, f);
  if (f.typeId === BAG) { scooped.set(player.id, now()); return lift(player, f); }
  if (f.getProperty('koi:act') !== LAND || tool === 'minecraft:name_tag') return; scooped.set(player.id, now()); take(player, f);
}
for (const event of [world.afterEvents.itemStartUse, world.afterEvents.itemUse]) event.subscribe(({ source, itemStack }) => { if (catches(itemStack?.typeId)) scoop(source, itemStack.typeId); });
world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => pickUp(player, target));
// what is reached for also reports being reached for, without saying by whom: take whoever looks at it
world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity: f, eventId }) => {
  if (eventId !== 'koi:handled') return;
  system.run(() => { if (!alive(f)) return; const off = p => { const e = p.getHeadLocation(), v = p.getViewDirection(), d = far(e, f.location) || 1, q = f.location; return -((q.x - e.x) * v.x + (q.y - e.y) * v.y + (q.z - e.z) * v.z) / d; }, who = f.dimension.getPlayers({ location: f.location, maxDistance: 8 }).sort((a, b) => off(a) - off(b))[0]; if (who) pickUp(who, f); });
}, { entityTypes: [KOI, BAG] });
/** Who holds out both arms, with the long bag of a large koi on them. */
const carrying = new Map();
system.runInterval(() => {
  for (const player of world.getAllPlayers()) quietly(() => {
    const id = inHand(player) ?? '', since = carrying.get(player.id);
    if (/^koi:\w+_catch$/.test(id)) { const bag = bagOf(player), i = player.selectedSlotIndex, fish = inBag(bag?.getItem(i)); if (bag && fish?.look) bag.setItem(i, bagged(fish)); }              // from before 1.5.0
    if (/^koi:bagged_\d+[ab]3$/.test(id)) { if (since === undefined || now() - since > 100) { carrying.set(player.id, now()); player.playAnimation('animation.koi.player_carry', { controller: 'koi_carry', blendOutTime: .2, stopExpression: '0.0' }); } }              // again now and then, for those who have only just come in sight
    else if (carrying.delete(player.id)) player.playAnimation('animation.koi.player_rest', { controller: 'koi_carry', blendOutTime: .2, stopExpression: '1.0' });
  });
}, 4);
world.afterEvents.playerLeave.subscribe(({ playerId }) => { used.delete(playerId); scooped.delete(playerId); carrying.delete(playerId); });
// on a touch screen a tap on a fish counts as a hit: with food in the hand, feed it there, and otherwise reach for it
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: who, hitEntity: f }) => { if (who.typeId !== 'minecraft:player' || !alive(f) || f.typeId !== KOI && f.typeId !== BAG) return; const player = /** @type {import('@minecraft/server').Player} */ (who), id = inHand(player); if (f.typeId === BAG) pickUp(player, f); else if (FOODS[id]) use(player, id, { ...f.location, y: f.location.y + .2 }); else if (!player.isSneaking) pickUp(player, f); });

// ------------------------------------------------------------------ every tick
const minds = new Map();      // entity id -> the fish as school.js knows it
/** Puts fish with no school into one, lets go of those left behind, and joins schools that meet. */
function gather(place, t) {
  const { schools } = place, same = (s, f) => s.cells && Math.abs(s.top - f.top) < 1.2 && s.holds(f.x, f.z);
  for (const s of schools) if (s.cells) { const m = s.middle; for (const f of [...s.fish]) if (s.fish.length > 1 && Math.hypot(f.x - m.x, f.z - m.z) > 18 && !s.way) s.drop(f); }
  for (const a of schools) for (const b of schools) if (a !== b && a.cells && a.fish.length >= b.fish.length && b.fish.length && a.fish.length + b.fish.length <= RULES.most) { const m = a.middle, n = b.fish[0]; if (Math.hypot(m.x - n.x, m.z - n.z) < 12 && same(a, n)) for (const f of [...b.fish]) { b.drop(f); a.add(f, t); } }
  for (const f of minds.values()) {
    if (f.school || !f.wet || f.place !== place) continue;
    const s = schools.find(s => s.fish.length < RULES.most && same(s, f) && Math.hypot(s.middle.x - f.x, s.middle.z - f.z) < 24); if (s) { s.add(f, t); continue; }
    if (schools.some(s => !s.cells && s.fish.length && Math.hypot(s.middle.x - f.x, s.middle.z - f.z) < 24)) continue;                                      // one is still finding out how large this pond is: wait for it
    const own = new School(place.water, { on, foods: place.foods, people: place.people }); own.add(f, t); schools.push(own);
  }
  for (let i = schools.length; i--;) if (!schools[i].fish.length) schools.splice(i, 1);
}
function scan(t) {
  const here = new Set();
  for (const dim of new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension])).values()) {
    const place = placeOf(dim);
    for (const e of quietly(() => dim.getEntities({ type: KOI })) ?? []) {
      if (!alive(e)) continue; here.add(e.id); let f = minds.get(e.id); if (!f) minds.set(e.id, f = { e, yaw: e.getRotation().y, vx: 0, vy: 0, vz: 0, spin: 0, v: 0, act: SWIM }), system.runTimeout(() => { if (alive(e)) wear(e, WORN.map(k => e.getProperty(k))); }, 3);       // koi from before 1.3.0 know their marking, but not its picture
      const p = e.location; f.place = place; f.len = e.getProperty('koi:size'); const c = columnOf(place.water, p); f.wet = !!c; if (!c) {       // not e.isInWater: the game answers no for fry right under the surface
        f.school?.drop(f); if (f.shown !== LAND) e.setProperty('koi:act', f.shown = LAND); else if (Math.random() < .08) quietly(() => dim.playSound('mob.fish.flop', p, { volume: .35, pitch: 1.3 - .4 * f.len })); continue; } f.top = c.top; f.x = p.x; f.y = p.y; f.z = p.z;
    }
    for (const e of quietly(() => dim.getEntities({ type: PELLETS })) ?? []) if (!place.foods.some(f => f.e.id === e.id)) quietly(() => e.remove());                            // left over from before the world was closed
    gather(place, t);
  }
  for (const [id, f] of minds) if (!here.has(id)) { f.school?.drop(f); minds.delete(id); }
}
system.runInterval(() => {
  const t = now(); if (t % 10 === 0) scan(t);
  for (const place of places.values()) {
    place.people.splice(0, Infinity, ...world.getAllPlayers().filter(p => p.dimension.id === place.dim.id && p.isInWater && p.getGameMode() !== GameMode.Spectator).map(p => p.location));
    for (let i = place.foods.length; i--;) { const f = place.foods[i]; if (!f.left || t > f.until || !alive(f.e)) { f.gone = true; place.foods.splice(i, 1); if (alive(f.e)) f.e.remove(); } }
    for (const s of place.schools) { for (const f of [...s.fish]) { if (!alive(f.e)) { s.drop(f); minds.delete(f.e.id); continue; } const p = f.e.location; f.x = p.x; f.y = p.y; f.z = p.z; } s.tick(t); for (const f of s.fish) show(f); }
  }
});
/** Hands what the fish has decided to the game. */
function show(f) {
  const e = f.e; e.clearVelocity(); if (f.vx || f.vy || f.vz) e.applyImpulse({ x: f.vx, y: f.vy, z: f.vz });
  e.setRotation({ x: 0, y: f.yaw }); if (f.shown !== f.act) e.setProperty('koi:act', f.shown = f.act);
}
