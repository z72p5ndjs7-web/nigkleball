// The living fish: size, noticing a lure, stalking, striking, growing and breeding.
import { world, system } from '@minecraft/server';
import { FAMILY, FEAR, GROW, SPECIES, WARY, blocksOf, clamp, kindOfType, lerp, sizeOf, strength, taste } from './config.js';
import { add, alive, dist, isWater, len, now, puff, quietly, ripple, sound, splash, steer, sub, surfaceY, unit, waterBetween } from './util.js';

export const ROAM = 0, STALK = 1, STRIKE = 2, RUN = 3, FIGHT = 4, JUMP = 5, LEAP = 6, GRAZING = 7;
const busy = new Map();       // fish id -> what the script is doing with it
const wary = new Map();       // fish id -> tick when it will look at lures again

const led = new Map();        // fish id -> tick until which food or a mate leads it

export const isFish = e => !!quietly(() => kindOfType[e.typeId]);
export const kindOf = f => kindOfType[f.typeId];
export const isLed = f => (led.get(f.id) ?? 0) > now();
export const cmOf = f => f.getProperty('bass:cm');
export const setState = (f, s) => { if (f.getProperty('bass:state') === s) return; f.setProperty('bass:state', s); if (s === STRIKE || s === RUN || s === JUMP) stir(f, 1); };
export const isBusy = f => busy.has(f.id);
export const isHooked = f => busy.get(f.id)?.mode === 'hooked';
export const lengthOf = f => blocksOf(kindOf(f), cmOf(f));
export const mouthOf = f => {
  const r = f.getRotation().y * Math.PI / 180, n = lengthOf(f), l = n * .42, p = f.location;
  return { x: p.x - Math.sin(r) * l, y: p.y + .03 + n * .15, z: p.z + Math.cos(r) * l };
};

/** Whatever a fish does close under the surface shows on top: a strike or a bolt throws up water, swimming on leaves a wake. `force` 1 for a sudden move. */
export function stir(f, force) {
  const dim = f.dimension, p = f.location; if (!isWater(dim, add(p, { x: 0, y: .15, z: 0 }))) return;
  const n = lengthOf(f), under = surfaceY(dim, p) - p.y; if (under > .55 + n * (force === 1 ? 1.1 : .6)) return;
  const at = { ...mouthOf(f), y: p.y + under + .03 }; if (force === 1) splash(dim, at, .15 + n * .75, .25 + n * .5); else if (force > .3) splash(dim, at, .1 + n * .35); else ripple(dim, at, .15 + n * .5);
}
system.runInterval(() => { for (const { f } of busy.values()) if (alive(f)) { const s = f.getProperty('bass:state'); if (s === RUN || s === FIGHT || s === STRIKE) stir(f, .5); else if (s === STALK && Math.random() < .3) stir(f, .2); } }, 5);

// ------------------------------------------------------------------ birth
const born = (kind, gp, cm) => ({ kind, cm, gp, sex: Math.random() < .5 ? 0 : 1 });
/** @param {number[]} range */
const within = range => lerp(range[0], range[1], Math.random());
/** How big it can get if someone raises it: usually medium or large, now and then a giant. */
const promise = (kind, cm) => { const x = Math.random(); return Math.max(cm + 2, within(SPECIES[kind].promise[x < .5 ? 0 : x < .9 ? 1 : 2])); };
export function newFish(kind, size) { const cm = within(SPECIES[kind].sizes[size].wild); return born(kind, promise(kind, cm), cm); }
export function wildFish(kind) {
  const all = SPECIES[kind].sizes; let x = Math.random() * all.reduce((n, s) => n + s.odds, 0);
  return newFish(kind, Math.max(0, all.findIndex(s => (x -= s.odds) < 0)));
}
export function dress(f, d) {
  f.setProperty('bass:cm', clamp(d.cm, 4, 100));
  f.setDynamicProperty('bass:gp', d.gp); f.setDynamicProperty('bass:sex', d.sex); f.setDynamicProperty('bass:grown', world.getAbsoluteTime());
  if (d.name) f.nameTag = d.name;
  if (d.kept) keep(f);
}
/** Gives a new wild fish its size. Fish that came with the terrain are met later, by the loop below. */
export const greet = f => { if (f.getDynamicProperty('bass:gp') === undefined) dress(f, wildFish(kindOf(f))); };
export const readFish = f => ({ kind: kindOf(f), cm: cmOf(f), gp: f.getDynamicProperty('bass:gp') ?? cmOf(f), sex: f.getDynamicProperty('bass:sex') ?? 0, name: f.nameTag || undefined });
export function keep(f) { if (!f.getDynamicProperty('bass:kept')) { f.setDynamicProperty('bass:kept', true); f.triggerEvent('bass:keep'); } }
// the same by command: /event entity @e[...] bass:keep
world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity: f }) => { if (isFish(f)) f.setDynamicProperty('bass:kept', true); }, { eventTypes: ['bass:keep'] });
export function spawnFish(dim, p, d) {
  const f = dim.spawnEntity(SPECIES[d.kind].type, p);
  dress(f, { ...d, kept: true });
  return f;
}
world.afterEvents.entitySpawn.subscribe(({ entity }) => {
  if (isFish(entity)) greet(entity);
});
// A fish saved in the middle of a fight goes back to swimming on its own.
world.afterEvents.entityLoad.subscribe(({ entity }) => { if (isFish(entity) && !isBusy(entity)) letGo(entity); });

export function takeOver(f, job) { busy.set(f.id, { f, ...job }); }
export function letGo(f, rest = 0) {
  busy.delete(f.id); if (rest) wary.set(f.id, now() + rest);
  if (alive(f)) setState(f, ROAM);
}
/** For a fish that is about to be taken out of the water. */
export const forgetFish = f => busy.delete(f.id);
/** Away from the danger, turning aside where a bank is in the way. */
function wayOut(f, from) {
  const p = add(f.location, { x: 0, y: .2, z: 0 }), d = { x: p.x - from.x, z: p.z - from.z }, a = Math.hypot(d.x, d.z) > .1 ? Math.atan2(d.z, d.x) : Math.random() * 6.28;
  let best = { x: 0, y: 0, z: 0 }, top = -9;
  for (const turn of [0, 30, -30, 60, -60, 95, -95, 130, -130]) {
    const r = a + turn * Math.PI / 180, u = { x: Math.cos(r), y: 0, z: Math.sin(r) }; let free = 0;
    while (free < 5 && isWater(f.dimension, add(p, u, free + 1))) free++;
    const score = free + 3 * Math.cos(turn * Math.PI / 180) + Math.random() * .3; if (score > top) { top = score; best = u; }
  }
  return best;
}
export function flee(f, from, rest = 500) {
  const kind = kindOf(f), speed = SPECIES[kind].sizes[sizeOf(kind, cmOf(f))].dash; let t = 0, dir = wayOut(f, from);
  takeOver(f, { mode: 'flee' }); setState(f, RUN);
  const id = system.runInterval(() => {
    if (!alive(f)) { busy.delete(f.id); return system.clearRun(id); }
    if (t++ < 22 && f.isInWater) {
      if (t % 5 === 0) dir = wayOut(f, from);
      const v = speed * Math.min(1, (t + 1) / 4); steer(f, { x: dir.x * v, y: -.3 * v * (1 - t / 22), z: dir.z * v }, dir, 40);
    }
    else { system.clearRun(id); letGo(f, rest); }
  });
}

world.afterEvents.entityHurt.subscribe(({ hurtEntity: f, damageSource: { damagingEntity: who } }) => { if (who && isFish(f) && alive(f) && !isBusy(f) && f.isInWater) flee(f, who.location); });

// ------------------------------------------------------------------ shy of people
const stood = new Map();      // player id -> where they were a moment ago
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const p = player.location, last = stood.get(player.id) ?? p; stood.set(player.id, p);
    if (player.getGameMode() === 'Spectator') continue;
    const reach = !player.isInWater ? FEAR.ashore : player.isSneaking ? FEAR.sneaking : dist(p, last) > .25 ? FEAR.moving : FEAR.still, t = world.getAbsoluteTime();
    for (const f of near(player.dimension, p, reach + 1)) {
      if (isBusy(f) || !f.isInWater || Math.hypot(f.location.x - p.x, f.location.z - p.z) > reach) continue;
      if (inLove(f, t) || t - (f.getDynamicProperty('bass:fed') ?? -1e9) < GROW.mealEvery || meals.some(m => m.dim.id === f.dimension.id && dist(m.p, f.location) < 10)) continue;
      flee(f, p, 60);
    }
  }
}, 5);
world.afterEvents.playerLeave.subscribe(({ playerId }) => stood.delete(playerId));

// ------------------------------------------------------------------ hunting a lure
export const near = (dim, p, r) => quietly(() => dim.getEntities({ families: [FAMILY], location: p, maxDistance: r })) ?? [];
/** The small fish, which most of this file leaves to scripts/bait.js. */
export const smallNear = (dim, p, r) => quietly(() => dim.getEntities({ families: ['bass_bait'], location: p, maxDistance: r })) ?? [];
function mood(dim, kind, f) {
  const t = world.getTimeOfDay(), dim_ = t > 11000 || t < 1200;      // dusk, night and dawn
  return taste(kindOf(f), kind, cmOf(f)) * (dim_ ? kind.dim : kind.day) * (quietly(() => dim.getWeather()) === 'Clear' ? 1 : 1.25) * lerp(1.1, .75, strength(cmOf(f))) * WARY;
}

/** One tick of every fish that has this lure in its head. Returns the fish that just bit, if any. */
export function hunt(lure) {
  const { dim, pos, kind } = lure, t = now();
  const mine = [...busy.values()].filter(j => j.lure === lure);
  if (t % 5 === 0 && mine.length < 2) for (const f of kind.micro ? [...near(dim, pos, kind.radius), ...smallNear(dim, pos, kind.radius)] : near(dim, pos, kind.radius)) {
    if (isBusy(f) || (wary.get(f.id) ?? 0) > t || cmOf(f) < (SPECIES[kindOf(f)].fry || kind.micro ? 0 : 12) || !f.isInWater) continue;
    const d = dist(f.location, pos), pull = lure.noise * (1.15 - d / kind.radius) * mood(dim, kind, f);
    if (Math.random() < pull * .30 && waterBetween(dim, add(f.location, { x: 0, y: .2, z: 0 }), pos)) {
      takeOver(f, { lure, mode: 'notice', at: t, bored: 0, side: Math.random() < .5 ? -1 : 1 }); setState(f, STALK); break;
    }
  }
  for (const j of mine) {
    const f = j.f; if (!alive(f)) { busy.delete(f.id); continue; }
    const m = mouthOf(f), to = sub(pos, m), d = len(to), age = t - j.at, big = strength(cmOf(f));
    if (!f.isInWater || d > kind.radius + 5) { letGo(f, 60); continue; }
    if (j.mode === 'notice') {
      steer(f, unit(to, .02), to, 12); if (age > 10 + big * 14) { j.mode = 'stalk'; j.at = t; }
    } else if (j.mode === 'stalk') {
      // hang a body length off the lure, a little below it, keeping pace
      const n = lengthOf(f), gap = Math.min(.5, .15 + n) + n * .9, goal = Math.max(0, d - gap), v = unit({ x: to.x, y: to.y - .25, z: to.z }, Math.min(.26, .03 + goal * .10));
      steer(f, goal > .1 ? v : unit(to, .015), to, 14); setState(f, STALK);
      const still = t - lure.pulledAt, falling = lure.falling && still > 2;
      const p = kind.bait ? kind.bite : (falling ? kind.onFall : 0) + (still > 3 && still < 26 ? kind.onPause : still <= 3 ? kind.onMove : .003);
      j.bored += still > 50 && !kind.bait ? 1 : -.5; j.bored = Math.max(0, j.bored);
      if (d < gap + .7 && age > 14 + big * 22 && Math.random() < p * mood(dim, kind, f) && !mine.some(o => o.mode === 'strike')) { j.mode = 'strike'; j.at = t; setState(f, STRIKE); }
      else if (j.bored > 110 || age > (taste(kindOf(f), kind, cmOf(f)) < .1 ? 130 : 620)) letGo(f, taste(kindOf(f), kind, cmOf(f)) < .1 ? 900 : 240);        // not its thing: a look, then off
    } else if (j.mode === 'strike') {
      steer(f, unit(to, Math.min(d, .52)), to, 45);
      if (d < .42 && age > 3) { takeOver(f, { mode: 'hooked' }); return f; }
      if (age > 20) { j.mode = 'stalk'; j.at = t; }
    }
  }
  return undefined;
}
/** True while some fish has come up to have a look at this lure. */
export const watched = lure => [...busy.values()].some(j => j.lure === lure && j.mode !== 'notice');
export function forget(lure) { for (const j of [...busy.values()]) if (j.lure === lure) letGo(j.f, 40); }

// ------------------------------------------------------------------ feeding, growing, breeding
const meals = [];
export function scatter(dim, p) { meals.push({ dim, p, until: now() + 400, left: 6 }); puff(dim, 'bass:pellets', p); sound(dim, 'random.splash', p, .4, 1.6); }

function growTo(f, extra = 0) {
  const t = world.getAbsoluteTime(), last = f.getDynamicProperty('bass:grown') ?? t, gp = f.getDynamicProperty('bass:gp') ?? cmOf(f), cm = cmOf(f);
  f.setDynamicProperty('bass:grown', t);
  if (cm < gp) f.setProperty('bass:cm', clamp(gp - (gp - cm) * Math.exp(-GROW.perDay * Math.max(0, t - last) / 24000) * (1 - extra), 4, 100));
}
function eat(f) {
  const t = world.getAbsoluteTime(), p = f.location;
  keep(f); growTo(f, GROW.perMeal); f.setDynamicProperty('bass:fed', t); sound(f.dimension, 'random.eat', p, .4, 1.5);
  if (cmOf(f) >= (SPECIES[kindOf(f)].adult ?? GROW.adult) && t - (f.getDynamicProperty('bass:bred') ?? -1e9) > GROW.breedEvery) f.setDynamicProperty('bass:love', t + GROW.inLove);
}
const close = new Map();      // female id -> how long she has had a mate beside her
const inLove = (f, t) => (f.getDynamicProperty('bass:love') ?? 0) > t;
function spawnFry(a, b) {
  const t = world.getAbsoluteTime(), p = a.location, gp = f => f.getDynamicProperty('bass:gp') ?? 40;
  for (const f of [a, b]) { f.setDynamicProperty('bass:bred', t); f.setDynamicProperty('bass:love', undefined); }
  const n = 2 + Math.floor(Math.random() * 3), kind = kindOf(a), { fry = [8, 11], limit = [28, 75] } = SPECIES[kind], luck = limit[1] < 40 ? .4 : 1;
  for (let i = 0; i < n; i++) spawnFish(a.dimension, { x: p.x, y: p.y + .1, z: p.z }, born(kind, clamp((gp(a) + gp(b)) / 2 + luck * (11 * Math.random() - 4), limit[0], limit[1]), within(fry)));
  sound(a.dimension, 'random.orb', p, .5, 1.4); puff(a.dimension, 'minecraft:heart_particle', add(p, { x: 0, y: .6, z: 0 }));
  return n;
}
system.runInterval(() => {                    // food in the water: the nearest free fish come and eat
  for (let i = meals.length - 1; i >= 0; i--) {
    const m = meals[i]; if (now() > m.until || m.left <= 0) { meals.splice(i, 1); continue; }
    if (now() % 20 < 4) puff(m.dim, 'bass:pellets', m.p);
    for (const f of near(m.dim, m.p, 10)) {
      if (isBusy(f) || m.left <= 0 || !f.isInWater) continue;
      if (world.getAbsoluteTime() - (f.getDynamicProperty('bass:fed') ?? -1e9) < GROW.mealEvery) continue;
      const to = sub(m.p, mouthOf(f)), d = len(to);
      if (d < .6) { m.left--; eat(f); continue; }
      if (waterBetween(m.dim, add(f.location, { x: 0, y: .2, z: 0 }), m.p)) swim(f, m.p, 4);
    }
  }
}, 4);
/** Swims toward p for a few ticks, on top of the fish's own wandering. */
function swim(f, p, ticks) {
  led.set(f.id, now() + ticks + 2);
  for (let k = 0; k < ticks; k++) system.runTimeout(() => { if (alive(f) && !isBusy(f)) { const to = sub(p, mouthOf(f)); steer(f, unit(to, Math.min(.16, len(to))), to, 14); } }, k);
}
let beat = 0;
system.runInterval(() => {                    // four times a second: growing, courting, spawning
  const t = world.getAbsoluteTime(); beat++;
  for (const name of ['overworld', 'nether', 'the_end']) {
    const all = quietly(() => world.getDimension(name).getEntities({ families: [FAMILY] })) ?? [];
    for (const f of all) {
      if (!f.isValid) continue; greet(f); if (!f.getDynamicProperty('bass:kept')) continue;
      if (beat % 40 === 0) growTo(f);
      if (!inLove(f, t) || isBusy(f) || f.getDynamicProperty('bass:sex') !== 1) continue;
      if (beat % 8 === 0) puff(f.dimension, 'minecraft:heart_particle', add(f.location, { x: 0, y: .6, z: 0 }));
      const mate = all.filter(o => o.isValid && o.id !== f.id && o.typeId === f.typeId && !isBusy(o) && o.getDynamicProperty('bass:sex') === 0 && inLove(o, t) && dist(o.location, f.location) < 10)
        .sort((a, b) => dist(a.location, f.location) - dist(b.location, f.location))[0];
      if (!mate) continue;
      if (dist(mate.location, f.location) > 1.3) { swim(f, mate.location, 5); swim(mate, f.location, 5); continue; }
      const n = (close.get(f.id) ?? 0) + 1; close.set(f.id, n); if (n < GROW.courting) { swim(f, add(mate.location, { x: Math.sin(beat / 3), y: 0, z: Math.cos(beat / 3) }), 5); continue; }
      close.delete(f.id);
      if (all.filter(o => o.isValid && dist(o.location, f.location) < 16).length >= GROW.pondLimit) { f.setDynamicProperty('bass:love', undefined); mate.setDynamicProperty('bass:love', undefined); }
      else spawnFry(f, mate);
    }
  }
  if (beat % 240 === 0) for (const notes of [wary, led]) for (const [id, until] of notes) if (until < now()) notes.delete(id);
  if (beat % 240 === 0) close.clear();
}, 5);
