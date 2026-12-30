// Builds the lake country from data.js: ground first, then water, then piers, cabins, timber, trees and weeds.
import { world, system, BlockPermutation, BlockVolume, ItemStack } from '@minecraft/server';
import { STAGE } from './stage.js';
import { X0, Z0, W, H, KIND, LOW, HGT, TOP, WET, RUN, OWN, LOWS, OPS, WEEDS, TREES, CHESTS, BOATS, SPAWN, GROVE, WATERS } from './data.js';
const T = 112, log = (...a) => console.warn('[B]', ...a), wait = t => new Promise(r => system.runTimeout(r, t)), SEA = 62;
const sweep = {}; let dim; const perms = new Map();
const perm = (id, st) => { const k = id + (st ? JSON.stringify(st) : ''); let p = perms.get(k); if (!p) perms.set(k, p = BlockPermutation.resolve('minecraft:' + id, st)); return p; };
const SOFT = /leaves|_log|vine|grass$|fern|flower|bush|plant|mushroom|snow_layer|sapling|bamboo|tulip|dandelion|poppy|bluet|orchid|allium|daisy|cornflower|lily|bee_nest|sugar|reeds|litter|_wood|petals|bell|peony|lilac|water|kelp|ice$|air$|rose|sunflower|moss_carpet/;
const height = (x, z) => HGT[z].charCodeAt(x) - 40 + 36, wetAt = (x, z) => { const c = WET[z].charCodeAt(x) - 32; return c ? c - 8 + 36 : 0; };
const run = job => new Promise((ok, no) => system.runJob((function* () { try { yield* job; ok(undefined); } catch (e) { no(e); } })()));
/** Is any of the ground in this square ours? */
const busy = (x, z) => { for (let k = z; k < Math.min(H, z + T); k++) if (/[^0]/.test(OWN[k].slice(x, x + T))) return true; return false; };
/** Loads one square after another, three at a time (300 ticking chunks is the limit), and does `job(x, z, x1, z1)` in each. */
async function tiles(name, job) {
  if (name !== STAGE) return;                                                  // one stage to a server run, see build.py
  const t0 = Date.now(), list = []; for (let z = 0; z < H; z += T) for (let x = 0; x < W; x += T) if (busy(x, z)) list.push([x, z]); let n = 0;
  await Promise.all([1, 2, 3].map(async () => { while (list.length) {
    let id = `${name}${list.length}`; const t1 = Date.now(), [x, z] = list.shift(), x1 = Math.min(W, x + T) - 1, z1 = Math.min(H, z + T) - 1, ask = id => world.tickingAreaManager.createTickingArea(id, { dimension: dim, from: { x: X0 + x - 8, y: 0, z: Z0 + z - 8 }, to: { x: X0 + x1 + 8, y: 0, z: Z0 + z1 + 8 } }).catch(e => log('area', id, e.message)); await Promise.race([wait(300), ask(id)]);       // now and then the promise never settles, so go by the blocks below
    for (let i = 0; i < 3000; i++) { let ok = true; for (let a = -8; a <= T + 8 && ok; a += 16) for (let b = -8; b <= T + 8 && ok; b += 16) try { ok = !!dim.getBlock({ x: X0 + Math.min(x + a, x1 + 8), y: 64, z: Z0 + Math.min(z + b, z1 + 8) }); } catch { ok = false; } if (ok) break; if (i % 60 === 59) { log('asking again for', x, z); try { world.tickingAreaManager.removeTickingArea(id); } catch { } await wait(10); id += '_'; ask(id); } await wait(5); }
    const t2 = Date.now(); await wait(name === 'ground' ? 10 : 4); await run(job(x, z, x1, z1)); if (name === 'water') await wait(60); world.tickingAreaManager.removeTickingArea(id); n++; if (n % 6 === 1) log(name, n, 'load', t2 - t1, 'ms, work', Date.now() - t2, 'ms');
  } })); log(name, n, 'squares', Math.round((Date.now() - t0) / 1000), 's');
}
/** Fills columns that lie side by side in one go: `want(x)` gives [low, high, block] or nothing. */
function* rows(x, z, x1, z1, want) {
  let n = 0; for (let k = z; k <= z1; k++) { let from = x, was; for (let i = x; i <= x1 + 1; i++) { const w = i <= x1 ? want(i, k) : undefined, key = w && w[1] >= w[0] ? w[0] + ',' + w[1] + ',' + w[2] : undefined; if (key === was?.key) continue;
    if (was) for (let tries = 0; ; tries++) try { dim.fillBlocks(new BlockVolume({ x: X0 + from, y: was.w[0], z: Z0 + k }, { x: X0 + i - 1, y: was.w[1], z: Z0 + k }), perm(was.w[2])); break; } catch (e) { if (tries > 4000 || !/unloaded/i.test(String(e))) throw e; if (tries === 0) log('waiting for', X0 + from, Z0 + k); yield; } from = i; was = key ? { key, w } : undefined; if (++n % 30 === 0) yield; } }
}
function* ground(x, z, x1, z1) {
  const w = x1 - x + 1, top = new Int16Array(w * (z1 - z + 1)), soil = new Int16Array(top.length), wet = new Uint8Array(top.length), at = (i, k) => i - x + w * (k - z); let n = 0;
  for (let k = z; k <= z1; k++) for (let i = x; i <= x1; i++) { let b = dim.getTopmostBlock({ x: X0 + i, z: Z0 + k }); const p = at(i, k); top[p] = b?.y ?? 62; if (OWN[k].charCodeAt(i) < 80) { let m = 0; while (b && SOFT.test(b.typeId) && m++ < 50) b = b.below(); soil[p] = b?.y ?? 60; wet[p] = b?.above()?.isLiquid ? 1 : 0; } if (++n % 200 === 0) yield; }
  const final = (i, k) => { const o = (OWN[k].charCodeAt(i) - 48) / 32, h = height(i, k), p = at(i, k); if (o >= 1) return h; return Math.round(h * o + soil[p] * (1 - o)); };
  const h = new Int16Array(top.length), wl = new Int16Array(top.length); for (let k = z; k <= z1; k++) for (let i = x; i <= x1; i++) { const p = at(i, k); h[p] = final(i, k); wl[p] = wetAt(i, k) || (h[p] < SEA && OWN[k].charCodeAt(i) < 80 ? SEA : 0); }
  const lid = Math.max(96, ...top) + 10;                                       // tree crowns are not counted as the top, so clear well above
  const same = (i, k) => OWN[k].charCodeAt(i) === 48;                          // the very edge stays as it is
  yield* rows(x, z, x1, z1, (i, k) => { if (same(i, k)) return; const p = at(i, k), a = Math.max(h[p], wl[p]) + 1; return [a, lid, 'air']; });
  yield* rows(x, z, x1, z1, (i, k) => { if (same(i, k)) return; const p = at(i, k); return [wl[p] ? h[p] - 6 : Math.min(h[p] - 6, 57), h[p] - 4, 'stone']; });
  yield* rows(x, z, x1, z1, (i, k) => { if (same(i, k)) return; const p = at(i, k), s = KIND[TOP[k].charCodeAt(i) - 48]; return [h[p] - 3, h[p] - 1, /stone|andesite/.test(s) ? 'stone' : wl[p] ? 'gravel' : 'dirt']; });
  yield* rows(x, z, x1, z1, (i, k) => { if (same(i, k)) return; const p = at(i, k); let s = KIND[TOP[k].charCodeAt(i) - 48]; if (wl[p] && s === 'grass_block') s = 'dirt'; return [h[p], h[p], s]; });
  yield* rows(x, z, x1, z1, (i, k) => { if (same(i, k)) return; const p = at(i, k); return wl[p] ? [h[p] + 1, wl[p], 'air'] : undefined; });
}
const water = { want: undefined };
const inside = (x, z, x1, z1) => p => p[0] >= X0 + x && p[0] <= X0 + x1 && p[2] >= Z0 + z && p[2] <= Z0 + z1;
function* green(x, z, x1, z1) {
  const here = inside(x, z, x1, z1); let n = 0, missed = 0;
  const NAMES = { spruce: ['spruce_tree_feature'], pine: ['pine_tree_feature'], big: ['mega_spruce_tree_feature', 'spruce_tree_feature'], oak: ['oak_tree_feature'], birch: ['birch_tree_feature'], fancy: ['fancy_oak_tree_feature', 'oak_tree_feature'] };
  for (const [a, y, b, kind] of TREES.filter(here)) { let g = dim.getTopmostBlock({ x: a, z: b }); if (!g || !/grass_block|podzol|dirt/.test(g.typeId)) { missed++; continue; } let ok = false; for (const f of NAMES[kind]) { try { ok = dim.placeFeature('minecraft:' + f, { x: a, y: g.y + 1, z: b }); } catch (e) { if (!green.said) { green.said = 1; log('tree', f, e.message); } } if (ok) break; } if (!ok) missed++; green.n = (green.n ?? 0) + (ok ? 1 : 0); if (++n % 4 === 0) yield; }
  for (const [name, list] of Object.entries(GROVE)) {                          // mangroves and boulders, block by block; roots under water hold water
    const [id, bit] = name.split(':'), p = perm(id, id === 'mangrove_leaves' ? { persistent_bit: true } : id === 'vine' ? { vine_direction_bits: +bit } : /_(log|wood)$/.test(id) ? { pillar_axis: 'y' } : undefined);
    for (let i = 0; i < list.length; i += 3) { const x_ = list[i], y = list[i + 1], z_ = list[i + 2]; if (!here([x_, y, z_])) continue; const c = dim.getBlock({ x: x_, y, z: z_ }); if (!c || !(c.isAir || c.isLiquid || SOFT.test(c.typeId))) { green.kept = (green.kept ?? 0) + 1; continue; } const wet = c.isLiquid; if (wet && /leaves|vine/.test(id)) continue; c.setPermutation(p); if (wet && id === 'mangrove_roots') c.setWaterlogged(true); if (++n % 60 === 0) yield; }
  }
  for (const [a, y, b, many, kind] of WEEDS.filter(here)) { const free = i => dim.getBlock({ x: a, y: y + i, z: b })?.typeId === 'minecraft:water', put = (i, p) => dim.getBlock({ x: a, y: y + i, z: b }).setPermutation(p);
    if (kind === 'waterlily') { const c = dim.getBlock({ x: a, y, z: b }); if (c?.isAir && c.below()?.isLiquid) c.setPermutation(perm(kind)); }
    else if (kind === 'kelp') for (let i = 0; i < many && free(i); i++) put(i, perm('kelp', { kelp_age: 15 }));                            // stops under a branch
    else if (many === 2 && free(0) && free(1)) { put(0, perm(kind, { sea_grass_type: 'double_bot' })); put(1, perm(kind, { sea_grass_type: 'double_top' })); }
    else if (free(0)) put(0, perm(kind)); if (++n % 20 === 0) yield; }
  for (let k = z; k <= z1; k++) for (let i = x; i <= x1; i++) { const v = LOWS[k].charCodeAt(i) - 48; if (!v || OWN[k].charCodeAt(i) === 48) continue; const h = height(i, k); for (const y of OWN[k].charCodeAt(i) < 80 ? [h - 2, h - 1, h, h + 1] : [h]) { const g = dim.getBlock({ x: X0 + i, y, z: Z0 + k }), u = g?.above(); if (g && /grass_block|podzol/.test(g.typeId) && u?.isAir) { const id = LOW[v]; if (id === 'tall_grass') continue; u.setPermutation(perm(id)); break; } } if (++n % 40 === 0) yield; }
  green.missed = (green.missed ?? 0) + missed;
}
async function build() {
  dim = world.getDimension('overworld'); const r = world.gameRules; r.doMobSpawning = false; r.doDayLightCycle = false; r.randomTickSpeed = 0; r.doTileDrops = false; world.setTimeOfDay(1000);
  await tiles('ground', ground);
  await tiles('works', function* (x, z, x1, z1) {                              // clipped to the square, in order
    let n = 0; for (const [a, y, b, c, e, d, id, st] of OPS) { const p = Math.max(a, X0 + x), q = Math.min(c, X0 + x1), s = Math.max(b, Z0 + z), t = Math.min(d, Z0 + z1); if (p > q || s > t) continue; try { dim.fillBlocks(new BlockVolume({ x: p, y, z: s }, { x: q, y: e, z: t }), perm(id, Object.keys(st).length ? st : undefined)); } catch (err) { log('ERR', id, JSON.stringify(st), err.message); } if (++n % 20 === 0) yield; }
  });
  await tiles('water', function* (x, z, x1, z1) {                              // around what already stands in it
    const solid = new Map(); for (const o of OPS) if (o[6] !== 'air') for (let a = Math.max(o[0], X0 + x); a <= Math.min(o[3], X0 + x1); a++) for (let b = Math.max(o[2], Z0 + z); b <= Math.min(o[5], Z0 + z1); b++) { const k = (a - X0) + W * (b - Z0); if (!solid.has(k)) solid.set(k, 1); }
    const plain = []; for (const v of rows(x, z, x1, z1, (i, k) => solid.has(i + W * k) ? undefined : water.want(i, k))) yield v;
    for (const k of solid.keys()) { const i = k % W, j = Math.floor(k / W), w = water.want(i, j); if (!w) continue; for (let y = w[0]; y <= w[1]; y++) { const c = dim.getBlock({ x: X0 + i, y, z: Z0 + j }); if (c?.isAir) c.setPermutation(perm('water')); } plain.push(1); if (plain.length % 20 === 0) yield; }
  });
  await tiles('green', green); if (STAGE === 'green') log('trees', green.n, 'of', TREES.length, 'missed', green.missed, 'blocks in the way', green.kept ?? 0);
  await tiles('things', function* (x, z, x1, z1) {
    const here = inside(x, z, x1, z1); for (const [a, y, b] of CHESTS.filter(here)) { const box = dim.getBlock({ x: a, y, z: b })?.getComponent('minecraft:inventory')?.container; if (!box) { log('ERR no chest', a, y, b); continue; } [['rod', 1], ['net', 1], ['boat_item', 1], ['lure_popper', 16], ['lure_minnow', 16], ['lure_deep', 16], ['lure_grub', 16], ['lure_spoon', 16], ['lure_fly', 16], ['lure_jig', 16], ['lure_bug', 16], ['feed', 64], ['shiner_egg', 16], ['minnow_egg', 16], ['bluegill_egg_1', 16], ['peacock_egg_2', 16], ['dorado_egg_2', 16], ['mahseer_egg_2', 16], ['brown_egg_2', 16]].forEach(([id, n], i) => box.setItem(i, new ItemStack('bass:' + id, n))); }
    for (const [a, y, b, yaw] of BOATS.filter(p => here([Math.floor(p[0]), 0, Math.floor(p[2])]))) { const e = dim.spawnEntity('bass:boat', { x: a, y, z: b }, { initialRotation: yaw }); e.setRotation({ x: 0, y: yaw }); } yield;
      });
  await tiles('sweep', function* () { for (let i = 0; i < 60; i++) yield; for (const type of ['minecraft:item', 'minecraft:pillager']) for (const e of dim.getEntities({ type })) { sweep[type] = (sweep[type] ?? 0) + 1; const l = e.location; sweep[type + ' eg'] = `${e.getComponent('minecraft:item')?.itemStack.typeId ?? ''} ${l.x | 0} ${l.y | 0} ${l.z | 0}`; e.remove(); } }); if (STAGE !== 'sweep') return log('BUILT'); log('swept', JSON.stringify(sweep)); system.sendScriptEvent('bass:waters', JSON.stringify(WATERS)); await wait(5);                 // tells the add-on which fish belong in which water
  const [x, y, z] = SPAWN; world.setDefaultSpawnLocation({ x, y, z }); r.doMobSpawning = true; r.doDayLightCycle = true; r.randomTickSpeed = 1; r.doTileDrops = true; r.showCoordinates = false; r.spawnRadius = 0; log('BUILT');
}
const loose = (x, y, z) => { const b = dim.getBlock({ x, y, z }); return b && (b.isAir || (b.typeId === 'minecraft:flowing_water') || (b.isLiquid && b.permutation.getState('liquid_depth') !== 0)); };
water.want = (i, k) => { const o = OWN[k].charCodeAt(i), x = X0 + i, z = Z0 + k; if (RUN[k].charCodeAt(i) !== 48) return; const l = o === 48 ? 0 : wetAt(i, k); if (l) return [height(i, k) + 1, l, 'water']; if (o < 80) { let y = SEA; if (!loose(x, y, z)) return; const g = dim.getTopmostBlock({ x, z }); if (o === 48 && !g?.isLiquid) return; while (y > 40 && loose(x, y - 1, z)) y--; return [y, SEA, 'water']; } };
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => build().catch(e => log('CRASH', e, e.stack)), 20));
