/* The phone. It reads the sensors, finds the swing itself and answers at once with sound and colour;
   the screen then hears when the swing really happened and puts the ball there. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id), now = PB.now;
  const round = (v, k = 1000) => Math.round(v * k) / k;
  const show = (e, on) => { e.hidden = !on; };

  const HELP = {
    app: ['แอป Claude อ่านเซ็นเซอร์ไม่ได้', 'คัดลอกลิงก์แล้ววางในช่องที่อยู่ของ Safari หรือ Chrome บนโทรศัพท์เครื่องนี้ ล็อกอินบัญชีเดียวกับที่ใช้บน iPad'],
    refused: ['ยังไม่ได้อนุญาตให้ใช้เซ็นเซอร์', 'แตะปุ่มเดิมอีกครั้งแล้วเลือกอนุญาต ถ้าหน้าต่างไม่ขึ้น ให้เปิดสิทธิ์การเคลื่อนไหวจากเมนู Permissions ของหน้านี้'],
    denied: ['เครื่องนี้เคยกดไม่อนุญาตไว้', 'ปิดแท็บนี้ เปิดลิงก์ใหม่ แล้วเลือกอนุญาตเมื่อเครื่องถามเรื่องการเคลื่อนไหว'],
    tap: ['แตะอีกครั้งเดียว', 'เครื่องต้องการการแตะสดเพื่อเปิดเซ็นเซอร์'],
    silent: ['เซ็นเซอร์ไม่ส่งข้อมูลมา', 'ลองปิดแท็บแล้วเปิดใหม่ใน Safari หรือ Chrome ถ้ายังไม่ได้ ใช้การปัดหน้าจอแทนได้'],
    ios26: ['iOS รุ่นนี้ไม่ส่งข้อมูลเซ็นเซอร์ให้หน้าเว็บ', 'iOS 26.0 และ 26.1 มีข้อบกพร่องเรื่องนี้ อัปเดตเป็นรุ่นใหม่กว่าแล้วลองอีกครั้ง ระหว่างนี้ใช้การปัดหน้าจอแทนได้'],
    none: ['เครื่องนี้ไม่มีเซ็นเซอร์การเคลื่อนไหว', 'เปิดหน้านี้บนโทรศัพท์ หรือใช้การปัดหน้าจอแทน']
  };

  class Paddle {
    constructor(link, { home = '' } = {}) {
      this.link = link; this.home = home;
      this.s = {}; this.x = null;                 // what the screen says; when the next ball is due
      this.ready = 0;                             // 0 not yet, 1 sensors, 2 swiping
      this.hand = PB.store.get('hand', 1);
      this.sound = new PB.Sound(); this.awake = new PB.Awake(PB.FILM);
      this.det = new PB.SwingDetector(sw => this.swing(sw)); this.det.hand = this.hand;
      this.reader = new PB.MotionReader({ ios: PB.device().ios, onSample: s => this.sample(s) });
      this.seq = 0; this.served = -9; this.q = null;
      this.bind(); this.ask();
      const mine = f => d => { if (PB.role === 'paddle') f(d); };          // the same link serves whichever role this device plays
      link.listen('status', mine(() => this.draw())).listen('stream', mine(s => this.told(s))).listen('msg', mine(m => this.hear(m)));
      setInterval(mine(() => { this.tell(true); this.draw(); }), 400);
      this.draw();
    }
    wake() { this.s = {}; this.x = null; this.page(this.ready ? 'face' : 'start'); }

    /* ---------- getting at the sensors ---------- */

    /** On claude.ai the page itself needs leave before the browser is asked. Find out early, so the tap can act at once. */
    async ask() {
      if (!root.claude || typeof root.claude.use !== 'function') return;
      this.perm = await root.claude.use('permissions').catch(() => null);
      await this.leave(); this.draw();
      if (this.access === 'unavailable') this.help('app');
    }
    async leave() { try { this.access = this.perm ? await this.perm.state('motion') : undefined; } catch { this.access = undefined; } return this.access; }

    /** Must run inside a tap. */
    start() {
      this.sound.unlock(); this.awake.start();
      if (!('DeviceMotionEvent' in root)) return this.help('none');
      if (this.access === 'unavailable') return this.help('app');
      if (this.perm && this.access !== 'granted') {
        this.note('เลือกอนุญาตในหน้าต่างที่ขึ้นมา หน้านี้จะโหลดใหม่หนึ่งครั้ง');
        PB.store.set('asked', Date.now());
        this.perm.request(['motion']).then(() => this.leave()).then(a => (a === 'denied' || a === 'prompt' ? this.help('refused') : this.browser()), () => this.help('refused'));
        return;
      }
      this.browser();
    }
    browser() {
      const gates = [root.DeviceMotionEvent, root.DeviceOrientationEvent].filter(E => E && typeof E.requestPermission === 'function');
      Promise.all(gates.map(E => E.requestPermission().catch(e => 'failed ' + (e && e.name)))).then(r => {
        if (r.includes('denied')) return this.help('denied');
        if (r.some(a => a.startsWith('failed'))) return this.help(this.tapped ? 'app' : 'tap', this.tapped = true);
        this.listen();
      });
    }
    listen() {
      if (!this.listening) {
        this.listening = true;
        const at = e => { const n = performance.now(), t = e.timeStamp; return (t > n - 250 && t <= n + 5 ? t : n) / 1000; };
        root.addEventListener('deviceorientation', e => this.reader.orientation(e, at(e)));
        root.addEventListener('devicemotion', e => {
          const g = e.accelerationIncludingGravity, r = e.rotationRate;
          if (!(g && g.x != null) && !(r && r.alpha != null)) return;             // desktops send one empty event
          if (!this.got) { this.got = true; clearTimeout(this.wait); this.page('aim'); }
          this.reader.motion(e, at(e));
        });
      }
      if (this.got) return this.page('aim');
      this.note('กำลังรอสัญญาณจากเซ็นเซอร์…');
      clearTimeout(this.wait);
      this.wait = setTimeout(() => this.help(/Version\/26\.[01]\b|OS 26_[01]\b/.test(navigator.userAgent) ? 'ios26' : PB.device().phone ? 'silent' : 'none'), 1800);
    }
    help(kind) {
      const [title, text] = HELP[kind];
      $('p-note').textContent = ''; show($('p-help'), true); show($('p-tips'), false);
      $('p-help-title').textContent = title; $('p-help-text').textContent = text;
      show($('p-copy'), kind === 'app' && !!this.home); show($('p-swipe'), true);
    }
    note(t) { $('p-note').textContent = t; show($('p-help'), false); }

    /* ---------- pages ---------- */

    page(name) {
      this.at = name;
      for (const p of ['start', 'aim', 'face']) show($('p-' + p), p === name);
      this.draw();
    }
    bind() {
      this.at = 'start';
      $('p-go').addEventListener('click', () => this.start());
      $('p-swipe').addEventListener('click', () => { this.sound.unlock(); this.awake.start(); this.ready = 2; this.page('face'); this.tell(true); });
      $('p-copy').addEventListener('click', async () => { $('p-copy').textContent = (await PB.copy(this.home)) ? 'คัดลอกแล้ว ไปวางใน Safari' : this.home; });
      $('p-aim-ok').addEventListener('click', () => {
        this.sound.unlock();
        if (!this.reader.calibrate()) { $('p-aim-note').textContent = 'ยกโทรศัพท์ขึ้นให้หน้าจอตั้งตรงกว่านี้ แล้วแตะอีกครั้ง'; return; }
        $('p-aim-note').textContent = ''; this.det.reset(); this.ready = 1; this.page('face'); this.tell(true); PB.buzz(20); this.sound.chime('link');
        const d = document.documentElement;                        // Android: hide the browser's bars from the gripping hand
        if (PB.device().name === 'Android' && d.requestFullscreen) d.requestFullscreen().then(() => screen.orientation.lock('portrait')).catch(() => {});
      });
      $('p-again').addEventListener('click', () => (this.ready === 2 ? this.page('start') : this.page('aim')));
      $('p-pause').addEventListener('click', () => this.press('pause'));
      for (const b of $('p-face').querySelectorAll('[data-do]')) b.addEventListener('click', () => this.press(b.dataset.do, b.dataset.arg));
      $('p-code').addEventListener('submit', e => {
        e.preventDefault();
        const code = $('p-code-in').value.toLowerCase().replace(/[^a-z0-9]/g, '');
        // On a fresh page nothing has been typed, so a hard swing cannot bring up the iPhone's "shake to undo" box.
        if (code) { location.hash = code; location.reload(); }
      });
      const pick = (k, v) => { if (k === 'hand') this.setHand(v); this.press('set', [k, v]); };
      const rows = [PB.choices($('p-set'), 'p', ['paddle', 'speed', 'level', 'help', 'gain'], pick), PB.choices($('p-aim-set'), 'a', ['hand'], pick)];
      this.showSet = s => rows.forEach(f => f(s));
      // More than one screen about: the name at the top, or on the first page, leads to a list of them.
      $('p-link').addEventListener('click', () => { if (this.link.kind === 'room' && this.link.others.length > 1) { this.choosing = !this.choosing; this.draw(); } });
      $('p-screens-close').addEventListener('click', () => { this.choosing = false; this.draw(); });

      // The face of the paddle: a tap readies the serve; without sensors, a swipe swings.
      const face = $('p-touch');
      // Gripping fingers touch the edges all the time; without this, Safari takes that for "back to the last page".
      $('p-face').addEventListener('touchstart', e => { if (!e.target.closest('button, label')) e.preventDefault(); }, { passive: false });
      face.addEventListener('pointerup', () => this.sound.unlock());
      PB.swipes(face, { swing: sw => { if (this.ready === 2) this.swing(sw); }, tap: () => this.tap() });
      face.addEventListener('pointerdown', () => { if (this.ready === 1) this.tap(); });
    }
    setHand(v) { this.hand = this.det.hand = v; PB.store.set('hand', v); }
    tap() {
      this.sound.unlock();
      if (this.link.status === 'busy') return this.link.claim();
      if (this.s.v === 'play' && !this.s.z && this.s.p === 'serveTap') { this.press('ready'); this.armedAt = now(); this.s = { ...this.s, p: 'serveArm' }; this.draw(); }
    }
    press(b, v) { this.sound.unlock(); this.sound.tick(); PB.buzz(12); this.link.send('btn', { b, v }); }

    /* ---------- the swing ---------- */

    sample(s) { if (PB.role !== 'paddle') return; this.det.push(s); this.q = s.q; this.tell(); }

    get serving() { return this.s.v === 'play' && !this.s.z && this.s.p === 'serveArm' && now() - this.served > 0.6; }

    swing(sw) {
      const s = this.s, x = this.x;
      if (!this.link.linked || s.v !== 'play' || s.z || this.at !== 'face') return;
      const serve = this.serving, ball = !serve && x && !x.used && sw.t >= x.from && sw.t <= x.to;
      if (serve) this.served = now();
      if (ball) x.used = true;
      if (serve || ball) { this.sound.pop(sw.s / 12); PB.buzz(sw.s > 8 ? 45 : 28); this.flash('hit'); } else { this.sound.whoosh(sw.s); }
      this.link.send('sw', { t: round(this.link.toScreen(sw.t), 1e4), s: round(sw.s, 100), v: sw.v.map(c => round(c)), n: sw.n && sw.n.map(c => round(c)), u: sw.y && sw.y.map(c => round(c)), f: round(sw.fwd || 0) });
    }

    /** Attitude for the paddle on screen, many times a second while playing. */
    tell(beat) {
      if (!this.link.linked) return;
      const play = this.s.v === 'play' && !this.s.z;
      this.link.rate = this.link.kind === 'peer' ? 40 : play ? 24 : 12;
      if (beat && this.ready === 1 && this.got && now() - this.link.lastPut < 0.3) return;
      if (!beat && now() - this.link.lastPut < 1 / this.link.rate) return;
      const q = this.ready === 1 && this.q ? this.q.map(c => round(c)) : null;
      this.link.stream({ q, c: this.ready === 1 ? round(Math.min(9, this.det.calm(this.det.t || 0)), 100) : 9, k: this.ready, l: this.link.rtt == null ? null : Math.round(this.link.rtt * 1000), n: ++this.seq });
    }

    /* ---------- what the screen says ---------- */

    told(s) {
      const old = this.s; this.s = s;
      if (this.armedAt && now() - this.armedAt < 0.6 && s.p === 'serveTap') this.s = { ...s, p: 'serveArm' };   // our tap is still on its way
      if (this.sound.muted !== (s.sd === 0)) this.sound.mute(s.sd === 0);
      if (s.hd === 1 || s.hd === -1) { if (s.hd !== this.hand) this.setHand(s.hd); }
      const x = Array.isArray(s.x) ? s.x : null;
      if (!x) { this.x = null; this.det.win = null; } else {
        const best = this.link.fromScreen(x[1]), same = this.x && this.x.id === x[0];
        this.x = { id: x[0], from: best - x[2], to: best + x[3], used: same && this.x.used };
        this.det.expect(this.x.from, best, this.x.to);
      }
      this.det.serving = this.serving;
      if (this.ready && this.s.p === 'serveArm' && old.p !== 'serveArm' && this.s.v === 'play') { this.sound.chime('ready'); PB.buzz(15); }
      this.draw();
    }
    hear(m) {
      if (m.k !== 'fx') return;
      const t = String(m.d.t || '').slice(0, 40), g = String(m.d.g || '');
      this.say = { t, g, until: now() + 1.5 };
      if (g === 'perfect') { this.flash('perfect'); PB.buzz([0, 30, 40, 60]); } else if (g === 'lost') { this.flash('lost'); PB.buzz(90); } else if (g === 'point') { this.flash('perfect'); PB.buzz([0, 25, 50, 25, 50, 80]); }
      this.draw();
    }
    flash(kind) {
      const f = $('p-flash'); f.className = ''; void f.offsetWidth; f.className = kind;
    }

    /* ---------- drawing ---------- */

    draw() {
      const s = this.s, l = this.link, many = l.others.length > 1, call = o => (o.name || 'จอ') + (many && o.tag ? ` (จอ ${o.tag})` : ''), name = l.partner ? call(l.partner) : 'จอ';
      this.det.serving = this.serving;
      const state = {
        start: 'กำลังเชื่อมต่อ…', off: l.why === 'level' ? 'claude.ai ยังเห็นบัญชีนี้เป็นผู้ชมอย่างเดียว' : l.why === 'guest' ? 'เป็น Editor แล้ว แต่ claude.ai ยังไม่ให้เชื่อมต่อ' : 'เชื่อมต่อกับจอไม่ได้', wait: 'กำลังหาจอ เปิดหน้านี้บน iPad ด้วย', choose: l.kind === 'peer' ? 'ใส่รหัสที่ขึ้นบน iPad' : 'เลือกจอที่จะเล่น',
        busy: 'โทรศัพท์อีกเครื่องถือไม้อยู่ แตะเพื่อใช้เครื่องนี้แทน', lost: 'สัญญาณหลุด กำลังต่อใหม่…', linked: `ต่อกับ ${name} แล้ว` }[l.status];
      const key = JSON.stringify([this.at, l.status, name, l.why, l.rtt && Math.round(l.rtt * 100), l.others, s.v, s.z, s.m, s.p, s.sc, s.sv, s.st, s.lv, s.hd, s.gn, s.pd, s.sp, s.op, s.vs, s.w, this.choosing, this.access, this.say && this.say.until > now() && this.say.t, this.ready]);
      if (key === this.drawn) return; this.drawn = key;

      for (const id of ['p-link', 'p-link2']) { const e = $(id); e.textContent = state; e.dataset.s = l.status; }
      if (l.linked && l.rtt != null) $('p-link').textContent = `${name} · ${Math.round(l.rtt * 1000)} ms`;
      const list = l.kind === 'room' && (l.status === 'choose' || many) ? l.others.map(o => { const b = PB.el('button', 'plain', call(o)); b.type = 'button'; b.setAttribute('aria-pressed', String(!!l.partner && l.partner.id === o.id)); b.addEventListener('click', () => { this.choosing = false; l.claim(o.id); this.draw(); }); return b; }) : [];
      const first = this.at === 'start'; show($('p-picks'), first && !!list.length); show($('p-screens'), !first && !!list.length && (!!this.choosing || l.status === 'choose')); $(first ? 'p-picks' : 'p-screens-list').replaceChildren(...list);
      show($('p-code'), l.kind === 'peer' && !l.linked);
      $('p-go').textContent = this.access === 'granted' && PB.store.get('asked', 0) > Date.now() - 6e5 ? 'แตะอีกครั้งเพื่อเปิดเซ็นเซอร์' : 'เปิดเซ็นเซอร์';
      this.showSet({ level: s.lv, hand: this.hand, gain: s.gn, paddle: s.pd, speed: s.sp });
      if (this.at !== 'face') return;

      const face = $('p-face'), at = l.linked && $('p-screens').hidden ? s.v : '', menu = at === 'menu', lobby = at === 'lobby', paused = at === 'play' && !!s.z, over = at === 'over', play = at === 'play' && !s.z, versus = s.m === 'versus' || lobby;
      const vs = Array.isArray(s.vs) ? s.vs : [], op = typeof s.op === 'string' ? s.op.slice(0, 24) : null, who = op ? op + ' ' : 'เพื่อน', met = vs[0] === 'linked';          // who: ready to have a verb put after it
      show($('p-menu'), menu); show($('p-lobby'), lobby); show($('p-paused'), paused); show($('p-over'), over); show($('p-mid'), !menu && !lobby && !paused && !over && $('p-screens').hidden); show($('p-pause'), play);
      show($('p-set'), menu || lobby || paused); face.dataset.at = menu ? 'menu' : lobby ? 'lobby' : paused ? 'paused' : ''; face.dataset.vs = versus ? 1 : 0; face.dataset.pd = PB.PICS[s.pd] ? s.pd : 'all';
      $('p-friend').classList.toggle('call', op != null); $('p-friend-text').textContent = op == null ? 'คนละจอ คนละไม้' : `${who}รออยู่`;
      if (lobby) {
        $('p-lobby-title').textContent = met ? (op ? `เจอ ${op} แล้ว` : 'เจอเพื่อนแล้ว') : vs[0] === 'choose' ? 'เลือกจอของเพื่อนบน iPad' : 'รอเพื่อนเข้าสนาม';
        $('p-lobby-text').textContent = met ? (vs[2] ? 'อีกฝั่งพร้อมแล้ว' : 'กดพร้อมทั้งสองฝั่งแล้วเริ่มเลย') : 'วิธีชวนเพื่อนอยู่บน iPad'; show($('p-up'), met); $('p-up-text').textContent = vs[1] ? 'รออีกฝั่ง แตะเพื่อยกเลิก' : 'พร้อมแล้ว';
      }
      const st = Array.isArray(s.st) ? s.st : [0, 0, 0, 0], sc = Array.isArray(s.sc) ? s.sc : [0, 0];
      show($('p-score'), play); $('p-score').textContent = s.m === 'match' || versus ? `${sc[0]} – ${sc[1]}` : s.m === 'serve' ? `ลง ${st[1]} จาก ${st[0]}` : `ตีลง ${st[1]} จาก ${st[0]}`;
      let big = '', sub = '', tone = '';
      if (!l.linked) { big = state; }
      else if (this.say && this.say.until > now()) { big = this.say.t; tone = this.say.g; }
      else if (s.p === 'serveTap') { big = 'แตะเพื่อเสิร์ฟ'; sub = 'แตะตรงไหนของหน้าไม้ก็ได้'; tone = 'tap'; }
      else if (this.serving) { big = 'เหวี่ยงได้เลย'; sub = this.ready === 2 ? 'ปัดขึ้นเพื่อเสิร์ฟ' : 'เหวี่ยงจากล่างขึ้นบน'; tone = 'go'; }
      else if (s.p === 'settle') { big = 'ลูกใหม่กำลังมา'; sub = 'ถือไม้นิ่งสักครู่'; }
      else if (s.p === 'feedWait') { big = 'ลูกใหม่กำลังมา'; }
      else if (s.p === 'cpuServe') { big = 'เตรียมรับลูก'; sub = 'คอมกำลังเสิร์ฟ'; }
      else if (s.p === 'farServe') { big = 'เตรียมรับลูก'; sub = `${op ? op + ' ' : 'เพื่อน'}กำลังเสิร์ฟ`; }
      else if (s.p === 'live') { big = 'มองที่จอ'; sub = this.ready === 2 ? 'ปัดขึ้นตอนลูกมาถึง' : 'เหวี่ยงตอนลูกมาถึงตัว'; }
      $('p-big').textContent = big; $('p-sub').textContent = sub; $('p-face').dataset.tone = tone;
      if (paused) {
        const far = { friend: `${who}พักเกม`, apart: 'กำลังต่อกับเพื่อนใหม่', left: `${who}ออกจากเกมแล้ว` }[s.z];
        $('p-why').textContent = far || 'พักเกม'; show($('p-resume'), !far); show($('p-restart'), !versus);
      }
      if (over) {
        $('p-over-title').textContent = s.w ? 'ชนะ!' : 'แพ้เกมนี้'; $('p-over-score').textContent = `${sc[0]} – ${sc[1]}`; show($('p-rematch'), !versus || met); $('p-rematch-text').textContent = versus && vs[1] ? 'รออีกฝั่ง แตะเพื่อยกเลิก' : 'แข่งอีกเกม';
        $('p-over-text').textContent = !versus ? '' : !met ? `${who}ไม่อยู่แล้ว` : vs[2] ? `${who}ขอแข่งอีกเกม` : '';
      }
    }
  }

  PB.Paddle = Paddle;
})(window);
