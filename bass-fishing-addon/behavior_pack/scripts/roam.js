// What the fish do when nobody is fishing: bass hang around cover, trout, dorado and mahseer keep swimming, into the current where there is one.
import { world, system, BlockTypes, BlockVolume } from '@minecraft/server';
import { BLUEGILL, COLD, FAMILY, GRAZE, HABIT, HAUNT, ROCKS, SPECIES, TROUT, clamp, lerp, sizeOf } from './config.js';
import { add, alive, blockAt, column, dist, flat, isWater, len, now, puff, quietly, setVelocity, splash, sub, surfaceY, unit, waterBetween, wrap, yawOf } from './util.js';
import { GRAZING, LEAP, ROAM, cmOf, isBusy, isLed, kindOf, lengthOf, letGo, near, setState, stir, takeOver, wildFish, dress } from './fish.js';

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
  else if (HABIT[kind].hugs) y = c.floor + .12 + x * HABIT[kind].hugs * (c.depth < 2.6 ? .4 : 1);                                                   // in two blocks of water it keeps to the lower one
  else { const h = HABIT[kind]; y = c.top - .55 - lerp(h.level[0], h.level[1], x) * Math.min(room, h.reach); }
  return clamp(y, c.floor + .08, Math.max(c.floor + .08, c.top - .5));
}
/** How far this depth of water is from what the fish looks for, in blocks. */
const wrongDepth = (h, depth) => depth < h.depth[0] ? h.depth[0] - depth : Math.max(0, depth - h.depth[1]);
/** Water the fish could swim straight to, within `reach` of a spot. Smallmouth pick the deepest they see; the others the depth they like,
 *  and those always on the move what lies ahead of them, so that they follow a shore or a river rather than turn about. */
function somewhere(m, around, reach, least = .12) {
  const dim = m.f.dimension, from = mid(m.f), sea = surfaceY(dim, from) - .4, h = HABIT[m.kind], r0 = m.f.getRotation().y; let best, top = -1e9;
  for (let i = 0; i < (h?.roams ? 14 : 9); i++) {
    const a = Math.random() * 6.283, r = reach * Math.sqrt(lerp(least, 1, Math.random())), x = around.x + Math.cos(a) * r, z = around.z + Math.sin(a) * r;
    const c = column(dim, { x, y: sea, z }) ?? column(dim, { x, y: around.y + .2, z }); if (!c) continue;
    const p = { x, y: level(m.kind, c, false, true), z }; if (!waterBetween(dim, from, add(p, { x: 0, y: .2, z: 0 }))) continue;
    const score = Math.random() + (m.kind === 'sb' ? c.depth * .5 : h ? -(h.roams ? 3 : 1.2) * wrongDepth(h, c.depth) : 0) + (h?.roams ? .5 * Math.min(1, dist(p, from) / 3) + .9 * Math.cos((yawOf(sub(p, from)) - r0) * Math.PI / 180) : 0);
    const clear = h?.open ? 1.4 * room(dim, p) : 0; if (score + clear > top) { top = score + clear; best = p; }
  }
  return best;
}
/** How open the water round a spot is: the share of the way to banks and timber that is clear, in eight directions, 3 and 5 blocks out. */
function room(dim, p) {
  let n = 0; for (let k = 0; k < 8; k++) for (const r of [3, 5]) { if (!isWater(dim, { x: p.x + Math.cos(k * .7854) * r, y: p.y, z: p.z + Math.sin(k * .7854) * r })) break; n++; }
  return n / 16;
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
// Stone in the water: boulders, walls of rock. Beds of gravel do not count.
let stony; const rocky = () => stony ??= BlockTypes.getAll().map(b => b.id).filter(id => /^minecraft:(mossy_|infested_|polished_|smooth_)?(stone|cobblestone|granite|diorite|andesite|deepslate|cobbled_deepslate|tuff|calcite|basalt|blackstone|dripstone_block)(_stairs|_slab|_wall|_block_slab|bricks|_bricks)?$/.test(id));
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
  const box = new BlockVolume({ x: x0, y: y0, z: z0 }, { x: x0 + W - 1, y: y0 + H - 1, z: z0 + W - 1 }), logs = quietly(() => dim.getBlocks(box, { includeTypes: wooden() }, true)), wood = [], taken = new Set(), per = new Map(), tall = new Map(); n = 0;
  const roots = new Set(); for (const b of quietly(() => dim.getBlocks(box, { includeTypes: ['minecraft:mangrove_roots', 'minecraft:muddy_mangrove_roots'] }, true))?.getBlockLocationIterator() ?? []) roots.add(b.x - x0 + W * (b.z - z0) + UP * (b.y - y0));
  yield; for (const b of logs?.getBlockLocationIterator() ?? []) { const i = b.x - x0 + W * (b.z - z0) + UP * (b.y - y0); wood.push(i); const k = Math.floor(i % W / 5) + 9 * Math.floor(i % UP / W / 5); per.set(k, (per.get(k) ?? 0) + 1); if (++n % 60 === 0) yield; if (n > 2400) break; }
  for (const i of wood) {
    const x = i % W, z = Math.floor(i % UP / W), good = 3.4 + Math.min(1.6, .1 * (per.get(Math.floor(x / 5) + 9 * Math.floor(z / 5)) ?? 0)); if (++n % 40 === 0) yield;
    const put = (j, up) => { if (j >= 0) tall.set(j % UP, Math.max(tall.get(j % UP) ?? 0, Math.floor(i / UP))); if (j >= 0 && j < cell.length && cell[j] === 1 && !taken.has(j % UP)) { taken.add(j % UP); spot(j, up, false, good); Object.assign(spots[spots.length - 1], { share: .6, wood: true, roots: roots.has(i) }); } };
    if (x > 0) put(i - 1, .5); if (x < W - 1) put(i + 1, .5); if (z > 0) put(i - W, .5); if (z < W - 1) put(i + W, .5); put(i - UP, .4); if (i >= UP && !cell[i - UP]) put(i - 2 * UP, .4);
  }
  for (const s of spots) if (s.wood) { const k = Math.floor(s.x) - x0 + W * (Math.floor(s.z) - z0); let y = H - 1; while (y > 0 && !wet(k + UP * y)) y--; s.high = (tall.get(k) ?? 0) >= y;
    let green = 0; for (let u = -2; u <= 2; u++) for (let w = -2; w <= 2; w++) if (k % W + u >= 0 && k % W + u < W && weeds.has(k + u + W * w)) green++; s.weedy = green > 2; }                  // comes up to the surface
  yield* stones(dim, cell, [x0, y0, z0, W, H, UP], spots);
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
/** Water beside plenty of rock: one spot to a column, better the more stone faces there are around it. */
function* stones(dim, cell, [x0, y0, z0, W, H, UP], spots) {
  let low = H, high = -1, n = 0; for (let y = 0; y < H; y++) for (let i = y * UP; i < (y + 1) * UP; i++) if (cell[i] === 1) { low = Math.min(low, y); high = y; break; } if (high < 0) return;
  const box = new BlockVolume({ x: x0, y: y0 + low, z: z0 }, { x: x0 + W - 1, y: y0 + high, z: z0 + W - 1 }), found = quietly(() => dim.getBlocks(box, { includeTypes: rocky() }, true)); if (!found) return; yield;
  const faces = new Map(), beside = new Map(), patch = k => Math.floor(k % W / 5) + 9 * Math.floor(k / W / 5);
  for (const b of found.getBlockLocationIterator()) {
    const x = b.x - x0, z = b.z - z0, i = x + W * z + UP * (b.y - y0); if (++n % 80 === 0) yield;
    for (const [ok, j] of /** @type {[boolean, number][]} */ ([[x > 0, i - 1], [x < W - 1, i + 1], [z > 0, i - W], [z < W - 1, i + W]])) if (ok && cell[j] === 1) { const k = j % UP; faces.set(patch(k), (faces.get(patch(k)) ?? 0) + 1); if (!beside.has(k)) beside.set(k, j); }
  }
  for (const [k, j] of beside) { const many = faces.get(patch(k)); if (many >= ROCKS.least) spots.push({ x: x0 + k % W + .5, y: y0 + Math.floor(j / UP) + .5, z: z0 + Math.floor(k / W) + .5, pads: false, rock: true, share: .6, good: 3.2 + Math.min(1.8, many * .06) }); if (++n % 60 === 0) yield; }
}
/** How much this kind of fish thinks of a spot. Largemouth, bluegill and the small fish like timber, weeds and lily pads about equally;
 *  smallmouth go for timber, the deeper down the better. */
export function appeal(kind, s, sea) {
  const h = HABIT[kind]; if (h) return s.good * (s.rock ? h.rock : s.wood ? h.wood * (s.roots ? h.roots ?? 1 : 1) * (s.weedy ? h.bare ?? 1 : 1) * (h.high && !s.high ? .15 : 1) : s.pads ? h.pads ?? h.weeds : h.weeds);
  if (s.rock) return 0; if (kind !== 'sb') return s.wood ? 2.7 + (s.good - 3.4) * .3 : s.good;
  return (s.wood ? s.good * 1.5 : s.good * .4) * clamp(.8 + (sea - s.y) * .10, .7, 2.2);
}
function chooseHome(m, t) {
  const spots = coverNear(m.f.dimension, m.f.location, t); if (!spots) return false;
  m.look = t + (spots.length ? 600 : 150) + 200 * Math.random(); const p = m.f.location, others = [...minds.values()].filter(o => o !== m && o.home && o.f.isValid && o.f.dimension.id === m.f.dimension.id).map(o => ({ ...o.home, kind: o.kind })), { alone } = HABIT[m.kind] ?? {}, rivals = alone ? others.filter(o => o.kind === m.kind) : [];
  const sea = surfaceY(m.f.dimension, mid(m.f)), worth = s => appeal(m.kind, s, sea) * (.7 + .6 * Math.random()) / (1 + dist(s, p) * .12) / (1 + (s.share ?? 1.5) * others.filter(o => dist(o, s) < 1.6).length) * (rivals.some(o => dist(o, s) < alone) ? .03 : 1);                 // wood is worth sharing
  const picky = (HABIT[m.kind]?.bare ?? 1) < 1 && Math.random() < .8;             // passes overgrown timber by, most times, and looks further
  const best = spots.filter(s => !picky || !s.weedy).map(s => ({ s, w: worth(s) })).filter(o => o.w > 0).sort((a, b) => b.w - a.w).map(o => o.s);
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
// ------------------------------------------------------------------ groups: fish of one kind that keep together
const packs = new Set();
/** How many of this fish's kind and size keep together at most, and which sizes mix. */
const mostOf = m => m.kind === 'bg' ? BLUEGILL.pack : HABIT[m.kind]?.pack?.[sizeOf(m.kind, cmOf(m.f))] ?? 1;
const mixes = (a, b) => a.kind === b.kind && mostOf(a) === mostOf(b);
const leave = m => { m.pack?.delete(m); m.pack = undefined; };
/** The group this fish swims with, joining one close by that has room, or starting its own. */
function packOf(m, t) {
  if (m.pack && m.pack.has(m)) { for (const o of m.pack) if (!alive(o.f)) m.pack.delete(o); const head = [...m.pack][0]; if (head === m || mixes(m, head)) return m.pack; leave(m); }
  const p = m.f.location; let best, far = 9;
  for (const all of packs) {
    for (const o of all) if (!alive(o.f)) all.delete(o); if (!all.size) { packs.delete(all); continue; }
    const head = [...all][0]; if (all.size >= mostOf(m) || !mixes(m, head) || head.f.dimension.id !== m.f.dimension.id) continue; const d = dist(head.f.location, p); if (d < far) { far = d; best = all; }
  }
  best ??= new Set(); best.add(m); packs.add(best); m.pack = best; return best;
}
/** The one this fish follows, if any. */
function headOf(m, t) {
  const head = [...packOf(m, t)][0];
  if (head === m) { if (m.pack.size === 1 && packs.size > 1 && t > (m.lonely ?? 0)) { m.lonely = t + 200; packs.delete(m.pack); leave(m); packOf(m, t); } return undefined; }                       // alone, with others about: throw in with them
  if (dist(head.f.location, m.f.location) > 16) { leave(m); return undefined; }
  return head;
}
/** Everyone but the first of the group goes where the first one goes. True when that settles what this fish does. */
function tagAlong(m, t) {
  const head = headOf(m, t); if (!head) return false;
  if (m.home !== head.home) {
    m.home = head.home; m.look = t + 1e6; if (m.home) { const spot = perch(m), way = spot && route(m, spot); if (way) { go(m, t, ...way); return true; } m.home = undefined; }
  }
  m.look = Math.max(m.look, t + 40); if (m.home || flat(sub(head.f.location, m.f.location)) < 2.5 && !head.goals.length) return false;
  const at = head.goals.at(-1) ?? head.f.location, spot = somewhere(m, at, 1.5); if (!spot) return false; go(m, t, spot); m.until = t + 20; return true;
}
function hang(m, t) {
  if ((m.kind === 'bg' || HABIT[m.kind]?.pack) && !m.goals.length && t % 10 === m.beat && tagAlong(m, t)) return;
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

// ------------------------------------------------------------------ trout, dorado, mahseer: always moving, nose to the current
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
/** One tick of a fish that never stops: an even speed, turns that build up and ease off, and round whatever is in the way.
 *  True while there is somewhere left to go. */
function glide(m, t, pace) {
  const f = m.f, dim = f.dimension, p = f.location, r = f.getRotation().y, bend = pace / (m.nimble * Math.PI / 180); let to, d, off;
  for (;;) {                                                                   // a goal is done when passed, or when it lies inside the circle the fish would turn
    const g = m.goals[0]; if (!g) break; to = sub(g, p); d = flat(to); off = wrap(yawOf(to) - r);
    if (m.steep && d < .7 && Math.abs(to.y) > .6 && t < m.late && isWater(dim, add(p, { x: 0, y: Math.sign(to.y) * .7, z: 0 }))) { m.v = pace; m.spin = 0; setVelocity(f, { x: to.x * .15, y: clamp(to.y * .2, -.12, .12), z: to.z * .15 }); return true; }          // straight up a fall, or down it
    if (d < .7 || t > m.late || d < 2 * bend + .2 && Math.abs(off) > 65) { m.goals.shift(); m.late = t + 200; to = undefined; } else break;
  }
  const u = a => { const b = (r + a) * Math.PI / 180; return { x: -Math.sin(b), y: 0, z: Math.cos(b) }; }, here = add(p, { x: 0, y: .15, z: 0 }), long = .45 + bend * .45 + m.big * .25;
  const free = a => { let n = 0; for (const q of [.4, .7, 1]) { if (!isWater(dim, add(here, u(a), long * q))) break; n++; } return n; };
  if (t % 2 === 0) { const ahead = free(0); m.block = 3 - ahead; if (m.block) { if (!m.dodge) { const left = free(-55), right = free(55); m.dodge = left === right ? Math.sign(off ?? 0) || (Math.random() < .5 ? -1 : 1) : right > left ? 1 : -1; } } else m.dodge = 0; }
  const N = m.nimble, want = m.block ? m.dodge * N * (.6 + .5 * m.block) : to ? clamp(off * .14, -N, N) : 0;
  m.spin = lerp(m.spin ?? 0, want, m.block ? .4 : .2); const yaw = wrap(r + m.spin), a = yaw * Math.PI / 180;
  m.v = lerp(m.v, pace * (m.block > 1 ? .5 : 1), m.block > 1 ? .3 : .15); m.vy = lerp(m.vy ?? 0, to ? clamp(to.y / Math.max(d, 1.5) * pace * 1.6, -.05, .05) : 0, .12);
  if (t % 20 === m.beat) { if (m.was && dist(m.was, p) < .3) { m.goals.length = 0; m.spin = (Math.random() < .5 ? -1 : 1) * N * 2; } m.was = p; }        // wedged somewhere
  setVelocity(f, { x: -Math.sin(a) * m.v, y: m.vy, z: Math.cos(a) * m.v }); f.setRotation({ x: 0, y: yaw }); return m.goals.length > 0;
}
/** Beside the leader and a little behind, everyone in a place of their own; when the way there is barred, in the leader's wake. */
function keepUp(m, head, t) {
  const h = head.f, a = h.getRotation().y * Math.PI / 180, q = h.location, wide = HABIT[m.kind].spread, dim = m.f.dimension, from = mid(m.f);
  if (!m.slot || t > m.slot.until) m.slot = { a: -(.6 + 2.2 * Math.random()) * wide, b: (Math.random() < .5 ? -1 : 1) * (.35 + .9 * Math.random()) * wide, up: (Math.random() - .5) * .9, until: t + 300 + 400 * Math.random() };
  const lead = 1.6 + m.slot.a, seat = { x: q.x - Math.sin(a) * lead - Math.cos(a) * m.slot.b, y: q.y + m.slot.up, z: q.z + Math.cos(a) * lead - Math.sin(a) * m.slot.b };
  const c = column(dim, seat); if (c) seat.y = clamp(seat.y, c.floor + .1, Math.max(c.floor + .1, Math.min(c.top - .5, HABIT[m.kind].hugs ? c.floor + HABIT[m.kind].hugs * (c.depth < 2.6 ? .5 : 1.1) : 1e9))); m.goals = [c && waterBetween(dim, from, add(seat, { x: 0, y: .2, z: 0 })) ? seat : { ...q }]; m.late = t + 60;
  const back = sub(q, m.f.location), behind = -Math.sin(a) * back.x + Math.cos(a) * back.z + m.slot.a; m.hurry = clamp(1 + behind * .16, .72, 1.7);
}
/** In a loose school one fish or another swims by itself for some seconds, the same way as the rest. True while this one does. */
function stray(m, head, t) {
  m.strayAt ??= t + 200 + 500 * Math.random(); if (t < m.strayAt) return false;
  const p = m.f.location, q = head.f.location, done = () => { m.strayAt = t + 300 + 600 * Math.random(); m.strayTo = undefined; m.goals = []; return false; };
  m.strayTo ??= { end: t + 120 + 160 * Math.random(), off: (Math.random() - .5) * 50, y: Math.random() }; if (t > m.strayTo.end || flat(sub(q, p)) > 9) return done();
  if (m.goals.length && t % 20 !== m.beat * 2 || m.block) return true;
  const dim = m.f.dimension, a = (head.f.getRotation().y + m.strayTo.off) * Math.PI / 180, to = { x: p.x - Math.sin(a) * 4, y: p.y, z: p.z + Math.cos(a) * 4 }, c = column(dim, to); if (!c) return done();
  const h = HABIT[m.kind], g = { ...to, y: clamp(c.top - .55 - lerp(h.level[0], h.level[1], m.strayTo.y) * Math.min(Math.max(0, c.depth - .6), h.reach), c.floor + .1, Math.max(c.floor + .1, c.top - .5)) };
  if (!waterBetween(dim, mid(m.f), add(g, { x: 0, y: .2, z: 0 }))) return done(); m.goals = [g]; m.late = t + 60; m.hurry = 1; return true;
}
/** In running water every trout finds its own way up. */
const inStream = m => m.steep || m.climbed || m.drop || !!rank(m.f.dimension, cellOf(m.f.location));
function plan(m, t) {
  const dim = m.f.dimension, p = m.f.location, up = stream(dim, p, 5); m.steep = false;
  if (up.length && !m.drop) { m.climbed = m.steep = true; return go(m, t, ...up); }
  if (m.climbed) {                                                             // at the head of the stream: stay about there a while, then slip back down
    m.hold ??= t + 60 + 140 * Math.random();
    if (t < m.hold) return go(m, t, somewhere(m, p, 3) ?? centre(cellOf(p)));
    m.climbed = false; m.hold = undefined; const back = stream(dim, p, 3 + Math.floor(Math.random() * 5), true); m.drop = back.length > 0; if (back.length) { m.steep = true; return go(m, t, ...back); }
  }
  m.drop = false;
  if (t > m.look && m.stay === undefined) { const c = currentNear(m); if (c) { m.steep = true; m.look = t + 160 + 200 * Math.random(); return go(m, t, c); } }
  // a while about some rocks or timber it likes, then a tour, and back to that place or another
  if (m.home && t > m.stay) { m.home = undefined; m.stay = undefined; m.look = t + 120 + 160 * Math.random(); m.seek = m.look; }
  if (!m.home && t > (m.seek ?? 0) && (HABIT[m.kind].rock || HABIT[m.kind].wood) && HABIT[m.kind].open && Math.random() < .8) m.seek = t + 600 + 600 * Math.random();            // open-water fish mostly pass cover by
  if (!m.home && t > (m.seek ?? 0) && (HABIT[m.kind].rock || HABIT[m.kind].wood)) {
    const { stay } = m; m.stay = 0; if (!chooseHome(m, t)) { m.stay = stay; m.seek = t + 8; } else if (m.home) { m.stay = t + (HABIT[m.kind].open ? 200 + 200 * Math.random() : 800 + 800 * Math.random()); if (m.goals.length) return; } else { m.stay = undefined; m.seek = t + 160; }
  }
  if (m.home) { const q = Math.random() < .6 ? perch(m) : undefined, far = dist(m.home, p) > 7; if (q && dist(q, p) > 1.6 && waterBetween(dim, mid(m.f), add(q, { x: 0, y: .2, z: 0 }))) return go(m, t, q); const s = somewhere(m, far ? p : m.home, far ? 6 : 4.5); if (s) return go(m, t, s); }
  go(m, t, somewhere(m, p, 9) ?? somewhere(m, p, 2.5));
}
/** Head down on the bottom, sucking up mud and blowing it out again. True while it is at that. */
function graze(m, t) {
  const f = m.f, dim = f.dimension, p = f.location;
  if (!m.meal) {
    m.grazeAt ??= t + 60 + 240 * Math.random(); if (t < m.grazeAt) return false; const c = column(dim, mid(f)); if (!c || c.depth < 1.2) { m.grazeAt = t + 60; return false; }
    m.meal = { floor: c.floor, late: t + 260, at: 0, last: GRAZE.round * Math.round(between(GRAZE.rounds)) }; m.goals = [];
  }
  const g = m.meal, done = () => { setState(f, ROAM); m.meal = undefined; m.v = 0; m.grazeAt = t + between(GRAZE.every); return false; };
  if (!g.at) {                                                                 // down to the bottom, gliding on a little
    if (t > g.late) return done(); if (t % 10 === m.beat) g.floor = column(dim, mid(f))?.floor ?? g.floor;
    if (p.y - g.floor < .06) { g.at = t; setState(f, GRAZING); } else { const a = f.getRotation().y * Math.PI / 180, ahead = isWater(dim, { x: p.x - Math.sin(a) * .8, y: p.y + .2, z: p.z + Math.cos(a) * .8 }) ? .02 : 0; setVelocity(f, { x: -Math.sin(a) * ahead, y: clamp((g.floor - p.y) * .12, -.06, -.02), z: Math.cos(a) * ahead }); }
    return true;
  }
  const age = t - g.at; setVelocity(f, { x: 0, y: -.02, z: 0 }); if (age > g.last) return done();
  if (GRAZE.sips.includes(age % GRAZE.round)) { const a = f.getRotation().y * Math.PI / 180, n = lengthOf(f) * .28; puff(dim, 'bass:silt', { x: p.x - Math.sin(a) * n, y: g.floor + .08, z: p.z + Math.cos(a) * n }); }
  return true;
}
/** A school feeds together: the others go down when the first does, close by it, and come away when it does. */
function atTable(m, t) {
  const head = m.head && alive(m.head.f) && m.head !== m ? m.head : undefined; if (!head) return;
  if (!m.meal) m.grazeAt = head.meal && dist(head.f.location, m.f.location) < 4.5 ? Math.min(m.grazeAt ?? 1e9, t + 40 * Math.random()) : Math.max(m.grazeAt ?? 0, t + 60);
  else if (!head.meal && m.meal.at) m.meal.last = Math.min(m.meal.last, Math.ceil((t - m.meal.at) / GRAZE.round * 2) * GRAZE.round / 2);
}
function cruise(m, t) {
  if (HABIT[m.kind].grazes) { if (t % 10 === m.beat) atTable(m, t); if (graze(m, t)) return; }
  if (HABIT[m.kind].leaps && t >= m.leapAt && leap(m, t)) return;
  const head = HABIT[m.kind].pack && (t % 10 === m.beat ? m.head = headOf(m, t) : m.head); if (head && !alive(head.f)) m.head = undefined;
  if (HABIT[m.kind].loose && t % 10 === m.beat) m.alone = inStream(m);
  if (head && alive(head.f) && !isBusy(head.f) && !m.alone) { m.home = head.home; if (!(HABIT[m.kind].loose && stray(m, head, t)) && (t % 4 === m.beat % 4 || !m.goals.length)) keepUp(m, head, t); }
  else { m.hurry = 1; if (!m.goals.length && t > (m.think ?? 0)) { plan(m, t); if (!m.goals.length) m.think = t + 6; } }
  glide(m, t, SPECIES[m.kind].pace * (HABIT[m.kind].ease?.[sizeOf(m.kind, cmOf(m.f))] ?? .75 + .6 * m.big) * (m.hurry ?? 1));
}
/** Out of the water for the fun of it, when there is air above and water ahead to come down in. */
function leap(m, t) {
  const f = m.f, dim = f.dimension, p = f.location, top = surfaceY(dim, p); m.leapAt = t + between(TROUT.leap) * Number(HABIT[m.kind].leaps);
  for (let y = 1; y <= 3; y++) if (!blockAt(dim, { x: p.x, y: Math.floor(top) + y, z: p.z })?.isAir) return false;
  if (top - p.y > 2.2) { m.leapAt = t + 90; go(m, t, { x: p.x, y: top - .8, z: p.z }); return false; }                                  // come up first
  const a = f.getRotation().y * Math.PI / 180, dir = { x: -Math.sin(a), y: 0, z: Math.cos(a) }; let free = 0;
  while (free < 2.2 && isWater(dim, { x: p.x + dir.x * (free + .5), y: top - .4, z: p.z + dir.z * (free + .5) }) && blockAt(dim, { x: p.x + dir.x * (free + .5), y: Math.floor(top) + 1, z: p.z + dir.z * (free + .5) })?.isAir) free += .4;
  const ahead = Math.max(0, free - .5) / 28, high = TROUT.rise * (.8 + .35 * Math.random()); let up = high, out = false, n = 0;
  takeOver(f, { mode: 'leap' }); setState(f, LEAP);
  const wash = () => { const q = { ...f.location, y: top + .1 }; splash(dim, q, .25 + .8 * lengthOf(f), .5); };
  const id = system.runInterval(() => {
    if (!alive(f)) return system.clearRun(id);
    const wet = isWater(dim, mid(f)); if (!wet && !out) { out = true; wash(); }
    if (out) up -= .045;
    if (n++ > 70 || out && wet && up < 0) { system.clearRun(id); if (wet) wash(); else quietly(() => f.teleport(p)); setVelocity(f, { x: dir.x * ahead, y: -.05, z: dir.z * ahead }); return letGo(f); }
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
    if (isBusy(m.f) || isLed(m.f)) { if (m.meal) { m.meal = undefined; m.grazeAt = t + 200; if (!isBusy(m.f)) setState(m.f, ROAM); } m.goals.length = 0; m.until = 0; m.v = HABIT[m.kind]?.roams ? SPECIES[m.kind].pace * .6 : 0; m.spin = 0; m.block = 0; m.drop = false; continue; }
    if (t % 10 === m.beat) { m.wet = m.f.isInWater; m.big = sizeOf(m.kind, cmOf(m.f)) / (SPECIES[m.kind].sizes.length - 1); }
    if (m.wet && t % 20 === m.beat * 2 && Math.random() < .4) stir(m.f, .2);         // a ring where one swims just under the top
    if (m.wet) (HABIT[m.kind]?.roams ? cruise : hang)(m, t);
  }
});

// ------------------------------------------------------------------ cold lakes and streams
/** The water joined to this block, up to `most` columns, following a stream up and down its steps. */
function pool(dim, c, most) {
  const seen = new Set([`${c.x},${c.z}`]), heap = [c];
  for (let n = 0; n < heap.length && heap.length < most; n++) for (const [i, j] of SIDES) { const x = heap[n].x + i, z = heap[n].z + j, k = `${x},${z}`; if (seen.has(k)) continue; for (const d of [0, 1, -1]) { const q = { x, y: heap[n].y + d, z }; if (isWater(dim, q)) { seen.add(k); heap.push(q); break; } } }
  return heap;
}
/** The highest water block in this column if it lies open to the sky or just under ice. The game's own "topmost block" is the ground below the water. */
const topWater = (dim, x, z) => quietly(() => { const b = dim.getTopmostBlock({ x, z }), p = b && { x, y: b.y + (b.typeId.endsWith('ice') ? -1 : 1), z }; return p && isWater(dim, p) ? { x, y: Math.floor(surfaceY(dim, p)), z } : undefined; });
const roomy = (dim, c) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!isWater(dim, { x: c.x + i, y: c.y, z: c.z + j })) return false; return true; };
// The game itself stocks rivers and lakes; these visits also reach shallow streams. Ponds are left empty: a trout the game puts in one is taken out again.
world.afterEvents.entitySpawn.subscribe(({ entity: f }) => {
  const kind = alive(f) && f.typeId.startsWith('bass:') ? kindOf(f) : undefined; if (kind !== 'rt' && kind !== 'bt') return;
  if (world.getAllPlayers().some(p => p.dimension.id === f.dimension.id && dist(p.location, f.location) < 11)) return;                                       // that close, somebody put it there
  for (const wait of [4, 60, 240]) system.runTimeout(() => {
    if (!alive(f) || f.getDynamicProperty('bass:kept') || !f.isInWater || isBusy(f)) return;
    const p = mid(f), c = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) }; if (isWater(f.dimension, c) && pool(f.dimension, c, TROUT.cold.least).length < TROUT.cold.least) f.remove();
  }, wait);
});
system.runInterval(() => {
  if (!world.gameRules.doMobSpawning) return;
  for (const player of world.getAllPlayers()) {
    const dim = player.dimension, p = player.location; if (dim.id !== 'minecraft:overworld') continue;
    const looked = [];                                                         // each water found gets at most one new group per visit
    for (let i = 0; i < TROUT.cold.tries && looked.length < 5; i++) {
      const a = Math.random() * 6.283, r = between([TROUT.cold.from, TROUT.cold.to]), c = topWater(dim, Math.floor(p.x + Math.cos(a) * r), Math.floor(p.z + Math.sin(a) * r)); if (!c) continue;
      if (looked.some(o => dist(o, c) < 20)) continue;
      const biome = quietly(() => dim.getBiome(c)); if (!biome?.hasTags([COLD]) || biome.hasTags(['ocean'])) continue;
      const all = pool(dim, c, TROUT.cold.least); if (all.length < TROUT.cold.least) continue; const open = all.filter(q => roomy(dim, q)), spot = open[Math.floor(Math.random() * open.length)]; if (!spot || !quietly(() => dim.getBiome(spot))?.hasTags([COLD])) continue; looked.push(c);
      const depth = column(dim, spot)?.depth ?? 0, { kinds } = TROUT.cold, kind = depth > kinds.bt.deep && Math.random() < .4 ? 'bt' : depth > kinds.sb.deep && Math.random() < .4 ? 'sb' : 'rt', K = kinds[kind];      // deep, wide water in the cold is for smallmouth and brown trout too
      const room = K.most - near(dim, c, 24).filter(f => kindOf(f) === kind).length, y = kind === 'bt' ? Math.min(depth - 1, depth * .7) : 0;
      for (let k = Math.min(room, Math.round(between(K.group))); k > 0; k--) { const at = { x: spot.x + .1 + .8 * Math.random(), y: spot.y + .1 - y, z: spot.z + .1 + .8 * Math.random() }, f = quietly(() => dim.spawnEntity(SPECIES[kind].type, at)); if (f) dress(f, wildFish(kind)); }
    }
  }
}, TROUT.cold.every);
