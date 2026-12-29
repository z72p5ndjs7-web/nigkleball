// The bass boat: three speeds and an anchor at the wheel, and a deck to walk about and fish from while it drifts.
// Entities cannot carry people who walk on them, so while nobody is driving the deck is made of unseen blocks
// ("bass:deck") in the air just above the water. They follow the boat, and clear themselves away if it is gone.
import { world, system, BlockPermutation } from '@minecraft/server';
import { BOAT, clamp, lerp } from './config.js';
import { packed, peeking, shutWell, tapWell, unpack } from './livewell.js';
import { markHandled } from './stringer.js';
import { actionBar, add, alive, blockAt, flat, isWater, len, now, puff, quietly, setVelocity, sound, sub, surfaceY, waterAhead, wrap } from './util.js';

const HELM = 'bass:helm', HATCH = 'bass:hatch', LID = { right: .46, ahead: .86, up: .5 }, DECK = 'bass:deck', TYPE = 'bass:boat';
/** @type {Map<string, any>} boat id -> how it is moving and who is on it */
const boats = new Map();
const NAMES = ['§bไหลๆ§r  ดับเครื่อง ลุกเดินและตกปลาได้', '§aขับช้า§r', '§cเร็วสุด§r', '§eจอดนิ่ง§r  ทอดสมอแล้ว เรือไม่ไหล ลุกเดินและตกปลาได้'];

// ------------------------------------------------------------------ where things are
/** A spot on the boat: `right` and `ahead` of its middle, in blocks. */
const onBoat = (p, yaw, right, ahead, up = 0) => { const a = yaw * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); return { x: p.x - s * ahead - c * right, y: p.y + up, z: p.z + c * ahead - s * right }; };
const fromBoat = (p, yaw, q) => { const a = yaw * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), dx = q.x - p.x, dz = q.z - p.z; return { right: -c * dx - s * dz, ahead: -s * dx + c * dz }; };
/** Half the width of the deck this far ahead of the middle. */
const half = ahead => ahead > 3 || ahead < -2.8 ? 0 : ahead > 1 ? lerp(1.1, .55, (ahead - 1) / 2) : 1.1;
const RIM = [[0, 2.9], [.65, 2.3], [-.65, 2.3], [1.1, 1.1], [-1.1, 1.1], [1.15, 0], [-1.15, 0], [1.15, -1.3], [-1.15, -1.3], [1.05, -2.7], [-1.05, -2.7], [0, -2.9]];
/** True when the hull fits here: water under it, and nothing solid beside it. */
function fits(dim, p, yaw) {
  return RIM.every(([r, a]) => { const q = onBoat(p, yaw, r, a); if (!isWater(dim, { ...q, y: p.y - .4 })) return false; const b = blockAt(dim, { ...q, y: p.y + .4 }); return !!b && (b.isAir || b.typeId === DECK || b.typeId === 'minecraft:waterlily'); });
}
const helmOf = boat => boat.getComponent('minecraft:rideable')?.getRiders().find(r => r?.typeId === HELM);
const crewOf = boat => quietly(() => boat.getComponent('minecraft:rideable').getRiders().filter(r => r?.typeId === 'minecraft:player')) ?? [];
export const boatOf = player => { const e = quietly(() => player.getComponent('minecraft:riding')?.entityRidingOn); return e?.typeId === TYPE ? e : undefined; };

// ------------------------------------------------------------------ the deck
const cellKey = (dim, x, y, z) => `${dim.id},${x},${y},${z}`;
const laid = new Map();                       // cell -> boat id
let flush, sunk;
function layDeck(b) {
  const dim = b.boat.dimension, p = b.boat.location, y = Math.floor(p.y) + 1, want = new Map(); flush ??= BlockPermutation.resolve(DECK, /** @type {any} */ ({ 'bass:low': false })); sunk ??= BlockPermutation.resolve(DECK, /** @type {any} */ ({ 'bass:low': true }));
  for (let x = Math.floor(p.x) - 4; x <= Math.floor(p.x) + 4; x++) for (let z = Math.floor(p.z) - 4; z <= Math.floor(p.z) + 4; z++) {
    const at = fromBoat(p, b.yaw, { x: x + .5, z: z + .5 }); if (Math.abs(at.right) > half(at.ahead) + .25) continue;
    want.set(cellKey(dim, x, y, z), { c: { x, y, z }, low: at.ahead < .4 && at.ahead > -1.3 });
  }
  for (const [k, { c, low }] of want) {
    const block = blockAt(dim, c); if (!block || !block.isAir && block.typeId !== DECK) continue;
    if (block.isAir || block.permutation.getState(/** @type {any} */ ('bass:low')) !== low) quietly(() => block.setPermutation(low ? sunk : flush));
    laid.set(k, b.id); b.cells.set(k, c);
  }
  for (const [k, c] of b.cells) if (!want.has(k)) { b.cells.delete(k); lift(dim, k, c); }
}
function lift(dim, k, c) { laid.delete(k); const block = blockAt(dim, c); if (block?.typeId === DECK) quietly(() => block.setType('minecraft:air')); }
function clearDeck(b) { if (!b.cells.size) return; const dim = b.dim; for (const [k, c] of b.cells) lift(dim, k, c); b.cells.clear(); }
system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => blockComponentRegistry.registerCustomComponent(DECK, {
  onTick: ({ block, dimension }) => { const { x, y, z } = block.location; if (!laid.has(cellKey(dimension, x, y, z))) block.setType('minecraft:air'); },
}));
/** Players standing on the boat rather than sitting in it. */
function standing(b) {
  const p = b.boat.location;
  return world.getAllPlayers().filter(q => { if (q.dimension.id !== b.dim.id || boatOf(q)) return false; const l = q.location, at = fromBoat(p, b.yaw, l); return l.y > p.y - .1 && l.y < p.y + 2.2 && Math.abs(at.right) < half(clamp(at.ahead, -2.7, 2.9)) + .7 && at.ahead < 3.6 && at.ahead > -3.4; });
}
/** For the angler: is this spot under or against the boat's deck? */
export const underDeck = (dim, p) => laid.has(cellKey(dim, Math.floor(p.x), Math.floor(p.y + .3), Math.floor(p.z)));

// ------------------------------------------------------------------ at the wheel
// The jump button gets the driver up on some devices, so the stick is the throttle lever: two quick pushes forward for
// more speed, two quick pulls back for less. Using the boat item goes through the same modes one after another.
const PRESSED = new Map();                    // player id -> tick of the last change of speed
const modeOf = b => b.gear ? b.gear + 1 : b.anchor ? 0 : 1;                                       // at anchor, drifting, slow, flat out
function setMode(b, player, m) {
  const down = m === 0; if (down && !b.anchor) sound(b.dim, 'random.splash', b.boat.location, .5, .6);
  PRESSED.set(player.id, now()); b.gear = Math.max(0, m - 1); anchor(b, down); actionBar(player, `เรือ: ${NAMES[down ? 3 : b.gear]}`);
  quietly(() => player.playSound('random.click', { volume: .6, pitch: .7 + m * .2 }));
}
function shift(player) {
  const boat = boatOf(player), b = boat && boats.get(boat.id); if (!b || crewOf(boat)[0]?.id !== player.id || now() - (PRESSED.get(player.id) ?? -99) < 5) return false;
  setMode(b, player, [2, 0, 3, 1][modeOf(b)]); return true;                    // slow, flat out, drifting, at anchor, slow...
}
/** Watches the stick for two quick strokes the same way. */
function lever(b, player, y) {
  const was = b.stroke ?? 0, dir = y > .6 ? 1 : y < -.6 ? -1 : Math.abs(y) < .3 ? 0 : was; b.stroke = dir; if (!dir || dir === was) return;
  const last = b.flick; b.flick = { dir, at: now() }; if (!last || last.dir !== dir || now() - last.at > BOAT.flick) return;
  b.flick = undefined; const m = clamp(modeOf(b) + dir, 0, 3); if (m !== modeOf(b)) setMode(b, player, m);
}
/** Lets the anchor down or takes it up. The boat keeps it when nobody is aboard, and when the world is closed. */
function anchor(b, down) { if (b.anchor === down) return; b.anchor = down; b.moor = undefined; quietly(() => b.boat.setDynamicProperty('bass:anchor', down || undefined)); }
/** What the breeze does to it: nothing at anchor, where it is drawn back to its spot instead. */
function adrift(b, t) {
  if (!b.anchor) return wind(t); const p = b.boat.location; if (Math.abs(b.v) > .02) { b.moor = undefined; return { x: 0, z: 0 }; }
  if (!b.moor || flat(sub(b.moor, p)) > 2) b.moor = { ...p }; return { x: clamp((b.moor.x - p.x) * .2, -.04, .04), z: clamp((b.moor.z - p.z) * .2, -.04, .04) };
}
/** Pushes the hull along without letting it climb the bank. */
function move(b, vx, vz) {
  const { boat, dim } = b, p = boat.location, next = { x: p.x + vx * 2, y: b.top, z: p.z + vz * 2 };
  if (len({ x: vx, y: 0, z: vz }) > .001 && !fits(dim, next, b.yaw) && fits(dim, { ...p, y: b.top }, b.yaw)) {
    if (b.v > .3) b.bumped = true;                                             // a hard knock takes the way off her; otherwise she slides along the bank
    const slide = [.45, -.45, .9, -.9].map(k => ({ x: (vx * Math.cos(k) - vz * Math.sin(k)) * Math.cos(k), z: (vx * Math.sin(k) + vz * Math.cos(k)) * Math.cos(k) })).find(q => fits(dim, { x: p.x + q.x * 2, y: b.top, z: p.z + q.z * 2 }, b.yaw));
    if (slide && Math.abs(b.v) > .01) { vx = slide.x; vz = slide.z; b.v = b.bumped ? .12 : clamp(b.v, -.08, .16); } else { b.v = 0; vx = vz = 0; }
  }
  else if (!fits(dim, next, b.yaw) && !fits(dim, { ...p, y: b.top }, b.yaw)) { vx *= .4; vz *= .4; }                                          // aground already: creep off
  setVelocity(boat, { x: vx, y: clamp(b.top - p.y, -.2, .2), z: vz });
  if (b.bumped) { b.bumped = false; sound(dim, 'random.break', p, .4, .6); }
}
function drive(b, player) {
  const { boat } = b, stick = quietly(() => player.inputInfo.getMovementVector()) ?? { x: 0, y: 0 }, t = now(), push = b.test ?? stick; lever(b, player, push.y);
  const most = BOAT.speed[b.gear], want = b.gear === 0 ? 0 : push.y > .2 ? most : push.y < -.2 ? -BOAT.reverse : 0;
  const rate = want > b.v ? BOAT.gain[b.gear] : b.gear === 0 || !want ? b.anchor ? BOAT.brake : BOAT.glide : BOAT.brake; b.v += clamp(want - b.v, -rate, rate); if (!want && Math.abs(b.v) < .004) b.v = 0;
  b.steer = lerp(b.steer, clamp(-push.x, -1, 1), .16);                         // the stick reads +1 to the left
  const bite = clamp(Math.abs(b.v) / .12, b.gear && push.y ? .3 : 0, 1), turn = b.steer * bite * lerp(BOAT.turn[0], BOAT.turn[1], clamp(b.v / BOAT.speed[2], 0, 1)) * Math.sign(b.v || 1), yaw = wrap(b.yaw + turn);
  let nudge = { x: 0, z: 0 }; const here = { ...boat.location, y: b.top };
  if (Math.abs(turn) > .01) {
    if (fits(b.dim, here, yaw) || !fits(b.dim, here, b.yaw)) b.yaw = yaw;
    else for (const r of [.3, -.3]) { const q = onBoat(here, b.yaw, r, 0); if (fits(b.dim, q, yaw)) { b.yaw = yaw; nudge = { x: (q.x - here.x) * .3, z: (q.z - here.z) * .3 }; break; } }        // the stern would touch: ease off the bank first
  }
  boat.setRotation({ x: 0, y: b.yaw });
  const a = b.yaw * Math.PI / 180, w = b.gear === 0 && Math.abs(b.v) < .05 ? adrift(b, t) : { x: 0, z: 0 }; move(b, -Math.sin(a) * b.v + w.x + nudge.x, Math.cos(a) * b.v + w.z + nudge.z);
  const speed = Math.abs(b.v);
  if (speed > .1 && t % (speed > .4 ? 2 : 5) === 0) for (const side of speed > .4 ? [-1, 1] : [t % 10 ? -.4 : .4]) puff(b.dim, 'bass:wake', onBoat({ ...boat.location, y: b.top }, b.yaw, side * .8, -3.1));
  if (b.gear && t % 12 === 0) sound(b.dim, 'minecart.base', boat.location, .18 + speed * .4, .55 + speed * 1.1);
  if (t % 10 === 0 && now() - (PRESSED.get(player.id) ?? -99) > 30 && now() - b.boarded > 80) quietly(() => { if (b.gear) actionBar(player, `${NAMES[b.gear]}  ${(speed * 20).toFixed(0)} บล็อก/วิ`); });
}
/** A light breeze that slowly comes round. */
const wind = t => { const a = t / 2400; return { x: Math.cos(a) * BOAT.drift, z: Math.sin(a) * BOAT.drift }; };

/** Nobody at the wheel: lie still or drift, and take whoever stands on the deck along. */
function drift(b, crew) {
  const t = now(), on = standing(b); b.gear = 0; b.steer = lerp(b.steer, 0, .1); b.v = Math.max(0, b.v - .03);
  // It only drifts while everyone aboard stands still, so walking about never fights the moving deck.
  const walking = on.some(q => { if (peeking(q)) return false; const s = quietly(() => q.inputInfo.getMovementVector()); return s && Math.hypot(s.x, s.y) > .05 || !q.isOnGround; }); if (walking) b.calm = t + 15;
  const a = b.yaw * Math.PI / 180, w = t < b.calm && !b.anchor ? { x: 0, z: 0 } : adrift(b, t), from = b.boat.location; b.go = b.anchor ? 1 : lerp(b.go, t < b.calm ? 0 : 1, .1);
  move(b, -Math.sin(a) * b.v + w.x * b.go, Math.cos(a) * b.v + w.z * b.go);
  for (const id of b.spots.keys()) if (!on.some(q => q.id === id)) b.spots.delete(id);
  for (const q of on) {
    const here = { x: q.location.x - from.x, z: q.location.z - from.z }, spot = b.spots.get(q.id); if (t < b.calm || !spot) { b.spots.set(q.id, here); continue; }
    const slip = { x: spot.x - here.x, y: 0, z: spot.z - here.z }, off = flat(slip); if (off > .8) { b.spots.set(q.id, here); continue; }
    if (off > .02) quietly(() => q.applyImpulse({ x: clamp(slip.x * .25, -.05, .05), y: 0, z: clamp(slip.z * .25, -.05, .05) }));
  }
  if (crew.length && t % 10 === 0) b.calm = Math.min(b.calm, t);
  layDeck(b);
}

// ------------------------------------------------------------------ getting on, off and putting it away
function board(player, boat) {
  const b = boats.get(boat.id), ride = boat.getComponent('minecraft:rideable'); if (!b || boatOf(player)) return;
  if (!quietly(() => ride.addRider(player))) return actionBar(player, '§eเรือเต็มแล้ว');
  if (crewOf(boat)[0]?.id === player.id) { b.gear = b.anchor ? 0 : 1; b.boarded = now(); actionBar(player, b.anchor ? '§eเรือจอดอยู่§r  ดันไปข้างหน้า 2 ครั้งติดกันเพื่อออกเรือ' : '§aดันไปข้างหน้าเพื่อขับ§r  §eดันหน้า/ดึงหลัง 2 ครั้งติดกัน§r = เร่ง/ลดความเร็ว'); }
}
world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => { if (target?.typeId === HELM) { const boat = quietly(() => target.getComponent('minecraft:riding')?.entityRidingOn); if (boat) board(player, boat); } if (target?.typeId === HATCH) lid(player, target); });
function lid(player, hatch) { const b = [...boats.values()].find(q => q.hatch?.id === hatch.id); if (!b || !alive(b.boat)) return; markHandled(player); tapWell(player, b.boat); }
// The helm also reports being tapped, without saying by whom: take whoever is looking at it from closest by.
world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity, eventId }) => {
  if (eventId !== 'bass:taken' || !alive(entity)) return; const cover = entity.typeId === HATCH, boat = cover ? entity : quietly(() => entity.getComponent('minecraft:riding')?.entityRidingOn); if (!boat) return;
  const score = q => { const to = sub(add(entity.location, { x: 0, y: .45, z: 0 }), q.getHeadLocation()), v = q.getViewDirection(), d = len(to) || 1; return (to.x * v.x + to.y * v.y + to.z * v.z) / d - d * .05; };
  const who = entity.dimension.getPlayers({ location: entity.location, maxDistance: 8 }).filter(q => !boatOf(q)).sort((a, b) => score(b) - score(a))[0]; if (who) cover ? lid(who, entity) : board(who, boat);
}, { entityTypes: [HELM, HATCH], eventTypes: ['bass:taken'] });
const hits = new Map();
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: who, hitEntity: e }) => {      // three quick punches on the seat pack it up again
  if (who?.typeId !== 'minecraft:player' || !alive(e) || e.typeId !== HELM) return; const boat = quietly(() => e.getComponent('minecraft:riding')?.entityRidingOn); if (!boat) return;
  const old = hits.get(boat.id), n = old && now() - old.at < 40 ? old.n + 1 : 1; hits.set(boat.id, { n, at: now() }); sound(boat.dimension, 'random.pop', boat.location, .5, .5 + n * .2);
  if (n < 3) return actionBar(/** @type {any} */ (who), `§eตีอีก ${3 - n} ครั้งเพื่อเก็บเรือ`);
  hits.delete(boat.id); const b = boats.get(boat.id), dim = boat.dimension, p = add(e.location, { x: 0, y: .6, z: 0 }); const { item, n: full } = packed(boat); shutWell(boat); if (b) { clearDeck(b); if (alive(b.hatch)) b.hatch.remove(); } boats.delete(boat.id); e.remove(); boat.remove();
  const player = /** @type {any} */ (who); if (full || player.getGameMode() !== 'Creative') { const left = quietly(() => player.getComponent('minecraft:inventory').container.addItem(item)); if (left) dim.spawnItem(left, player.location); } sound(dim, 'random.break', p, .6, .8);
});
/** Used on water it puts a boat there; used at the wheel it changes speed. Returns true when it used up the item. */
export function useBoat(player) {
  if (boatOf(player)) { shift(player); return false; }
  const dim = player.dimension, w = waterAhead(player, 9); if (!w) { actionBar(player, '§eหันไปทางน้ำแล้วกดเพื่อวางเรือ'); return false; }
  const y = surfaceY(dim, w), look = player.getRotation().y, v = player.getViewDirection(), n = flat(v) || 1;
  for (const out of [0, 1, 2, 3, 4]) for (const turn of [0, 90, 45, -45]) {
    const p = { x: w.x + v.x / n * out, y, z: w.z + v.z / n * out }, yaw = wrap(look + turn); if (!fits(dim, p, yaw)) continue;
    if (dim.getEntities({ type: TYPE, location: p, maxDistance: 5 }).length) continue;
    const boat = quietly(() => dim.spawnEntity(/** @type {any} */ (TYPE), p, { initialRotation: yaw })); if (!boat) return false;
    boat.setRotation({ x: 0, y: yaw }); meet(boat, yaw); unpack(player, boat); sound(dim, 'random.splash', p, 1, .7); puff(dim, 'bass:splash', p); actionBar(player, 'แตะที่เบาะคนขับเพื่อขับเรือ'); return true;
  }
  actionBar(player, '§eตรงนี้แคบไป ต้องเป็นน้ำโล่งยาวราว 6 บล็อก'); return false;
}

// ------------------------------------------------------------------ every tick
function meet(boat, yaw = boat.getRotation().y) {
  const b = { id: boat.id, boat, dim: boat.dimension, yaw, top: boat.location.y, v: 0, steer: 0, gear: 0, go: 0, anchor: !!boat.getDynamicProperty('bass:anchor'), moor: undefined, calm: now() + 20, boarded: 0, cells: new Map(), spots: new Map(), crew: new Set(), seen: now() }; boats.set(boat.id, b); return b;
}
function tend(b) {
  const { boat } = b, t = now(), p = boat.location;
  if (t % 10 === 0) { const w = { x: p.x, y: p.y - .4, z: p.z }; if (isWater(b.dim, w)) b.top = surfaceY(b.dim, w); else if (isWater(b.dim, { ...w, y: w.y - 1 })) b.top = surfaceY(b.dim, { ...w, y: w.y - 1 }); }
  if (t % 20 === 0 && t - b.seen > 20 && !helmOf(boat)) { const h = quietly(() => b.dim.spawnEntity(/** @type {any} */ (HELM), p)); if (h && !quietly(() => boat.getComponent('minecraft:rideable').addRider(h))) h.remove(); }
  if (!alive(b.hatch) && t % 20 === 0) b.hatch = quietly(() => b.dim.spawnEntity(/** @type {any} */ (HATCH), onBoat(p, b.yaw, LID.right, LID.ahead, LID.up)));
  if (alive(b.hatch)) { const to = onBoat({ ...p, y: b.top }, b.yaw, LID.right, LID.ahead, LID.up); if (len(sub(to, b.hatch.location)) > .04) quietly(() => b.hatch.teleport(to)); }
  const crew = crewOf(boat), driver = crew[0], away = driver && b.gear > 0 || Math.abs(b.v) > .05;
  for (const id of b.crew) if (!crew.some(q => q.id === id)) {                 // someone got up: stand them on the deck, not in the water
    const q = /** @type {any} */ (world.getEntity(id)); b.crew.delete(id); if (!q?.isValid || q.dimension.id !== b.dim.id || flat(sub(q.location, p)) > 5) continue;
    if (!crew.length) { b.v = 0; b.gear = 0; b.calm = t + 20; layDeck(b); }
    if (!crew.length || !away) { quietly(() => q.teleport(onBoat({ ...p, y: b.top }, b.yaw, 0, 1.1, .62), { keepVelocity: false })); b.spots.delete(id); }
  }
  for (const q of crew) b.crew.add(q.id);
  if (driver && away) {
    if (b.cells.size) { for (const q of standing(b)) { if (!quietly(() => boat.getComponent('minecraft:rideable').addRider(q))) continue; b.crew.add(q.id); } clearDeck(b); }
    drive(b, driver);
  } else if (driver) { drive(b, driver); layDeck(b); const from = boat.location; for (const q of standing(b)) if (!b.spots.has(q.id)) b.spots.set(q.id, { x: q.location.x - from.x, z: q.location.z - from.z }); }
  else drift(b, crew);
  const go = Math.abs(b.v) < .06 ? 0 : b.v < BOAT.speed[1] * 1.3 ? 1 : 2; if (boat.getProperty('bass:go') !== go) boat.setProperty('bass:go', go);
  const steer = Math.round(b.steer * 10) / 10; if (Math.abs(boat.getProperty('bass:steer') - steer) > .05) boat.setProperty('bass:steer', steer);
}
system.runInterval(() => {
  const t = now();
  if (t % 20 === 0) {
    const dims = new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension]));
    for (const dim of dims.values()) {
      for (const e of quietly(() => dim.getEntities({ type: TYPE })) ?? []) if (!boats.has(e.id)) meet(e);
      if (t % 100 === 0) for (const h of quietly(() => dim.getEntities({ type: HELM })) ?? []) if (!h.getComponent('minecraft:riding')) h.remove();
      if (t % 100 === 0) { const mine = new Set([...boats.values()].map(b => b.hatch?.id)); for (const h of quietly(() => dim.getEntities({ type: HATCH })) ?? []) if (!mine.has(h.id)) h.remove(); }
    }
  }
  for (const b of boats.values()) { if (!alive(b.boat)) { clearDeck(b); if (alive(b.hatch)) b.hatch.remove(); boats.delete(b.id); continue; } tend(b); }
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => { PRESSED.delete(playerId); for (const b of boats.values()) { b.spots.delete(playerId); b.crew.delete(playerId); } });
// The tests, whose players have no buttons, drive through this: "bass:gear" is the boat item, "bass:stick x y" holds the stick of every boat there, "bass:stick" lets go.
system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => { if (id === 'bass:gear') for (const b of boats.values()) { const q = crewOf(b.boat)[0]; if (q) { PRESSED.delete(q.id); shift(q); } } if (id !== 'bass:stick') return; const [x, y] = message.split(' ').map(Number); for (const b of boats.values()) b.test = Number.isFinite(y) ? { x, y } : undefined; });
