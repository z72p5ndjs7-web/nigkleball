// Fish that the game's own spawn rules cannot place: groups of peacock bass, dorado and mahseer in the right country, and trout under cliffs.
import { world, system, ScriptEventSource, BlockVolume } from '@minecraft/server';
import { COLD, SPECIES, STOCK, HABIT, clamp, lerp, sizeOf } from './config.js';
import { add, column, dist, isWater, quietly, surfaceY } from './util.js';
import { dress, kindOf, near, wildFish } from './fish.js';

const between = range => lerp(range[0], range[1], Math.random());
/** The top water block of this column, open to the sky or under the crowns of trees. */
const topWater = (dim, x, z) => quietly(() => { let b = dim.getTopmostBlock({ x, z }); for (let i = 0; b && i < 26 && (b.isAir || /leaves|vine|_log|_wood|_roots|propagule|lily/.test(b.typeId)) && !b.isWaterlogged; i++) b = b.below(); const p = b && { x, y: b.y + (b.isLiquid || b.isWaterlogged ? .5 : 1), z }; return p && isWater(dim, p) ? { x, y: Math.floor(surfaceY(dim, p)), z } : undefined; });
const tagged = (biome, tags) => !!biome && tags.some(t => biome.hasTags([t]));
const biomeAt = (dim, p) => quietly(() => dim.getBiome(p));
/** Is the country round this water of one of these sorts? Rivers have a biome of their own, so look past the banks. */
function country(dim, c, tags) {
  if (tagged(biomeAt(dim, c), tags)) return true; let n = 0;
  for (const r of [14, 26, 40]) for (let k = 0; k < 6; k++) if (tagged(biomeAt(dim, { x: c.x + Math.cos(k * 1.047 + r) * r, y: c.y + 2, z: c.z + Math.sin(k * 1.047 + r) * r }), tags)) n++;
  return n > 1;
}
/** Of sixteen spots within seven blocks, how many are water. */
function width(dim, at) { let n = 0; for (let k = 0; k < 16; k++) if (isWater(dim, { x: at.x + Math.cos(k * .3927) * (k % 2 ? 3.5 : 7), y: at.y, z: at.z + Math.sin(k * .3927) * (k % 2 ? 3.5 : 7) })) n++; return n; }
const STONE = ['minecraft:stone', 'minecraft:cobblestone', 'minecraft:mossy_cobblestone', 'minecraft:andesite', 'minecraft:granite', 'minecraft:diorite', 'minecraft:deepslate', 'minecraft:tuff', 'minecraft:calcite'];
const stones = (dim, c, low, high, least) => quietly(() => { let n = 0; for (const _ of dim.getBlocks(new BlockVolume({ x: c.x - 4, y: c.y + low, z: c.z - 4 }, { x: c.x + 4, y: c.y + high, z: c.z + 4 }), { includeTypes: STONE }, true).getBlockLocationIterator()) if (++n >= least) return true; return false; }) ?? false;
/** A wall of rock within four blocks that rises out of the water and goes straight down into it. Boulders on the bottom are no cliff. */
const underCliff = (dim, c) => stones(dim, c, -2, 0, 18) && stones(dim, c, 3, 6, 12);

// A map can say which fish belong in a stretch of its water, whatever the country: [[x0, z0, x1, z1, ['pb', ...]], ...]. The lake map does, once, when it is built.
const KEY = 'bass:waters'; let waters;
const belongs = (c, S) => { waters ??= quietly(() => JSON.parse(String(world.getDynamicProperty(KEY) ?? '[]'))) ?? []; return waters.some(([x0, z0, x1, z1, kinds]) => c.x >= x0 && c.x <= x1 && c.z >= z0 && c.z <= z1 && kinds.some(k => k === S.kind || S.also?.includes(k))); };
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceType }) => { if (id === KEY && sourceType === ScriptEventSource.Server) { world.setDynamicProperty(KEY, message); waters = undefined; } }, { namespaces: ['bass'] });

function settle(dim, p, S) {
  const mates = near(dim, p, STOCK.to + 18).filter(f => kindOf(f) === S.kind); if (mates.length > S.group[1] * (S.most - (belongs(p, S) ? 0 : 1))) return;
  for (let i = 0; i < STOCK.tries; i++) {
    const a = Math.random() * 6.283, r = between([STOCK.from, STOCK.to]), c = topWater(dim, Math.floor(p.x + Math.cos(a) * r), Math.floor(p.z + Math.sin(a) * r)); if (!c || mates.some(f => dist(f.location, c) < 14)) continue;
    const at = { x: c.x + .5, y: c.y + .5, z: c.z + .5 }, depth = column(dim, at)?.depth ?? 0; if (depth < S.deep) continue; const biome = biomeAt(dim, c); if (!biome || biome.hasTags(['ocean'])) continue;
    const here = belongs(c, S); if (S.mild && biome.hasTags([COLD]) || S.cliff && (biome.hasTags(['spawns_warm_variant_farm_animals']) || !underCliff(dim, c)) || S.near && !here && !country(dim, c, S.near)) continue; const wide = width(dim, at); if (wide < (S.wide ?? 3) || S.river && !here && !biome.hasTags(['river']) && wide > 11) continue;
    const h = HABIT[S.kind], low = h.hugs ? Math.max(0, depth - .9) : lerp(h.level[0], h.level[1], .5) * clamp(depth - .6, 0, h.reach), first = wildFish(S.kind), class_ = h.pack?.[sizeOf(S.kind, first.cm)];
    // in mild country only a couple of trout under a cliff; whole schools in the cold, and in the lake map
    for (let k = Math.min(Math.round(between(S.group)), class_ ?? 99, S.cliff && !waters?.length && !biome.hasTags([COLD]) ? 2 : 99), n = 0; k > 0; k--, n++) {
      let d = n ? wildFish(S.kind) : first; for (let j = 0; j < 12 && h.pack?.[sizeOf(S.kind, d.cm)] !== class_; j++) d = wildFish(S.kind);                     // a school is of fish that keep together
      const q = add(at, { x: Math.random() * 1.8 - .9, y: .2 - low, z: Math.random() * 1.8 - .9 }), f = quietly(() => dim.spawnEntity(/** @type {any} */ (SPECIES[S.kind].type), isWater(dim, q) ? q : at)); if (f) dress(f, d);
    }
    return;
  }
}
let turn = 0;
system.runInterval(() => {                    // one kind at a time, so that no tick has much to do
  const S = STOCK.kinds[turn++ % STOCK.kinds.length]; if (!world.gameRules.doMobSpawning) return;
  for (const player of world.getAllPlayers()) if (player.dimension.id === 'minecraft:overworld') settle(player.dimension, player.location, S);
}, Math.ceil(STOCK.every / STOCK.kinds.length));
