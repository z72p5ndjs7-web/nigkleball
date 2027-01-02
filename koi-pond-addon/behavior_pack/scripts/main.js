// The koi in the game: how one is born, where its school is, and what happens to food thrown on the water. How they swim is in school.js.
import { world, system, GameMode, MolangVariableMap } from '@minecraft/server';
import { columnOf, School, RULES, SWIM, SMALL, GROWN, grown } from './school.js';

const KOI = 'koi:koi', PELLETS = 'koi:pellets';
// The two kinds of food. `look` is which picture the pellets wear, in the order of the texture list in tools/gen_pack.py.
const FOODS = { 'koi:food': { grows: true, look: 0 }, 'koi:light_food': { grows: false, look: 1 } };
// What each variety can wear. `hi` is the first red picture and how many there are, in the order of the texture list in the render controllers.
const KINDS = { kohaku: { ground: [0, 1], hi: [0, 12], turns: true }, showa: { ground: [0, 1], hi: [12, 10], sumi: 12, turns: true }, tancho: { ground: [0, 1], hi: [22, 8] }, ogon: { ground: [1, 5] } }, NAMES = Object.keys(KINDS);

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
const placeOf = dim => { let p = places.get(dim.id); if (!p) places.set(dim.id, p = { dim, water: new Water(dim), schools: [], foods: [] }); return p; };

// ------------------------------------------------------------------ birth
const WORN = ['koi:ground', 'koi:hi', 'koi:sumi', 'koi:turned'];
/** Gives a new fish its marking: one that no other koi near it wears, if there is one left. */
function dress(e, kind, size) {
  const K = KINDS[kind], near = new Set((quietly(() => e.dimension.getEntities({ type: KOI, location: e.location, maxDistance: 24 })) ?? []).filter(o => o.id !== e.id).map(o => WORN.map(k => o.getProperty(k)).join())); let look;
  for (let i = 0; i < 60 && (!look || near.has(look.join())); i++) look = [K.ground[0] + any(K.ground[1]), K.hi ? K.hi[0] + any(K.hi[1]) : -1, K.sumi ? any(K.sumi) : -1, !!K.turns && Math.random() < .5];
  WORN.forEach((k, i) => e.setProperty(k, look[i]));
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
  const food = { x: at.x, z: at.z, y: c.top, e, until: now() + 900, grows, left: 0, pellets: [] };
  SPREAD.forEach((o, i) => { const p = { x: at.x + o.x, z: at.z + o.z, bit: 2 ** i }; if (place.water.wet(p.x, c.top - .5, p.z)) { food.pellets.push(p); food.left += p.bit; } });
  e.setProperty('koi:left', food.left); e.setProperty('koi:look', look); place.foods.push(food); ring(dim, { x: at.x, y: c.top + .04, z: at.z }, .6); quietly(() => dim.playSound('random.splash', at, { volume: .25, pitch: 1.9 })); return true;
}
const on = {
  eat(f, p, food) {
    const e = f.e; food.left -= p.bit; if (alive(food.e)) food.e.setProperty('koi:left', food.left);
    if (food.grows) { f.len = grown(e.getProperty('koi:size')); e.setProperty('koi:size', f.len); } ring(e.dimension, { x: p.x, y: food.y + .05, z: p.z }, .15 + .35 * f.len); quietly(() => e.dimension.playSound('random.splash', { x: p.x, y: food.y, z: p.z }, { volume: .12 + .12 * f.len, pitch: 2.1 - .5 * f.len }));
    if (f.ate === RULES.food.fill - 1) quietly(() => e.dimension.spawnParticle('minecraft:heart_particle', { x: f.x, y: food.y + .5, z: f.z }));                                  // full
  },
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
const used = new Map();       // one tap can arrive through several events
function use(player, id, at) {
  const kind = /^koi:(\w+)_bag$/.exec(id ?? '')?.[1]; if (!FOODS[id] && !KINDS[kind] || now() - (used.get(player.id) ?? -99) < 5) return; used.set(player.id, now());
  const free = player.getGameMode() === GameMode.Creative, dim = player.dimension, p = at ?? aim(player); if (!p) return void player.onScreenDisplay.setActionBar('หันหน้าไปทางน้ำแล้วใช้อีกครั้ง');
  if (FOODS[id]) { if (!scatter(dim, p, FOODS[id])) return; }
  else { const c = placeOf(dim).water.column(p.x, p.y, p.z), e = c && quietly(() => dim.spawnEntity(KOI, { x: p.x, y: Math.max(c.floor + .1, c.top - .6), z: p.z })); if (!e) return; dress(e, kind, free && player.isSneaking ? GROWN : SMALL + Math.random() * .1); quietly(() => dim.playSound('random.splash', p, { volume: .4, pitch: 1.5 })); ring(dim, { x: p.x, y: c.top + .04, z: p.z }, .5); }
  if (free) return; const bag = player.getComponent('minecraft:inventory')?.container, i = player.selectedSlotIndex, item = bag?.getItem(i); if (!bag || item?.typeId !== id) return; if (item.amount > 1) { item.amount--; bag.setItem(i, item); } else bag.setItem(i);
}
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => use(source, itemStack?.typeId));
world.afterEvents.playerInteractWithBlock.subscribe(({ player, itemStack }) => use(player, itemStack?.typeId));
// on a touch screen a tap on a fish counts as a hit: with food in the hand, feed it there
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: who, hitEntity: f }) => { if (who.typeId !== 'minecraft:player' || !alive(f) || f.typeId !== KOI) return; const player = /** @type {import('@minecraft/server').Player} */ (who), item = player.getComponent('minecraft:inventory')?.container?.getItem(player.selectedSlotIndex); if (FOODS[item?.typeId]) use(player, item.typeId, { ...f.location, y: f.location.y + .2 }); });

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
    const own = new School(place.water, { on, foods: place.foods }); own.add(f, t); schools.push(own);
  }
  for (let i = schools.length; i--;) if (!schools[i].fish.length) schools.splice(i, 1);
}
function scan(t) {
  const here = new Set();
  for (const dim of new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension])).values()) {
    const place = placeOf(dim);
    for (const e of quietly(() => dim.getEntities({ type: KOI })) ?? []) {
      if (!alive(e)) continue; here.add(e.id); let f = minds.get(e.id); if (!f) minds.set(e.id, f = { e, yaw: e.getRotation().y, vx: 0, vy: 0, vz: 0, spin: 0, v: 0, act: SWIM });
      const p = e.location; f.place = place; f.len = e.getProperty('koi:size'); const c = columnOf(place.water, p); f.wet = !!c; if (!c) {       // not e.isInWater: the game answers no for fry right under the surface
        f.school?.drop(f); continue; } f.top = c.top; f.x = p.x; f.y = p.y; f.z = p.z;
    }
    for (const e of quietly(() => dim.getEntities({ type: PELLETS })) ?? []) if (!place.foods.some(f => f.e.id === e.id)) quietly(() => e.remove());                            // left over from before the world was closed
    gather(place, t);
  }
  for (const [id, f] of minds) if (!here.has(id)) { f.school?.drop(f); minds.delete(id); }
}
system.runInterval(() => {
  const t = now(); if (t % 10 === 0) scan(t);
  for (const place of places.values()) {
    for (let i = place.foods.length; i--;) { const f = place.foods[i]; if (!f.left || t > f.until || !alive(f.e)) { f.gone = true; place.foods.splice(i, 1); if (alive(f.e)) f.e.remove(); } }
    for (const s of place.schools) { for (const f of [...s.fish]) { if (!alive(f.e)) { s.drop(f); minds.delete(f.e.id); continue; } const p = f.e.location; f.x = p.x; f.y = p.y; f.z = p.z; } s.tick(t); for (const f of s.fish) show(f); }
  }
});
/** Hands what the fish has decided to the game. */
function show(f) {
  const e = f.e; e.clearVelocity(); if (f.vx || f.vy || f.vz) e.applyImpulse({ x: f.vx, y: f.vy, z: f.vz });
  e.setRotation({ x: 0, y: f.yaw }); if (f.shown !== f.act) e.setProperty('koi:act', f.shown = f.act);
}
