/* Playing a friend who has an iPad and a phone of their own. This finds the other iPad, agrees on a match with it and
   keeps the two games in step. Who decides what becomes of the ball is in game.js, under "a friend on another iPad".

   Each iPad keeps telling the other how things stand, all of it every time, so a lost word never matters for long:
     b beat   m the match, if there is one   st where it stands   u ready to start   z has to wait
     lv hd pd how this side plays   lg how long a swing takes to get here   sh speed and points, the same for both
     it the last thing decided here   pl where the ball will be met   q the paddle in the hand
   One side starts the match and the other sees it going on and joins in. Coming back after a reload is the same thing. */
(function (root) {
  'use strict';
  const PB = root.PB, now = PB.now, { clamp, isObj, PADDLES, LEVELS } = PB;
  const round = (v, k = 1000) => Math.round(v * k) / k, num = (v, a, b, or) => (Number.isFinite(v) ? clamp(v, a, b) : or), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  class Versus {
    constructor(screen) {
      this.screen = screen; this.game = screen.game; this.link = screen.link.rival;
      this.on = false;                 // looking for a friend, or with one
      this.mid = null;                 // the match we are in
      this.up = false;                 // ready to start
      this.they = {};                  // the newest word from the other iPad
      this.turn = 0;                   // how often speed or points were changed: the last change counts for both
      this.lag = 0.15; this.beat = 0; this.held = '';
      const mine = f => d => { if (PB.role === 'screen') f(d); };
      this.link.listen('status', mine(() => this.changed())).listen('open', mine(() => screen.news())).listen('stream', mine(s => this.hear(s)))
        .listen('msg', mine(m => { if (m.k === 'it') this.take(m.d); }));
      this.game.listen('item', it => { this.link.send('it', it); this.tell(); this.save(); }).listen('plan', () => { if (this.mid) this.tell(); });
      setInterval(mine(() => this.tell()), 400);
    }

    /** Their name if we know it, also while they are away in the middle of a match. */
    get name() { return this.link.partner && this.link.partner.name || (this.mid && this.known) || ''; }
    get playing() { return !!this.mid && this.game.versus && !this.game.score.over; }
    /** They are ready to start, or to play again. */
    get theyUp() { return this.link.linked && this.they.u === 1; }

    /* ---------- the lobby ---------- */

    open(how = {}) { this.on = true; this.mid = null; this.up = false; this.they = {}; this.held = ''; this.link.seek(how); this.tell(); }
    leave() { if (!this.on) return; this.on = false; this.mid = null; this.up = false; this.they = {}; this.held = ''; this.link.leave(); PB.session.set('vs', null); }
    ready() { this.up = !this.up; this.tell(); this.begin(); this.screen.news(); }
    changed() {
      const l = this.link, id = l.partner && l.partner.id;
      if (id !== this.with) { this.with = id; this.they = {}; if (!this.playing) this.up = false; }
      if (l.linked) { this.game.boss = l.boss; this.known = l.partner.name; this.tell(); }
      this.screen.news();
    }
    /** Both are ready: one side, always the same one, starts the match, and the other follows as soon as it hears of it. */
    begin() {
      if (this.on && !this.playing && this.link.linked && this.link.boss && this.up && this.theyUp) this.enter(Math.random().toString(36).slice(2, 10), { first: Math.random() < 0.5 ? 0 : 1 });
    }
    /** at: where the match stands, if it has been going on. */
    enter(mid, { first = 0, to = this.screen.set.to, at = null }) {
      this.mid = this.link.mid = mid; this.up = false; this.held = ''; this.since = now();
      this.screen.play('versus', { first, to, boss: this.link.boss });
      if (at) this.game.resume(at);
      this.save(); this.tell();
    }

    /* ---------- talking ---------- */

    tell() {
      if (!this.on) return;
      const g = this.game, s = this.screen.set, sc = g.score, p = this.mid ? g.planNote : null;
      this.link.stream({
        b: ++this.beat, m: this.mid, st: this.playing ? [g.n, sc.pts[0], sc.pts[1], sc.server, sc.to] : null, u: this.up ? 1 : 0, z: this.playing && this.screen.why ? 1 : 0,
        lv: s.level, hd: s.hand, pd: s.paddle, lg: round(this.lag), sh: [this.turn, s.to, s.speed], it: this.mid ? g.item : null,
        pl: p && { n: p.n, c: round(p.c), x: round(p.x, 100), z: round(p.z, 100), s: p.stroke, k: p.kind }, q: this.screen.q ? this.screen.q.map(c => round(c, 100)) : null
      });
    }
    /** The person here changed the speed or the points. */
    share() { this.turn++; this.tell(); }

    hear(s) {
      if (!this.on) return;
      const g = this.game, was = this.they, sh = Array.isArray(s.sh) ? s.sh : []; this.they = s;
      if (Number.isSafeInteger(sh[0]) && (sh[0] > this.turn || (sh[0] === this.turn && !this.link.boss))) { this.turn = sh[0]; this.screen.agree({ to: sh[1], speed: sh[2] }); }
      if (typeof s.m === 'string' && s.m !== this.mid && !this.playing && Array.isArray(s.st) && s.st.length === 5 && s.st.every(Number.isSafeInteger)) {
        const [n, a, b, server, to] = s.st, top = v => clamp(v, 0, 60);
        this.enter(s.m.slice(0, 20), { to: clamp(to, 1, 30), at: { n: Math.max(0, n), pts: [top(b), top(a)], server: server ? 0 : 1 } });
      }
      if (this.mid && s.m === this.mid) {
        if (isObj(s.it)) this.take(s.it);
        if (isObj(s.pl) && [s.pl.c, s.pl.x, s.pl.z].every(Number.isFinite)) g.farPlan({ n: s.pl.n, c: s.pl.c, x: -s.pl.x, z: -s.pl.z, stroke: s.pl.s === 'b' ? 'b' : 'f', kind: s.pl.k === 'volley' ? 'volley' : 'ground' });
      }
      g.meet({ level: has(LEVELS, s.lv) ? s.lv : 'easy', hand: s.hd === -1 ? -1 : 1, paddle: has(PADDLES, s.pd) ? s.pd : 'all', lag: num(s.lg, 0.02, 0.8, 0.15) });
      this.q = Array.isArray(s.q) && s.q.length === 4 && s.q.every(Number.isFinite) && Math.hypot(...s.q) > 0.5 ? PB.qNorm(s.q) : null;
      this.begin();
      if (s.u !== was.u || s.pd !== was.pd || s.m !== was.m) this.screen.news();
    }
    take(it) { if (this.mid && this.game.versus && this.game.take(it)) this.save(); }

    /* ---------- in step ---------- */

    /** Why the match has to wait for them just now. '' when it does not. */
    get hold() {
      const l = this.link;
      if (l.status === 'left') return 'left';
      if (!l.linked || l.silence > 2.5 || (this.they.m !== this.mid && now() - this.since > 2.5)) return 'apart';      // they need a moment to join in
      return this.they.z ? 'friend' : '';
    }
    frame() {
      if (!this.mid) return;
      const l = this.link, h = this.playing ? this.hold : '';
      this.game.meet({ rtt: clamp(l.rtt == null ? 0.25 : l.rtt, 0.02, 1.2) });
      if (now() - l.lastPut >= 1 / l.rate) this.tell();
      if (h !== this.held) { this.held = h; this.screen.run(); }
    }
    /** How long a swing took to get from the phone to this iPad: the other one draws the ball so that it fits. */
    swung(lag) { this.lag += (clamp(lag, 0.02, 0.8) - this.lag) * 0.25; }

    /* ---------- a reload in the middle of it ---------- */

    get state() { const g = this.game; return this.playing ? { mode: 'versus', mid: this.mid, n: g.n, pts: g.score.pts.slice(), server: g.score.server, to: g.score.to, item: g.item, code: this.link.code || '', at: Date.now() } : null; }
    save() { PB.session.set('vs', this.state); }
    restore(r) {
      if (!isObj(r) || typeof r.mid !== 'string' || !Array.isArray(r.pts) || !(Date.now() - r.at < 9e5)) return false;
      this.open({ mid: r.mid, code: String(r.code || '') });
      this.enter(r.mid, { to: num(r.to, 1, 30, 11), at: { n: num(r.n, 0, 1e9, 0), pts: [0, 1].map(i => num(r.pts[i], 0, 60, 0)), server: r.server ? 1 : 0 } });
      this.game.item = isObj(r.item) ? r.item : null; this.screen.pause(true, 'reload');
      return true;
    }
  }

  PB.Versus = Versus;
})(typeof window !== 'undefined' ? window : globalThis);
