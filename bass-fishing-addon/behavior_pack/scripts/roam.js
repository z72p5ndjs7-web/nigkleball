// What the fish do when nobody is fishing: bass hang around cover, trout keep swimming into the current.
import { world, system, BlockTypes, BlockVolume } from '@minecraft/server';
import { BLUEGILL, COLD, FAMILY, HAUNT, SPECIES, TROUT, clamp, lerp, sizeOf } from './config.js';
import { add, alive, blockAt, column, dist, flat, isWater, len, now, puff, quietly, setVelocity, sound, sub, surfaceY, unit, waterBetween, wrap, yawOf } from './util.js';
import { LEAP, cmOf, isBusy, isLed, kindOf, letGo, near, setState, takeOver, wildFish, dress } from './fish.js';

const minds = new Map();      // fish id -> what it is up to
/** @param {number[]} range */
const between = range => lerp(range[0], range[1], Math.random());
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const mid = f => add(f.location, { x: 0, y: .2, z: 0 });

// ------------------------------------------------------------------ swimming
/** One tick along the fish's list of goals, turning in curves. True while there is somewhere left to go. */
function follow(m, t, pace) {
  const f = m.f, goal = m.goals[0], p = f.location; if (!goal) return false;
  const to = sub(goal, p), d = len(to), last = m.goals.length === 1;
  if (d < (last ? .25 : .5) || t > m.late) { m.goals.shift(); m.late = t + 200; if (last) { setVelocity(f, { x: 0, y: 0, z: 0 }); m.v = 0; } return !last; }
  const r = f.getRotation().y;
  if (flat(to) < .45) { m.v = 0; setVelocity(f, unit(to, Math.min(.04, d * .2))); return true; }                                       // the last bit is a drift, not a turn
  const off = wrap(yawOf(to) - r);
  if (Math.abs(off) > 40) m.was = undefined;                                   // still coming about
  else if (t % 20 === 0) { if (m.was && dist(m.was, p) < .15) { m.goals.length = 0; m.was = undefined; return false; } m.was = p; }          // up against something
  const yaw = wrap(r + clamp(off, -m.nimble, m.nimble)), a = yaw * Math.PI / 180;
  m.v = lerp(m.v, Math.min(pace, .02 + d * .06) * Math.max(.15, Math.cos(off * Math.PI / 180)), .12);
  setVelocity(f, { x: -Math.sin(a) * m.v, y: clamp(to.y * .06, -.05, .05) * Math.min(1, m.v / pace + .3), z: Math.cos(a) * m.v });
  f.setRotation({ x: 0, y: yaw }); return true;
}
function go(m, t, ...goals) { m.goals = goals.filter(Boolean); m.late = t + 200; m.was = undefined; }

/** The height in this water where the fish feels at home. */
function level(kind, c, pads = false, trip = false) {
  const room = Math.max(0, c.depth - .6), x = Math.random(); let y;
  if (kind === 'lb') y = pads ? c.top - .7 - .5 * x : c.floor + .12 + room * .75 * x;
  else if (kind === 'sb') y = c.floor + .12 + room * (trip && Math.random() < .05 ? x : .35 * x * x);                                         // hugs the bottom, all but one trip in twenty, and always where it rests
  else if (kind === 'bg') y = pads ? c.top - .6 - .5 * x : c.top - .6 - (.2 + .8 * x) * Math.min(room, BLUEGILL.deep);
  else y = c.top - .55 - x * Math.min(room, TROUT.deep - 1.2);
  return clamp(y, c.floor + .08, Math.max(c.floor + .08, c.top - .5));
}
/** Water the fish could swim straight to, within `reach` of a spot. Smallmouth pick the deepest they see, trout the shallows. */
function somewhere(m, around, reach, least = .12) {
  const dim = m.f.dimension, from = mid(m.f), sea = surfaceY(dim, from) - .4; let best, top = -1e9;
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.283, r = reach * Math.sqrt(lerp(least, 1, Math.random())), x = around.x + Math.cos(a) * r, z = around.z + Math.sin(a) * r;
    const c = column(dim, { x, y: sea, z }) ?? column(dim, { x, y: around.y + .2, z }); if (!c) continue;
    const p = { x, y: level(m.kind, c, false, true), z }; if (!waterBetween(dim, from, add(p, { x: 0, y: .2, z: 0 }))) continue;
    const score = Math.random() + (m.kind === 'sb' ? c.depth * .5 : m.kind === 'rt' ? -3 * Math.max(0, c.depth - TROUT.deep) + .5 * Math.min(1, dist(p, from) / 3) : 0);
    if (score > top) { top = score; best = p; }
  }
  return best;
}
/** Straight there, or by way of one other spot. */
function route(m, p, straight = false) {
  const dim = m.f.dimension, from = mid(m.f), to = add(p, { x: 0, y: .2, z: 0 }); if (waterBetween(dim, from, to)) return [p]; if (straight) return undefined;
  for (let i = 0; i < 8; i++) { const q = somewhere(m, i % 2 ? p : from, 6); if (q && waterBetween(dim, add(q, { x: 0, y: .2, z: 0 }), to)) return [q, p]; }
  return undefined;
}

// ------------------------------------------------------------------ bass: weeds, lily pads and posts
const PLANTS = ['minecraft:kelp', 'minecraft:seagrass'], PADS = ['minecraft:waterlily'], WET = ['minecraft:water', 'minecraft:flowing_water'];
// Everything made of wood, in every colour, except what grows leaves.
let timber; const TREES = '(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|bamboo|crimson|warped|wooden)';
const wooden = () => timber ??= BlockTypes.getAll().map(b => b.id).filter(id => new RegExp(`^minecraft:(stripped_)?${TREES}_(?!leaves|sapling|propagule|fungus|nylium|roots|wart|vine)`).test(id) || new RegExp(`^minecraft:(${TREES}|darkoak)_?(standing_|wall_)?(sign|log|wood)`).test(id)
  || /^minecraft:(mangrove_roots|muddy_mangrove_roots|fence_gate|trapdoor|standing_sign|wall_sign|ladder|chest|trapped_chest|barrel|crafting_table|bookshelf|chiseled_bookshelf|composter|loom|lectern|cartography_table|fletching_table|noteblock|jukebox|wood|log2?|planks|fence)$/.test(id));
const known = new Map();      // patch of water -> the cover in it; no `spots` yet while it is being looked over
/** Columns of water beside good cover near `p`, each with how good it is. Undefined while the fish is still looking around. */
export function coverNear(dim, p, t) {
  const c = [p.x, p.y, p.z].map(v => Math.floor(v / 5) * 5 + 2), key = [dim.id, ...c].join(), old = known.get(key); if (old && old.until > t) return old.spots;
  const entry = { until: t + 200, spots: undefined }; known.set(key, entry); system.runJob(lookOver(dim, c, entry)); return undefined;
}
/** Goes over 25 by 25 by 15 blocks a little at a time, so that the game never has to wait for it. */
function* lookOver(dim, c, entry) {
  const [cx, cy, cz] = c, R = HAUNT.cover, W = 2 * R + 1, H = 15, x0 = cx - R, y0 = cy - 8, z0 = cz - R, cell = new Uint8Array(W * W * H), UP = W * W, spots = [], weeds = new Map(); let n = 0;
  for (const [types, v] of /** @type {[string[], number][]} */ ([[WET, 1], [PLANTS, 2], [PADS, 3]])) {
    const box = new BlockVolume({ x: x0, y: y0, z: z0 }, { x: x0 + W - 1, y: y0 + H - 1, z: z0 + W - 1 }), found = quietly(() => dim.getBlocks(box, { includeTypes: types }, true)); if (!found) continue;
    for (const b of found.getBlockLocationIterator()) { const i = b.x - x0 + W * (b.z - z0) + UP * (b.y - y0); cell[i] = v; if (v > 1) weeds.set(i % UP, i); if (++n % 60 === 0) yield; }
  }
  const wet = i => cell[i] === 1 || cell[i] === 2, spot = (i, up, pads, good) => spots.push({ x: x0 + i % W + .5, y: y0 + Math.floor(i / UP) + up, z: z0 + Math.floor(i % UP / W) + .5, pads, good });
  for (const [k, i] of weeds) {                                                // plenty of plants within a 5 by 5 patch
    let near = 0; for (let u = -2; u <= 2; u++) if (k % W + u >= 0 && k % W + u < W) for (let w = -2; w <= 2; w++) if (weeds.has(k + u + W * w)) near++;
    if (near >= HAUNT.weeds) spot(i, cell[i] === 3 ? -.5 : .5, cell[i] === 3, Math.min(3, 1.4 + near / 7)); if (++n % 20 === 0) yield;
  }
  // Wood of any kind and shape: water right beside it, or in its shade under a pier or a fallen trunk. The more of it, the better.
  const box = new BlockVolume({ x: x0, y: y0, z: z0 }, { x: x0 + W - 1, y: y0 + H - 1, z: z0 + W - 1 }), logs = quietly(() => dim.getBlocks(box, { includeTypes: wooden() }, true)), wood = [], taken = new Set(), per = new Map(); n = 0;
  yield; for (const b of logs?.getBlockLocationIterator() ?? []) { const i = b.x - x0 + W * (b.z - z0) + UP * (b.y - y0); wood.push(i); const k = Math.floor(i % W / 5) + 9 * Math.floor(i % UP / W / 5); per.set(k, (per.get(k) ?? 0) + 1); if (++n % 60 === 0) yield; if (n > 2400) break; }
  for (const i of wood) {
    const x = i % W, z = Math.floor(i % UP / W), good = 3.4 + Math.min(1.6, .1 * (per.get(Math.floor(x / 5) + 9 * Math.floor(z / 5)) ?? 0)); if (++n % 40 === 0) yield;
    const put = (j, up) => { if (j >= 0 && j < cell.length && cell[j] === 1 && !taken.has(j % UP)) { taken.add(j % UP); spot(j, up, false, good); Object.assign(spots[spots.length - 1], { share: .6, wood: true }); } };
    if (x > 0) put(i - 1, .5); if (x < W - 1) put(i + 1, .5); if (z > 0) put(i - W, .5); if (z < W - 1) put(i + W, .5); put(i - UP, .4); if (i >= UP && !cell[i - UP]) put(i - 2 * UP, .4);
  }
  // Anything that stands in the water: up to nine blocks across with water all round it, two high or reaching the surface.
  const NEXT = [1, -1, W, -W], seen = new Uint8Array(cell.length), post = [], stands = new Uint8Array(cell.length);
  for (let y = 0; y < H; y++) for (let z = 1; z < W - 1; z++) {
    for (let i = y * UP + z * W + 1, end = i + W - 2; i < end; i++) {
      if (cell[i] || seen[i] || !(wet(i - 1) || wet(i + 1) || wet(i - W) || wet(i + W))) continue;
      const heap = [i]; let open = false; seen[i] = 1;
      for (let k = 0; k < heap.length && !open; k++) {
        const x = heap[k] % W, w = Math.floor(heap[k] % UP / W); if (heap.length > 9 || !x || !w || x === W - 1 || w === W - 1) { open = true; break; }
        for (const d of NEXT) if (!cell[heap[k] + d] && !heap.includes(heap[k] + d)) { heap.push(heap[k] + d); seen[heap[k] + d] = 1; }
      }
      if (!open) for (const j of heap) { stands[j] = 1; post.push(j); }
    }
    if (z % 6 === 0) yield;
  }
  for (const i of post) if (i + UP < cell.length && (stands[i + UP] || !wet(i + UP) && !stands[i - UP])) for (const d of NEXT) if (cell[i + d] === 1 && !taken.has((i + d) % UP)) { taken.add((i + d) % UP); spot(i + d, .5, false, 2.2); }
  entry.spots = spots; entry.until = now() + (spots.length ? 900 : 400);
}
/** How much this kind of fish thinks of a spot. Largemouth, bluegill and the small fish like timber, weeds and lily pads about equally;
 *  smallmouth go for timber, the deeper down the better. */
export function appeal(kind, s, sea) {
  if (kind !== 'sb') return s.wood ? 2.7 + (s.good - 3.4) * .3 : s.good;
  return (s.wood ? s.good * 1.5 : s.good * .4) * clamp(.8 + (sea - s.y) * .10, .7, 2.2);
}
function chooseHome(m, t) {
  const spots = coverNear(m.f.dimension, m.f.location, t); if (!spots) return false;
  m.look = t + (spots.length ? 600 : 150) + 200 * Math.random(); const p = m.f.location, others = [...minds.values()].filter(o => o !== m && o.home && o.f.isValid && o.f.dimension.id === m.f.dimension.id).map(o => o.home);
  const sea = surfaceY(m.f.dimension, mid(m.f)), worth = s => appeal(m.kind, s, sea) * (.7 + .6 * Math.random()) / (1 + dist(s, p) * .12) / (1 + (s.share ?? 1.5) * others.filter(o => dist(o, s) < 1.6).length);                 // wood is worth sharing
  const best = spots.map(s => ({ s, w: worth(s) })).sort((a, b) => b.w - a.w).map(o => o.s);
  // first whatever it can see from here, then ways round a corner
  for (const [some, straight] of /** @type {[typeof best, boolean][]} */ ([[best.slice(0, 24), true], [best.slice(0, 4), false]])) for (const s of some) {
    const c = column(m.f.dimension, s), way = c && route(m, { x: s.x, y: level(m.kind, c, s.pads), z: s.z }, straight); if (way) { m.home = s; go(m, t, ...way); return true; }
  }
  return true;
}
/** A place to hang beside the cover. */
function perch(m) {
  const h = m.home, dim = m.f.dimension; for (let i = 0; i < 6; i++) { const q = { x: h.x + (i ? Math.random() * 2 - 1 : 0), y: h.y, z: h.z + (i ? Math.random() * 2 - 1 : 0) }, c = column(dim, q); if (c && (i > 2 || Math.random() < .5)) return { ...q, y: level(m.kind, c, h.pads) }; }
  const c = column(dim, h); return c && { x: h.x, y: level(m.kind, c, h.pads), z: h.z };
}
// ------------------------------------------------------------------ bluegill: up to six keep together
const packs = new Set();
/** The group this fish swims with, joining one close by that has room, or starting its own. */
function packOf(m, t) {
  if (m.pack && (m.pack.has(m) || !m.pack.size)) { for (const o of m.pack) if (!alive(o.f)) m.pack.delete(o); if (m.pack.size) return m.pack; }
  const p = m.f.location; let best, far = 9;
  for (const all of packs) {
    for (const o of all) if (!alive(o.f)) all.delete(o); if (!all.size) { packs.delete(all); continue; }
    const head = [...all][0]; if (all.size >= BLUEGILL.pack || head.f.dimension.id !== m.f.dimension.id) continue; const d = dist(head.f.location, p); if (d < far) { far = d; best = all; }
  }
  best ??= new Set(); best.add(m); packs.add(best); m.pack = best; return best;
}
/** Everyone but the first of the group goes where the first one goes. True when that settles what this fish does. */
function tagAlong(m, t) {
  const head = [...packOf(m, t)][0]; if (head === m) {                          // alone, with others about: throw in with them
    if (m.pack.size === 1 && packs.size > 1 && t > (m.lonely ?? 0)) { m.lonely = t + 200; packs.delete(m.pack); m.pack.delete(m); m.pack = undefined; packOf(m, t); }
    return false;
  }
  if (dist(head.f.location, m.f.location) > 16) { m.pack.delete(m); m.pack = undefined; return false; }
  if (m.home !== head.home) {
    m.home = head.home; m.look = t + 1e6; if (m.home) { const spot = perch(m), way = spot && route(m, spot); if (way) { go(m, t, ...way); return true; } m.home = undefined; }
  }
  m.look = Math.max(m.look, t + 40); if (m.home || flat(sub(head.f.location, m.f.location)) < 2.5 && !head.goals.length) return false;
  const at = head.goals.at(-1) ?? head.f.location, spot = somewhere(m, at, 1.5); if (!spot) return false; go(m, t, spot); m.until = t + 20; return true;
}
function hang(m, t) {
  if (m.kind === 'bg' && !m.goals.length && t % 10 === m.beat && tagAlong(m, t)) return;
  const pace = SPECIES[m.kind].pace * (.8 + .5 * m.big);
  if (m.goals.length) { if (!follow(m, t, pace)) { const lost = m.home && len(flat(sub(m.home, m.f.location))) > 5; m.until = t + (lost ? 10 : between(m.kind === 'bg' ? BLUEGILL.rest : m.home ? HAUNT.rest : HAUNT.idle)); m.glance = t + 30; } return; }
  if (t < m.until) {                                                           // hanging still, now and then looking another way
    if (t < m.glance) return; const r = m.f.getRotation().y; m.face ??= r + Math.random() * 90 - 45; const off = wrap(m.face - r);
    if (Math.abs(off) < 2) { m.face = undefined; m.glance = t + 50 + 130 * Math.random(); } else m.f.setRotation({ x: 0, y: wrap(r + clamp(off * .12, -2.5, 2.5)) });
    return;
  }
  if (t >= m.look) { const had = m.home; m.home = undefined; if (!chooseHome(m, t)) { m.home = had; m.until = t + 2 + 8 * Math.random(); return; } if (m.goals.length) return; }
  if (!m.home) return go(m, t, somewhere(m, m.f.location, 8));
  const spot = perch(m); if (!spot) { m.home = undefined; m.look = 0; return; }
  if (Math.random() < (m.kind === 'bg' ? 1 - BLUEGILL.stray : .2)) return go(m, t, ...(route(m, spot) ?? []));                                                                 // just a shuffle to another side
  const out = somewhere(m, m.home, HAUNT.loop, .4); if (!out) return go(m, t, spot);
  const dim = m.f.dimension, more = somewhere(m, m.home, HAUNT.loop, .4), a = add(out, { x: 0, y: .2, z: 0 }), b = more && add(more, { x: 0, y: .2, z: 0 }), end = add(spot, { x: 0, y: .2, z: 0 });
  if (more && waterBetween(dim, a, b) && waterBetween(dim, b, end)) go(m, t, out, more, spot); else go(m, t, out, ...(waterBetween(dim, a, end) ? [spot] : []));
}

// ------------------------------------------------------------------ trout: always moving, nose to the current
/** How far water is from its source: 0 still or a source, 1-7 flowing, 8 falling. Undefined where there is none. */
function rank(dim, c) {
  const b = blockAt(dim, c); if (!b) return undefined; if (b.typeId !== 'minecraft:water' && b.typeId !== 'minecraft:flowing_water') return b.isWaterlogged ? 0 : undefined;
  return Math.min(8, Number(b.permutation.getState('liquid_depth') ?? 0));
}
const cellOf = p => ({ x: Math.floor(p.x), y: Math.floor(p.y + .1), z: Math.floor(p.z) }), centre = c => ({ x: c.x + .5, y: c.y + .12, z: c.z + .5 });
/** The next few blocks up the current (or down it), one after another. Empty in still water. */
function stream(dim, p, steps, down = false) {
  let c = cellOf(p); const out = [];
  while (out.length < steps) {
    const r = rank(dim, c); if (r === undefined) break; const lift = { ...c, y: c.y + (down ? -1 : 1) }, v = rank(dim, lift); let next;
    if (down ? v === 8 : r === 8 && v !== undefined) next = lift;                                                                     // a fall
    else { const here = r === 8 ? (down ? 0 : 8) : r; let best = here; for (const [i, j] of SIDES) { const n = { x: c.x + i, y: c.y, z: c.z + j }, q = rank(dim, n); if (q === undefined) continue; const e = q === 8 ? 0 : q; if (down ? e > best : e < best) { best = e; next = n; } } }
    if (!next) break; c = next; out.push(centre(c));
  }
  return out;
}
/** Flowing water close by that the fish can see. */
function currentNear(m) {
  const dim = m.f.dimension, p = m.f.location, c = cellOf(p); let best, far = 99;
  for (let i = 0; i < 40; i++) { const q = { x: c.x + Math.floor(Math.random() * 15) - 7, y: c.y + Math.floor(Math.random() * 3) - 1, z: c.z + Math.floor(Math.random() * 15) - 7 }, r = rank(dim, q); if (r && dist(q, p) < far && waterBetween(dim, mid(m.f), add(centre(q), { x: 0, y: .2, z: 0 }))) { far = dist(q, p); best = centre(q); } }
  return best;
}
function plan(m, t) {
  const dim = m.f.dimension, p = m.f.location, up = stream(dim, p, 5);
  if (up.length && !m.drop) { m.climbed = true; return go(m, t, ...up); }
  if (m.climbed) {                                                             // at the head of the stream: hold there a while, then slip back down
    m.hold ??= t + 60 + 140 * Math.random();
    if (t < m.hold) { const a = Math.random() * 6.283, q = { x: p.x + Math.cos(a) * .7, y: p.y, z: p.z + Math.sin(a) * .7 }; return go(m, t, isWater(dim, q) && !rank(dim, cellOf(q)) ? q : centre(cellOf(p))); }
    m.climbed = false; m.hold = undefined; const back = stream(dim, p, 3 + Math.floor(Math.random() * 5), true); m.drop = back.length > 0; if (back.length) return go(m, t, ...back);
  }
  m.drop = false;
  if (t > m.look) { m.look = t + 160 + 200 * Math.random(); const c = currentNear(m); if (c) return go(m, t, c); }
  go(m, t, somewhere(m, p, 9) ?? somewhere(m, p, 2.5));
}
function cruise(m, t) {
  if (t >= m.leapAt && leap(m, t)) return;
  if (!m.goals.length) plan(m, t);
  follow(m, t, SPECIES.rt.pace * (.75 + .6 * m.big));
}
/** Out of the water for the fun of it, when there is air above and water ahead to come down in. */
function leap(m, t) {
  const f = m.f, dim = f.dimension, p = f.location, top = surfaceY(dim, p); m.leapAt = t + between(TROUT.leap);
  for (let y = 1; y <= 3; y++) if (!blockAt(dim, { x: p.x, y: Math.floor(top) + y, z: p.z })?.isAir) return false;
  if (top - p.y > 2.2) { m.leapAt = t + 90; go(m, t, { x: p.x, y: top - .8, z: p.z }); return false; }                                  // come up first
  const a = f.getRotation().y * Math.PI / 180, dir = { x: -Math.sin(a), y: 0, z: Math.cos(a) }; let free = 0;
  while (free < 2.2 && isWater(dim, { x: p.x + dir.x * (free + .5), y: top - .4, z: p.z + dir.z * (free + .5) }) && blockAt(dim, { x: p.x + dir.x * (free + .5), y: Math.floor(top) + 1, z: p.z + dir.z * (free + .5) })?.isAir) free += .4;
  const ahead = Math.max(0, free - .4) / 20, high = TROUT.rise * (.8 + .35 * Math.random()); let up = high, out = false, n = 0;
  takeOver(f, { mode: 'leap' }); setState(f, LEAP);
  const wash = () => { const q = { ...f.location, y: top + .1 }; puff(dim, 'bass:splash', q); sound(dim, 'random.splash', q, .45, 1.25); };
  const id = system.runInterval(() => {
    if (!alive(f)) return system.clearRun(id);
    const wet = isWater(dim, mid(f)); if (!wet && !out) { out = true; wash(); }
    if (out) up -= .045;
    if (n++ > 70 || out && wet && up < 0) { system.clearRun(id); if (wet) wash(); setVelocity(f, { x: dir.x * ahead, y: -.05, z: dir.z * ahead }); return letGo(f); }
    setVelocity(f, { x: dir.x * ahead, y: up, z: dir.z * ahead });
  });
  return true;
}

// ------------------------------------------------------------------ every tick
function meet(f, t) {
  const kind = kindOf(f), big = sizeOf(kind, cmOf(f)) / (SPECIES[kind].sizes.length - 1);
  return { f, kind, big, nimble: lerp(8, 5, big), goals: [], late: 0, until: t + Math.random() * 20, look: t, glance: 0, v: 0, wet: true, leapAt: t + between(TROUT.leap) * Math.random(), beat: Math.floor(Math.random() * 10) };
}
system.runInterval(() => {
  const t = now();
  if (t % 10 === 0) {
    const here = new Set(), dims = new Map(world.getAllPlayers().map(p => [p.dimension.id, p.dimension]));
    for (const dim of dims.values()) for (const f of quietly(() => dim.getEntities({ families: [FAMILY] })) ?? []) if (alive(f)) { here.add(f.id); if (!minds.has(f.id)) minds.set(f.id, meet(f, t)); }
    for (const id of minds.keys()) if (!here.has(id)) minds.delete(id);
    if (t % 1200 === 0) for (const [k, v] of known) if (v.until < t) known.delete(k);
  }
  for (const m of minds.values()) {
    if (!alive(m.f)) { minds.delete(m.f.id); continue; }
    if (isBusy(m.f) || isLed(m.f)) { m.goals.length = 0; m.until = 0; m.v = 0; m.drop = false; continue; }
    if (t % 10 === m.beat) { m.wet = m.f.isInWater; m.big = sizeOf(m.kind, cmOf(m.f)) / (SPECIES[m.kind].sizes.length - 1); }
    if (m.wet) (m.kind === 'rt' ? cruise : hang)(m, t);
  }
});

// ------------------------------------------------------------------ cold water, down to small ponds
/** The water joined to this block, on its level, up to `most` blocks. */
function pool(dim, c, most) {
  const seen = new Set([`${c.x},${c.z}`]), heap = [c];
  for (let n = 0; n < heap.length && heap.length < most; n++) for (const [i, j] of SIDES) { const q = { x: heap[n].x + i, y: c.y, z: heap[n].z + j }, k = `${q.x},${q.z}`; if (!seen.has(k) && isWater(dim, q)) { seen.add(k); heap.push(q); } }
  return heap;
}
/** The highest water block in this column if it lies open to the sky or just under ice. The game's own "topmost block" is the ground below the water. */
const topWater = (dim, x, z) => quietly(() => { const b = dim.getTopmostBlock({ x, z }), p = b && { x, y: b.y + (b.typeId.endsWith('ice') ? -1 : 1), z }; return p && isWater(dim, p) ? { x, y: Math.floor(surfaceY(dim, p)), z } : undefined; });
const roomy = (dim, c) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!isWater(dim, { x: c.x + i, y: c.y, z: c.z + j })) return false; return true; };
// The game itself stocks rivers and lakes; these visits also reach water one block deep, as long as it is larger than 3 by 3.
system.runInterval(() => {
  if (!world.gameRules.doMobSpawning) return;
  for (const player of world.getAllPlayers()) {
    const dim = player.dimension, p = player.location; if (dim.id !== 'minecraft:overworld') continue;
    const looked = [];                                                         // each pool found gets at most one new fish per visit
    for (let i = 0; i < TROUT.pond.tries && looked.length < 5; i++) {
      const a = Math.random() * 6.283, r = between([TROUT.pond.from, TROUT.pond.to]), c = topWater(dim, Math.floor(p.x + Math.cos(a) * r), Math.floor(p.z + Math.sin(a) * r)); if (!c) continue;
      if (looked.some(o => o.n >= 60 ? dist(o.c, c) < 20 : o.all.some(q => q.x === c.x && q.y === c.y && q.z === c.z))) continue;
      const biome = quietly(() => dim.getBiome(c)); if (!biome?.hasTags([COLD]) || biome.hasTags(['ocean'])) continue;
      const all = pool(dim, c, 60), n = all.length, open = all.filter(q => roomy(dim, q)), spot = open[Math.floor(Math.random() * open.length)]; looked.push({ c, n, all });
      if (n < 10 || !spot) continue;
      const kind = n >= 60 && (column(dim, spot)?.depth ?? 0) > 2.5 && Math.random() < .5 ? 'sb' : 'rt';                              // deep, wide water in the cold is for smallmouth too
      const mates = near(dim, c, 24).filter(f => kindOf(f) === kind && (n >= 60 || all.some(q => q.x === Math.floor(f.location.x) && q.z === Math.floor(f.location.z)))).length; if (mates >= clamp(Math.floor(n / 8), 1, 4)) continue;
      const f = quietly(() => dim.spawnEntity(SPECIES[kind].type, { x: spot.x + .5, y: spot.y + .1, z: spot.z + .5 })); if (f) dress(f, wildFish(kind));
    }
  }
}, TROUT.pond.every);
