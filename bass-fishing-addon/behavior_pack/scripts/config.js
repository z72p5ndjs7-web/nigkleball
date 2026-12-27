// Every number worth tuning lives here. Speeds are blocks per tick (20 ticks = 1 second).
export const ROD = 'bass:rod', FEED = 'bass:feed', NET = 'bass:net', FISH = 'bass:largemouth', LURE = 'bass:lure', CATCH = 'bass:catch_', EGG = 'bass:egg_';
export const PER_SLOT = 5;                 // fish in one inventory slot

// The four sizes. `blocks` is the drawn length, `from` the cm at which a growing fish steps up to it,
// `wild` the cm range of new fish, `odds` how many of 100 wild fish are that size, and `dash` how fast it
// swims away from people, in blocks per tick (a walking player covers .22).
// tools/gen_pack.py reads `blocks` and `from` out of this list for the models.
export const SIZES = [
  { name: 'เล็ก', blocks: .2, from: 0, wild: [15, 22], odds: 62, dash: .15 },
  { name: 'กลาง', blocks: .4, from: 24, wild: [26, 36], odds: 30, dash: .24 },
  { name: 'ใหญ่', blocks: .8, from: 38, wild: [41, 51], odds: 7, dash: .36 },
  { name: 'ยักษ์', blocks: 1.0, from: 54, wild: [56, 68], odds: 1, dash: .50 },
];
// How close a person can come before fish bolt, in blocks. Fish after a lure or being fed do not mind.
export const FEAR = { moving: 5, still: 2.5, sneaking: 1.5 };
export const LURES = [
  { id: 'bass:lure_popper', name: '§cPopper§r', radius: 13, tip: 'ลอยผิวน้ำ กดเป็นจังหวะให้น้ำแตกดังป๊อป',
    speed: .15, day: .8, dim: 1.5, onPause: .055, onMove: .012, onFall: 0 },
  { id: 'bass:lure_minnow', name: '§bMinnow§r', radius: 12, tip: 'กดค้างให้ดำลงแล้วส่ายตัว ปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .20, day: 1.15, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_grub', name: '§aGrub§r', radius: 9, tip: 'ปล่อยให้จมถึงพื้น แล้วกดสั้น ๆ ให้กระโดดตามพื้น',
    speed: .14, day: 1, dim: 1, onPause: .020, onMove: .012, onFall: .055 },
];
export const CAST = { full: 20, min: .45, speed: 1.38, lift: .16, gravity: .045, maxLine: 40 };
// Hand net: reach in blocks, and how often a wild fish of each size is caught. Fish you raised never slip away.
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
export const sizeOf = cm => SIZES.findLastIndex(s => cm >= s.from);
export const kilos = cm => 0.0000098 * cm ** 3.12;
export const label = f => `${f.cm.toFixed(1)} ซม. · ${kilos(f.cm).toFixed(2)} กก. ${f.sex ? '§d♀§r' : '§b♂§r'}`;
