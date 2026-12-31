// Rod, lure and fight. One session per player who has a line in the water.
import { world, system } from '@minecraft/server';
import { BAIT, BITE_WINDOW, BOAT_ITEM, CAST, DIVE, FEED, FIGHT as F, JUMPY, LURE, LURES, NET, ROD, SCOOP, SPECIES, clamp, lerp, readId, strength } from './config.js';
import { actionBar, add, aim, alive, blockAt, column, dist, flat, isWater, len, now, pitchOf, quietly, setVelocity, sound, splash, steer, sub, surfaceY, unit, waterAhead, yawOf } from './util.js';
import { FIGHT, JUMP, RUN, cmOf, flee, forget, forgetFish, hunt, isFish, kindOf, lengthOf, letGo, mouthOf, newFish, readFish, scatter, setState, spawnFish, watched } from './fish.js';
import { carriesNet, isCatch, justPicked, lift, menu, release, scoop, showCatch, stow } from './stringer.js';
import './bait.js';
import { underDeck, useBoat } from './boat.js';
import { NO_BAIT, baitMenu, baitOf, depthOf, dropFish, hangFish, swimFish, useUp } from './rig.js';
import './roam.js';
import './stock.js';

/** @type {Map<string, any>} */
const sessions = new Map();
const pressing = new Map();                   // player id -> tick the button went down
// Where the rod tip appears, from the eye: straight, and bent while reeling. Measured on a real screen,
// and set a touch inside the tip so that the end of the line hides behind the rod.
const TIP = [{ right: -.26, up: .39 }, { right: -.30, up: -.16 }], TIP_AHEAD = 2.99;
const heldItem = p => quietly(() => p.getComponent('minecraft:inventory')?.container?.getItem(p.selectedSlotIndex));

function rodTip(player, bend) {
  const { x: pitch, y: yaw } = player.getRotation(), a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, e = player.getHeadLocation();
  const f = { x: -Math.sin(a) * Math.cos(b), y: -Math.sin(b), z: Math.cos(a) * Math.cos(b) }, u = { x: -Math.sin(a) * Math.sin(b), y: Math.cos(b), z: Math.cos(a) * Math.sin(b) };
  const r = { x: -Math.cos(a), y: 0, z: -Math.sin(a) };
  return add(add(add(e, f, TIP_AHEAD), u, lerp(TIP[0].up, TIP[1].up, bend)), r, lerp(TIP[0].right, TIP[1].right, bend));
}

// ------------------------------------------------------------------ which lure is tied on
function lureCounts(player) {
  const bag = player.getComponent('minecraft:inventory').container, n = LURES.map(() => 0);
  for (let i = 0; i < bag.size; i++) { const k = LURES.findIndex(l => l.id === bag.getItem(i)?.typeId); if (k >= 0) n[k] += bag.getItem(i).amount; }
  return n;
}
function tiedLure(player) {
  const n = lureCounts(player), want = Number(player.getDynamicProperty('bass:tied') ?? 0);
  return n[want] ? want : n.findIndex(Boolean);
}
function tie(player, k) { player.setDynamicProperty('bass:tied', k); actionBar(player, `ผูก ${named(player, k)} แล้ว: ${LURES[k].tip}`); quietly(() => player.playSound('random.click', { volume: .5 })); }
/** The lure's name, and for a hook what is on it. */
const named = (player, k) => LURES[k].name + (LURES[k].rig ? ` §7+ §f${baitOf(player)?.name ?? 'ยังไม่มีเหยื่อ'}§r` : '');
function nextLure(player) {
  const n = lureCounts(player), at = tiedLure(player); if (at < 0) return noLure(player);
  for (let i = 1; i <= LURES.length; i++) if (n[(at + i) % LURES.length]) return tie(player, (at + i) % LURES.length);
}
const noLure = player => actionBar(player, '§eต้องมีเหยื่อปลอมในช่องเก็บของก่อน');
function loseLure(player, k) {
  const bag = player.getComponent('minecraft:inventory').container;
  for (let i = 0; i < bag.size; i++) { const it = bag.getItem(i); if (it?.typeId !== LURES[k].id) continue; if (it.amount > 1) { it.amount--; bag.setItem(i, it); } else bag.setItem(i); return; }
}

// ------------------------------------------------------------------ casting
function cast(player, power) {
  const k = tiedLure(player); if (k < 0) return noLure(player);
  const bait = LURES[k].rig ? baitOf(player) : undefined; if (LURES[k].rig && !bait) { actionBar(player, NO_BAIT); return void baitMenu(player, k); }
  const dir = player.getViewDirection(), dim = player.dimension, from = add(player.getHeadLocation(), dir, .8);
  const e = quietly(() => dim.spawnEntity(LURE, from)); if (!e) return;
  e.setProperty('bass:kind', k); e.setProperty('bass:ll', 1);
  const level = { x: dir.x, y: clamp(dir.y, -.35, .75), z: dir.z };
  if (bait) { e.setProperty('bass:bait', bait.shape ?? 0); e.setProperty('bass:hang', LURES[k].key === 'float' ? .5 : 0); }
  const s = { player, dim, e, kind: bait ? { ...LURES[k], bait } : LURES[k], bait, hang: LURES[k].key === 'float' ? .5 : 0, deep: depthOf(player).deep, k, phase: 'air', at: now(), pos: from, noise: 0, pulledAt: 0, falling: false,
    v: add(unit(level, CAST.speed * power), { x: 0, y: CAST.lift, z: 0 }), pressed: false }; sessions.set(player.id, s); if (bait) hangFish(s);
  sound(dim, 'random.bow', from, .5, .7);
}
function end(s, text) {
  sessions.delete(s.player.id); forget(s); dropFish(s);
  if (alive(s.fish)) letGo(s.fish, 400);
  if (alive(s.e)) s.e.remove();
  if (text && s.player.isValid) actionBar(s.player, text);
}

// ------------------------------------------------------------------ the button
const lastPress = new Map();
function press(player) {
  // A second press with no release in between means the release got lost: count it as the release.
  const gap = now() - (lastPress.get(player.id) ?? 0); lastPress.set(player.id, now());
  if (pressing.has(player.id)) { if (gap > 10) letUp(player); return; }
  pressing.set(player.id, now());
  const s = sessions.get(player.id);
  if (s) { s.pressed = true; s.tap = now(); return; }
  if (player.isSneaking) { pressing.delete(player.id); nextLure(player); }
  else if (tiedLure(player) < 0) { pressing.delete(player.id); noLure(player); }
}
function letUp(player) {
  const since = pressing.get(player.id); if (since === undefined) return; pressing.delete(player.id);
  if (!sessions.has(player.id) && heldItem(player)?.typeId === ROD && !justPicked(player)) cast(player, power(now() - since));
}
/** Rises to full in a second, then swings back and forth until let go. A quick tap still casts. */
function power(t) { const x = t / CAST.full; return lerp(CAST.min, 1, x <= 1 ? x : .75 + .25 * Math.cos((x - 1) * Math.PI)); }
/** Held down, or tapped within the last few ticks. */
const pulling = s => pressing.has(s.player.id) || s.tap !== undefined && now() - s.tap < 7;

world.afterEvents.itemStartUse.subscribe(({ source, itemStack }) => { if (itemStack?.typeId === ROD) press(source); else if (itemStack?.typeId === NET) scoop(source); });
world.afterEvents.itemReleaseUse.subscribe(({ source }) => letUp(source));
world.afterEvents.itemStopUse.subscribe(({ source }) => letUp(source));
world.afterEvents.itemUse.subscribe(({ source: player, itemStack: item }) => {
  // Wait a moment: the same tap may have picked a fish up off the ground.
  if (isCatch(item)) return void system.runTimeout(() => { if (player.isValid && !justPicked(player)) player.isSneaking ? release(player, 1) : menu(player); }, 2);
  const k = LURES.findIndex(l => l.id === item?.typeId); if (k >= 0) { tie(player, k); if (LURES[k].rig) baitMenu(player, k); return; }
  if (item?.typeId === FEED) feed(player);
  if (item?.typeId === BOAT_ITEM && useBoat(player)) takeOne(player);
  if (item?.typeId === NET) scoop(player);
  if (readId(item?.typeId, 'egg')) hatch(player, item);
  if (schoolEgg(item)) hatchSchool(player, item);
});
world.afterEvents.playerInteractWithBlock.subscribe(({ player, itemStack: item }) => { if (readId(item?.typeId, 'egg')) hatch(player, item); if (schoolEgg(item)) hatchSchool(player, item); });
// On a touch screen, tapping a fish in the water counts as a hit.
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: who, hitEntity: f }) => { if (who.typeId === 'minecraft:player' && alive(f) && isFish(f) && heldItem(who)?.typeId === NET) scoop(/** @type {any} */ (who), f); });
const hatched = new Map();                    // one tap can arrive through both events
function hatch(player, item) {
  if (now() - (hatched.get(player.id) ?? -99) < 5) return; hatched.set(player.id, now());
  const p = aim(player, 8)?.p, { kind, size } = readId(item.typeId, 'egg');
  if (!p || !SPECIES[kind].sizes[size - 1] || !quietly(() => spawnFish(player.dimension, p, newFish(kind, size - 1)))) return;
  takeOne(player); sound(player.dimension, 'random.pop', p, .6, 1.2);
}
/** An egg that lets a whole school of one bait fish into the water. */
const schoolEgg = item => Object.keys(BAIT.kinds).find(k => item?.typeId === `bass:${k}_school_egg`);
function hatchSchool(player, item) {
  if (now() - (hatched.get(player.id) ?? -99) < 5) return; hatched.set(player.id, now());
  const kind = schoolEgg(item), at = waterAhead(player, 9); if (!at) return actionBar(player, '§eหันหน้าไปหาน้ำใกล้ ๆ แล้วใช้ไข่ฝูง');
  const [from, to] = BAIT.kinds[kind].school, n = Math.round(lerp(from, to, Math.random())); let out = 0;
  for (let i = 0; i < n; i++) {
    const q = { x: at.x + Math.random() - .5, y: at.y - .2, z: at.z + Math.random() - .5 };
    if (quietly(() => spawnFish(player.dimension, isWater(player.dimension, q) ? q : at, newFish(kind, 0)))) out++;
  }
  if (!out) return; takeOne(player); sound(player.dimension, 'random.splash', at, .6, 1.4);
}
/** Uses up one of the item in hand, except in creative. */
function takeOne(player) {
  if (player.getGameMode() === 'Creative') return;
  const bag = player.getComponent('minecraft:inventory').container, i = player.selectedSlotIndex, it = bag.getItem(i); if (!it) return;
  if (it.amount > 1) { it.amount--; bag.setItem(i, it); } else bag.setItem(i);
}
function feed(player) {
  const p = waterAhead(player, 9);
  if (!p) return actionBar(player, '§eหันหน้าไปหาน้ำใกล้ ๆ แล้วโปรยอาหาร');
  takeOne(player); scatter(player.dimension, p);
}

// ------------------------------------------------------------------ the lure in the water
function flyLure(s) {
  const p = s.e.location; s.v.y -= CAST.gravity; s.pos = { ...p, y: p.y - s.hang };
  if (isWater(s.dim, p)) {
    s.phase = 'water'; s.top = surfaceY(s.dim, p); s.noise = 1; s.pulledAt = now();
    setVelocity(s.e, { x: s.v.x * .15, y: -.05, z: s.v.z * .15 });
    splash(s.dim, { ...p, y: s.top }, .35, .5);
    return actionBar(s.player, `${named(s.player, s.k)} ลงน้ำแล้ว: ${s.kind.tip}`);
  }
  if (underDeck(s.dim, { ...p, y: p.y - .2 })) return end(s, '§eเหยื่อตกบนเรือ ลองเหวี่ยงออกไปที่น้ำ');
  const stuck = now() - s.at > 3 && dist(p, s.last ?? add(p, { x: 1, y: 0, z: 0 })) < .02; s.last = p;
  if (stuck || now() - s.at > 100) return end(s, '§eเหยื่อไม่ลงน้ำ ลองเหวี่ยงใหม่');
  setVelocity(s.e, s.v); s.e.setProperty('bass:yaw', yawOf(s.v));
}
function workLure(s) {
  const p = s.e.location, go = pulling(s), home = sub(s.player.location, p), away = flat(home), t = now();
  if (away < 2.2 || away < 5 && !isWater(s.dim, p) && go || away < 7 && go && underDeck(s.dim, p)) return end(s);
  if (!isWater(s.dim, p) && !isWater(s.dim, { ...p, y: p.y - .5 })) {          // on the bank: drag it home
    const step = blockAt(s.dim, add(p, unit({ ...home, y: 0 }, .5)));
    return setVelocity(s.e, go ? { ...unit({ ...home, y: 0 }, .25), y: step && !step.isAir && !step.isLiquid ? .3 : -.1 } : { x: 0, y: -.15, z: 0 });
  }
  if (t % 10 === 0) s.top = surfaceY(s.dim, isWater(s.dim, p) ? p : { ...p, y: p.y - .5 });
  const depth = s.top - p.y, v = unit({ x: home.x, y: 0, z: home.z }, go ? s.kind.speed : 0); let y;
  if (go) { s.noise = Math.min(1, s.noise + .06); if (t - s.pulledAt > 6) s.jerkAt = t; s.pulledAt = t; } else s.noise = Math.max(.12, s.noise - .012);
  const lure = s.kind.key, float = clamp((s.top - .02 - p.y) * .35, -.1, .12);
  if (lure === 'popper') {                                                     // spits water at every jerk
    y = float;
    if (go && t - (s.popAt ?? 0) > 13) { s.popAt = t; s.noise = 1; sound(s.dim, 'random.pop', p, .8, .6); splash(s.dim, { ...p, y: s.top }, .4, .35); }
    const beat = t - (s.popAt ?? 0); v.x *= beat < 6 ? 1.7 : .45; v.z *= beat < 6 ? 1.7 : .45;
  } else if (lure === 'fly' || lure === 'bug') { y = float; s.noise = Math.max(s.noise, .3); }   // sits in the surface film, small but easy to spot
  else if (lure === 'deep' || lure === 'crank') y = go ? clamp((depth - DIVE[lure]) * .12, -.19, .02) : depth > .15 ? .03 : 0;           // the long bill drives it down, steeply
  else if (lure === 'jig') y = go ? (t - (s.jerkAt ?? 0) < 6 ? .07 : -.015) : -.05;
  else if (lure === 'minnow' || lure === 'big') y = go ? (depth < DIVE[lure] ? -.055 : 0) : depth > .15 ? .022 : 0;
  else if (s.bait) {                                                          // a baited hook: it does the work by itself
    s.noise = s.bait.kind ? .34 : .26;
    if (lure === 'float' || lure === 'hook' && s.bait.key === 'bread') y = float; else if (lure === 'sinker') y = go ? -.05 : -.17; else if (!s.bait.kind) y = go ? .03 : -.05;
    else { y = clamp((depth - 1.3) * .08, -.04, .04); if (!go) { s.roam ??= Math.random() * 6.28; if (t % 40 === 0) s.roam += Math.random() * 2 - 1; const a = add(p, { x: Math.cos(s.roam), y: 0, z: Math.sin(s.roam) }, .7); if (isWater(s.dim, a)) { v.x = Math.cos(s.roam) * .018; v.z = Math.sin(s.roam) * .018; } else s.roam += 1.8; } }      // a free fish wanders about
    if (lure === 'float') {
      if (t % 10 === 0) { const c = column(s.dim, { ...p, y: s.top - .5 }); if (c) s.want = clamp(c.depth - (s.bait.kind ? .5 : .3), .3, s.deep); }
      s.hang += clamp((s.want ?? s.hang) - s.hang, -.14, .09); s.e.setProperty('bass:hang', clamp(s.hang, 0, 24));
      if (t % 6 === 0) s.peck = watched(s) && Math.random() < .3 ? t : s.peck; if (t - (s.peck ?? -99) < 4) { y -= .06; if (t === s.peck) splash(s.dim, { ...p, y: s.top }, .08); }                    // something is nosing at the bait: the float bobs
    }
  }
  else if (lure === 'spoon') y = go ? clamp((depth - 1.1) * .06, -.03, .05) : -.06;     // runs a block down, flutters when let go
  else y = go ? (t - (s.jerkAt ?? 0) < 8 ? .10 : -.02) : -.085;
  if (depth < .1 && y > 0) y = 0;
  s.falling = y < -.03 && !go && s.kind.onFall > 0 && p.y < (s.lastY ?? p.y) - .02; s.lastY = p.y;
  if (go && s.lastXZ && t % 10 === 0) { if (Math.hypot(p.x - s.lastXZ.x, p.z - s.lastXZ.z) < .15) y = .22; }     // climb over a ledge
  if (t % 10 === 0) s.lastXZ = p;
  setVelocity(s.e, { x: v.x, y, z: v.z }); s.e.setProperty('bass:go', go ? 1 : 0); if (away > .5) s.e.setProperty('bass:yaw', yawOf(home));
  s.pos = s.bait ? { ...p, y: p.y - s.hang + (lure === 'sinker' ? s.bait.kind ? .5 : .25 : .1) } : p;
  const fish = hunt(s); if (fish) bite(s, fish);
}

// ------------------------------------------------------------------ bite and fight
function bite(s, fish) {
  s.fish = fish; s.phase = 'bite'; s.at = now(); forget(s);
  if (s.bait) { useUp(s.player, s.bait); dropFish(s); s.e.setProperty('bass:bait', 0); }
  s.fresh = !pressing.has(s.player.id);       // already reeling sets the hook by itself
  setState(fish, FIGHT); s.tap = undefined;
  const top = surfaceY(s.dim, fish.location), n = lengthOf(fish); if (top - fish.location.y < 1.2 + n) splash(s.dim, { ...mouthOf(fish), y: top }, .45 + n * .9);
  sound(s.dim, 'random.splash', fish.location, 1, .9); quietly(() => s.player.playSound('random.orb', { pitch: .7 }));
}
function waitForHook(s) {
  const f = s.fish, t = now() - s.at, away = unit({ ...sub(f.location, s.player.location), y: -.3 }, .06); steer(f, away, away, 10); carry(s);
  if (!s.fresh || pulling(s)) {
    const p = strength(cmOf(f));
    Object.assign(s, { phase: 'fight', p, tension: .45, power: 1, run: true, until: now() + 16, side: Math.random() < .5 ? -1 : 1, hot: 0, slack: 0, stuck: 0, near: 1e9, reach: carriesNet(s.player) ? SCOOP.landing : 2.6 });
    return quietly(() => s.player.playSound('random.bow', { pitch: 1.3 }));
  }
  actionBar(s.player, t % 6 < 3 ? '§c§l!! ปลากินเหยื่อแล้ว กดเลย !!' : '§e§l!! ปลากินเหยื่อแล้ว กดเลย !!');
  if (t > BITE_WINDOW) { s.fish = undefined; s.phase = 'water'; flee(f, s.player.location); if (s.bait) return end(s, '§eช้าไปนิด ปลากินเหยื่อไปแล้ว เกี่ยวใหม่แล้วเหวี่ยงอีกที'); actionBar(s.player, '§eช้าไปนิด ปลาคายเหยื่อแล้ว'); }
}
const carry = s => {
  if (s.hang) { s.hang = Math.max(Math.min(s.hang, .9), s.hang - .1); s.e.setProperty('bass:hang', s.hang); }                                       // the float is pulled under and trails above the fish
  const m = add(mouthOf(s.fish), { x: 0, y: s.hang, z: 0 }), d = sub(m, s.e.location); if (len(d) > 1.5) quietly(() => s.e.teleport(m)); else setVelocity(s.e, d); };

function fight(s) {
  const { fish: f, p, player } = s, t = now(), go = pulling(s), pos = f.location, jumpy = SPECIES[kindOf(f)].jumpy, home = sub(player.location, pos), d = flat(home);
  s.power = Math.max(.25, s.power - lerp(F.tire[0], F.tire[1], p) * (go ? 1 : .35));
  if (t > s.until) {
    s.run = !s.run; s.side = Math.random() < .5 ? -1 : 1;
    s.until = t + (s.run ? lerp(F.burst[0], F.burst[1], p) * (.4 + .6 * s.power) : lerp(F.rest[0], F.rest[1], p) * (1.5 - .5 * s.power)) * (.8 + .4 * Math.random());
    if (s.run && isWater(s.dim, pos) && surfaceY(s.dim, pos) - pos.y < (jumpy ? 3 : 1.6) && Math.random() < (jumpy ?? JUMPY)) { s.jump = .40 + .10 * Math.random(); setState(f, JUMP); wash(s, pos); }
  }
  // tension: safe while it rests and you reel, or while it runs and you give line
  const aim = go ? (s.run ? 1.02 + .5 * p * s.power : .48 + .16 * p) : (s.run ? .34 + .12 * p : 0);
  s.tension += (aim - s.tension) * (go ? (s.run ? .045 + .03 * p : .10) : s.run ? .12 : .07);
  s.hot = s.tension > .97 ? s.hot + 1 : 0; s.slack = s.tension < .10 ? s.slack + 1 : Math.max(0, s.slack - .3);
  if (s.hot > F.snapAfter) { loseLure(player, s.k); sound(s.dim, 'random.break', player.location, .8, 1.4); const lost = f; s.fish = undefined; end(s, '§cสายขาด! ตอนปลาวิ่งให้ปล่อยปุ่ม'); return flee(lost, player.location, 900); }
  if (s.slack > F.slackAfter) { const lost = f; s.fish = undefined; s.phase = 'water'; flee(lost, player.location, 600); return s.bait ? end(s, '§eสายหย่อนเกินไป ปลาสลัดหลุด') : actionBar(player, '§eสายหย่อนเกินไป ปลาสลัดหลุด'); }

  const wet = isWater(s.dim, add(pos, { x: 0, y: .15, z: 0 })), toMe = unit({ x: home.x, y: 0, z: home.z }), cross = { x: -toMe.z * s.side, z: toMe.x * s.side };
  let v = { x: 0, y: 0, z: 0 };
  const reel = go ? lerp(F.reel[0], F.reel[1], p) * (s.run ? .22 : 1.15 - .3 * s.power) : 0;
  const out = s.run ? lerp(F.run[0], F.run[1], p) * s.power * (go ? .55 : 1) * (d > CAST.maxLine - 6 ? 0 : 1) : 0;
  v.x = toMe.x * (reel - out) + cross.x * (s.run ? .09 : .02); v.z = toMe.z * (reel - out) + cross.z * (s.run ? .09 : .02);
  if (s.jump !== undefined) { v.y = s.jump; s.jump -= .055; if (s.jump < -.1 && (wet || f.isOnGround)) { s.jump = undefined; if (wet) { wash(s, pos); if (jumpy && s.run && Math.random() < .7) { s.power -= .025; s.jump = .36 + .12 * Math.random(); s.side *= -1; setState(f, JUMP); } } } }
  else if (!wet) v.y = -.25;
  else { const depth = surfaceY(s.dim, pos) - pos.y; v.y = s.run ? (depth > 1 ? .02 : -.05) : go ? clamp((depth - .55) * .08, -.05, .08) : -.02; }
  // against a bank or a log: come up, then around
  s.stuck = go && !s.run && d > s.near - .06 ? s.stuck + 1 : Math.max(0, s.stuck - 1); if (t % 4 === 0) s.near = d;
  if (s.stuck > 8 && wet && s.jump === undefined) { v.y = Math.max(v.y, .12); v.x += cross.x * .1; v.z += cross.z * .1; }
  steer(f, v, s.run ? { x: -toMe.x + cross.x * .9, y: 0, z: -toMe.z + cross.z * .9 } : go ? toMe : { x: cross.x, y: 0, z: cross.z }, s.run ? 22 : 12);
  if (s.jump === undefined) setState(f, s.run ? RUN : FIGHT);
  if (s.run && t % 9 === 0 && wet && surfaceY(s.dim, pos) - pos.y < 1.2) splash(s.dim, { ...mouthOf(f), y: surfaceY(s.dim, pos) }, .3 + .6 * lengthOf(f), .3);
  if (go && t % 6 === 0) quietly(() => player.playSound('random.click', { volume: .15, pitch: 1.6 + s.tension * .4 }));
  carry(s); s.e.setProperty('bass:go', 0);

  if (go && s.jump === undefined && (d < s.reach || !wet && d < 9 || s.stuck > 22 && d < 9 || s.stuck > 70)) {
    if (!wet || s.power <= lerp(F.tame[0], F.tame[1], p)) return land(s);
    if (!s.run) { s.until = t; s.stuck = 0; }                                  // still strong: it sees you and runs again
  }
  if (t % 2 === 0) {
    const n = Math.round(clamp(s.tension, 0, 1) * 24), c = s.tension > .85 ? '§c' : s.tension > .62 ? '§e' : s.tension < .12 ? '§b' : '§a';
    actionBar(player, `${s.run ? '§c§lปลาวิ่ง ปล่อยปุ่ม§r' : '§a§lดึงได้ กดค้าง§r'}  §7สาย ${c}${'|'.repeat(n)}§8${'|'.repeat(24 - n)}§r  §f${d.toFixed(0)} ม.`);
  }
}
const wash = (s, p) => splash(s.dim, { ...p, y: isWater(s.dim, p) ? surfaceY(s.dim, p) : p.y + .3 }, .4 + .8 * lengthOf(s.fish), .8);
function land(s) { s.phase = 'land'; s.at = now(); setState(s.fish, JUMP); wash(s, s.fish.location); actionBar(s.player, '§r'); }            // an empty text would leave the line gauge standing
function landing(s) {                         // the fish swings up to your hand
  const f = s.fish, player = s.player, hand = add(player.getHeadLocation(), player.getViewDirection(), 1), to = sub(hand, f.location), t = now() - s.at;
  if (t < 12 && len(to) > .7) { steer(f, unit(to, Math.min(len(to), Math.max(.45, len(to) / (12 - t)))), to, 40); return carry(s); }
  const data = readFish(f), slot = stow(player, data);
  if (slot < 0) { const back = f; s.fish = undefined; quietly(() => back.teleport(s.pos)); end(s, '§eช่องเก็บของเต็ม ปล่อยปลากลับลงน้ำแล้ว'); return letGo(back, 600); }
  s.fish = undefined; forgetFish(f); f.remove(); end(s);
  showCatch(player, data); if (slot < 9) { player.selectedSlotIndex = slot; system.runTimeout(() => { if (player.isValid) lift(player); }, 2); }
}

// ------------------------------------------------------------------ every tick
function drawLine(s) {
  // Players see the lure where it was a couple of ticks ago, so aim the line from there.
  const trail = s.trail ??= []; trail.push(s.e.location); if (trail.length > 3) trail.shift();
  s.bend = lerp(s.bend ?? 0, pressing.has(s.player.id) ? 1 : 0, .3);
  const d = sub(rodTip(s.player, s.bend), trail[0]);
  s.e.setProperty('bass:ll', clamp(len(d), 0, 64)); s.e.setProperty('bass:lp', clamp(pitchOf(d), -90, 90)); s.e.setProperty('bass:ly', clamp(yawOf(d), -180, 180));
}
const PHASE = { air: flyLure, water: workLure, bite: waitForHook, fight, land: landing };
system.runInterval(() => {
  for (const [id, since] of pressing) {
    const p = world.getEntity(id), rod = p && heldItem(p)?.typeId === ROD;
    if (!rod) { pressing.delete(id); continue; }
    if (!sessions.has(id)) { const x = power(now() - since), n = Math.round(x * 20); actionBar(/** @type {any} */ (p), `${named(p, Math.max(0, tiedLure(p)))}  §e${'|'.repeat(n)}§8${'|'.repeat(20 - n)}`); }
  }
  for (const s of [...sessions.values()]) {
    if (!s.player.isValid || !alive(s.e) || s.player.dimension.id !== s.dim.id) { quietly(() => end(s)); sessions.delete(s.player.id); continue; }
    if (s.phase !== 'land' && heldItem(s.player)?.typeId !== ROD) { end(s, 'เก็บสายแล้ว'); continue; }
    if ((s.phase === 'bite' || s.phase === 'fight' || s.phase === 'land') && !alive(s.fish)) { s.fish = undefined; end(s); continue; }
    if (dist(s.player.location, s.e.location) > CAST.maxLine + 6) { end(s, '§eไกลเกินไป เก็บสายแล้ว'); continue; }
    PHASE[s.phase](s);
    if (alive(s.e)) { swimFish(s); drawLine(s); }
  }
});
// Lures left behind by a crash or a player who logged off mid-cast
const stray = e => { if (e.isValid && e.typeId === LURE && ![...sessions.values()].some(s => s.e.id === e.id)) e.remove(); };
world.afterEvents.entityLoad.subscribe(({ entity }) => system.run(() => stray(entity)));
world.afterEvents.playerLeave.subscribe(({ playerId }) => { const s = sessions.get(playerId); pressing.delete(playerId); lastPress.delete(playerId); hatched.delete(playerId); if (s) quietly(() => end(s)); sessions.delete(playerId); });
