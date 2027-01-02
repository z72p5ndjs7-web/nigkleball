// Every number worth tuning lives here. Speeds are blocks per tick (20 ticks = 1 second).
export const ROD = 'bass:rod', FEED = 'bass:feed', NET = 'bass:net', LURE = 'bass:lure', FAMILY = 'bass_fish', COLD = 'spawns_cold_variant_farm_animals';
export const PER_SLOT = 5;                 // fish in one inventory slot
export const TWO_HANDS = 45;               // cm from which a fish is held level in both hands

// Every fish. Those marked `small` swim in schools (scripts/bait.js). In `sizes`, `blocks` is the drawn length, `from` the cm at which a growing fish steps up to it,
// `wild` the cm range of new fish, `odds` how many of 100 wild fish are that size, and `dash` how fast it
// swims away from people, in blocks per tick (a walking player covers .22).
// `likes` ranks the lures it goes for, 1 (best) to 4; lures may share a rank. `promise` is how big a raised fish may get: usual, lucky, rare.
// Optional: `adult` cm at which it breeds, `fry` cm of its young and `limit` how big those may get, `nibble` how much its largest size cares for full-size lures.
// `other` is how much it cares for lures not on its list, `jumpy` how often it leaps on the hook (others: .45).
// `live` is how much it cares for live bait where that differs from LIVE below.
// A fish is as long in the hand as it is in the water.
// tools/gen_pack.py reads this list for the entities, items and models.
export const SPECIES = {
  lb: { type: 'bass:largemouth', name: 'Largemouth Bass', model: 'largemouth_bass', moves: 'largemouth_bass', catch: 'bass:catch_', egg: 'bass:egg_', best: 'bass:best', heavy: 9.8e-6,
    likes: { minnow: 1, popper: 1, grub: 1, spoon: 3 }, live: { shiner: 1.45, bluegill: 1.45 }, promise: [[28, 37], [39, 52], [54, 68]], pace: .055,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 62, dash: .15 },
      { name: 'กลาง', blocks: .4, from: 24, wild: [26, 36], odds: 30, dash: .24 },
      { name: 'ใหญ่', blocks: .8, from: 38, wild: [41, 51], odds: 7, dash: .36 },
      { name: 'ยักษ์', blocks: 1.0, from: 54, wild: [56, 68], odds: 1, dash: .50 },
    ] },
  sb: { type: 'bass:smallmouth', name: 'Smallmouth Bass', model: 'smallmouth_bass', moves: 'largemouth_bass', catch: 'bass:smallmouth_catch_', egg: 'bass:smallmouth_egg_', best: 'bass:best_sb', heavy: 9.2e-6,
    likes: { grub: 1, minnow: 2, spoon: 2, popper: 4 }, live: { shiner: 1.45 }, promise: [[28, 38], [36, 44], [43, 56]], pace: .06,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 65, dash: .16 },
      { name: 'กลาง', blocks: .6, from: 25, wild: [28, 38], odds: 30, dash: .30 },
      { name: 'ใหญ่', blocks: .9, from: 41, wild: [43, 54], odds: 5, dash: .46 },
    ] },
  rt: { type: 'bass:trout', name: 'Rainbow Trout', model: 'rainbow_trout', moves: 'rainbow_trout', catch: 'bass:trout_catch_', egg: 'bass:trout_egg_', best: 'bass:best_rt', heavy: 6.2e-6,
    likes: { fly: 1, spoon: 1, bug: 2, minnow: 3 }, live: { worm: 1.1 }, promise: [[29, 40], [38, 48], [47, 66]], pace: .09,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 65, dash: .17 },
      { name: 'กลาง', blocks: .5, from: 25, wild: [28, 40], odds: 30, dash: .31 },
      { name: 'ใหญ่', blocks: .8, from: 44, wild: [47, 63], odds: 5, dash: .47 },
    ] },
  bt: { type: 'bass:brown_trout', name: 'Brown Trout', model: 'brown_trout', moves: 'brown_trout', catch: 'bass:brown_catch_', egg: 'bass:brown_egg_', best: 'bass:best_bt', heavy: 6.8e-6,
    likes: { minnow: 1, fly: 1, spoon: 2, grub: 3 }, live: { worm: 1.1 }, promise: [[29, 41], [40, 52], [52, 78]], pace: .08,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 65, dash: .17 },
      { name: 'กลาง', blocks: .5, from: 25, wild: [28, 41], odds: 30, dash: .30 },
      { name: 'ใหญ่', blocks: .8, from: 45, wild: [50, 74], odds: 5, dash: .50 },
    ] },
  pb: { type: 'bass:peacock', name: 'Peacock Bass', model: 'peacock_bass', moves: 'peacock_bass', catch: 'bass:peacock_catch_', egg: 'bass:peacock_egg_', best: 'bass:best_pb', heavy: 1.1e-5,
    likes: { popper: 1, minnow: 2, grub: 2, spoon: 2, fly: 3 }, live: { shiner: 1.45, bluegill: 1.45 }, other: .12, promise: [[36, 48], [50, 62], [62, 80]], pace: .055,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [20, 30], odds: 62, dash: .19 },
      { name: 'กลาง', blocks: .6, from: 33, wild: [36, 50], odds: 32, dash: .31 },
      { name: 'ใหญ่', blocks: 1.1, from: 54, wild: [58, 80], odds: 6, dash: .52 },
    ] },
  gd: { type: 'bass:dorado', name: 'Golden Dorado', model: 'golden_dorado', moves: 'golden_dorado', catch: 'bass:dorado_catch_', egg: 'bass:dorado_egg_', best: 'bass:best_gd', heavy: 1e-5,
    likes: { spoon: 1, popper: 1, minnow: 2, grub: 4 }, live: { shiner: 1.45 }, jumpy: .92, promise: [[40, 54], [56, 72], [72, 94]], pace: .10,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [22, 32], odds: 62, dash: .20 },
      { name: 'กลาง', blocks: .7, from: 36, wild: [40, 56], odds: 32, dash: .34 },
      { name: 'ใหญ่', blocks: 1.1, from: 61, wild: [65, 90], odds: 6, dash: .54 },
    ] },
  gm: { type: 'bass:mahseer', name: 'Golden Mahseer', model: 'golden_mahseer', moves: 'golden_mahseer', catch: 'bass:mahseer_catch_', egg: 'bass:mahseer_egg_', best: 'bass:best_gm', heavy: 7.5e-6,
    likes: { spoon: 1, grub: 1, popper: 2, minnow: 3 }, promise: [[38, 54], [58, 74], [78, 99]], pace: .09,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [20, 30], odds: 56, dash: .20 },
      { name: 'กลาง', blocks: .7, from: 34, wild: [38, 52], odds: 32, dash: .34 },
      { name: 'ใหญ่', blocks: .9, from: 56, wild: [60, 74], odds: 10, dash: .46 },
      { name: 'ยักษ์', blocks: 1.3, from: 77, wild: [82, 99], odds: 2, dash: .58 },
    ] },
  ar: { type: 'bass:arowana', name: 'Asian Arowana RTG', model: 'asian_arowana', moves: 'asian_arowana', catch: 'bass:arowana_catch_', egg: 'bass:arowana_egg_', best: 'bass:best_ar', heavy: 7e-6,
    likes: { popper: 1, minnow: 2, spoon: 2, fly: 2 }, jumpy: .7, promise: [[34, 48], [48, 62], [62, 84]], pace: .07,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [18, 28], odds: 62, dash: .20 },
      { name: 'กลาง', blocks: .6, from: 32, wild: [36, 50], odds: 32, dash: .32 },
      { name: 'ใหญ่', blocks: 1.0, from: 54, wild: [58, 80], odds: 6, dash: .50 },
    ] },
  bm: { type: 'bass:barramundi', name: 'Barramundi', model: 'barramundi', moves: 'barramundi', catch: 'bass:barramundi_catch_', egg: 'bass:barramundi_egg_', best: 'bass:best_bm', heavy: 7.8e-6,
    likes: { minnow: 1, grub: 1, popper: 2, spoon: 2 }, live: { shiner: 1.45, bluegill: 1.45 }, jumpy: .75, promise: [[42, 60], [60, 78], [78, 100]], pace: .055,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [20, 32], odds: 60, dash: .20 },
      { name: 'กลาง', blocks: .7, from: 36, wild: [42, 60], odds: 34, dash: .34 },
      { name: 'ใหญ่', blocks: 1.2, from: 66, wild: [74, 99], odds: 6, dash: .54 },
    ] },
  cp: { type: 'bass:carp', name: 'Common Carp', model: 'common_carp', moves: 'common_carp', catch: 'bass:carp_catch_', egg: 'bass:carp_egg_', best: 'bass:best_cp', heavy: 1.15e-5,
    likes: {}, live: { bread: 1.45, worm: 1.2, minnow: .35 }, other: 0, jumpy: .08, promise: [[40, 56], [56, 72], [74, 99]], pace: .05,
    sizes: [
      { name: 'เล็ก', blocks: .3, from: 0, wild: [20, 30], odds: 56, dash: .18 },
      { name: 'กลาง', blocks: .7, from: 35, wild: [40, 56], odds: 36, dash: .30 },
      { name: 'ใหญ่', blocks: 1.4, from: 62, wild: [70, 99], odds: 8, dash: .48 },
    ] },
  bg: { type: 'bass:bluegill', name: 'Bluegill', model: 'bluegill', moves: 'bluegill', catch: 'bass:bluegill_catch_', egg: 'bass:bluegill_egg_', best: 'bass:best_bg', heavy: 1.5e-5,
    likes: { jig: 1, bug: 2 }, live: { worm: 1.45, bread: 1 }, nibble: .07, promise: [[14, 19], [18, 23], [22, 29]], adult: 13, fry: [4, 6], limit: [13, 30], pace: .035,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [8, 12], odds: 60, dash: .17 },
      { name: 'กลาง', blocks: .35, from: 13, wild: [14, 19], odds: 32, dash: .22 },
      { name: 'ใหญ่', blocks: .5, from: 20.5, wild: [21, 28], odds: 8, dash: .28 },
    ] },
  shiner: { type: 'bass:shiner', name: 'Golden Shiner', model: 'golden_shiner', moves: 'baitfish', catch: 'bass:shiner_catch_', egg: 'bass:shiner_egg', best: 'bass:best_shiner', heavy: 8e-6, small: true,
    likes: { jig: 1, bug: 2 }, promise: [[9, 13], [9, 13], [9, 13]], pace: .035, sizes: [{ name: 'ปลาเล็ก', blocks: .17, from: 0, wild: [8, 13], odds: 1, dash: .24 }] },
  minnow: { type: 'bass:minnow', name: 'Minnow', model: 'baitfish_minnow', moves: 'baitfish', catch: 'bass:minnow_catch_', egg: 'bass:minnow_egg', best: 'bass:best_minnow', heavy: 8e-6, small: true,
    likes: { jig: 1, bug: 2 }, promise: [[6, 9], [6, 9], [6, 9]], pace: .04, sizes: [{ name: 'ปลาเล็ก', blocks: .15, from: 0, wild: [5, 9], odds: 1, dash: .24 }] },
};
// How much a fish wants a lure of the first, second, third and fourth rank, and any other lure.
export const TASTE = [1.35, 1, .7, .42], DISLIKE = .02;
// The same for live bait on a hook, unless the fish's own `live` says otherwise: what it likes, it likes a shade better than the best lure.
export const LIVE = { minnow: 1.45, worm: .8, shiner: .15, bluegill: .1, bread: .04 };
// A fish only takes a bait fish it can swallow: it must be this many times as long. So the bigger the bluegill on the hook, the bigger whatever comes for it.
export const GULP = 2.1;
// What can go on a hook. `kind` baits are fish off your own stringer, `cm` their usual length; one loaf of bread makes `uses` baits.
// `shape`: which bait the model of the hook shows (tools/gen_tackle.py).
export const BAITS = [
  { key: 'bread', food: 'bread', item: 'minecraft:bread', icon: 'textures/items/bread', name: 'ขนมปัง', shape: 1, uses: 4 },
  { key: 'worm', food: 'worm', item: 'bass:worm', icon: 'textures/items/bass_worm', name: 'หนอน', shape: 2, uses: 1 },
  { key: 'minnow', food: 'minnow', kind: 'minnow', size: 0, cm: 7, icon: 'textures/items/bass_minnow_catch', name: 'Minnow เป็น' },
  { key: 'shiner', food: 'shiner', kind: 'shiner', size: 0, cm: 10.5, icon: 'textures/items/bass_shiner_catch', name: 'Shiner เป็น' },
  { key: 'bg1', food: 'bluegill', kind: 'bg', size: 0, cm: 10, icon: 'textures/items/bass_bluegill_catch', name: 'Bluegill ตัวเล็ก' },
  { key: 'bg2', food: 'bluegill', kind: 'bg', size: 1, cm: 16.5, icon: 'textures/items/bass_bluegill_catch', name: 'Bluegill ตัวกลาง' },
  { key: 'bg3', food: 'bluegill', kind: 'bg', size: 2, cm: 24.5, icon: 'textures/items/bass_bluegill_catch', name: 'Bluegill ตัวใหญ่' },
];
// How deep the bait hangs under the float, in blocks; the last lies just off the bottom, wherever that is.
export const HANG = [{ deep: 1, name: '1 บล็อก' }, { deep: 2, name: '2 บล็อก' }, { deep: 4, name: '4 บล็อก' }, { deep: 99, name: 'หน้าดิน (ลอยเหนือพื้นนิดเดียว)' }];
export const WORMS = { odds: .15, most: 2 };   // how often digging earth turns up worms, and how many
// Every fish is this much slower to notice a lure and to take it than the figures below say. Lower is harder.
export const WARY = .88;
// Both bass: `cover` is how far they look for weeds, lily pads and posts, `weeds` how many plants within a 5 by 5
// patch count as plenty, `loop` how far they stray before circling back (2.4 each way = 5 by 5), `rest` how long they hang still.
export const HAUNT = { cover: 12, weeds: 4, loop: 2.4, rest: [120, 420], idle: [60, 220] };
// Bluegill: `pack` how many keep together at most, `deep` how far below the surface they go, `stray` how often they leave the cover for a turn.
// `packs` of `wild` fish turn up `from` to `to` blocks from a player, at most `most` packs at once.
export const BLUEGILL = { pack: 6, deep: 5, stray: .3, rest: [240, 640], wild: [3, 6], most: 2, from: 16, to: 38 };
// Game fish now and then run a smaller bluegill off: checked every second, `odds` for a hungry fish that sees one within `notice` blocks.
// It must be `bigger` times as long. Only wild bluegill of the smallest size are ever eaten, `success` of the time.
export const CHASE = { notice: 7, odds: .05, bigger: 2.2, success: .35, eaters: { lb: 1, sb: .7, rt: .3, bt: .4, pb: 1, gd: 1, gm: .2, bm: 1, ar: .4 } };
// How each kind lives. `roams`: never hangs still, always on the move, up the current where there is one. `level` is where it swims, from 0 at the surface to 1 at the
// bottom, in the top `reach` blocks of the water; `hugs` instead keeps it within that many blocks of the bottom. `depth` is the water it looks for: [at least, at most] blocks. `rock` and `wood` are how much it is drawn to stones and
// to timber (`roots` times that for mangrove roots, and with `high` only to wood that comes up to the surface), `weeds` to plants, `pads` to lily pads where that differs
// (0: not at all). `open`: tours the open water and only now and then calls at rocks or timber. `ease`: its everyday pace by size, as a share of `pace` (others: the bigger the quicker).
// `leaps` may be a number: that many times as long between leaps. `alone`: keeps that many blocks between its place and that of the next of its kind. `pack` is how many keep together at most, by size; `spread` how loosely, in blocks; `loose`: now and then one leaves its place and swims on by itself the same way as the rest. `bare`: what is left of its liking for timber where plants grow about it. `leaps`: jumps for the fun of it.
export const HABIT = {
  rt: { roams: true, level: [0, 1], reach: 2.8, depth: [0, 4], rock: .8, wood: 0, weeds: 0, leaps: true, pack: [8, 8, 8], spread: 2.1, loose: true },
  bt: { roams: true, level: [.55, 1], reach: 16, depth: [4, 16], rock: .95, wood: 1.1, bare: .25, weeds: 0, leaps: true, pack: [6, 6, 6], spread: 2.1, loose: true },
  gd: { roams: true, open: true, level: [.4, .65], reach: 12, depth: [3, 12], rock: 1.2, wood: .55, weeds: 0, pack: [10, 10, 10], spread: 1.9, leaps: 2, ease: [1.15, .95, .75] },
  gm: { roams: true, level: [.82, 1], reach: 40, depth: [2.4, 3.6], rock: 1.2, wood: .4, weeds: 0, pack: [20, 20, 20, 20], spread: 1.4 },
  ar: { roams: true, level: [0, .45], reach: 1.6, depth: [1.2, 5], rock: 0, wood: 1, high: true, weeds: .15, pads: 1.8, roots: 1.4, alone: 14, leaps: true, ease: [1.1, .85, .65] },
  bm: { level: [.25, 1], reach: 5, depth: [1.5, 7], rock: .95, wood: .7, weeds: 1.2, roots: 1.9, pack: [8, 8, 4], spread: 1.5 },
  cp: { roams: true, grazes: true, hugs: 1, depth: [1.6, 40], rock: 0, wood: 0, weeds: 0, pack: [5, 5, 5], spread: 1.7 },
  pb: { level: [.1, 1], reach: 3.4, depth: [1.5, 5], rock: 0, wood: 1, weeds: .45, roots: 1.35, pack: [5, 5, 5], spread: 1.2 },
};
// Rocky places: at least `least` stone faces in the water within a 5 by 5 patch.
// Carp rooting on the bottom: ticks between meals, how many rounds of the 192-tick animation a meal lasts, and the ticks in it at which mud is blown out.
export const GRAZE = { every: [260, 760], rounds: [1, 3], round: 192, sips: [25, 35, 44, 58, 67, 82, 91] };
export const ROCKS = { least: 5 };
// Fish that the game's own rules cannot place well turn up in groups, `from` to `to` blocks from a player, every `every` ticks at the most and never more than `most` groups about.
// `near`: tags of the country round the water, one is enough. `river`: only running or narrow water, or a river. `cliff`: only deep water under a wall of rock, outside the hot countries. `mild`: not in the cold, `wide`: open water, so many of 16 spots about.
// `also`: where a map says that one of these belongs (see scripts/stock.js), this one does too.
export const STOCK = { every: 220, tries: 20, from: 14, to: 38, kinds: [
  { kind: 'pb', near: ['jungle', 'mangrove_swamp', 'bamboo'], group: [2, 5], most: 2, deep: 1.4 },
  { kind: 'ar', near: ['jungle', 'mangrove_swamp'], also: ['pb'], group: [1, 1], most: 3, deep: 1.2 },
  { kind: 'bm', near: ['jungle', 'mangrove_swamp'], also: ['pb', 'gd'], group: [4, 8], most: 1, deep: 1.4 },
  { kind: 'cp', mild: true, wide: 13, group: [5, 5], most: 2, deep: 1.8 },
  { kind: 'gd', near: ['jungle', 'savanna', 'mangrove_swamp'], river: true, group: [4, 10], most: 1, deep: 1.4 },
  { kind: 'gm', near: ['extreme_hills', 'mountain', 'mountains', 'jungle'], river: true, group: [8, 20], most: 1, deep: 1.4 },
  { kind: 'bt', cliff: true, group: [3, 6], most: 1, deep: 5 },
  { kind: 'rt', cliff: true, group: [4, 8], most: 1, deep: 3 },
] };
// Trout: water they like, in blocks deep; ticks between leaps; how high a leap goes; and how cold lakes and streams are stocked: `least` is how many blocks of water, side by side, make one.
export const TROUT = { deep: 4, leap: [300, 1100], rise: .37, cold: { every: 300, tries: 90, from: 12, to: 42, least: 60, kinds: { rt: { group: [2, 4], most: 8 }, bt: { group: [2, 3], most: 6, deep: 3.6 }, sb: { group: [1, 1], most: 4, deep: 2.5 } } } };
// How close a person can come before fish bolt, in blocks. Fish after a lure or being fed do not mind.
// `ashore` holds for anyone out of the water: on the bank, a pier or a boat. The rest are for people in the water.
export const FEAR = { ashore: 1, moving: 5, still: 2.5, sneaking: 1.5 };
// The small fish. `school` how many swim together, `deep` how far down they like to be, `most` the deepest water they care for,
// `eaters` how keen each big fish is on them. A big fish hunts again after `appetite` ticks and catches one `success` of the time.
// Schools turn up `from` to `to` blocks from a player, at most `most` of them at once; `regrow`: ticks until a thinned wild school gains a fish.
export const BAIT = { dash: .24, notice: 10, appetite: [500, 1500], success: .55, regrow: 1200, spawn: { every: 160, tries: 40, from: 14, to: 38, most: 4 },
  kinds: {
    shiner: { school: [6, 9], deep: 1.8, most: 12, pace: .035, eaters: { lb: 1, sb: .6, rt: .4, bt: .6, pb: 1, gd: 1, gm: .3, bm: 1, ar: .5 } },
    minnow: { school: [7, 10], deep: .8, most: 3, pace: .04, eaters: { lb: .5, sb: 1, rt: 1, bt: 1, pb: .8, gd: 1, gm: .3, bm: 1, ar: 1 } },
  } };
// The boat, in blocks per tick (x 20 = per second) for each of its three speeds: drifting, slow, flat out.
// `gain` is how fast it picks up speed, `turn` how many degrees it comes round per tick, crawling and flat out.
export const BOAT_ITEM = 'bass:boat_item';
export const BOAT = { speed: [0, .25, .7], gain: [.01, .008, .010], glide: .006, brake: .016, reverse: .09, turn: [2.6, 1.5], drift: .012, flick: 14 };             // `flick`: ticks between two pushes of the stick that change speed
// Its live well: `room` fish. To be looked at, the tank is put up `up` blocks over the boat, `far` from the camera for the whole of it.
export const WELL = { room: 20, up: 24, far: 3.25, fov: 50, kilos: f => kilos(f.kind, f.cm) };
// `day` and `dim` (dusk to dawn) shift how well each works, but never so far that a fish's order of liking changes.
// `rig`: a hook that has to be baited (scripts/rig.js); `bite` is then how readily a fish that likes the bait takes it.
// `as`: liked exactly as much as that lure. `min`: fish shorter than this many cm cannot take it. `micro`: small enough for bluegill and the school fish, which leave the others alone.
export const LURES = [
  { id: 'bass:lure_popper', key: 'popper', name: '§cPopper§r', radius: 13, tip: 'ลอยผิวน้ำ กดเป็นจังหวะให้น้ำแตกดังป๊อป',
    speed: .15, day: .9, dim: 1.15, onPause: .055, onMove: .012, onFall: 0 },
  { id: 'bass:lure_minnow', key: 'minnow', name: '§bMinnow§r', radius: 12, tip: 'กดค้างให้ดำลงแล้วส่ายตัว ปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .20, day: 1.05, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_grub', key: 'grub', name: '§aJig§r', radius: 10, tip: 'ปลายางหัวจิ๊ก ปล่อยให้จมถึงพื้น แล้วกดสั้น ๆ ให้กระโดดตามพื้น',
    speed: .14, day: 1, dim: 1, onPause: .030, onMove: .014, onFall: .060 },
  { id: 'bass:lure_spoon', key: 'spoon', name: '§6Gold Spoon§r', radius: 13, tip: 'กดค้างดึงยาว ๆ ให้พลิกวาบ แล้วปล่อยให้ร่วงเป็นพัก ๆ',
    speed: .19, day: 1.1, dim: .9, onPause: .018, onMove: .030, onFall: .045 },
  { id: 'bass:lure_fly', key: 'fly', name: '§dFly§r', radius: 10, tip: 'ลอยบนผิวน้ำ ปล่อยให้นิ่งนาน ๆ แล้วกระตุกเบา ๆ',
    speed: .09, day: 1, dim: 1.1, onPause: .050, onMove: .012, onFall: 0 },
  { id: 'bass:lure_deep', key: 'deep', as: 'minnow', name: '§9Deep Minnow§r', radius: 12, tip: 'กดค้างให้ดำลงลึกถึง 8 บล็อก แล้วปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .17, day: 1.05, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_big', key: 'big', as: 'minnow', min: 35, name: '§4Large Minnow§r', radius: 14, tip: 'ตัวยาวสีแดง เฉพาะปลายาว 35 ซม. ขึ้นไป กดค้างให้ดำแล้วส่าย ปล่อยให้นิ่งเป็นพัก ๆ',
    speed: .20, day: 1.05, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_crank', key: 'crank', as: 'minnow', name: '§6Crankbait§r', radius: 13, tip: 'ตัวอ้วนสีส้ม กดค้างให้ดำลง 4 บล็อกแล้วดิ้นถี่ ปล่อยแล้วลอยขึ้น',
    speed: .18, day: 1.05, dim: 1, onPause: .030, onMove: .030, onFall: 0 },
  { id: 'bass:lure_jig', key: 'jig', micro: true, name: '§eMicro Jig§r', radius: 9, tip: 'เหยื่อจิ๋วสำหรับปลาเล็กกับ bluegill ปล่อยให้จมช้า ๆ แล้วกดสั้น ๆ',
    speed: .09, day: 1, dim: 1, onPause: .050, onMove: .020, onFall: .070 },
  { id: 'bass:lure_bug', key: 'bug', micro: true, name: '§6Small Fly§r', radius: 9, tip: 'แมลงจิ๋วลอยน้ำ สำหรับปลาเล็กกับ bluegill ปล่อยนิ่ง ๆ แล้วกระตุกเบา ๆ',
    speed: .07, day: 1, dim: 1.05, onPause: .055, onMove: .015, onFall: 0 },
  { id: 'bass:lure_hook', key: 'hook', rig: true, name: '§fตะขอ§r', radius: 12, tip: 'ไม่ถ่วงตะกั่ว ขนมปังลอยผิวน้ำ หนอนจมช้า ๆ ปลาเป็นว่ายไปมาเอง',
    speed: .13, day: 1, dim: 1, onFall: 0, bite: .035 },
  { id: 'bass:lure_sinker', key: 'sinker', rig: true, name: '§7ตะขอถ่วงตะกั่ว§r', radius: 12, tip: 'จมลงนอนพื้น วางนิ่ง ๆ รอปลาหน้าดิน',
    speed: .12, day: 1, dim: 1, onFall: 0, bite: .035 },
  { id: 'bass:lure_float', key: 'float', rig: true, name: '§cตะขอติดทุ่น§r', radius: 12, tip: 'ดูทุ่นไว้ ถ้าจมวูบให้กดทันที ถือชุดตะขอแล้วกดใช้เพื่อปรับความลึก',
    speed: .11, day: 1, dim: 1, onFall: 0, bite: .035 },
];
export const DIVE = { minnow: 2.4, big: 3, crank: 4, deep: 8 };  // how deep each runs, in blocks
export const CAST = { full: 20, min: .45, speed: 1.38, lift: .16, gravity: .045, maxLine: 40 };
// Hand net: reach in blocks, and how often a wild fish is caught, by its drawn length up to .3, .6, .9 blocks and beyond. Fish you raised never slip away.
// Carrying one also lands a hooked fish from `landing` blocks out instead of 2.6.
export const SCOOP = { reach: 4.5, width: 1.1, wild: [1, .9, .6, .35], landing: 4 };
export const BITE_WINDOW = 30;             // ticks to set the hook
export const JUMPY = .45;                     // how often a run starts with a leap
export const FIGHT = {
  reel: [.27, .13],                        // toward you while the fish rests: small fish, big fish
  run: [.10, .20],                         // away from you while it runs
  rest: [34, 26], burst: [14, 34],         // length of each phase
  tire: [.0085, .0032],                    // strength lost per tick
  snapAfter: 12, slackAfter: 60,           // ticks at full / empty tension before the fish is gone
  tame: [1, .76],                          // it can be lifted out once its strength is below this
};
export const GROW = { perDay: .20, perMeal: .05, mealEvery: 600, adult: 24, breedEvery: 6000, inLove: 700, courting: 20, pondLimit: 24 };

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const strength = cm => clamp((cm - 22) / 43, 0, 1);                       // 0 small .. 1 trophy
export const sizeOf = (kind, cm) => SPECIES[kind].sizes.findLastIndex(s => cm >= s.from);
/** The held-fish item for a fish: one for each size, and another of the same size for fish that take two hands. */
export const heldId = (kind, cm) => `${SPECIES[kind].catch}${sizeOf(kind, cm) + 1}${cm >= TWO_HANDS ? '_two' : ''}`;
export const blocksOf = (kind, cm) => SPECIES[kind].sizes[sizeOf(kind, cm)].blocks;
/** How keen this fish is on a lure, by the rank it gives it. */
export const taste = (kind, lure, cm) => cm < (lure.min ?? 0) ? 0 : lure.bait ? (lure.bait.cm && cm < lure.bait.cm * GULP ? 0 : SPECIES[kind].live?.[lure.bait.food] ?? LIVE[lure.bait.food]) : TASTE[SPECIES[kind].likes[lure.as ?? lure.key] - 1] ?? (kind === 'bg' || SPECIES[kind].small ? (kind === 'bg' && sizeOf(kind, cm) === SPECIES.bg.sizes.length - 1 ? SPECIES.bg.nibble : 0) : SPECIES[kind].other ?? DISLIKE);
export const kilos = (kind, cm) => SPECIES[kind].heavy * cm ** 3.12;
export const weigh = f => { const kg = kilos(f.kind, f.cm); return kg < .1 ? `${Math.max(1, Math.round(kg * 1000))} กรัม` : `${kg.toFixed(2)} กก.`; };
export const label = f => `${f.cm.toFixed(1)} ซม. · ${weigh(f)} ${f.sex ? '§d♀§r' : '§b♂§r'}`;
const ALL = Object.keys(SPECIES);
export const kindOfType = Object.fromEntries(ALL.map(k => [SPECIES[k].type, k]));
/** Species and size number (from 1) of a held-fish item or an egg, or undefined. The eggs of the small fish carry no number. */
export const readId = (id, what) => { const kind = id && ALL.find(k => id.startsWith(SPECIES[k][what])); return kind && { kind, size: parseInt(id.slice(SPECIES[kind][what].length)) || 1 }; };
