/* The iPad: keeps the settings, turns each swing into a flight, shows it and all its numbers. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id), now = PB.now, el = PB.el;
  const show = (e, on) => { if (e.hidden === on) e.hidden = !on; };
  const put = (id, text) => { const e = $(id); if (e.textContent !== String(text)) e.textContent = text; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, a, b, or = 0) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : or), round = (v, k = 100) => Math.round(v * k) / k;
  const DELAY = 0.04;            // the figure's club trails the phone by about this much, so the ball waits for it

  class Screen {
    constructor(link, { home = '' } = {}) {
      this.link = link; this.home = home; this.phone = 0; this.st = 0;
      this.S = PB.tidy(PB.store.get('set', {})); this.zero = this.tidyZero(PB.store.get('zero', null));
      this.shots = (PB.store.get('shots', []) || []).filter(s => PB.isObj(s) && PB.CLUBS.some(c => c.id === s.c) && ['total', 'carry', 'side', 'ball', 'speed', 'face', 'path'].every(k => typeof s[k] === 'number')).slice(-120);
      this.range = new PB.Range($('range')); this.man = new PB.Golfer(this.range.scene);
      this.sound = new PB.GolfSound(); this.awake = new PB.Awake(PB.FILM);
      this.phase = 'tee'; this.q = null; this.u = 0; this.shot = null; this.flick = null; this.last = 0;
      const mine = f => d => { if (PB.role === 'screen') f(d); };
      link.listen('status', mine(() => this.linked())).listen('code', mine(() => this.linked())).listen('stream', mine(s => this.told(s))).listen('msg', mine(m => this.hear(m)));
      this.bind(); this.apply(); this.linked(); this.numbers(null);
      setInterval(mine(() => { this.tell(); this.linked(); }), 250);
      const loop = t => { requestAnimationFrame(loop); if (PB.role !== 'screen' || document.hidden) { this.last = 0; return; } const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0.016; this.last = t; this.frame(dt); };
      requestAnimationFrame(loop);
    }
    wake() { this.phone = 0; this.q = null; this.linked(); this.range.resize(); }
    get club() { return PB.clubOf(this.S.club); }
    get U() { return PB.UNITS[this.S.unit]; }
    tidyZero(z) { return PB.isObj(z) ? { face: num(z.face, -30, 30), path: num(z.path, -30, 30) } : { face: 0, path: 0 }; }

    /* ---------- controls ---------- */

    bind() {
      const wake = () => { this.sound.unlock(); this.awake.start(); };
      document.addEventListener('pointerup', () => { if (PB.role === 'screen') wake(); });
      document.addEventListener('click', e => {
        if (PB.role !== 'screen') return;
        const b = e.target.closest('[data-do]'); if (!b || !$('screen').contains(b)) return;
        const [k, a] = [b.dataset.do, b.dataset.arg]; this.sound.tick();
        if (k === 'toggle') this.choose(a, !this.S[a]);
        else if (k === 'sheet') this.sheet(a); else if (k === 'close') this.sheet('');
        else if (k === 'step') this.step(+a);
        else if (k === 'zero') this.setZero(); else if (k === 'unzero') { this.zero = { face: 0, path: 0 }; PB.store.set('zero', this.zero); this.drawZero(); }
        else if (k === 'wipe') { this.shots = []; PB.store.set('shots', []); this.log(); this.map(); }
        else if (k === 'copy') PB.copy(this.address()).then(ok => { b.textContent = ok ? 'คัดลอกแล้ว' : this.address(); });
        else if (k === 'full') { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); }
      });
      $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) this.sheet(''); });
      document.addEventListener('keydown', e => { if (PB.role === 'screen' && e.key === 'Escape') this.sheet(''); });
      PB.bag($('bag'), id => { this.choose('club', id); this.sheet(''); });
      $('more').replaceChildren(...MORE.map(([i, t]) => { const d = el('div'), v = el('dd'), a = el('b'), b = el('small'); a.id = 'm-' + i; b.id = 'm-' + i + '-w'; v.append(a, b); d.append(el('dt', '', t), v); return d; }));
      this.showSet = PB.choices($('set'), 's', ['hand', 'gain', 'assist', 'tracer', 'follow', 'unit', 'sound'], (k, v) => this.choose(k, v));
      for (const b of document.querySelectorAll('[data-do=full]')) show(b, !!document.documentElement.requestFullscreen && !PB.device().ios);
      /* a finger instead of a phone: flick up on the range */
      PB.flicks($('range'), f => this.flicked(f));
    }
    step(d) { const i = PB.CLUBS.findIndex(c => c.id === this.S.club); this.choose('club', PB.CLUBS[(i + d + PB.CLUBS.length) % PB.CLUBS.length].id); }
    choose(k, v) {
      if (!(k in PB.DEFAULTS)) return;
      const S = PB.tidy({ ...this.S, [k]: v }); if (S[k] !== v) return;
      this.S = S; PB.store.set('set', S); this.apply(); this.tell();
    }
    apply() {
      const c = this.club, S = this.S;
      this.man.set(c, S.hand); this.range.hand = S.hand; this.range.boards(S.unit); if (this.phase === 'tee') this.home0();
      put('club-name', c.name); put('club-loft', `${c.loft}°`); put('club-badge', c.short); this.showSet(S); this.sound.mute(!S.sound);
      for (const b of document.querySelectorAll('#screen [data-do=toggle]')) b.setAttribute('aria-pressed', String(!!S[b.dataset.arg]));
      for (const b of $('bag').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === c.id));
      if (this.shot && this.shot.done) this.numbers(this.shot); else if (!this.shot) this.numbers(null);
      this.map(); this.drawZero();
    }
    home0() { this.range.place([0, this.club.kind === 'putter' ? PB.BALL_R : 0.035, 0]); }
    sheet(name) {
      show($('sheet'), !!name); for (const s of $('sheet').querySelectorAll('[data-sheet]')) show(s, s.dataset.sheet === name);
      if (name === 'log') this.log(); if (name) { const f = $('sheet').querySelector(`[data-sheet=${name}] [data-do=close]`); if (f) f.focus({ preventScroll: true }); }
    }
    /** Take the average of the last few swings as straight: a phone never sits in two people's hands the same way. */
    setZero() {
      const l = this.shots.filter(s => s.raw && s.h === this.S.hand).slice(-5); if (!l.length) return put('zero-now', 'ตีด้วยโทรศัพท์ก่อนอย่างน้อย 1 ลูก');
      const avg = i => clamp(l.reduce((a, s) => a + s.raw[i], 0) / l.length, -30, 30); this.zero = { face: avg(0), path: avg(1) }; PB.store.set('zero', this.zero); this.drawZero();
    }
    drawZero() { const z = this.zero, on = Math.abs(z.face) + Math.abs(z.path) > 0.05, f = v => (v > 0 ? '+' : '') + v.toFixed(1) + '°'; put('zero-now', on ? `ปรับอยู่: หน้าไม้ ${f(-z.face)} แนววง ${f(-z.path)}` : 'ยังไม่ได้ปรับ'); show($('unzero'), on); }

    /* ---------- the phone ---------- */

    told(s) {
      const q = s.q; this.phone = s.k === 1 || s.k === 2 ? s.k : 0; this.st = num(s.st, 0, 3) | 0; this.u = num(s.u, -6, 6);
      this.q = Array.isArray(q) && q.length === 4 && q.every(v => typeof v === 'number' && isFinite(v)) && Math.abs(Math.hypot(...q) - 1) < 0.1 ? q : null;
      if (typeof s.l === 'number') this.lag = s.l;
      if (this.phase === 'rest' && this.st === 1 && now() - this.shot.end > 1.4) this.tee();
    }
    hear(m) {
      const d = m.d;
      if (m.k === 'btn' && d.b === 'set' && Array.isArray(d.v)) this.choose(d.v[0], d.v[1]);
      else if (m.k === 'btn' && d.b === 'step') this.step(d.v > 0 ? 1 : -1);
      else if (m.k === 'flick') this.flicked({ power: num(d.p, 0, 1.2, 0.8), aim: num(d.x, -1, 1) });
      else if (m.k === 'hit') this.strike({ speed: num(d.speed, 0, 75), face: num(d.face, -90, 90), path: num(d.path, -90, 90), loft: num(d.loft, -60, 60), aoa: num(d.aoa, -60, 60), lean: num(d.lean, -60, 60), back: num(d.back, 0, 330), tempo: [num(d.tb, 0, 5), num(d.td, 0.01, 5, 1)] }, DELAY);
    }
    /** What the phone needs to know. */
    tell() {
      const S = this.S, s = this.shot, r = s && s.done ? { i: s.id, c: s.club.short, t: round(s.F.total), y: round(s.F.carry), b: round(s.L.ball), v: round(s.hit.speed), f: round(s.face), p: round(s.path), o: round(s.F.side), a: round(s.loft), g: PB.shape(s.L, s.F, s.hand) } : null;
      this.link.rate = 12; this.link.stream({ v: 'golf', set: S, ph: this.phase, r, live: this.phase === 'fly' ? round(this.gone || 0) : null });
    }

    /* ---------- a shot ---------- */

    flicked({ power, aim }) {
      if (this.flick || (this.phase === 'fly' && now() - this.shot.t0 < 1)) return;
      this.tee(); const c = this.club, H = this.S.hand;
      this.flick = { t: 0, hit: { speed: c.mph * PB.MPH * clamp(power, 0.12, 1.05) * (c.kind === 'putter' ? 0.42 : 0.86), face: aim * 9, path: aim * 2.5, loft: 0, aoa: 0, lean: 0, back: c.kind === 'putter' ? 22 : 238 * clamp(power + 0.15, 0.35, 1), tempo: [0.8, 0.32], finger: true }, size: clamp(power + 0.15, 0.35, 1), club: c, hand: H };
    }
    strike(hit, wait) {
      if (this.shot && !this.shot.done) this.finish();                 // already hitting the next one
      const c = this.club, S = this.S, a = hit.finger ? 1 : S.assist, z = hit.finger ? { face: 0, path: 0 } : this.zero;
      const face = hit.face - z.face, path = hit.path - z.path;
      // The numbers on show are what was measured. The helper only softens what they do to the ball.
      const L = PB.launch(c, { speed: hit.speed, face: clamp(face, -45, 45) * a, path: clamp(path, -30, 30) * a, loft: hit.loft * a * 0.6, aoa: hit.aoa * a * 0.5 }), F = PB.fly(L, { putter: c.kind === 'putter' });
      this.shot = { id: Date.now(), club: c, hand: S.hand, hit, face, path, loft: L.loft0 + hit.loft, aoa: c.aoa + hit.aoa, L, F, t0: now() + wait, done: false, thud: false };
      this.phase = 'fly'; this.range.mode = 'tee'; this.range.near = clamp(F.total / 60, 0.22, 1); this.home0(); this.gone = 0;
      if (!this.link.linked || hit.finger) this.sound.strike(c.kind, hit.speed / (c.mph * PB.MPH));
      if (c.kind !== 'putter') this.sound.whoosh(hit.speed * 0.35);
      this.numbers(this.shot); this.tell();
    }
    /** Another ball on the tee. The last trail stays in the sky until it is hit. */
    tee() { if (this.shot && !this.shot.done) this.finish(); this.phase = 'tee'; this.range.mode = 'tee'; this.home0(); }
    finish() {
      const s = this.shot; if (!s || s.done) return; s.done = true; s.end = now(); this.phase = 'rest';
      this.shots.push({ i: s.id, c: s.club.id, h: s.hand, total: round(s.F.total), carry: round(s.F.carry), side: round(s.F.side), ball: round(s.L.ball), speed: round(s.hit.speed), face: round(s.face), path: round(s.path), raw: s.hit.finger ? null : [round(s.hit.face), round(s.hit.path)] });
      this.shots = this.shots.slice(-120); PB.store.set('shots', this.shots); this.numbers(s); this.map(); this.tell();
    }

    frame(dt) {
      const s = this.shot, S = this.S; let pose = this.link.linked && this.phone === 1 && this.q ? { q: this.q, u: this.u } : null, t = 0, dir = null;
      if (this.flick) {
        const f = this.flick; f.t += dt; pose = PB.canned(f.t, f.club, f.hand, f.size);
        if (!f.hit.gone && f.t >= PB.CANNED) { f.hit.gone = true; this.strike(f.hit, 0); }
        if (pose.done) { this.flick = null; pose = null; }
      }
      this.man.update(dt, pose && pose.q, pose ? pose.u : 0, now());
      if (s) {
        t = clamp(now() - s.t0, 0, s.F.time);
        if (this.phase === 'fly') {
          const p = PB.flyAt(s.F.path, t), q = PB.flyAt(s.F.path, Math.min(s.F.time, t + 0.4)), n = Math.hypot(q[0] - p[0], q[2] - p[2]);
          this.range.place(p); this.gone = Math.hypot(p[0], p[2]);
          if (n > 0.05) this.way = [(q[0] - p[0]) / n, (q[2] - p[2]) / n]; else if (!this.way) this.way = [0, -1];
          if (!s.thud && s.F.hang > 0 && t >= s.F.hang) { s.thud = true; this.sound.thud(clamp(s.F.total / 150, 0.2, 1)); }
          this.range.mode = S.follow && t > (s.club.kind === 'putter' ? 0.25 : 0.42) ? (s.F.hang && t > s.F.hang - 0.5 ? 'land' : 'chase') : 'tee';
          if (now() - s.t0 >= s.F.time) this.finish();
        } else if (this.phase === 'rest') { if (now() - s.end > (S.follow ? 3.2 : 2.2)) this.tee(); }
        dir = this.way;
      }
      if (this.phase === 'rest' && !S.follow) this.range.mode = 'tee';
      this.range.render(dt, { path: s && s.F.path, t: s ? t : 0, tracer: S.tracer, dir });
      this.live();
    }

    /* ---------- on screen ---------- */

    live() {
      const U = this.U, s = this.shot, fly = this.phase === 'fly', on = fly || this.phase === 'rest';
      $('screen').dataset.phase = this.phase; show($('live'), !!s && on);
      if (s && on) { put('live-n', Math.round((fly ? this.gone || 0 : s.F.total) * U.dist)); put('live-u', U.d); put('live-s', fly ? '' : `${PB.shape(s.L, s.F, s.hand)}${Math.abs(s.F.side * U.dist) >= 1 ? ` ${PB.say.side(s.F.side)[0]} ${Math.round(Math.abs(s.F.side * U.dist))} ${U.d}` : ''}`); }
      if (fly && s) {
        const t = now() - s.t0, landed = s.club.kind === 'putter' || t >= s.F.hang;
        put('d-total', Math.round((this.gone || 0) * U.dist)); put('d-carry', s.club.kind === 'putter' ? '–' : Math.round((landed ? s.F.carry : this.gone || 0) * U.dist));
      }
      const l = this.link; let text = '', tone = '';
      if (on || this.flick) text = ''; else if (!l.linked) text = 'ปัดขึ้นบนสนามเพื่อลองตี'; else if (!this.phone) text = 'แตะ "เปิดเซ็นเซอร์" บนโทรศัพท์'; else if (this.phone === 2) text = 'ปัดขึ้นบนโทรศัพท์เพื่อตี';
      else if (this.st === 1) { text = 'พร้อม เหวี่ยงได้เลย'; tone = 'go'; } else if (this.st !== 2) text = 'ชี้หัวโทรศัพท์ลงพื้น แล้วถือนิ่ง';
      put('prompt', text); $('prompt').dataset.tone = tone; show($('prompt'), !!text);
    }

    numbers(s) {
      const U = this.U, w = PB.say, P = s && s.club.kind === 'putter';
      put('u-dist', U.d); put('u-dist2', U.d); put('u-speed', U.s); put('u-speed2', U.s);
      const set = (id, v, unit = '') => { put(id, v); const u = $(id + '-u'); if (u) put(u.id, unit); };
      if (!s) { for (const i of ['d-total', 'd-carry', 'd-ball', 'd-club']) put(i, '–'); for (const [i] of MORE) { put('m-' + i, '–'); put('m-' + i + '-w', ''); } this.draw3(0, 0, 0, null); return; }
      if (s.done) { put('d-total', Math.round(s.F.total * U.dist)); put('d-carry', P ? '–' : Math.round(s.F.carry * U.dist)); }
      set('d-ball', (s.L.ball * U.speed).toFixed(P ? 1 : 0)); set('d-club', (s.hit.speed * U.speed).toFixed(P ? 1 : 0));
      this.draw3(s.face, s.path, s.loft, s);
      const [tb, td] = s.hit.tempo, d1 = v => (Math.round(v * 10) / 10).toFixed(1), M = {
        up: [P ? '–' : d1(s.L.up) + '°', ''], side: [w.side(s.L.side)[1], w.side(s.L.side)[0]], spin: [P ? '–' : Math.round(s.L.rpm / 10) * 10, P ? '' : 'รอบ/นาที'], axis: P ? ['–', ''] : [w.curve(s.L.axis)[1], w.curve(s.L.axis)[0]],
        apex: [P ? '–' : Math.round(s.F.apex * U.high), P ? '' : U.h], off: [Math.round(Math.abs(s.F.side * U.dist)), `${U.d} ${Math.abs(s.F.side * U.dist) < 0.5 ? '' : s.F.side > 0 ? 'ขวา' : 'ซ้าย'}`], hang: [P ? '–' : d1(s.F.hang), P ? '' : 'วินาที'], smash: [s.L.smash.toFixed(2), ''],
        aoa: [w.aoa(s.aoa)[1], w.aoa(s.aoa)[0]], back: [Math.round(s.hit.back) + '°', PB.swingSize(s.hit.back)], tempo: [`${(tb / td).toFixed(1)} : 1`, `ขึ้น ${tb.toFixed(2)} ลง ${td.toFixed(2)} วินาที`] };
      for (const [i] of MORE) { put('m-' + i, M[i][0]); put('m-' + i + '-w', M[i][1]); }
    }
    /** The club at impact: from above, from the side, and from behind the player's back. */
    draw3(face, path, loft, s) {
      const w = PB.say, H = s ? s.hand : this.S.hand, turn = (id, v, x, y) => $(id).setAttribute('transform', `rotate(${v.toFixed(1)} ${x} ${y})`);
      turn('g-face', clamp(face, -60, 60), 60, 74); turn('g-path', clamp(path, -60, 60), 60, 74); turn('g-loft', -(s ? clamp(loft, -20, 80) : this.club.loft), 52, 92); const lean = s ? s.hit.lean : 0; turn('g-lean', -clamp(lean, -45, 45), 60, 94); $('g-hand').setAttribute('transform', H < 0 ? 'translate(120 0) scale(-1 1)' : '');
      const f = w.face(face, H), p = w.path(path, H), l = w.lean(lean);
      put('t-face', s ? f[1] : '–'); put('t-face-w', s ? f[0] : 'หน้าไม้'); put('t-path', s ? `${p[0]} ${p[1]}` : 'แนววงสวิง'); put('t-loft', s ? `${(Math.round(loft * 10) / 10).toFixed(1)}°` : '–'); put('t-loft-w', 'ลอฟต์'); put('t-loft-s', s ? `ไม้นี้ ${s.club.loft}°` : 'มุมหงายหน้าไม้'); put('t-lean', s ? l[1] : '–'); put('t-lean-w', s ? l[0] : 'เอียงข้าง'); put('t-lean-s', 'เทียบกับพื้น');
    }

    /** Where the last balls of this club ended, seen from above. */
    map() {
      const U = this.U, l = this.shots.filter(s => s.c === this.S.club).slice(-12), far = Math.max(this.S.club === 'pt' ? 12 : 60, ...l.map(s => s.total * U.dist)) * 1.12, unit = [2, 5, 10, 25, 50, 100].find(u => far / u <= 4) || 100, k = 196 / far, g = [];
      const svg = (t, a, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const i in a) e.setAttribute(i, a[i]); if (text != null) e.textContent = text; return e; };
      for (let d = unit; d <= far; d += unit) { const r = d * k; g.push(svg('path', { d: `M${70 - r * 0.42} ${206 - r * 0.907}A${r} ${r} 0 0 1 ${70 + r * 0.42} ${206 - r * 0.907}`, class: 'arc' }), svg('text', { x: 70, y: 206 - r - 3, class: 'far' }, d)); }
      g.push(svg('path', { d: 'M70 206V10', class: 'mid' }));
      l.forEach((s, i) => { const x = clamp(70 + s.side * U.dist * k, 5, 135), z = Math.sqrt(Math.max(0, s.total * s.total - s.side * s.side)) * U.dist * k; g.push(svg('circle', { cx: x, cy: 206 - z, r: i === l.length - 1 ? 5.5 : 3.5, class: i === l.length - 1 ? 'now' : 'was' })); });
      $('map-g').replaceChildren(...g); const a = l.length ? l.reduce((n, s) => n + s.carry, 0) / l.length : 0;
      put('map-t', l.length ? (this.S.club === 'pt' ? `${l.length} ลูกล่าสุด` : `แครี่เฉลี่ย ${Math.round(a * U.dist)} ${U.d}`) : 'ยังไม่มีลูกของไม้นี้');
    }

    log() {
      const U = this.U, avg = (l, k) => l.reduce((a, s) => a + s[k], 0) / l.length, tr = (cells, tag = 'td') => { const r = el('tr'); cells.forEach(c => r.append(el(tag, '', String(c)))); return r; };
      const used = PB.CLUBS.map(c => [c, this.shots.filter(s => s.c === c.id)]).filter(e => e[1].length); show($('log-none'), !used.length); show($('log-some'), !!used.length);
      const D = v => Math.round(v * U.dist), V = v => Math.round(v * U.speed), side = v => (Math.abs(D(v)) < 1 ? '0' : `${Math.abs(D(v))} ${v > 0 ? 'ขวา' : 'ซ้าย'}`), deg = (v, h) => (Math.abs(v) < 0.5 ? 'ตรง' : `${v * h > 0 ? 'เปิด' : 'ปิด'} ${Math.abs(v).toFixed(1)}°`);
      $('log-avg').replaceChildren(tr(['ไม้', 'ลูก', `แครี่ (${U.d})`, `รวม (${U.d})`, `ลูก (${U.s})`, `หัวไม้ (${U.s})`], 'th'), ...used.map(([c, l]) => tr([c.name, l.length, c.kind === 'putter' ? '–' : D(avg(l, 'carry')), D(avg(l, 'total')), V(avg(l, 'ball')), V(avg(l, 'speed'))])));
      $('log-all').replaceChildren(tr(['ไม้', `แครี่`, `รวม`, 'ออกข้าง', `ลูก (${U.s})`, 'หน้าไม้'], 'th'), ...this.shots.slice(-40).reverse().map(s => tr([PB.clubOf(s.c).name, s.c === 'pt' ? '–' : D(s.carry), D(s.total), side(s.side), V(s.ball), deg(s.face, s.h)])));
    }

    /* ---------- joining the phone ---------- */

    address() { const l = this.link; return !this.home ? '' : l.kind === 'peer' ? (l.code ? this.home + '#' + l.code : this.home) : this.home + '#paddle'; }
    linked() {
      const l = this.link, on = l.linked, name = (l.partner && l.partner.name) || 'โทรศัพท์', url = this.address(); if (!on) { this.phone = 0; this.q = null; this.st = 0; }
      $('chip').dataset.on = on ? 1 : 0; put('chip-t', on ? `${name}${this.lag != null ? ` ${this.lag} ms` : ''}` : l.status === 'off' ? 'ต่อโทรศัพท์ไม่ได้' : 'ยังไม่ได้ต่อโทรศัพท์');
      show($('join'), !on && !this.hideJoin); show($('join-peer'), l.kind === 'peer'); show($('join-room'), l.kind !== 'peer'); put('join-code', l.code || '·····');
      const off = l.status === 'off'; show($('join-off'), off); if (off) put('join-off', { library: 'โหลดตัวเชื่อมต่อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วโหลดหน้าใหม่', webrtc: 'เบราว์เซอร์นี้ต่อตรงกับโทรศัพท์ไม่ได้ ลอง Safari หรือ Chrome' }[l.why] || 'เชื่อมต่อไม่ได้ ล็อกอิน claude.ai แล้วโหลดหน้าใหม่'); show($('join-steps'), !off);
      if (url && url !== this.drawn && !off) { this.drawn = url; PB.qr($('qr'), url); } show($('join-copy'), !!url);
    }
  }
  const MORE = PB.MORE = [['up', 'มุมเหิน'], ['side', 'ทิศออกตัว'], ['spin', 'สปิน'], ['axis', 'แกนสปิน'], ['apex', 'สูงสุด'], ['off', 'ห่างจากแนวเป้า'], ['hang', 'ลอยในอากาศ'], ['smash', 'สแมชแฟกเตอร์'], ['aoa', 'มุมเข้าปะทะ'], ['back', 'ขึ้นไม้'], ['tempo', 'จังหวะขึ้นต่อลง']];

  /* ---------- pieces both devices use ---------- */

  /** The whole bag as buttons, by kind. */
  PB.bag = function (host, pick) {
    for (const [kind, label] of PB.KINDS) {
      const set = el('div', 'kind'), row = el('div'); set.append(el('h3', '', label), row);
      for (const c of PB.CLUBS.filter(c => c.kind === kind)) { const b = el('button'); b.type = 'button'; b.dataset.id = c.id; b.append(el('b', '', c.short), el('span', '', `${c.loft}°`)); b.setAttribute('aria-label', `${c.name} ${c.loft} องศา`); b.addEventListener('click', () => pick(c.id)); row.append(b); }
      host.append(set);
    }
  };
  /** An upward flick: {power 0…1.1, aim -1…1}. */
  PB.flicks = function (area, on) {
    let a = null;
    area.addEventListener('pointerdown', e => { a = [[performance.now(), e.clientX, e.clientY]]; });
    area.addEventListener('pointermove', e => {
      if (!a) return; const t = performance.now(); a.push([t, e.clientX, e.clientY]); while (a.length > 2 && t - a[0][0] > 140) a.shift();
      const [t0, x0, y0] = a[0], dx = e.clientX - x0, dy = y0 - e.clientY, H = Math.min(900, root.innerHeight), v = dy / Math.max(12, t - t0) * 1000 / H;
      if (dy < H * 0.1 || v < 0.45 || Math.abs(dx) > dy) return; a = null; on({ power: clamp(0.25 + v * 0.26, 0.2, 1.05), aim: clamp(dx / dy * 1.4, -1, 1) });
    });
    for (const k of ['pointerup', 'pointercancel']) area.addEventListener(k, () => { a = null; });
  };
  const QR = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://unpkg.com/qrcode-generator@1.4.4/qrcode.js'];
  PB.qr = async function (host, text) {
    if (!root.qrcode && !(await PB.load(PB.QRLIB || QR))) { host.hidden = true; return; }
    const c = root.qrcode(0, 'M'); c.addData(text); c.make(); const n = c.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'คิวอาร์โค้ดสำหรับเปิดหน้านี้บนโทรศัพท์'); s.setAttribute('shape-rendering', 'crispEdges'); p.setAttribute('d', d); s.append(p); host.replaceChildren(s); host.hidden = false;
  };
  PB.Screen = Screen;
})(window);
