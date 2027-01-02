// How koi live together. They spread out over a square of 7 by 7 blocks, each on its own round; one time in five they circle there as a school.
// Now and then one goes down to feed off the bottom. After a while of random length they gather, and the whole school moves to another part of the pond.
// Nothing in this file knows about the game, so the preview page runs the very same code.
// Distances are in blocks, times in ticks (20 a second), and turns in degrees the way Minecraft counts them.

export const RULES = {
  area: 3.5,                                                                   // half the side of the 7 by 7 square
  stay: [500, 1500],                                                           // how long they keep to one spot
  circle: 1 / 5,                                                               // how often they spend that time circling as a school; otherwise they spread out
  roam: { rest: .3, still: [30, 100], patience: [220, 440] },                  // spread out: how often a fish hangs still where it has come to, for how long, and how long it tries to get somewhere
  gather: { near: 1.2, late: 260 },                                            // before moving on they wait until they are this close together on average, or so many ticks
  reach: 20,                                                                   // how far off the next spot may be
  pace: .034, travel: .048, hurry: .09,                                        // blocks a tick: circling, moving on, racing for food
  most: 24,                                                                    // fish in one school
  graze: { every: 300, chance: .06, rounds: [1, 2], deep: 6, together: 2 },    // every 300 ticks each fish has this small chance of a turn at the bottom
  shy: { near: .6, pace: .1, time: [14, 26] },                                 // from a person in the water this close to its side a fish darts off, for about a second
  up: 1 / 8,                                                                   // how often a fish that picks a new depth comes right up under the surface
  ripple: { near: .25, deep: .06, fry: .14, grown: .88 },                      // the water stirs above a fish no deeper than this (grown: anywhere in the top block). Chance a second, at the surface and at the deepest
  food: { far: 12, fill: 6, rest: 1200 },                                      // a fish is full after six pellets, and hungry again a minute later
};
export const SWIM = 0, FEED = 1, GRAZE = 2;                                    // what a fish is doing
/** A koi runs from .2 blocks long (fry) to 1.2 (grown); this is its length after one more pellet, some forty of them from fry to grown. */
export const SMALL = .2, GROWN = 1.2, grown = len => Math.min(GROWN, len + (len < .7 ? .03 : .022));
const GULPS = [9, 21, 32, 47, 58, 69, 84], GULP_ROUND = 96, SIPS = [25, 35, 44, 58, 67, 82, 91], SIP_ROUND = 192;        // when the mouth closes, in the two feeding animations
/** From the fish's position to its mouth, and how far below the surface it hangs to feed, both per block of its length. */
const MOUTH = .404, UNDER = .3125, SNOUT = .27;

const RAD = Math.PI / 180;
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const yawOf = (dx, dz) => Math.atan2(-dx, dz) / RAD;
const key = (x, z) => Math.floor(x) + ',' + Math.floor(z);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The column of water a fish is in. Looked for a little above its belly, as it may rest right on the floor; but fry at the surface have air there. */
export const columnOf = (water, f) => water.column(f.x, f.y + .2, f.z) ?? water.column(f.x, f.y, f.z);
/** Every column of water joined to this one, as a map: key -> { x, z (its middle), clear (how many columns to the bank) }.
 *  A generator, so that the looking can be spread over many ticks. */
export function* survey(water, at, reach = RULES.reach) {
  const top = columnOf(water, at)?.top; if (top === undefined) return undefined;
  const y = top - .5, first = { x: Math.floor(at.x) + .5, z: Math.floor(at.z) + .5, clear: 0 }, cells = new Map([[key(first.x, first.z), first]]), heap = [first], SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let n = 0; n < heap.length; n++) {
    for (const [i, j] of SIDES) { const c = { x: heap[n].x + i, z: heap[n].z + j, clear: 0 }, k = key(c.x, c.z); if (!cells.has(k) && far(c, first) <= reach && water.wet(c.x, y, c.z)) { cells.set(k, c); heap.push(c); } }
    if (n % 16 === 15) yield;
  }
  let ring = heap.filter(c => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (!cells.has(key(c.x + i, c.z + j))) return c.clear = 1; return false; });
  while (ring.length) { const next = []; for (const c of ring) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const o = cells.get(key(c.x + i, c.z + j)); if (o && !o.clear) { o.clear = c.clear + 1; next.push(o); } } ring = next; yield; }
  return { cells, top };
}

export class School {
  /** `water` answers wet(x, y, z) and column(x, y, z) -> { top, floor } or undefined. `on` may hold eat(fish, pellet, food) and sip(fish, x, y, z).
   *  `foods` is a list of { x, z, y, pellets: [{ x, z }] } that its owner keeps; of food with `fills` false they never have enough.
   *  `people` is a list of { x, y, z } for everyone who is in the water. */
  constructor(water, { on = {}, foods = [], people = [], random = Math.random } = {}) { Object.assign(this, { water, on, foods, people, random, fish: [], dir: random() < .5 ? -1 : 1, until: 0, flip: 0 }); }
  between([a, b]) { return lerp(a, b, this.random()); }

  /** A fish is any object with x, y, z, yaw and len. Its owner moves it by vx, vy, vz each tick and shows `act`. */
  add(f, t = 0) {
    Object.assign(f, { school: this, v: f.v ?? 0, spin: 0, vx: 0, vy: 0, vz: 0, act: SWIM, ring: .42 + .58 * Math.sqrt(this.random()), slot: this.random() * 2 - 1, lvl: this.random(), side: this.random() * 2 - 1, sway: this.random() * 6.28, beat: Math.floor(this.random() * 20),
      vary: t + this.between([200, 600]), think: t + this.between([0, RULES.graze.every]), spot: undefined, rest: 0, leave: 0, ease: 1, ate: f.ate ?? 0, full: f.full ?? 0, meal: undefined, bite: undefined, way: undefined, c: undefined, block: 0, dodge: 0, dart: 0 });
    this.fish.push(f);
  }
  drop(f) { const i = this.fish.indexOf(f); if (i >= 0) this.fish.splice(i, 1); if (f.school === this) f.school = undefined; }
  /** Is this spot in the water the school lives in? */
  holds(x, z) { return !!this.cells?.has(key(x, z)); }
  get middle() { let x = 0, y = 0, z = 0; const n = this.fish.length || 1; for (const f of this.fish) { x += f.x; y += f.y; z += f.z; } return { x: x / n, y: y / n, z: z / n }; }

  // ---------------------------------------------------------------- where to be
  /** Could a fish swim straight from a to b? */
  line(a, b, clear = 1) { const d = far(a, b), n = Math.ceil(d / .4); for (let i = 1; i <= n; i++) { const c = this.cells.get(key(lerp(a.x, b.x, i / n), lerp(a.z, b.z, i / n))); if (!c || c.clear < clear) return false; } return true; }
  /** The way from a to b as a list of corners, a block off the bank where there is room. */
  route(a, b) {
    for (const clear of [2, 1]) {
      const from = this.cells.get(key(a.x, a.z)), goal = this.cells.get(key(b.x, b.z)); if (!from || !goal) return undefined; const back = new Map([[from, from]]), heap = [from];
      for (let n = 0; n < heap.length && !back.has(goal); n++) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = this.cells.get(key(heap[n].x + i, heap[n].z + j)); if (c && !back.has(c) && (c.clear >= clear || c === goal)) { back.set(c, heap[n]); heap.push(c); } }
      if (!back.has(goal)) continue;
      const steps = [goal]; while (steps[0] !== from) steps.unshift(back.get(steps[0]));
      const way = []; let at = a; for (let i = 0; i < steps.length;) { let j = steps.length - 1; while (j > i && !this.line(at, steps[j], clear)) j--; way.push(at = steps[j]); i = j + 1; }
      return way;
    }
    return undefined;
  }
  /** Spread out or circle, for this stay. */
  mood() { this.loose = this.random() >= RULES.circle; for (const f of this.fish) { f.spot = undefined; f.rest = 0; } }
  /** Stay here for a while. */
  settle(spot, t) {
    this.home = { x: spot.x, z: spot.z }; this.way = undefined; this.until = t + this.between(RULES.stay); this.flip = t + this.between([500, 1400]); this.mood();
    // how far the water goes each way, within the square
    this.rim = [...Array(24)].map((_, k) => { const a = k * 15 * RAD; let r = .3; while (r < RULES.area - .45 && this.holds(this.home.x + Math.cos(a) * (r + .55), this.home.z + Math.sin(a) * (r + .55))) r += .15; return r; });
  }
  edge(a) { const k = ((a / RAD / 15) % 24 + 24) % 24, i = Math.floor(k); return lerp(this.rim[i % 24], this.rim[(i + 1) % 24], k - i); }
  /** Another open spot, a fair way off. Undefined where the pond has room for only one. */
  next() {
    const all = [...this.cells.values()], widest = all.reduce((n, c) => Math.max(n, c.clear), 0), from = this.home ?? this.middle; let best, top = -1;
    for (let i = 0; i < 80; i++) { const c = all[Math.floor(this.random() * all.length)], d = far(c, from); if (d < 4.5 || c.clear < Math.min(3, widest * .6)) continue; const s = Math.min(c.clear, 4) + Math.min(d, 12) * .1 + this.random() * 2; if (s > top) { top = s; best = c; } }
    return best;
  }
  move(t) {
    const to = this.next(), way = to && this.route(this.home ?? this.middle, to); if (!way) { this.until = t + this.between(RULES.stay); this.mood(); if (this.random() < .5) this.dir *= -1; return false; }
    this.way = [{ ...this.home }, ...way]; this.long = 0; for (let i = 1; i < this.way.length; i++) this.long += far(this.way[i - 1], this.way[i]);
    this.gone = Math.min(1, this.long); this.wait = t + RULES.gather.late; this.home = { x: to.x, z: to.z }; return true;
  }
  /** The point `s` blocks along the way, with its direction. */
  along(s) { let a = this.way[0], b = this.way[1]; for (let i = 1; i < this.way.length; i++) { a = this.way[i - 1]; b = this.way[i]; const d = far(a, b); if (s <= d || i === this.way.length - 1) { const k = clamp(s / (d || 1), 0, 1), n = d || 1; return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), dx: (b.x - a.x) / n, dz: (b.z - a.z) / n }; } s -= d; } return { ...a, dx: 0, dz: 1 }; }

  // ---------------------------------------------------------------- one tick
  tick(t) {
    if (!this.fish.length) return; const mid = this.middle;
    if (!this.look && (!this.cells || !this.way && t > this.until && !this.fish.some(f => f.act !== SWIM || f.bite))) { const f = this.fish.reduce((a, b) => far(a, mid) < far(b, mid) ? a : b); this.look = survey(this.water, f); }
    for (let i = 0; this.look && i < 3; i++) {
      const r = this.look.next(); if (!r.done) continue; this.look = undefined; if (!r.value) { this.until = t + 40; break; }
      const first = !this.cells; this.cells = r.value.cells; this.top = r.value.top;
      if (first || !this.home || !this.holds(this.home.x, this.home.z)) this.settle([...this.cells.values()].reduce((a, b) => Math.min(b.clear, 4) * 1.6 - far(b, mid) * .5 > Math.min(a.clear, 4) * 1.6 - far(a, mid) * .5 ? b : a), t); else this.move(t);
    }
    if (!this.cells || !this.home) { for (const f of this.fish) this.coast(f); return; }
    if (this.way && t < this.wait) { if (this.fish.reduce((d, f) => d + far(f, mid), 0) / this.fish.length < RULES.gather.near && far(mid, this.along(this.gone)) < 2.5) this.wait = 0; }
    else if (this.way) { const lag = far(mid, this.along(this.gone)); this.gone += RULES.travel * clamp(1.9 - lag * .4, .15, 1.05); if (this.gone >= this.long) this.settle(this.home, t); }
    else {
      if (t > this.flip) { this.flip = t + this.between([500, 1400]); this.dir *= -1; }
      let x = 0, z = 0, n = 0; for (const f of this.fish) if (f.act === SWIM && !f.meal && !f.bite) { const a = Math.atan2(f.z - this.home.z, f.x - this.home.x), k = n++ ? 1 : 2; x += Math.cos(a) * k; z += Math.sin(a) * k; } this.at = Math.atan2(z, x); this.wide = clamp(this.fish.length * .14, .3, 1.3);
    }
    for (const f of this.fish) {
      if (!f.c || t % 10 === f.beat % 10) f.c = columnOf(this.water, f) ?? f.c; if (!f.c) { this.coast(f); continue; }
      if (t > f.vary) { f.vary = t + this.between([200, 600]); f.lvl = this.random(); f.ring = .42 + .58 * Math.sqrt(this.random()); }
      if (t % 20 === f.beat) this.stir(f, t);
      if (this.startle(f, t) || this.dine(f, t) || this.graze(f, t)) continue;
      if (this.way) this.follow(f, t); else if (this.loose) this.roam(f, t); else this.circle(f, t);
    }
  }
  /** Where in the water this fish likes to swim: never more than three blocks down, so that it can be seen. */
  level(f) { if (f.lvl > 1 - RULES.up) return f.c.top - .04 - UNDER * f.len; const high = f.c.top - .42 - .1 * f.len, low = Math.max(f.c.floor + .12, f.c.top - 3); return low >= high ? Math.min(low, f.c.top - .4) : lerp(low, high, .2 + .8 * f.lvl); }
  /** A fish close under the surface shows on top: now and then a ring spreads there. */
  stir(f, t) {
    if (t < f.rest) return; const R = RULES.ripple, under = (f.c.top - f.y) / lerp(R.fry, R.grown, clamp((f.len - SMALL) / (GROWN - SMALL), 0, 1)); if (under >= 1 || this.random() > lerp(R.near, R.deep, Math.max(0, under))) return;
    const a = f.yaw * RAD; this.on.ripple?.(f, f.x - Math.sin(a) * .3 * f.len, f.z + Math.cos(a) * .3 * f.len);
  }
  circle(f, t) {
    const h = this.home, a = Math.atan2(f.z - h.z, f.x - h.x), r = f.ring * this.edge(a), b = a + this.dir * clamp(1.05 / Math.max(r, .6), .3, 1.15), q = f.ring * this.edge(b) + .12 * Math.sin(t * .011 + f.sway);
    const behind = wrap((this.at - a) / RAD) * RAD * this.dir + f.slot * this.wide, lost = far(f, h) - this.edge(a); if (lost > 1) return this.head(f, h, this.level(f), RULES.travel * clamp(.9 + lost * .12, 1, 1.5), t);
    this.swim(f, h.x + Math.cos(b) * q, this.level(f), h.z + Math.sin(b) * q, RULES.pace * (.66 + .34 * Math.min(1, r / 2.4)) * clamp(1 + .5 * behind, .6, 1.55), t);
  }
  /** Each for itself: from one place in the square to the next, away from the others, hanging still for a moment here and there. */
  roam(f, t) {
    if (t < f.rest) return this.coast(f);
    const there = f.spot && far(f, f.spot) < .35 + .35 * f.len;
    if (!f.spot || there || t > f.leave) {
      f.spot = this.place(f); f.ease = this.between([.6, 1.05]); f.leave = t + this.between(RULES.roam.patience);
      if (there && this.random() < RULES.roam.rest) { f.rest = t + this.between(RULES.roam.still); f.leave += f.rest - t; return this.coast(f); }
    }
    const lost = Math.max(Math.abs(f.x - this.home.x), Math.abs(f.z - this.home.z)) > RULES.area; this.head(f, f.spot, this.level(f), lost ? RULES.travel : RULES.pace * f.ease, t);
  }
  /** Somewhere in the square with room around it, rather ahead of the fish than behind it. */
  place(f) {
    const R = RULES.area - .55; let best = this.home, top = -1e9;
    for (let i = 0; i < 12; i++) {
      const c = { x: this.home.x + this.between([-R, R]), z: this.home.z + this.between([-R, R]) }, cell = this.cells.get(key(c.x, c.z)); if (!cell || !this.line(this.home, c)) continue;
      let room = 3; for (const o of this.fish) if (o !== f) room = Math.min(room, far(c, o.spot ?? o));
      const s = room * 1.5 + Math.min(cell.clear, 2) * .8 + Math.min(far(c, f), 2) * .6 - Math.abs(wrap(yawOf(c.x - f.x, c.z - f.z) - f.yaw)) / 180 + this.random() * .8; if (s > top) { top = s; best = c; }
    }
    return best;
  }
  follow(f, t) {
    const p = this.along(clamp(this.gone + .9 + f.slot * 1.1, 0, this.long)), s = f.side * 1.25 + .35 * Math.sin(t * .017 + f.sway), seat = { x: p.x - p.dz * s, z: p.z + p.dx * s }, to = this.holds(seat.x, seat.z) ? seat : p;
    this.head(f, to, this.level(f), RULES.travel * clamp(.62 + far(f, to) * .3, .62, 1.7), t);
  }
  /** Towards a spot, round corners where need be. */
  head(f, to, y, pace, t) {
    if (this.line(f, to)) f.way = undefined;
    else { if (!f.way || t > f.late) { f.way = this.route(f, to) ?? [to]; f.late = t + 80; } while (f.way.length > 1 && far(f.way[0], f) < .7) f.way.shift(); to = f.way[0]; }
    this.swim(f, to.x, y, to.z, pace, t);
  }
  /** One tick of swimming: turns build up and ease off, others are given room, and banks are turned away from. */
  swim(f, x, y, z, pace, t) {
    let dx = x - f.x, dz = z - f.z; const d = Math.hypot(dx, dz) || .01;
    for (const o of this.fish) if (o !== f) { const a = f.x - o.x, b = f.z - o.z, n = Math.hypot(a, b), room = .12 + .26 * (f.len + o.len); if (n < room && Math.abs(f.y - o.y) < .1 + .18 * (f.len + o.len)) { const k = (1 - n / room) * 1.1 * Math.min(1.2, d) / (n || .05); dx += a * k; dz += b * k; y += (f.y >= o.y ? .25 : -.25) * (1 - n / room); } }
    const off = wrap(yawOf(dx, dz) - f.yaw), N = lerp(7, 4, clamp(f.len / 1.2, 0, 1)) * clamp(pace / .05, 1, 1.7), long = .35 + .42 * f.len;
    if (t % 2 === f.beat % 2) {
      const open = turn => { const a = (f.yaw + turn) * RAD; for (let i = 1; i < 4; i++) if (!this.water.wet(f.x - Math.sin(a) * long * i / 3, f.y + .15, f.z + Math.cos(a) * long * i / 3)) return i - 1; return 3; };
      f.block = 3 - open(0); if (!f.block) f.dodge = 0; else if (!f.dodge) { const l = open(-55), r = open(55); f.dodge = l === r ? Math.sign(off) || 1 : r > l ? 1 : -1; }
    }
    f.spin = lerp(f.spin, f.block ? f.dodge * N * (.6 + .4 * f.block) : clamp(off * .12, -N, N), f.block ? .4 : .16); f.yaw = wrap(f.yaw + f.spin);
    f.v = lerp(f.v, pace * (f.block > 1 ? .5 : Math.max(.5, Math.cos(off * RAD))), .1); const a = f.yaw * RAD; f.vx = -Math.sin(a) * f.v; f.vz = Math.cos(a) * f.v; this.rise(f, y, .018 + f.v * .3);
  }
  rise(f, y, most) { const low = f.c.floor + .05, high = Math.max(low, f.c.top - Math.min(.3, UNDER * f.len)); f.vy = lerp(f.vy, clamp((clamp(y, low, high) - f.y) * .07, -most, most), .15); }
  /** Nothing to do yet: glide to a stop. */
  coast(f) { f.v *= .94; f.spin *= .9; f.yaw = wrap(f.yaw + f.spin); const a = f.yaw * RAD; f.vx = -Math.sin(a) * f.v; f.vz = Math.cos(a) * f.v; f.vy *= .9; }

  /** Darts a little way off from a person who wades right up to it. True while it is at that. */
  startle(f, t) {
    const S = RULES.shy; let near = S.near + .4 * f.len, by; for (const p of this.people) { const d = far(p, f); if (d < near && f.y > p.y - .6 && f.y < p.y + 2) { near = d; by = p; } }
    if (by) { f.dart = t + this.between(S.time); f.from = { x: by.x, z: by.z }; f.bite = f.meal = f.way = f.spot = undefined; f.rest = 0; f.act = SWIM; } else if (t >= f.dart) return false;
    let dx = f.x - f.from.x, dz = f.z - f.from.z, d = Math.hypot(dx, dz); if (d < .05) { dx = -Math.sin(f.yaw * RAD); dz = Math.cos(f.yaw * RAD); d = 1; }
    this.swim(f, f.x + dx / d * 2, this.level(f), f.z + dz / d * 2, S.pace, t); return true;
  }

  // ---------------------------------------------------------------- eating
  /** Goes for pellets on the surface. True while it is at that. */
  dine(f, t) {
    const done = () => { if (f.act === FEED) f.act = SWIM; f.bite = undefined; return false; };
    const wants = food => !food.gone && (t >= f.full || food.fills === false);
    if (f.meal || !this.foods.some(wants)) return f.bite || f.act === FEED ? done() : false;
    const a = f.yaw * RAD, reach = MOUTH * f.len, mouth = { x: f.x - Math.sin(a) * reach, z: f.z + Math.cos(a) * reach };
    if (!f.bite || f.bite.gone || !wants(f.bite.food) || t % 20 === f.beat && f.act !== FEED) {
      let best, top = 1e9; for (const food of this.foods) if (wants(food) && Math.abs(food.y - f.c.top) < 1 && far(food, f) < RULES.food.far && this.holds(food.x, food.z)) for (const p of food.pellets) { if (p.gone) continue; const w = far(p, mouth) + (p.by && p.by !== f && p.by.bite === p ? 1.2 : 0); if (w < top) { top = w; best = p; p.food = food; } }
      if (!best) return done(); f.bite = best; best.by = f;
    }
    const p = f.bite, gap = far(p, mouth), y = f.c.top - UNDER * f.len;
    if (f.act !== FEED) {
      if (gap < .16 + .12 * f.len && Math.abs(f.y - y) < .12 + .1 * f.len) { f.act = FEED; f.since = t; } else { const aside = Math.abs(wrap(yawOf(p.x - f.x, p.z - f.z) - f.yaw)), slow = gap < 1.2 + .5 * f.len ? 1 - .7 * clamp((aside - 35) / 40, 0, 1) : 1;          // close by but not ahead: nearly stop and turn to it, or it would circle it for ever
        this.head(f, p, y, clamp(.016 + gap * .06, .016, RULES.hurry) * slow, t); return true; }
    }
    if (GULPS.includes((t - f.since) % GULP_ROUND) && gap < .22 + .16 * f.len) { p.gone = true; this.on.eat?.(f, p, p.food); if (p.food.fills !== false && ++f.ate >= RULES.food.fill) { f.ate = 0; f.full = t + RULES.food.rest; } }
    if (gap > .7 + .5 * f.len) { f.act = SWIM; return true; }
    f.spin = lerp(f.spin, clamp(wrap(yawOf(p.x - f.x, p.z - f.z) - f.yaw) * .08, -2.6, 2.6), .2); f.yaw = wrap(f.yaw + f.spin); const ahead = (mouth.x - p.x) * Math.sin(a) - (mouth.z - p.z) * Math.cos(a);          // a pellet beside its cheek: it backs off a little while it turns, instead of going round and round
    f.v = lerp(f.v, clamp((ahead - .04) * .05, -.007, .016), .15); f.vx = -Math.sin(a) * f.v; f.vz = Math.cos(a) * f.v; this.rise(f, y, .03); return true;
  }
  /** Once in a while, down to the bottom to suck up a mouthful of mud and blow it out again. True while it is at that. */
  graze(f, t) {
    const G = RULES.graze;
    if (!f.meal) {
      if (t < f.think) return false; f.think = t + G.every; const deep = f.c.top - f.c.floor;
      if (this.way || t > this.until || this.random() > G.chance || deep > G.deep || f.block || this.fish.filter(o => o.meal).length >= G.together) return false;
      f.meal = { late: t + 300, last: SIP_ROUND * Math.round(this.between(G.rounds)) }; f.way = undefined;
    }
    const m = f.meal, a = f.yaw * RAD, high = f.y - f.c.floor;
    if (!m.at) {
      if (t > m.late) { f.meal = undefined; return false; }
      const open = this.water.wet(f.x - Math.sin(a) * (.4 + .5 * f.len), f.c.floor + .3, f.z + Math.cos(a) * (.4 + .5 * f.len)); f.v = lerp(f.v, open ? .016 : 0, .06); f.spin *= .9; f.yaw = wrap(f.yaw + f.spin); f.vx = -Math.sin(a) * f.v; f.vz = Math.cos(a) * f.v; f.vy = lerp(f.vy, clamp(-high * .12, -.045, -.012), .15);
      if (high < .07) { m.at = t; f.act = GRAZE; } return true;
    }
    const age = t - m.at; f.v = f.spin = f.vx = f.vz = 0; f.vy = high > .02 ? -.02 : 0;
    if (age >= m.last) { f.meal = undefined; f.act = SWIM; return false; }
    if (SIPS.includes(age % SIP_ROUND)) this.on.sip?.(f, f.x - Math.sin(a) * SNOUT * f.len, f.c.floor + .08, f.z + Math.cos(a) * SNOUT * f.len); return true;
  }
}
