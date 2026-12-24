/* The iPad: runs the game, draws it, keeps score on screen, and tells the phone what is going on. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id), now = PB.now, { clamp } = PB;
  const show = (e, on) => { if (e.hidden === on) e.hidden = !on; };
  const put = (id, text) => { const e = $(id); if (e.textContent !== String(text)) e.textContent = text; };
  const round = (v, k = 1000) => Math.round(v * k) / k;

  const MODE = { match: 'แข่งปกติ', versus: 'แข่งกับเพื่อน', serve: 'ฝึกเสิร์ฟ', rally: 'ฝึกตีโต้' };
  const SHOT = { serve: 'เสิร์ฟ', dink: 'หยอดหน้าเน็ต', drop: 'ดรอป', rally: 'ตีโต้', volley: 'วอลเลย์', drive: 'ไดรฟ์', lob: 'ลูกโด่ง', smash: 'ตบ' };
  const THEIRS = { net: 'ตีติดเน็ต', long: 'ตีออกหลัง', wide: 'ตีออกข้าง', short: 'เสิร์ฟสั้นไป', double: 'รับไม่ทัน', ace: 'เสิร์ฟเอซ' };      // after a name
  const LOST = { net: 'ติดเน็ต', long: 'ยาวเกินเส้นหลัง', wide: 'ออกข้าง', short: 'สั้นไป ตกโซนหน้าเน็ต', double: 'รับไม่ทัน' };

  const WHY = { level: 'claude.ai ยังเห็นบัญชีนี้เป็นผู้ชมอย่างเดียว เปิดลิงก์จากอีเมลเชิญเพื่อกดรับก่อน', guest: 'บัญชีนี้เป็น Editor แล้ว แต่ claude.ai ยังไม่ให้บัญชีนี้เชื่อมต่อระหว่างเครื่อง' };

  class Screen {
    constructor(link, { home = '', resume = null, friend = null } = {}) {
      this.link = link; this.home = home;
      this.set = PB.tidy(PB.store.get('set', {}));
      this.best = PB.store.get('best', { serve: 0, rally: 0, kmh: 0 });
      this.sound = new PB.Sound(); this.sound.muted = !this.set.sound; this.awake = new PB.Awake(PB.FILM);
      const g = this.game = new PB.Game(); Object.assign(g.settings, this.set);
      this.view = new PB.View($('court'), g);
      this.v = 'menu'; this.why = ''; this.using = 'finger'; this.ready = 0; this.q = null; this.calm = 9; this.rtt = null; this.beat = 0;
      this.vs = new PB.Versus(this);
      this.events(); this.bind(); this.act('menu');
      const back = resume || PB.session.get('vs');
      if (back && back.mode !== 'versus') { if (MODE[back.mode]) this.restore(back); } else if ((friend || !this.vs.restore(back)) && (friend || resume)) this.act('friend', friend);
      const mine = f => d => { if (PB.role === 'screen') f(d); };          // the same link serves whichever role this device plays
      link.listen('status', mine(s => this.linked(s))).listen('stream', mine(s => this.stream(s))).listen('msg', mine(m => this.hear(m))).listen('code', mine(() => this.drawJoin()));
      setInterval(mine(() => this.tell()), 500);
      this.loop = t => { if (PB.role !== 'screen') { this.asleep = true; return; } root.requestAnimationFrame(this.loop); this.frame(t); };
      root.requestAnimationFrame(this.loop);
      this.linked(link.status);
    }
    /** Back to being the screen after a spell as a paddle. */
    wake() { this.ts = null; this.act('menu'); this.view.resize(); this.linked(this.link.status); if (this.asleep) { this.asleep = false; root.requestAnimationFrame(this.loop); } }

    /* ---------- the phone ---------- */

    linked(s) {
      if (s === 'linked') { this.sound.chime('link'); this.tell(); } else { this.ready = 0; this.q = null; }
      this.drawJoin();
    }
    stream(s) {
      const was = this.ready;
      this.ready = s.k === 1 || s.k === 2 ? s.k : 0;
      this.q = Array.isArray(s.q) && s.q.length === 4 && s.q.every(Number.isFinite) && Math.hypot(...s.q) > 0.5 ? PB.qNorm(s.q) : null;
      this.calm = Number.isFinite(s.c) ? s.c : 9; this.rtt = Number.isFinite(s.l) ? clamp(s.l, 0, 3000) / 1000 : null;
      if (was !== this.ready) { if (this.ready) this.using = 'phone'; this.drawJoin(); }
    }
    hear(m) {
      if (m.k === 'sw') { this.using = 'phone'; this.swung(m.d); }
      if (m.k === 'btn') this.act(String(m.d.b), m.d.v);
    }
    /** d.t is already in this device's time. */
    swung(d) {
      const g = this.game, vec = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) && Math.hypot(...a) > 0.1, t = now();
      if (this.v !== 'play' || g.paused || !Number.isFinite(d.t) || !Number.isFinite(d.s) || !vec(d.v)) return;
      const unit = a => { const n = Math.hypot(...a); return a.map(c => c / n); };
      const ev = { at: clamp(d.t, t - 0.9, t), s: clamp(d.s, 0, 25), v: unit(d.v), n: vec(d.n) ? unit(d.n) : null, u: vec(d.u) ? unit(d.u) : null, fwd: d.f };
      this.vs.swung(t - d.t);
      // In practice a full swing that comes a moment before the ball is in hand still serves it.
      if (g.mode === 'serve' && (g.phase === 'settle' || g.phase === 'live') && g.t >= g.armAt - 0.15 && ev.s > 3) { g.retire(); g.setPhase('serveArm'); }
      g.swing(ev);
    }
    /** What to call the opponent, ready to have a verb put after it. */
    get rival() { const n = this.game.versus && this.vs.name.split(/\s+/)[0].slice(0, 12); return n ? n + ' ' : this.game.versus ? 'เพื่อน' : 'คอม'; }
    /** Everything the phone needs to know, as one small state. */
    tell() {
      if (!this.link.linked) return;
      const g = this.game, s = this.set, st = g.stats, vs = this.vs, pl = this.v === 'play' && !g.paused ? g.plan[0] : null, e = pl && pl.can ? g.describe(pl) : null;
      this.link.stream({
        v: this.v, z: this.v === 'play' && g.paused ? this.why || vs.held || 'user' : 0, m: g.mode === 'demo' ? this.mode : g.mode, p: g.phase, sc: this.v === 'menu' ? [0, 0] : g.score.pts.slice(), sv: g.score.server,
        lv: s.level, hd: s.hand, gn: s.gain, pd: s.paddle, sp: s.speed, sd: s.sound ? 1 : 0, st: [g.mode === 'serve' ? st.serves : st.balls, st.in, st.streak, st.best], w: g.score.pts[0] > g.score.pts[1] ? 1 : 0,
        x: e ? [e.id, round(e.real, 1e4), e.early, e.late] : null, n: ++this.beat,
        op: vs.on ? vs.name : this.waiting(), vs: vs.on ? [vs.link.status, vs.up ? 1 : 0, vs.theyUp ? 1 : 0] : 0
      });
    }
    /** The name of a friend who is waiting for a match while this iPad shows the menu, or null when nobody is. */
    waiting() { const o = !this.vs.on && this.vs.link.open[0]; return o ? o.name : null; }
    say(text, tone, sub = '', hold = 1.3) {
      const c = $('call'); c.className = ''; void c.offsetWidth; c.textContent = text; c.className = 'on ' + tone; put('shot', sub);
      this.quiet = now() + hold;
      this.link.send('fx', { t: text, g: tone });
    }

    /* ---------- what buttons do, here or on the phone ---------- */

    act(name, arg) {
      const g = this.game;
      switch (name) {
        case 'start': if (MODE[arg] && arg !== 'versus') { this.quit(); this.play(arg); } break;
        case 'again': if (g.versus) { if (this.v === 'over') this.vs.ready(); } else if (this.mode) this.play(this.mode); break;
        case 'pause': if (this.v === 'play') this.pause(true, 'user'); break;
        case 'resume': if (this.v === 'play') this.pause(false); break;
        case 'menu': this.quit(); this.v = 'menu'; this.why = ''; g.start('demo'); break;
        case 'friend': this.quit(); this.v = 'lobby'; this.why = ''; g.start('demo'); this.vs.open(arg && arg.code ? { code: String(arg.code) } : {}); break;
        case 'up': if (this.v === 'lobby' || (this.v === 'over' && g.versus)) this.vs.ready(); break;
        case 'pick': if (this.v === 'lobby') this.vs.link.seek({ id: arg }); break;
        case 'ready': g.ready(); break;
        case 'side': if (g.mode === 'serve') { g.setServeSide(!g.serveRight); this.pause(false); } break;
        case 'set': if (Array.isArray(arg)) this.change(arg[0], arg[1]); break;
        default: return;
      }
      this.draw(); this.tell();
    }
    play(mode, how) {
      this.mode = mode; this.v = 'play'; Object.assign(this.game.settings, this.set);
      this.game.start(mode, how); this.game.pause(false); this.why = ''; this.hits = 0; this.quiet = 0; $('call').className = ''; put('shot', '');
      this.sound.chime('ready'); if (mode === 'versus') { this.draw(); this.tell(); }
    }
    /** Leave the friend, and with them the speed and the points agreed on. */
    quit() { if (this.vs.on) { this.vs.leave(); this.set = PB.tidy(PB.store.get('set', {})); this.apply(); } }
    pause(on, why = 'user') { this.why = on ? why : ''; this.run(); }
    /** The game runs as long as nobody has a reason to wait: not here, and not at the friend's either. */
    run() {
      const g = this.game, stop = !!(this.why || this.vs.held);
      if (this.v === 'play' && g.paused !== stop) { g.pause(stop); if (!stop && g.versus && g.phase === 'live') g.callLet(); }
      this.draw(); this.tell(); this.vs.tell();
    }
    change(k, v) {
      if (!(k in PB.DEFAULTS)) return;
      this.set = PB.tidy({ ...this.set, [k]: v }); PB.store.set('set', { ...PB.store.get('set', {}), [k]: this.set[k] });
      this.apply(); if (k === 'speed' || k === 'to') this.vs.share(); else this.vs.tell();
      this.draw(); this.tell();
    }
    /** The friend changed the speed or the points, which are the same for both. */
    agree(s) { const next = PB.tidy({ ...this.set, ...s }); if (next.speed === this.set.speed && next.to === this.set.to) return; this.set = next; this.apply(); this.draw(); this.tell(); }
    apply() {
      const g = this.game, s = this.set; Object.assign(g.settings, s);
      if (g.mode !== 'demo') { g.p[0].hand = s.hand; g.p[0].run = g.level.run; if (!g.versus) { g.p[1].run = g.level.cpu.v; g.score.to = s.to; } }
      this.sound.mute(!s.sound);
    }
    /** Something changed about the friend. */
    news() { this.draw(); this.tell(); }

    /** What survives a reload of the page. */
    snapshot() { const g = this.game; return this.vs.on ? this.vs.state || { mode: 'versus' } : this.v === 'play' ? { mode: g.mode, pts: g.score.pts.slice(), server: g.score.server } : null; }
    restore(r) {
      this.play(r.mode); const g = this.game;
      if (r.mode === 'match' && Array.isArray(r.pts)) { g.score.pts = [0, 1].map(i => clamp(Math.floor(+r.pts[i]) || 0, 0, 40)); g.score.server = r.server === 1 ? 1 : 0; g.nextServe(0.6); }
      this.pause(true, 'reload');
    }

    /* ---------- game events ---------- */

    events() {
      const g = this.game, S = this.sound, playing = () => this.v === 'play', pan = p => clamp(p.x / 4, -0.8, 0.8);
      g.listen('phase', p => { if (playing()) { if (p === 'serveArm') S.chime('ready'); this.tell(); } });
      g.listen('plan', () => this.tell());
      g.listen('hit', ({ side, info, from, human }) => {
        const quiet = !playing();
        if (!quiet) S.pop(human ? info.power : 0.45, { perfect: human && info.perfect, far: !human, pan: pan(from) });
        if (!human || quiet) return;
        this.hits++; this.best.kmh = Math.max(this.best.kmh, info.kmh);
        const speed = `${SHOT[info.type]} ${info.kmh} กม./ชม.`;
        if (info.type === 'serve') { put('shot', speed); this.quiet = now() + 1.2; } else {
          this.meter(info.off);
          const late = info.off > 0;
          if (info.perfect) this.say('เป๊ะ!', 'perfect', speed, 1);
          else if (info.q < 0.4) this.say(late ? 'ช้าไป' : 'เร็วไป', 'warn', speed, 1);
          else if (info.q < 0.8) this.say(late ? 'ช้าไปนิด' : 'เร็วไปนิด', 'good', speed, 1);
          else this.say('ดี', 'good', speed, 0.9);
        }
        this.tell();
      });
      g.listen('timing', e => { if (e.miss) { this.meter(e.off); this.missed = now(); this.say(e.miss === 'late' ? 'ช้าเกินไป' : 'เร็วเกินไป', 'bad', '', 0.9); } });
      g.listen('whiff', e => { if (now() - (this.missed || -9) > 0.7 && g.mode === 'rally') this.say(e.how === 'reach' ? 'เอื้อมไม่ถึง' : 'ยังไม่ได้ตี', 'bad', '', 0.9); this.tell(); });
      g.listen('bounce', e => { if (playing()) S.bounce(e.speed, pan(e.p)); });
      g.listen('net', () => { if (playing()) S.net(); });
      g.listen('point', e => {
        if (!playing()) return;
        const won = e.winner === 0, they = this.rival, sub = e.scored ? (won ? 'ได้ 1 แต้ม' : they + 'ได้ 1 แต้ม') : won ? 'คุณได้เสิร์ฟ' : they + 'ได้เสิร์ฟ', ace = e.why === 'ace';
        this.say(won ? (ace ? 'เสิร์ฟเอซ!' : they + THEIRS[e.why]) : ace ? they + THEIRS.ace : LOST[e.why], won ? 'point' : 'lost', sub, 1.4);
        S.chime(won ? (e.scored ? 'point' : 'side') : 'lost'); if (won || e.touches > 8) S.cheer(won ? Math.min(1.3, 0.5 + e.touches * 0.08) : 0.5);
        this.draw(); this.tell();
      });
      g.listen('over', e => {
        this.v = 'over'; S.chime(e.won ? 'win' : 'lose'); if (e.won) S.cheer(1.6);
        PB.store.set('best', this.best); this.draw(); this.tell();
      });
      g.listen('serveResult', e => {
        this.say(e.bull ? 'เข้าเป้า!' : e.ok ? 'ลง' : LOST[e.why], e.bull ? 'perfect' : e.ok ? 'good' : 'bad', `${e.kmh} กม./ชม.`, 1.2);
        if (e.bull) { S.chime('bull'); S.cheer(0.8); }
        this.depth = e.why === 'net' ? 1.4 : e.depth; this.record('serve');
      });
      g.listen('rallyResult', e => {
        if (!e.missed && !e.ok) this.say(LOST[e.why], 'bad', `${e.kmh} กม./ชม.`, 1.1);
        this.record('rally');
      });
    }
    record(k) {
      const st = this.game.stats; if (st.best > (this.best[k] || 0)) { this.best[k] = st.best; } PB.store.set('best', this.best); this.draw(); this.tell();
    }
    /** Where in the window the swing landed: left early, right late. */
    meter(off) {
      const [e, l] = this.game.level.win, m = $('meter-dot'); show($('meter'), true);
      m.style.left = clamp(50 + off / (off < 0 ? e : l) * 46, 2, 98) + '%'; this.meterUntil = now() + 1.4;
    }

    /* ---------- every frame ---------- */

    frame(ts) {
      const g = this.game, dt = Math.min(0.1, Math.max(0, (ts - (this.ts == null ? ts : this.ts)) / 1000)); this.ts = ts;
      const phone = this.link.linked && this.ready === 1;
      if (this.v === 'play' && !this.why && this.using === 'phone' && (!this.link.linked || this.link.silence > 2.5)) this.pause(true, 'lost');
      this.vs.frame();
      g.calm = phone && this.using === 'phone' ? this.calm >= 0.22 : true;
      g.lag = this.link.linked && this.ready ? clamp((this.rtt == null ? 0.3 : this.rtt) / 2 + 0.13, 0.14, 0.5) : 0.04;
      const game = this.v === 'play' || this.v === 'over';
      this.view.setPhone(phone && game ? this.q : null); this.view.setFar(g.versus ? this.vs.q : null);
      g.update(ts / 1000);
      this.view.render(dt, { menu: !game });
      this.prompt();
    }

    prompt() {
      const g = this.game, t = now(), phone = this.link.linked && this.ready > 0, finger = !phone || this.ready === 2;
      if (this.meterUntil && t > this.meterUntil) { this.meterUntil = 0; show($('meter'), false); }
      if (this.quiet && t > this.quiet) { this.quiet = 0; $('call').className = ''; put('shot', ''); }
      let p = '';
      if (this.v === 'play' && !g.paused) {
        const wait = g.t - (g.since || 0);
        if (g.phase === 'serveTap') p = phone ? 'แตะที่โทรศัพท์เพื่อเสิร์ฟ' : 'แตะที่จอเพื่อเสิร์ฟ';
        else if (g.phase === 'serveArm') p = finger ? 'ปัดขึ้นเพื่อเสิร์ฟ' : 'เหวี่ยงเสิร์ฟได้เลย';
        else if (g.phase === 'settle' && wait > 2.6) p = 'ถือไม้นิ่งสักครู่ ลูกใหม่จะมาเอง';
        else if (g.phase === 'cpuServe' || g.phase === 'farServe') p = this.rival + 'กำลังเสิร์ฟ';
        else if (g.phase === 'live' && this.hits < 3 && g.plan[0]) p = finger ? 'ปัดขึ้นตอนวงแหวนหดมาทับกัน' : 'เหวี่ยงตอนวงแหวนหดมาทับกัน';
      }
      put('prompt', p); $('prompt').className = p ? (g.phase === 'live' ? 'on up' : 'on') : '';
      if (this.preview && this.q) this.preview.style.transform = matrix(this.q);
      if (this.v === 'play' && t - (this.chipAt || 0) > 1) { this.chipAt = t; this.drawChip(); }
    }

    /* ---------- pages, buttons ---------- */

    bind() {
      document.addEventListener('click', e => {
        if (PB.role !== 'screen') return;
        this.sound.unlock(); this.awake.start(); this.link.touch();
        const b = e.target.closest('#screen [data-do]'); if (!b) return;
        this.sound.tick();
        if (['start', 'resume', 'up', 'again'].includes(b.dataset.do)) this.using = this.link.linked && this.ready ? 'phone' : 'finger';
        this.act(b.dataset.do, b.dataset.arg);
      });
      const pick = (k, v) => this.change(k, v);
      this.showSet = [PB.choices($('set-menu'), 's', ['paddle', 'speed', 'level'], pick), PB.choices($('set-more'), 'm', ['to', 'hand', 'gain', 'drill', 'sound'], pick),
        PB.choices($('set-lobby'), 'f', ['paddle', 'speed', 'to', 'help'], pick), PB.choices($('set-pause'), 'z', ['paddle', 'speed', 'level', 'help', 'hand', 'gain'], pick)];
      $('vs-copy').addEventListener('click', async () => { const u = this.friendAddress(); $('vs-copy').textContent = (await PB.copy(u)) ? 'คัดลอกแล้ว' : u; setTimeout(() => { $('vs-copy').textContent = 'คัดลอกลิงก์ให้เพื่อน'; }, 2500); });
      $('vs-code').addEventListener('submit', e => { e.preventDefault(); const code = $('vs-code-in').value.toLowerCase().replace(/[^a-z0-9]/g, ''); $('vs-code-in').blur(); if (code) this.vs.link.seek({ code }); });
      $('b-sound').addEventListener('click', () => this.change('sound', !this.set.sound));
      const d = document.documentElement, full = d.requestFullscreen || d.webkitRequestFullscreen, can = document.fullscreenEnabled || document.webkitFullscreenEnabled;
      for (const b of document.querySelectorAll('.b-full')) {
        show(b, !!(full && can));
        b.addEventListener('click', () => {
          const inside = document.fullscreenElement || document.webkitFullscreenElement;
          try { const p = inside ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : full.call(d); if (p && p.catch) p.catch(() => show(b, false)); } catch { show(b, false); }
        });
      }
      $('copy').addEventListener('click', async () => { const u = this.address(); $('copy').textContent = (await PB.copy(u)) ? 'คัดลอกแล้ว' : u; setTimeout(() => { $('copy').textContent = 'คัดลอกลิงก์'; }, 2500); });
      PB.swipes($('court'), {
        active: () => this.v === 'play' && !this.game.paused,
        swing: sw => { this.using = 'finger'; this.swung(sw); },
        tap: () => { this.sound.unlock(); if (this.game.phase === 'serveTap') this.act('ready'); }
      });
      root.addEventListener('keydown', e => {
        if (PB.role !== 'screen') return;
        if (e.target.closest && e.target.closest('input,button,summary,a')) return;
        if (e.key === 'Escape' || e.key === 'p') { this.act(this.game.paused ? 'resume' : 'pause'); return; }
        if (e.key !== ' ' && !/^Arrow/.test(e.key)) return;
        e.preventDefault(); if (e.repeat || this.v !== 'play') return;
        this.sound.unlock(); this.using = 'finger';
        if (this.game.phase === 'serveTap') return this.act('ready');
        const x = { ArrowLeft: -0.75, ArrowRight: 0.75 }[e.key] || 0; this.swung({ t: now(), s: e.key === 'ArrowUp' ? 9.5 : 6.5, v: [x, 0.3, -0.9], n: null, f: 0.9 });
      });
      document.addEventListener('visibilitychange', () => { if (document.hidden && PB.role === 'screen' && this.v === 'play' && !this.why) this.pause(true, 'hidden'); });
      new ResizeObserver(() => { this.view.resize(); this.frameMenu(); }).observe($('court'));
    }
    /** Tell the camera which part of the picture the menu leaves free. */
    frameMenu() {
      const c = $('court').getBoundingClientRect(), p = $('menu').querySelector('.panel').getBoundingClientRect(), j = $('join').getBoundingClientRect();
      if (!p.width) return;
      this.view.region = p.height > c.height * 0.95 && p.width < c.width * 0.7 && p.top <= c.top + 1 ? { x: p.width, y: 0, w: c.width - p.width, h: c.height }
        : { x: 0, y: 0, w: c.width, h: clamp(Math.min(j.top, p.top) - c.top + $('menu').scrollTop, 120, c.height) };
    }
    address() { return this.link.kind === 'peer' ? location.href.split('#')[0] + '#' + this.link.code : this.home; }
    friendAddress() { return this.link.kind === 'peer' ? location.href.split('#')[0] + '#vs-' + this.link.code : this.home + '#friend'; }

    draw() {
      const g = this.game, st = g.stats, v = this.v, play = v === 'play', practice = g.mode === 'serve' || g.mode === 'rally', menu = v === 'menu' || v === 'lobby', vs = this.vs, they = this.rival;
      $('screen').dataset.v = v; $('screen').dataset.m = v === 'lobby' ? 'versus' : g.mode;
      show($('menu'), menu); show($('hud'), !menu); show($('sheet'), (play && g.paused) || v === 'over');
      this.showSet.forEach(f => f(this.set));
      $('b-sound').setAttribute('aria-pressed', String(this.set.sound));
      if (menu) {
        show($('home'), v === 'menu'); show($('lobby'), v === 'lobby'); show($('b-back'), v === 'lobby'); put('title', v === 'lobby' ? 'แข่งกับเพื่อน' : 'Pickleball');
        if (v === 'lobby') this.drawLobby(); else {
          const b = this.best, w = this.waiting(); put('best', [b.serve > 1 && `เสิร์ฟลงติดกัน ${b.serve} ลูก`, b.rally > 1 && `ตีโต้ลงติดกัน ${b.rally} ลูก`, b.kmh > 0 && `ลูกเร็วสุด ${b.kmh} กม./ชม.`].filter(Boolean).join(' · ')); show($('best'), !!$('best').textContent);
          $('m-friend').classList.toggle('call', w != null); put('m-friend-text', w == null ? 'คนละจอ คนละไม้ สนามเดียวกัน' : `${w ? w + ' ' : 'เพื่อน'}รออยู่ แตะเพื่อเข้าสนาม`);
        }
        return this.frameMenu();
      }

      show($('board'), !practice); show($('drill'), practice);
      if (!practice) {
        const sc = g.score; put('s0', sc.pts[0]); put('s1', sc.pts[1]); put('them', they.trim());
        $('board').dataset.serve = sc.server; put('stage', sc.over ? 'จบเกม' : sc.gamePoint(0) ? 'อีกแต้มเดียวชนะ' : sc.gamePoint(1) ? `ระวัง ${they}อีกแต้มเดียว` : sc.server ? they + 'เสิร์ฟ' : 'คุณเสิร์ฟ');
      } else {
        const serve = g.mode === 'serve', done = serve ? st.serves : st.balls;
        put('streak', st.streak); put('rate', done ? `ลง ${st.in} จาก ${done}` : MODE[g.mode]); put('record', st.best > 1 ? `ติดกันมากสุด ${st.best}` : '');
        const dots = $('dots'); while (dots.children.length < 12) dots.append(PB.el('i')); [...dots.children].forEach((d, i) => { const r = st.recent[i]; d.className = r == null ? '' : ['miss', 'in', 'bull'][r]; });
        show($('depth'), serve); if (serve) { const d = $('depth-dot'); show(d, this.depth != null && st.serves > 0); if (this.depth != null) d.style.left = clamp(this.depth / 8.4, 0, 1) * 100 + '%'; }
        show($('b-side'), serve);
      }
      this.drawChip();
      if (v === 'over') {
        const won = g.score.pts[0] > g.score.pts[1];
        put('sheet-title', won ? 'คุณชนะ' : they + 'ชนะ'); put('sheet-big', `${g.score.pts[0]} – ${g.score.pts[1]}`); put('sheet-text', `ตีโดน ${st.hits} ครั้ง · โต้ยาวสุด ${st.longest} ไม้ · ลูกเร็วสุดที่เคยตี ${this.best.kmh} กม./ชม.`);
        if (g.versus && !vs.link.linked) put('sheet-text', `${they}ไม่อยู่แล้ว ถ้ากลับเข้าห้อง แข่งอีกเกมได้เลย`);
        else if (g.versus && (vs.up || vs.theyUp)) put('sheet-text', vs.up ? `รอ${they === 'เพื่อน' ? '' : ' '}${they}ตอบรับ` : `${they}ขอแข่งอีกเกม`);
      } else if (g.paused) {
        const back = this.link.linked && this.ready, far = !this.why && vs.held;
        put('sheet-title', { friend: they + 'พักเกม', apart: 'สัญญาณกับเพื่อนหลุด', left: they + 'ออกจากเกมแล้ว' }[far] || { lost: back ? 'โทรศัพท์กลับมาแล้ว' : 'ไม่ได้รับสัญญาณจากโทรศัพท์', reload: 'เล่นต่อจากเดิม' }[this.why] || 'พักเกม');
        put('sheet-big', practice ? `ลง ${st.in} จาก ${g.mode === 'serve' ? st.serves : st.balls}` : `${g.score.pts[0]} – ${g.score.pts[1]}`);
        put('sheet-text', { friend: 'เกมจะเล่นต่อเองเมื่ออีกฝั่งพร้อม', apart: 'กำลังต่อใหม่ แต้มยังอยู่ครบ', left: 'ถ้ากลับเข้าห้องแข่งกับเพื่อนอีกครั้ง จะเล่นต่อจากแต้มเดิม' }[far] || (this.why === 'lost' && !back ? 'ดูว่าจอโทรศัพท์ยังเปิดอยู่ที่หน้านี้ มันจะต่อกลับเอง' : MODE[g.mode]));
      }
      show($('z-resume'), play && (!g.versus || !!this.why)); show($('z-side'), play && g.mode === 'serve'); show($('set-pause'), play); show($('z-again'), !(play && g.versus) && !(g.versus && !vs.link.linked));
      put('z-again', play ? 'เริ่มใหม่' : g.versus && vs.up ? 'ยกเลิก' : 'แข่งอีกเกม'); $('z-again').className = play || (g.versus && vs.up) ? 'plain' : 'main';
    }

    /** The lobby is the court seen from above: their half, the net, your half. */
    drawLobby() {
      const vs = this.vs, l = vs.link, on = l.linked, room = l.kind === 'room', phone = this.link.linked && this.ready > 0, own = l.partner && l.partner.mine && room;
      const status = { off: WHY[l.why] || 'ต่อกับเพื่อนจากหน้านี้ไม่ได้', choose: 'มีหลายจอรออยู่ เลือกข้างล่าง', lost: 'สัญญาณหลุด กำลังต่อใหม่…' }[l.status] || { missing: 'ยังไม่เจอจอของเพื่อน กำลังลองใหม่…', calling: 'กำลังหาจอของเพื่อน…' }[l.why] || 'กำลังรอ…';
      put('vs-name', on ? vs.name || (own ? `อีกจอของคุณ (${l.partner.tag})` : 'เพื่อน') : 'เพื่อน'); put('vs-they', on ? (vs.theyUp ? 'พร้อมแล้ว' : 'เข้าสนามแล้ว') : status);
      put('vs-we', vs.up ? 'พร้อมแล้ว' : phone ? `${this.link.partner ? this.link.partner.name : 'โทรศัพท์'} เป็นไม้ตี` : 'ยังไม่ได้ต่อโทรศัพท์ ปัดจอแทนได้');
      const [a, b] = $('lobby').querySelectorAll('.half'); a.dataset.s = on ? (vs.theyUp ? 'up' : 'on') : 'off'; b.dataset.s = vs.up ? 'up' : 'on';
      $('vs-pic1').setAttribute('href', '#' + PB.PICS[on ? this.game.far.paddle : 'all']); $('vs-pic0').setAttribute('href', '#' + PB.PICS[this.set.paddle]);
      show($('vs-up'), on); put('vs-up', vs.up ? 'รออีกฝั่งกดพร้อม แตะเพื่อยกเลิก' : 'พร้อมแล้ว'); $('vs-up').className = vs.up ? 'plain' : 'main';
      const key = l.status === 'choose' ? JSON.stringify(l.open) : ''; show($('vs-picks'), !!key);
      if (key && key !== this.picks) $('vs-picks').replaceChildren(...l.open.map(o => { const b = PB.el('button', 'plain', o.name || (o.mine ? `จอ ${o.tag} ของคุณ` : `จอ ${o.tag}`)); b.type = 'button'; b.dataset.do = 'pick'; b.dataset.arg = o.id; return b; }));
      this.picks = key;
      show($('vs-how'), !on && l.status !== 'off'); show($('vs-room'), room); show($('vs-peer'), l.kind === 'peer' && l.status !== 'off'); put('vs-mycode', this.link.code || '');
    }
    drawChip() {
      const l = this.link, on = l.linked && this.ready;
      put('chip-text', on ? `${l.partner ? l.partner.name : 'โทรศัพท์'}${this.rtt == null ? '' : ` · ${Math.round(this.rtt * 1000)} ms`}` : 'ปัดจอเพื่อตี'); $('chip').dataset.on = on ? 1 : 0;
      show($('b-unmute'), !this.sound.ready && this.set.sound);
    }

    /** The card that gets the phone connected. */
    drawJoin() {
      const l = this.link, on = l.linked, ok = on && this.ready > 0, url = this.address(), name = l.partner && l.partner.name || 'โทรศัพท์';
      $('join').dataset.s = ok ? 'ready' : on ? 'linked' : 'wait'; put('join-tag', l.twins && !on ? `จอนี้คือจอ ${l.tag}` : ''); show($('join-tag'), !!l.twins && !on);
      show($('join-how'), !on); show($('join-on'), on);
      put('join-title', ok ? `${name} เป็นไม้ตีแล้ว` : on ? `เจอ ${name} แล้ว` : l.status === 'off' ? 'ต่อโทรศัพท์จากหน้านี้ไม่ได้' : 'ต่อโทรศัพท์เป็นไม้ตี');
      put('join-text', ok ? (this.ready === 1 ? 'ลองขยับโทรศัพท์ดู แล้วเลือกโหมด' : 'ใช้การปัดหน้าจอโทรศัพท์เพื่อตี') : 'แตะ "เปิดเซ็นเซอร์" บนโทรศัพท์');
      put('join-code', l.kind === 'peer' && l.code ? `รหัส ${l.code}` : ''); show($('copy'), !!url && l.kind !== 'start');
      put('join-off', (WHY[l.why] || 'ล็อกอิน claude.ai บนเครื่องนี้') + ' แล้วโหลดหน้าใหม่ ระหว่างนี้เล่นบนจอได้ ปัดขึ้นเพื่อตี'); show($('join-off'), l.status === 'off'); show($('join-steps'), l.status !== 'off');
      this.preview = ok && this.ready === 1 ? $('mini') : null; show($('mini'), ok);
      if (url && url !== this.drawnUrl && l.status !== 'off') { this.drawnUrl = url; qr($('qr'), l.kind === 'peer' ? url : url + '#paddle'); }
      if (this.v !== 'menu') this.draw();
    }
  }

  /** Attitude (y up) → a CSS transform (y down). */
  function matrix(q) {
    const X = PB.qRot(q, [1, 0, 0]), Y = PB.qRot(q, [0, 1, 0]), Z = PB.qRot(q, [0, 0, 1]), f = v => v.toFixed(4);
    return `matrix3d(${[X[0], -X[1], X[2], 0, -Y[0], Y[1], -Y[2], 0, Z[0], -Z[1], Z[2], 0].map(f).join(',')},0,0,0,1)`;
  }

  const QR = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://unpkg.com/qrcode-generator@1.4.4/qrcode.js'];
  async function qr(host, text) {
    if (!root.qrcode && !(await PB.load(PB.QRLIB || QR))) { host.hidden = true; return; }
    const c = root.qrcode(0, 'M'); c.addData(text); c.make();
    const n = c.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'คิวอาร์โค้ดสำหรับเปิดหน้านี้บนโทรศัพท์'); s.setAttribute('shape-rendering', 'crispEdges'); p.setAttribute('d', d); p.setAttribute('fill', '#0f2342'); s.append(p);
    host.replaceChildren(s); host.hidden = false;
  }

  PB.Screen = Screen;
})(window);
