'use strict';
const assert = require('assert');
require('../js/physics.js'); require('../js/game.js');
const { Game, Score } = globalThis.PB;
const mk = seed => { let s = seed * 48271 % 2147483647 || 1; return () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; };
const gauss = r => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.28318 * r());

// --- rules ---
{
  const s = new Score(11, 0);
  assert(s.right, 'starts on the right'); s.award(0); assert(!s.right && s.pts[0] === 1);
  s.award(1); assert.deepEqual(s.pts, [1, 0]); assert.equal(s.server, 1); assert(s.right, 'side follows the server\'s own score');
  s.pts = [10, 10]; s.server = 0; assert(!s.award(0).over, 'win by two'); assert(s.award(0).over);
}
/** A player with a given timing error (s) and typical swing speed. */
function play(mode, level, { skill = 0.05, seed = 1, minutes = 4, lag = 0.1, press = true, power = [3, 11], settings = {}, bias = 0.03 } = {}) {
  const r = mk(seed), g = new Game({ random: mk(seed + 99) }); Object.assign(g.settings, { level, to: 11 }, settings);
  const q = [], log = { hits: 0, whiff: 0, early: 0, late: 0, ends: {}, touches: [], types: {}, kmh: [], over: null, points: 0, offs: [], serve: {}, gaps: [], plans: 0, cant: 0 };
  let now = 100, taps = 0, idleSince = 0, lastPhase = '';
  const swingAt = (at, hint) => {
    const s = power[0] + (power[1] - power[0]) * r(), hand = hint === 'b' ? 1 : -1, az = (28 * hand + 22 * gauss(r)) / 57.3, el = (16 + 14 * gauss(r)) / 57.3;
    q.push({ due: at + lag, ev: { at, s, v: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], n: null, fwd: 0.8 } });
  };
  g.listen('plan', p => { log.plans++; if (!p.can) log.cant++; swingAt(p.real - g.bias + bias + skill * gauss(r), p.stroke); });
  g.listen('phase', p => { idleSince = now; if (p === 'serveArm') { if (log.served) log.gaps.push(now - log.served); log.served = 0; swingAt(now + 0.5, 'f'); } });
  g.listen('hit', e => { idleSince = now; if (e.human && mode === 'serve') log.served = now; if (e.human) { log.hits++; log.types[e.info.type] = (log.types[e.info.type] || 0) + 1; if (e.info.type !== 'serve') { log.kmh.push(e.info.kmh); log.offs.push(e.info.off); } } });
  g.listen('point', p => { log.points++; const k = (p.winner ? 'cpu ' : 'me ') + p.why; log.ends[k] = (log.ends[k] || 0) + 1; log.touches.push(p.touches); });
  g.listen('serveResult', e => { log.serve[e.why] = (log.serve[e.why] || 0) + 1; });
  g.listen('rallyResult', e => { const k = e.missed ? 'missed' : e.why; log.serve[k] = (log.serve[k] || 0) + 1; });
  g.listen('timing', e => { log[e.miss]++; });
  g.listen('whiff', () => log.whiff++);
  g.listen('over', e => { log.over = e; });
  g.lag = lag + 0.05; g.update(now); g.start(mode);
  const end = now + minutes * 60;
  while (now < end && !log.over) {
    now += 1 / 60 + (r() - 0.5) * 0.004;
    if (g.phase === 'serveTap' && press && now - idleSince > 0.6) { g.ready(); taps++; }
    while (q.length && q[0].due <= now) g.swing(q.shift().ev);
    g.update(now);
    q.sort((a, b) => a.due - b.due);
    assert(now - idleSince < 45, `stuck in ${g.phase} (${mode}/${level}/seed ${seed})`);
    for (const p of g.p) assert(Number.isFinite(p.x + p.z) && Math.abs(p.x) < 8 && Math.abs(p.z) < 11, 'player on court');
  }
  return { g, log, taps, time: now - 100 };
}
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
if (require.main === module) {
  const which = process.argv[2] || 'all';
  if (which === 'all' || which === 'match') for (const level of ['easy', 'mid', 'hard']) for (const skill of [0.04, 0.09, 0.15]) {
    let w = 0, n = 0, hh = 0, wh = 0, T = [], tl = [], ends = {}, types = {}, kmh = [], pts = [0, 0], cant = 0, plans = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const { log, time } = play('match', level, { skill, seed, minutes: 40 });
      assert(log.over, 'game finishes'); n++; if (log.over.won) w++; T.push(time / 60); tl.push(...log.touches); kmh.push(...log.kmh); pts[0] += log.over.pts[0]; pts[1] += log.over.pts[1]; cant += log.cant; plans += log.plans; hh += log.hits; wh += log.whiff;
      for (const k in log.ends) ends[k] = (ends[k] || 0) + log.ends[k]; for (const k in log.types) types[k] = (types[k] || 0) + log.types[k];
    }
    const sum = (who, ks) => ks.reduce((t, k) => t + (ends[who + ' ' + k] || 0), 0), hs = tl.reduce((x, y) => x + y, 0);
    console.log('  player errors per shot', (100 * sum('cpu', ['net', 'long', 'wide', 'short']) / hh).toFixed(1) + '%', 'missed balls', (100 * wh / plans).toFixed(1) + '%', '| cpu errors per shot', (100 * sum('me', ['net', 'long', 'wide', 'short']) / (hs - hh)).toFixed(1) + '%', 'cpu beaten', (100 * sum('me', ['double', 'ace']) / (hs - hh)).toFixed(1) + '%');
    console.log(level, 'timing ±' + skill * 1000 + 'ms', 'won', w + '/' + n, 'pts', (pts[0] / n).toFixed(1) + '-' + (pts[1] / n).toFixed(1), 'min', avg(T).toFixed(1), 'touches/rally', avg(tl).toFixed(1), 'max', Math.max(...tl), 'km/h', avg(kmh).toFixed(0), 'unreachable', (100 * cant / plans).toFixed(0) + '%');
  }
  if (which === 'all' || which === 'practice') {
    for (const level of ['easy', 'mid', 'hard']) {
      const a = play('serve', level, { minutes: 3, press: false, seed: 5 });
      assert.equal(a.taps, 0); assert(a.g.stats.serves > 80, 'serves keep coming: ' + a.g.stats.serves);
      assert(Math.min(...a.log.gaps) > 0.98 && Math.max(...a.log.gaps) < 1.04, `the next ball is there one second after each serve: ${Math.min(...a.log.gaps)} … ${Math.max(...a.log.gaps)}`);
      assert(Math.abs(a.g.stats.serves - a.log.gaps.length) <= 2, 'and every serve is still judged: ' + a.g.stats.serves + ' of ' + a.log.gaps.length);
      console.log(level, 'serve practice, 3 min, no taps:', a.g.stats.serves, 'serves', JSON.stringify(a.log.serve), 'best streak', a.g.stats.best, 'targets', a.g.stats.targets);
      for (const drill of ['deep', 'dink', 'high', 'mix']) { const b = play('rally', level, { minutes: 3, press: false, seed: 6, settings: { drill } }); assert(b.g.stats.balls > 30, 'balls keep coming'); console.log('   machine', drill, b.g.stats.balls, 'balls', JSON.stringify(b.log.serve), JSON.stringify(b.log.types)); }
    }
    const d = play('demo', 'mid', { minutes: 5 }); console.log('demo rallies', d.log.points, 'touches', avg(d.log.touches).toFixed(1), JSON.stringify(d.log.ends));
  }
  console.log('game ok', which);
}
module.exports = { play };
