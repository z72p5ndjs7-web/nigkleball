// Every number worth tuning lives here. Speeds are blocks per tick (20 ticks = 1 second).
export const ROD = 'bass:rod', FEED = 'bass:feed', NET = 'bass:net', LURE = 'bass:lure', FAMILY = 'bass_fish', COLD = 'spawns_cold_variant_farm_animals';
export const PER_SLOT = 5;                 // fish in one inventory slot

// Every fish. The first four are the game fish; those marked `small` swim in schools (scripts/bait.js). In `sizes`, `blocks` is the drawn length, `from` the cm at which a growing fish steps up to it,
// `wild` the cm range of new fish, `odds` how many of 100 wild fish are that size, and `dash` how fast it
// swims away from people, in blocks per tick (a walking player covers .22).
// `likes` lists the lures it goes for, best first. `promise` is how big a raised fish may get: usual, lucky, rare.
// Optional: `adult` cm at which it breeds, `fry` cm of its young and `limit` how big those may get, `nibble` how much its largest size cares for full-size lures.
// tools/gen_pack.py reads this list for the entities, items and models.
export const SPECIES = {
  lb: { type: 'bass:largemouth', name: 'Largemouth Bass', model: 'largemouth_bass', moves: 'largemouth_bass', catch: 'bass:catch_', egg: 'bass:egg_', best: 'bass:best', heavy: 9.8e-6,
    likes: ['minnow', 'popper', 'grub', 'spoon'], promise: [[28, 37], [39, 52], [54, 68]], pace: .055,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 62, dash: .15 },
      { name: 'กลาง', blocks: .4, from: 24, wild: [26, 36], odds: 30, dash: .24 },
      { name: 'ใหญ่', blocks: .8, from: 38, wild: [41, 51], odds: 7, dash: .36 },
      { name: 'ยักษ์', blocks: 1.0, from: 54, wild: [56, 68], odds: 1, dash: .50 },
    ] },
  sb: { type: 'bass:smallmouth', name: 'Smallmouth Bass', model: 'smallmouth_bass', moves: 'largemouth_bass', catch: 'bass:smallmouth_catch_', egg: 'bass:smallmouth_egg_', best: 'bass:best_sb', heavy: 9.2e-6,
    likes: ['grub', 'minnow', 'spoon', 'popper'], promise: [[28, 38], [36, 44], [43, 56]], pace: .06,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 65, dash: .16 },
      { name: 'กลาง', blocks: .6, from: 25, wild: [28, 38], odds: 30, dash: .30 },
      { name: 'ใหญ่', blocks: .9, from: 41, wild: [43, 54], odds: 5, dash: .46 },
    ] },
  rt: { type: 'bass:trout', name: 'Rainbow Trout', model: 'rainbow_trout', moves: 'rainbow_trout', catch: 'bass:trout_catch_', egg: 'bass:trout_egg_', best: 'bass:best_rt', heavy: 6.2e-6,
    likes: ['fly', 'spoon', 'minnow'], promise: [[29, 40], [38, 48], [47, 66]], pace: .09,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 65, dash: .17 },
      { name: 'กลาง', blocks: .5, from: 25, wild: [28, 40], odds: 30, dash: .31 },
      { name: 'ใหญ่', blocks: .8, from: 44, wild: [47, 63], odds: 5, dash: .47 },
    ] },
  bg: { type: 'bass:bluegill', name: 'Bluegill', model: 'bluegill', moves: 'bluegill', catch: 'bass:bluegill_catch_', egg: 'bass:bluegill_egg_', best: 'bass:best_bg', heavy: 1.5e-5,
    likes: ['jig', 'bug'], nibble: .07, promise: [[14, 19], [18, 23], [22, 29]], adult: 13, fry: [4, 6], limit: [13, 30], pace: .035,
    sizes: [
      { name: 'เล็ก', blocks: .2, from: 0, wild: [8, 12], odds: 60, dash: .17 },
      { name: 'กลาง', blocks: .35, from: 13, wild: [14, 19], odds: 32, dash: .22 },
      { name: 'ใหญ่', blocks: .5, from: 20.5, wild: [21, 28], odds: 8, dash: .28 },
    ] },
  shiner: { type: 'bass:shiner', name: 'Golden Shiner', model: 'golden_shiner', moves: 'baitfish', catch: 'bass:shiner_catch_', egg: 'bass:shiner_egg', best: 'bass:best_shiner', heavy: 8e-6, small: true,
    likes: ['jig', 'bug'], promise: [[9, 13], [9, 13], [9, 13]], pace: .035, sizes: [{ name: 'ปลาเล็ก', blocks: .17, from: 0, wild: [8, 13], odds: 1, dash: .24 }] },
  minnow: { type: 'bass:minnow', name: 'Minnow', model: 'baitfish_minnow', moves: 'baitfish', catch: 'bass:minnow_catch_', egg: 'bass:minnow_egg', best: 'bass:best_minnow', heavy: 8e-6, small: true,
    likes: ['jig', 'bug'], promise: [[6, 9], [6, 9], [6, 9]], pace: .04, sizes: [{ name: 'ปลาเล็ก', blocks: .15, from: 0, wild: [5, 9], odds: 1, dash: .24 }] },
};
// How much a fish wants the first, second, third and fourth lure on its list, and any other lure.
export const TASTE = [1.35, 1, .7, .42], DISLIKE = .02;
// Both bass: `cover` is how far they look for weeds, lily pads and posts, `weeds` how many plants within a 5 by 5
// patch count as plenty, `loop` how far they stray before circling back (2.4 each way = 5 by 5), `rest` how long they hang still.
export const HAUNT = { cover: 12, weeds: 4, loop: 2.4, rest: [120, 420], idle: [60, 220] };
// Bluegill: `pack` how many keep together at most, `deep` how far below the surface they go, `stray` how often they leave the cover for a turn.
// `packs` of `wild` fish turn up `from` to `to` blocks from a player, at most `most` packs at once.
export const BLUEGILL = { pack: 6, deep: 5, stray: .3, rest: [240, 640], wild: [3, 6], most: 2, from: 16, to: 38 };
// Game fish now and then run a smaller bluegill off: checked every second, `odds` for a hungry fish that sees one within `notice` blocks.
// It must be `bigger` times as long. Only wild bluegill of the smallest size are ever eaten, `success` of the time.
export const CHASE = { notice: 7, odds: .05, bigger: 2.2, success: .35, eaters: { lb: 1, sb: .7, rt: .3 } };
// Trout: water they like, in blocks deep; ticks between leaps; how high a leap goes; and how the small cold ponds are stocked.
export const TROUT = { deep: 4, leap: [300, 1100], rise: .37, pond: { every: 300, tries: 90, from: 12, to: 42 } };
// How close a person can come before fish bolt, in blocks. Fish after a lure or being fed do not mind.
// `ashore` holds for anyone out of the water: on the bank, a pier or a boat. The rest are for people in the water.
export const FEAR = { ashore: 1, moving: 5, still: 2.5, sneaking: 1.5 };
// The small fish. `school` how many swim together, `deep` how far down they like to be, `most` the deepest water they care for,
// `eaters` how keen each big fish is on them. A big fish hunts again after `appetite` ticks and catches one `success` of the time.
// Schools turn up `from` to `to` blocks from a player, at most `most` of them at once; `regrow`: ticks until a thinned wild school gains a fish.
export const BAIT = { dash: .24, notice: 10, appetite: [500, 1500], success: .55, regrow: 1200, spawn: { every: 160, tries: 40, from: 14, to: 38, most: 4 },
  kinds: {
    shiner: { school: [6, 9], deep: 1.8, most: 12, pace: .035, eaters: { lb: 1, sb: .6, rt: .4 } },
    minnow: { school: [7, 10], deep: .8, most: 3, pace: .04, eaters: { lb: .5, sb: 1, rt: 1 } },
  } };
// The boat, in blocks per tick (x 20 = per second) for each of its three speeds: drifting, slow, flat out.
// `gain` is how fast it picks up speed, `turn` how many degrees it comes round per tick, crawling and flat out.
export const BOAT_ITEM = 'bass:boat_item';
export const BOAT = { speed: [0, .25, .7], gain: [.01, .008, .010], glide: .006, brake: .016, reverse: .09, turn: [2.6, 1.5], drift: .012, flick: 14 };             // `flick`: ticks between two pushes of the stick that change speed
// Its live well: `room` fish. To be looked at, the tank is put up `up` blocks over the boat, `far` from the camera for the whole of it.
export const WELL = { room: 20, up: 24, far: 3.25, fov: 50, kilos: f => kilos(f.kind, f.cm) };
// `day` and `dim` (dusk to dawn) shift how well each works, but never so far that a fish's order of liking changes.
// `as`: liked exactly as much as that lure. `micro`: small enough for bluegill and the school fish, which leave the others alone.
export const LURES = [
  { id: 'bass:lure_popper', key: 'popper', name: '§cPopper§r', radius: 13, tip: 'ลอยผิวน้ำ กดเป็นจังหวะให้น้ำแตกดังป๊อป',
    speed: .15, day: .9, dim: 1.15, onPause: .055, onMove: .012, onFall: 0 },
  { id: 'bass:lure_minnow', key: 'minnow', name: '§bMinnow§r', radius: 12, tip: 'กดค้างให้ดำลงแล้วส่ายตัว ปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .20, day: 1.05, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_grub', key: 'grub', name: '§aGrub§r', radius: 10, tip: 'ปล่อยให้จมถึงพื้น แล้วกดสั้น ๆ ให้กระโดดตามพื้น',
    speed: .14, day: 1, dim: 1, onPause: .030, onMove: .014, onFall: .060 },
  { id: 'bass:lure_spoon', key: 'spoon', name: '§6Gold Spoon§r', radius: 13, tip: 'กดค้างดึงยาว ๆ ให้พลิกวาบ แล้วปล่อยให้ร่วงเป็นพัก ๆ',
    speed: .19, day: 1.1, dim: .9, onPause: .018, onMove: .030, onFall: .045 },
  { id: 'bass:lure_fly', key: 'fly', name: '§dFly§r', radius: 10, tip: 'ลอยบนผิวน้ำ ปล่อยให้นิ่งนาน ๆ แล้วกระตุกเบา ๆ',
    speed: .09, day: 1, dim: 1.1, onPause: .050, onMove: .012, onFall: 0 },
  { id: 'bass:lure_deep', key: 'deep', as: 'minnow', name: '§9Deep Minnow§r', radius: 12, tip: 'กดค้างให้ดำลงลึกถึง 8 บล็อก แล้วปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .17, day: 1.05, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_jig', key: 'jig', micro: true, name: '§eMicro Jig§r', radius: 9, tip: 'เหยื่อจิ๋วสำหรับปลาเล็กกับ bluegill ปล่อยให้จมช้า ๆ แล้วกดสั้น ๆ',
    speed: .09, day: 1, dim: 1, onPause: .050, onMove: .020, onFall: .070 },
  { id: 'bass:lure_bug', key: 'bug', micro: true, name: '§6Small Fly§r', radius: 9, tip: 'แมลงจิ๋วลอยน้ำ สำหรับปลาเล็กกับ bluegill ปล่อยนิ่ง ๆ แล้วกระตุกเบา ๆ',
    speed: .07, day: 1, dim: 1.05, onPause: .055, onMove: .015, onFall: 0 },
];
export const DIVE = { minnow: 2.4, deep: 8 };  // how deep each runs, in blocks
export const CAST = { full: 20, min: .45, speed: 1.38, lift: .16, gravity: .045, maxLine: 40 };
// Hand net: reach in blocks, and how often a wild fish is caught, by its drawn length up to .3, .6, .9 blocks and beyond. Fish you raised never slip away.
// Carrying one also lands a hooked fish from `landing` blocks out instead of 2.6.
export const SCOOP = { reach: 4.5, width: 1.1, wild: [1, .9, .6, .35], landing: 4 };
export const BITE_WINDOW = 30;             // ticks to set the hook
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
export const blocksOf = (kind, cm) => SPECIES[kind].sizes[sizeOf(kind, cm)].blocks;
/** How keen this fish is on a lure, by the order it likes them. */
export const taste = (kind, lure, cm) => TASTE[SPECIES[kind].likes.indexOf(lure.as ?? lure.key)] ?? (kind === 'bg' || SPECIES[kind].small ? (kind === 'bg' && sizeOf(kind, cm) === SPECIES.bg.sizes.length - 1 ? SPECIES.bg.nibble : 0) : DISLIKE);
export const kilos = (kind, cm) => SPECIES[kind].heavy * cm ** 3.12;
export const weigh = f => { const kg = kilos(f.kind, f.cm); return kg < .1 ? `${Math.max(1, Math.round(kg * 1000))} กรัม` : `${kg.toFixed(2)} กก.`; };
export const label = f => `${f.cm.toFixed(1)} ซม. · ${weigh(f)} ${f.sex ? '§d♀§r' : '§b♂§r'}`;
const ALL = Object.keys(SPECIES);
export const kindOfType = Object.fromEntries(ALL.map(k => [SPECIES[k].type, k]));
/** Species and size number (from 1) of a held-fish item or an egg, or undefined. The eggs of the small fish carry no number. */
export const readId = (id, what) => { const kind = id && ALL.find(k => id.startsWith(SPECIES[k][what])); return kind && { kind, size: Number(id.slice(SPECIES[kind][what].length)) || 1 }; };
