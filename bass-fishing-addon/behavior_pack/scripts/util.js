import { system, MolangVariableMap } from '@minecraft/server';

export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
export const len = v => Math.hypot(v.x, v.y, v.z);
export const flat = v => Math.hypot(v.x, v.z);
export const dist = (a, b) => len(sub(a, b));
export const unit = (v, k = 1) => { const n = len(v) || 1; return { x: v.x / n * k, y: v.y / n * k, z: v.z / n * k }; };
export const clamp3 = (v, most) => { const n = len(v); return n > most ? unit(v, most) : v; };
const DEG = 180 / Math.PI;
export const yawOf = v => Math.atan2(-v.x, v.z) * DEG;
export const pitchOf = v => Math.atan2(-v.y, flat(v)) * DEG;
export const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;

/** Runs `f`, ignoring only the error a script gets when a chunk or entity has unloaded. */
export const quietly = f => { try { return f(); } catch { return undefined; } };
export const alive = e => !!e && e.isValid;
export const now = () => system.currentTick;

export function blockAt(dim, p) { return quietly(() => dim.getBlock(p)); }
export function isWater(dim, p) {
  const b = blockAt(dim, p);
  return !!b && (b.typeId === 'minecraft:water' || b.typeId === 'minecraft:flowing_water' || b.isWaterlogged);
}
/** Height of the water's surface above `p`, which must be in water. */
export function surfaceY(dim, p) {
  let y = Math.floor(p.y);
  for (let i = 0; i < 24 && isWater(dim, { x: p.x, y: y + 1, z: p.z }); i++) y++;
  return y + .88;
}
/** The water above and below `p`: height of the surface, of the floor, and the depth between. Undefined on dry ground. */
export function column(dim, p) {
  if (!isWater(dim, p)) return undefined;
  let y = Math.floor(p.y); for (let i = 0; i < 40 && isWater(dim, { x: p.x, y: y - 1, z: p.z }); i++) y--;
  const top = surfaceY(dim, p); return { top, floor: y, depth: top - y };
}
/** True when a fish could swim straight from a to b without leaving the water. */
export function waterBetween(dim, a, b) {
  const d = sub(b, a), n = Math.max(1, Math.ceil(len(d) / .6));
  for (let i = 1; i <= n; i++) {
    const p = add(a, d, i / n); if (i === n) p.y -= .15;
    if (!isWater(dim, p)) return false;
  }
  return true;
}
/** The spot a player is pointing at: in the water, or on the ground in front of the block they look at. */
export function aim(player, reach = 6) {
  const dim = player.dimension, hit = quietly(() => player.getBlockFromViewDirection({ includeLiquidBlocks: true, maxDistance: reach })), c = hit?.block.location;
  if (!hit || !c) return undefined;
  const middle = { x: c.x + .5, y: c.y + .3, z: c.z + .5 }; if (isWater(dim, middle)) return { p: middle, wet: true };
  const n = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] }[hit.face];
  const p = { x: middle.x + n[0], y: c.y + n[1] + .05, z: middle.z + n[2] }; return { p, wet: isWater(dim, p) };
}
/** Water the player is facing: what they look at, or else the nearest water in that direction. */
export function waterAhead(player, reach = 8) {
  const dim = player.dimension, hit = quietly(() => player.getBlockFromViewDirection({ includeLiquidBlocks: true, maxDistance: reach }));
  const c = hit?.block.location, seen = c && { x: c.x + .5, y: c.y + .5, z: c.z + .5 }; if (seen && isWater(dim, seen)) return seen;
  const v = player.getViewDirection(), n = flat(v) || 1, p = player.location;
  for (let d = 0; d <= reach - 1; d += .5) for (let y = 1; y > -6; y--) { const q = { x: Math.floor(p.x + v.x / n * d) + .5, y: Math.floor(p.y) + y + .5, z: Math.floor(p.z + v.z / n * d) + .5 }; if (isWater(dim, q)) return q; }
  return undefined;
}
export function setVelocity(e, v) { e.clearVelocity(); if (v.x || v.y || v.z) e.applyImpulse(v); }

/** Swims an entity along `v`, turning its body smoothly. */
export function steer(e, v, face = v, turn = 16) {
  setVelocity(e, v);
  if (len(face) < .01) return;
  const r = e.getRotation(), d = wrap(yawOf(face) - r.y);
  e.setRotation({ x: 0, y: wrap(r.y + Math.max(-turn, Math.min(turn, d))) });
}
export const sound = (dim, id, p, volume = 1, pitch = 1) => quietly(() => dim.playSound(id, p, { volume, pitch }));
export const puff = (dim, id, p) => quietly(() => dim.spawnParticle(id, p));
/** Water thrown up at the surface: drops and a spreading ring, `size` from .1 (a sip) to about 1.3 (a big fish crashing down). `loud`: how loud, 0 for silent. */
export function splash(dim, p, size = .5, loud = 0) {
  quietly(() => { const v = new MolangVariableMap(); v.setFloat('variable.size', size); dim.spawnParticle('bass:splash', p, v); dim.spawnParticle('bass:ring', { ...p, y: p.y + .04 }, v); });
  if (loud) sound(dim, 'random.splash', p, loud, 1.45 - .5 * Math.min(1, size));
}
export const ripple = (dim, p, size = .3) => quietly(() => { const v = new MolangVariableMap(); v.setFloat('variable.size', size); dim.spawnParticle('bass:ring', { ...p, y: p.y + .04 }, v); });
export const actionBar = (player, text) => quietly(() => player.onScreenDisplay.setActionBar(text));
