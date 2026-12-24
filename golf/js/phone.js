/* The phone: the grip of the club. Reads the sensors, finds the blow itself and answers at once with sound;
   the iPad then hears what the club did and sends the ball on its way. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id), now = PB.now;
  const show = (e, on) => { if (e.hidden === on) e.hidden = !on; }, put = (id, t) => { const e = $(id); if (e.textContent !== String(t)) e.textContent = t; };
  const round = (v, k = 1000) => Math.round(v * k) / k;
  const ST = { seek: 0, ready: 1, swing: 2, done: 3 };

  class Phone {
    constructor(link, { home = '' } = {}) {
      this.link = link; this.home = home; this.ready = 0; this.S = PB.tidy(PB.store.get('phone', {})); this.s = {}; this.seq = 0; this.at = 'start';
      this.sound = new PB.GolfSound(); this.awake = new PB.Awake(PB.FILM);
      this.club = new PB.ClubTracker({ onState: s => this.state(s), onHit: h => this.hit(h) });
      this.sensors = new PB.Sensors({ onSample: (s, tq) => this.sample(s, tq), onReady: () => this.begin(1), onHelp: k => this.help(k), onNote: t => { put('p-note', t); show($('p-help'), false); } });
      const mine = f => d => { if (PB.role === 'paddle') f(d); };
      link.listen('status', mine(() => this.draw())).listen('stream', mine(s => this.told(s)));
      setInterval(mine(() => { this.stream(true); this.draw(); }), 300);
      this.bind(); this.fit(); this.draw();
    }
    wake() { this.s = {}; this.page(this.ready ? 'play' : 'start'); }
    page(p) { this.at = p; show($('p-start'), p === 'start'); show($('p-play'), p === 'play'); this.draw(); }

    bind() {
      const wake = () => { this.sound.unlock(); this.awake.start(); };
      $('p-go').addEventListener('click', () => { wake(); this.sensors.start(); });
      $('p-swipe').addEventListener('click', () => { wake(); this.begin(2); });
      $('p-copy').addEventListener('click', async () => { put('p-copy', (await PB.copy(this.home)) ? 'คัดลอกแล้ว ไปวางใน Safari' : this.home); });
      $('p-code').addEventListener('submit', e => {
        e.preventDefault(); const code = $('p-code-in').value.toLowerCase().replace(/[^a-z0-9]/g, '');
        // On a fresh page nothing has been typed, so a hard swing cannot bring up the iPhone's "shake to undo" box.
        if (code.length === 5) { location.hash = code; location.reload(); } else put('p-link2', 'รหัสมี 5 ตัว ดูได้บนจอ iPad');
      });
      const pick = (k, v) => { this.S = { ...this.S, [k]: v }; this.fit(); this.link.send('btn', { b: 'set', v: [k, v] }); this.sound.tick(); };
      this.rows = [PB.choices($('p-hand'), 'h', ['hand'], pick), PB.choices($('p-set'), 'p', ['hand', 'gain', 'assist', 'tracer', 'follow', 'unit', 'sound'], pick)];
      PB.bag($('p-bag'), id => { pick('club', id); this.sheet(''); });
      $('p-play').addEventListener('click', e => {
        const b = e.target.closest('[data-p]'); if (!b) return; this.sound.unlock(); const [k, a] = [b.dataset.p, b.dataset.arg];
        if (k === 'sheet') this.sheet(a); else if (k === 'toggle') pick(a, !this.S[a]); else if (k === 'step') { const i = PB.CLUBS.findIndex(c => c.id === this.S.club), n = PB.CLUBS.length; pick('club', PB.CLUBS[(i + +a + n) % n].id); }
        else if (k === 'claim') { if (this.link.status === 'busy') this.link.claim(); }
      });
      // Gripping fingers touch the edges all the time; without this, Safari takes that for "back to the last page".
      $('p-play').addEventListener('touchstart', e => { if (!e.target.closest('button, label, .sheet')) e.preventDefault(); }, { passive: false });
      PB.flicks($('p-pad'), f => { if (this.ready === 2) { this.sound.unlock(); this.link.send('flick', { p: round(f.power), x: round(f.aim) }); this.sound.whoosh(8); } });
    }
    sheet(name) { this.open = name; for (const s of $('p-play').querySelectorAll('.sheet')) show(s, s.dataset.sheet === name); }
    help(kind) { const [t, x] = PB.HELP[kind]; put('p-note', ''); show($('p-help'), true); put('p-help-t', t); put('p-help-x', x); show($('p-copy'), kind === 'app' && !!this.home); }
    begin(mode) {
      this.ready = mode; this.sound.chime('link'); this.page('play'); this.stream(true);
      const d = document.documentElement;                        // Android: hide the browser's bars from the gripping hand
      if (PB.device().name === 'Android' && d.requestFullscreen) d.requestFullscreen().then(() => screen.orientation.lock('portrait')).catch(() => {});
    }
    /** The club and hand the tracker measures with. */
    fit() { const S = this.S; this.club.setHand(S.hand); this.club.setClub(PB.clubOf(S.club)); this.club.gain = S.gain; this.sound.mute(!S.sound); PB.store.set('phone', S); if (this.rows) this.rows.forEach(f => f(S)); }

    /* ---------- the swing ---------- */

    sample(s, tq) {
      if (PB.role !== 'paddle' || this.ready !== 1) return;
      this.felt = now(); this.club.push(s, tq);
      this.stream();
    }
    state(s) { if (s === 'ready' && this.link.linked) { this.sound.chime('ready'); PB.buzz(15); } if (s === 'ready' && this.open) this.sheet(''); this.stream(true); this.draw(); }
    hit(h) {
      const c = PB.clubOf(this.S.club);
      if (this.link.linked) { this.sound.strike(c.kind, h.speed / (c.mph * PB.MPH)); PB.buzz(35); }
      this.link.send('hit', { speed: round(h.speed), face: round(h.face, 100), path: round(h.path, 100), loft: round(h.loft, 100), aoa: round(h.aoa, 100), lean: round(h.lean, 100), back: round(h.back, 10), tb: round(h.tempo[0]), td: round(h.tempo[1]) });
      this.draw();
    }
    stream(beat) {
      const l = this.link; if (!l.linked) return; l.rate = l.kind === 'peer' ? 50 : 24;
      if (!beat && now() - l.lastPut < 1 / l.rate - 0.004) return;
      const q = this.ready === 1 && this.club.Q ? this.club.Q.map(c => round(c, 1e4)) : null;
      l.stream({ k: this.ready, q, u: round(this.club.u || 0), st: ST[this.club.state], l: l.rtt == null ? null : Math.round(l.rtt * 1000), n: ++this.seq });
    }

    /* ---------- what the iPad says ---------- */

    told(s) {
      if (s.v !== 'golf') return; this.s = s;
      if (PB.isObj(s.set)) { const S = PB.tidy(s.set), key = JSON.stringify(S); if (key !== this.key) { this.key = key; this.S = S; this.fit(); } }
      this.draw();
    }
    draw() {
      const l = this.link, S = this.S, s = this.s, c = PB.clubOf(S.club), U = PB.UNITS[S.unit], name = (l.partner && l.partner.name) || 'จอ', st = this.club.state;
      const why = { 'peer-unavailable': 'ไม่เจอรหัสนี้ ดูรหัสบน iPad อีกครั้ง', path: 'เจอ iPad แล้วแต่ต่อไม่ติด ให้สองเครื่องใช้ Wi-Fi เดียวกัน กำลังลองใหม่…', network: 'อินเทอร์เน็ตสะดุด กำลังลองใหม่…', gone: 'สัญญาณหลุด กำลังต่อใหม่…' }[l.why];
      const text = { start: 'กำลังเชื่อมต่อ…', off: 'เชื่อมต่อไม่ได้ โหลดหน้าใหม่อีกครั้ง', wait: why || 'กำลังหาจอ เปิดหน้านี้บน iPad ด้วย', choose: l.kind === 'peer' ? 'ใส่รหัส 5 ตัวที่ขึ้นบน iPad' : 'กำลังหาจอ', busy: 'โทรศัพท์อีกเครื่องใช้อยู่ แตะเพื่อใช้เครื่องนี้แทน', lost: 'สัญญาณหลุด กำลังต่อใหม่…', linked: `ต่อกับ ${name} แล้ว` }[l.status];
      put('p-link2', text); $('p-link2').dataset.s = l.status; put('p-link', l.linked ? (l.rtt != null ? `${name} ${Math.round(l.rtt * 1000)} ms` : name) : text); $('p-link').dataset.s = l.status;
      show($('p-code'), l.kind === 'peer' && !l.linked); if (this.at !== 'play') return;
      put('p-club', c.name); put('p-loft', `${c.loft}°`); for (const b of $('p-bag').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === c.id)); for (const b of $('p-play').querySelectorAll('[data-p=toggle]')) b.setAttribute('aria-pressed', String(!!S[b.dataset.arg]));
      const felt = now() - (this.felt || 0) < 1, lock = this.ready === 1 && l.linked && felt && (st === 'ready' || st === 'swing' || st === 'done'); $('p-play').classList.toggle('lock', lock);
      let big = '', sub = '', tone = '', num = '', unit = ''; const r = PB.isObj(s.r) ? s.r : null, D = v => Math.round(v * U.dist);
      if (!l.linked) { big = l.status === 'off' ? 'ต่อไม่ได้' : 'กำลังหาจอ'; sub = text; }
      else if (s.ph === 'fly') { num = D(typeof s.live === 'number' ? s.live : 0); unit = U.d; sub = 'ลูกกำลังไป'; tone = 'fly'; }
      else if (this.ready === 1 && st === 'ready' && felt) { big = 'เหวี่ยงได้เลย'; tone = 'go'; }
      else if (r && typeof r.t === 'number' && (s.ph === 'rest' || this.ready === 2 || st === 'seek' || st === 'done')) { num = D(r.t); unit = U.d; const f = PB.say.face(+r.f || 0, S.hand); sub = `ลูก ${Math.round((+r.b || 0) * U.speed)} ${U.s}\n${f[0]} ${f[1]}\n${String(r.g || '').slice(0, 20)}`; }
      else { big = this.ready === 2 ? 'ปัดขึ้นเพื่อตี' : 'ตั้งท่า'; sub = this.ready === 2 ? 'ปัดแรงลูกไปไกล ปัดเฉียงลูกออกข้าง' : 'ชี้หัวเครื่องลงพื้น หันจอไปทาง iPad ถือนิ่งครึ่งวินาที'; }
      put('p-big', big); show($('p-big'), !!big); put('p-num', num); put('p-unit', unit); show($('p-n'), num !== ''); put('p-sub', sub); $('p-play').dataset.tone = tone;
      show($('p-next'), num !== '' && s.ph !== 'fly' && this.ready === 1);
    }
  }
  PB.Phone = Phone;
})(window);
