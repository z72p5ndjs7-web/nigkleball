// Schools of small fish, one kind to a school, and the big fish that hunt them.
import { world, system } from '@minecraft/server';
import { BAIT, COLD, clamp, lerp, readBait, sizeOf } from './config.js';
import { add, aim, alive, column, dist, flat, isWater, len, now, puff, quietly, setVelocity, sound, steer, sub, surfaceY, unit, waterBetween, wrap, yawOf } from './util.js';
import { RUN, STALK, STRIKE, cmOf, isBusy, isLed, kindOf, letGo, mouthOf, near, setState, takeOver } from './fish.js';

const FAMILY_BAIT = 'bass_bait', KINDS = Object.keys(BAIT.kinds), kindOfBait = e => KINDS.find(k => BAIT.kinds[k].type === e.typeId);
/** @type {Map<string, any>} school id -> its fish and where it is going */
const schools = new Map();
const homes = new Map();                      // small fish id -> its school
const hungry = new Map();                     // big fish id -> tick from which it hunts again
const between = range => lerp(range[0], range[1], Math.random());
let made = 0;

function newSchool(dim, kind, at) { const s = { id: `${now()}-${made++}`, dim, kind, at: { ...at }, dir: Math.random() * 6.283, goal: undefined, late: 0, fish: new Map(), scare: 0, join: now() + BAIT.regrow, look: 0, near: [] }; schools.set(s.id, s); return s; }
function enrol(s, e) {
  const a = Math.random() * 6.283, r = Math.sqrt(Math.random());               // a place of its own in the school: long, flat and loose
  s.fish.set(e.id, { e, slot: { a: Math.cos(a) * r * 1.5, b: Math.sin(a) * r * .8, up: (Math.random() - .5) * .8 }, beat: Math.floor(Math.random() * 8), sway: Math.random() * 6, flee: 0, away: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 } }); homes.set(e.id, s);
}
/** Puts a whole school in the water. */
export function release(dim, kind, p, n = Math.round(between(BAIT.kinds[kind].school)), kept = false) {
  const s = newSchool(dim, kind, p);
  for (let i = 0; i < n; i++) {
    const q = { x: p.x + (Math.random() - .5) * 1.6, y: p.y + (Math.random() - .5) * .4, z: p.z + (Math.random() - .5) * 1.6 };
    const e = quietly(() => dim.spawnEntity(/** @type {any} */ (BAIT.kinds[kind].type), isWater(dim, q) ? q : p)); if (!e) continue; e.setRotation({ x: 0, y: Math.random() * 360 - 180 }); if (kept) e.triggerEvent('bass:keep'); enrol(s, e);
  }
  if (!s.fish.size) schools.delete(s.id); return s.fish.size;
}
/** An egg holds a whole school. */
export function hatchSchool(player, item) {
  const kind = readBait(item.typeId), to = aim(player, 8); if (!kind) return false;
  if (!to?.wet) { sound(player.dimension, 'random.click', player.location, .3); return false; }
  const top = surfaceY(player.dimension, to.p), c = column(player.dimension, to.p); return release(player.dimension, kind, { ...to.p, y: Math.max((c?.floor ?? top) + .3, top - 1) }, undefined, true) > 0;
}

// ------------------------------------------------------------------ swimming together
/** Where the school goes next: shiners keep to open or weedy water at middling height, minnows to the shallows. */
function wander(s) {
  const { dim, at } = s; let best, top = -9;
  for (let i = 0; i < 8; i++) {
    const a = s.dir + (Math.random() - .5) * (i < 4 ? 1.8 : 6.3), r = 2 + 5 * Math.random(), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, c = column(dim, { x, y: at.y, z }) ?? column(dim, { x, y: at.y + 1, z }); if (!c || c.depth < .8) continue;
    const y = clamp(c.top - BAIT.kinds[s.kind].deep * (.6 + .8 * Math.random()), c.floor + .3, c.top - .3), to = { x, y, z }; if (!waterBetween(dim, at, to)) continue;
    const score = Math.random() - Math.max(0, c.depth - BAIT.kinds[s.kind].most) * .25; if (score > top) { top = score; best = to; }
  }
  return best;
}
function lead(s, t) {
  if (!isWater(s.dim, s.at)) { const some = [...s.fish.values()].find(m => alive(m.e) && m.e.isInWater); if (some) s.at = add(some.e.location, { x: 0, y: .15, z: 0 }); s.goal = undefined; }
  if (!s.goal || t > s.late) { s.goal = t < (s.rest ?? 0) ? undefined : wander(s); s.late = t + 160; if (!s.goal) { s.dir += 1.5; return; } }
  const to = sub(s.goal, s.at), d = len(to); if (d < .5) { s.goal = undefined; if (Math.random() < .45) s.rest = t + 40 + 120 * Math.random(); return; }
  s.dir = Math.atan2(to.z, to.x); const step = add(s.at, unit(to, Math.min(d, t < s.scare ? .13 : BAIT.kinds[s.kind].pace))); if (isWater(s.dim, step)) s.at = step; else s.goal = undefined;
}
/** Away from `from`, each fish its own way. */
function startle(s, from, t, reach) {
  for (const m of s.fish.values()) {
    if (!alive(m.e) || t < m.flee) continue; const d = sub(add(m.e.location, { x: 0, y: .1, z: 0 }), from), n = len(d); if (n > reach) continue;
    const a = Math.atan2(d.z, d.x) + (Math.random() - .5) * 1.5; m.flee = t + 9 + Math.floor(8 * Math.random()); m.away = { x: Math.cos(a) * BAIT.dash, y: (Math.random() - .45) * .1, z: Math.sin(a) * BAIT.dash };
  }
  s.scare = Math.max(s.scare, t + 60);
}
function swim(s, m, t) {
  const p = m.e.location, dim = s.dim, c = Math.cos(s.dir), n = Math.sin(s.dir); let v;
  if (t < m.flee) v = m.away;
  else {
    const w = t / 34 + m.sway, k = t < s.scare ? .8 : 1, to = { x: s.at.x + (c * m.slot.a - n * m.slot.b) * k + Math.sin(w) * .18 - p.x, y: s.at.y + m.slot.up * k + Math.sin(w * .7) * .1 - .1 - p.y, z: s.at.z + (n * m.slot.a + c * m.slot.b) * k + Math.cos(w * .8) * .18 - p.z }, d = len(to);
    v = unit(to, Math.min(d * .08, t < s.scare ? .16 : BAIT.kinds[s.kind].pace * 2.2));
    if (d > 7 && t % 20 === m.beat) { if (!waterBetween(dim, add(p, { x: 0, y: .1, z: 0 }), s.at)) { m.lost = (m.lost ?? 0) + 1; if (m.lost > 8) { m.lost = 0; quietly(() => m.e.teleport(s.at)); } } else m.lost = 0; }
  }
  if (t % 4 === m.beat % 4) {                                                   // keep off the banks, the floor and the surface
    const look = unit(v, .45), y = p.y + .1; m.stop = { x: !isWater(dim, { x: p.x + look.x, y, z: p.z }), y: !isWater(dim, { x: p.x, y: y + Math.sign(v.y) * .35, z: p.z }), z: !isWater(dim, { x: p.x, y, z: p.z + look.z }) }; m.wet = m.e.isInWater;
  }
  if (m.wet === false) return;                                                  // on dry land: it only flops
  if (m.stop) v = { x: m.stop.x ? 0 : v.x, y: m.stop.y ? 0 : v.y, z: m.stop.z ? 0 : v.z };
  m.v = { x: lerp(m.v.x, v.x, .3), y: lerp(m.v.y, v.y, .3), z: lerp(m.v.z, v.z, .3) }; setVelocity(m.e, m.v);
  const fast = flat(m.v), want = fast > .02 ? yawOf(m.v) : wrap(s.dir * 180 / Math.PI - 90), r = m.e.getRotation().y, off = wrap(want - r); if (Math.abs(off) > 2) m.e.setRotation({ x: 0, y: wrap(r + clamp(off, -22, 22)) });
}

// ------------------------------------------------------------------ the hunt
/** Now and then a big fish nearby has a go at the school: it closes in, charges, and catches one or misses. */
function tempt(s, t) {
  const eager = f => sizeOf(kindOf(f), cmOf(f)) >= 1 && !isBusy(f) && !isLed(f) && f.isInWater && t > (hungry.get(f.id) ?? 0);
  if (s.near.length || !s.fish.size) return;
  for (const f of near(s.dim, s.at, BAIT.notice)) {
    if (!hungry.has(f.id)) hungry.set(f.id, t + 200 * Math.random()); if (!eager(f)) continue;
    if (Math.random() > (BAIT.kinds[s.kind].eaters[kindOf(f)] ?? 0) * .35 || !waterBetween(s.dim, add(f.location, { x: 0, y: .2, z: 0 }), s.at)) continue;
    const job = { f, at: t, mode: 'close', v: 0 }; s.near.push(job); takeOver(f, { mode: 'chase' }); setState(f, STALK); return;
  }
}
function chase(s, j, t) {
  const f = j.f, stop = (rest = BAIT.appetite) => { s.near = s.near.filter(o => o !== j); if (alive(f)) { hungry.set(f.id, t + between(rest)); letGo(f, 40); setVelocity(f, { x: 0, y: 0, z: 0 }); } };
  if (!alive(f) || !f.isInWater || !s.fish.size) return stop(); const age = t - j.at, m = mouthOf(f);
  if (j.mode === 'close') {
    const to = sub(s.at, m), d = len(to); steer(f, unit(to, Math.min(.13, .02 + d * .04)), to, 12); if (age > 160) return stop([100, 300]);
    if (d < 2.6 && age > 15) { j.mode = 'charge'; j.at = t; j.lucky = Math.random() < BAIT.success; setState(f, RUN); }
    return;
  }
  if (j.mode === 'charge') {
    if (!alive(j.prey?.e)) { j.prey = [...s.fish.values()].filter(o => alive(o.e)).sort((a, b) => dist(a.e.location, m) - dist(b.e.location, m))[0]; if (!j.prey) return stop(); }
    if (age === 3) startle(s, m, t, 4); if (j.lucky) { j.prey.flee = 0; if (dist(j.prey.e.location, m) < 1.5) setVelocity(j.prey.e, { x: 0, y: 0, z: 0 }); }
    const to = sub(add(j.prey.e.location, { x: 0, y: .08, z: 0 }), m), d = len(to); j.v = Math.min(.42, j.v + .09); steer(f, unit(to, Math.min(j.v, d + .05)), to, 30); if (d < 1.2) setState(f, STRIKE);
    if (d < .38) {
      const top = surfaceY(s.dim, m); if (top - m.y < 1.6) { puff(s.dim, 'bass:splash', { ...m, y: top }); sound(s.dim, 'random.splash', m, .7, .8); }
      if (j.lucky) { drop(j.prey.e.id); j.prey.e.remove(); sound(s.dim, 'random.eat', m, .5, .8); s.eaten = (s.eaten ?? 0) + 1; } else startle(s, m, t, 3); j.mode = 'done'; j.at = t; return;
    }
    if (age > 28) { j.mode = 'done'; j.at = t; } return;
  }
  setState(f, 0); if (age > 12) stop();                                          // glide out of it, then back to its own place
}
const drop = id => { homes.get(id)?.fish.delete(id); homes.delete(id); };

// ------------------------------------------------------------------ every tick
system.runInterval(() => {
  const t = now();
  if (t % 10 === 0) {
    const dims = new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension]));
    for (const dim of dims.values()) for (const e of quietly(() => dim.getEntities({ families: [FAMILY_BAIT] })) ?? []) {        // fish back from a saved world find a school of their kind close by
      if (!alive(e) || homes.has(e.id)) continue; const kind = kindOfBait(e), at = add(e.location, { x: 0, y: .15, z: 0 });
      enrol([...schools.values()].find(s => s.kind === kind && s.dim.id === dim.id && s.fish.size < 12 && dist(s.at, at) < 6) ?? newSchool(dim, kind, at), e);
    }
  }
  for (const s of schools.values()) {
    for (const [id, m] of s.fish) if (!alive(m.e)) drop(id);
    if (!s.fish.size) { schools.delete(s.id); for (const j of s.near) if (alive(j.f)) letGo(j.f); continue; }
    lead(s, t); for (const m of s.fish.values()) quietly(() => swim(s, m, t)); for (const j of s.near) chase(s, j, t);
    if (t % 20 === 0) tempt(s, t);
    if (t % 5 === 0) for (const p of s.dim.getPlayers({ location: s.at, maxDistance: 6 })) if (p.isInWater) startle(s, p.location, t, 2);
    if (t > s.join) { s.join = t + BAIT.regrow; if (s.fish.size < BAIT.kinds[s.kind].school[0] && isWater(s.dim, s.at)) { const e = quietly(() => s.dim.spawnEntity(/** @type {any} */ (BAIT.kinds[s.kind].type), s.at)); if (e) enrol(s, e); } }
  }
  if (t % 1200 === 0) for (const [id, until] of hungry) if (until < t - 2400) hungry.delete(id);
});

// ------------------------------------------------------------------ where they come from
/** The top water block of this column when it lies open to the sky. */
const topWater = (dim, x, z) => quietly(() => { const b = dim.getTopmostBlock({ x, z }), p = b && { x, y: b.y + 1, z }; return p && isWater(dim, p) ? { x, y: Math.floor(surfaceY(dim, p)), z } : undefined; });
system.runInterval(() => {
  if (!world.gameRules.doMobSpawning) return;
  for (const player of world.getAllPlayers()) {
    const dim = player.dimension, p = player.location; if (dim.id !== 'minecraft:overworld') continue;
    const about = [...schools.values()].filter(s => s.dim.id === dim.id && flat(sub(s.at, p)) < BAIT.spawn.to + 14); if (about.length >= BAIT.spawn.most) continue;
    for (let i = 0; i < BAIT.spawn.tries; i++) {
      const a = Math.random() * 6.283, r = between([BAIT.spawn.from, BAIT.spawn.to]), c = topWater(dim, Math.floor(p.x + Math.cos(a) * r), Math.floor(p.z + Math.sin(a) * r)); if (!c || about.some(s => dist(s.at, c) < 14)) continue;
      const biome = quietly(() => dim.getBiome(c)); if (!biome || biome.hasTags(['ocean'])) continue;
      let wide = 0; for (let k = 0; k < 12; k++) if (isWater(dim, { x: c.x + .5 + Math.cos(k * .52) * (k % 2 ? 3 : 5), y: c.y + .5, z: c.z + .5 + Math.sin(k * .52) * (k % 2 ? 3 : 5) })) wide++;
      const depth = column(dim, { x: c.x + .5, y: c.y + .5, z: c.z + .5 })?.depth ?? 0, stream = wide < 9, cold = biome.hasTags([COLD]); if (wide < 3) continue;
      const kind = depth < 1.5 || stream ? 'minnow' : depth > 3.2 ? (Math.random() < (cold ? .5 : .12) ? 'minnow' : 'shiner') : Math.random() < .55 ? 'minnow' : 'shiner';
      release(dim, kind, { x: c.x + .5, y: c.y + .88 - Math.min(depth * .5, 1), z: c.z + .5 }); break;
    }
  }
}, BAIT.spawn.every);
