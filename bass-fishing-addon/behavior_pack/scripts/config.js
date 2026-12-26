// Every number worth tuning lives here. Speeds are blocks per tick (20 ticks = 1 second).
export const ROD = 'bass:rod', FEED = 'bass:feed', FISH = 'bass:largemouth', LURE = 'bass:lure', CATCH = 'bass:catch_';
export const PER_SLOT = 5;                 // fish in one inventory slot

export const LURES = [
  { id: 'bass:lure_popper', name: '§cPopper§r', radius: 13, tip: 'ลอยผิวน้ำ กดเป็นจังหวะให้น้ำแตกดังป๊อป',
    speed: .15, day: .8, dim: 1.5, onPause: .055, onMove: .012, onFall: 0 },
  { id: 'bass:lure_minnow', name: '§bMinnow§r', radius: 12, tip: 'กดค้างให้ดำลงแล้วส่ายตัว ปล่อยให้ลอยนิ่งเป็นพัก ๆ',
    speed: .20, day: 1.15, dim: 1, onPause: .045, onMove: .022, onFall: 0 },
  { id: 'bass:lure_grub', name: '§aGrub§r', radius: 9, tip: 'ปล่อยให้จมถึงพื้น แล้วกดสั้น ๆ ให้กระโดดตามพื้น',
    speed: .14, day: 1, dim: 1, onPause: .020, onMove: .012, onFall: .055 },
];
export const CAST = { full: 20, min: .45, speed: 1.38, lift: .16, gravity: .045, maxLine: 40 };
export const BITE_WINDOW = 30;             // ticks to set the hook
export const FIGHT = {
  reel: [.27, .13],                        // toward you while the fish rests: small fish, big fish
  run: [.10, .20],                         // away from you while it runs
  rest: [34, 26], burst: [14, 34],         // length of each phase
  tire: [.0085, .0032],                    // strength lost per tick
  snapAfter: 12, slackAfter: 60,           // ticks at full / empty tension before the fish is gone
  tame: [1, .76],                          // it can be lifted out once its strength is below this
};
export const GROW = { perDay: .20, perMeal: .05, mealEvery: 600, adult: 25, breedEvery: 6000, inLove: 700, courting: 20, pondLimit: 24 };

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const strength = cm => clamp((cm - 22) / 43, 0, 1);                       // 0 small .. 1 trophy
export const drawnLength = cm => cm < 25 ? cm * .024 : .6 + (cm - 25) * .0175;   // blocks; same rule as the client entity
export const kilos = cm => 0.0000098 * cm ** 3.12;
export const handClass = cm => 1 + [31, 40, 50, 60, 70].filter(x => cm >= x).length;
export const label = f => `${f.cm.toFixed(1)} ซม. · ${kilos(f.cm).toFixed(2)} กก. ${f.sex ? '§d♀§r' : '§b♂§r'}`;
