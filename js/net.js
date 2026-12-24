/* The links between devices. Two ways, one interface:

     RoomLink  on claude.ai: everyone who has this page open shares a room, so there is nothing to set up.
     PeerLink  anywhere else: a direct WebRTC link between two devices, joined by scanning a QR code.

   Every screen (iPad) has a paddle (phone). When two friends play, each has a pair of their own, and the two
   screens are linked as well. That second link is `link.rival`; it works just like the first.

   link.send(kind, data)   something that must arrive: a swing, a button. Delivered once.
   link.stream(state)      the newest state only: paddle attitude one way, game state the other.
   link.listen(name, fn)   'status', 'msg' ({k, d}), 'stream' (state)

   Clocks: the paddle pings the screen and works out `offset`, so it can speak in the screen's time. Two screens
   never compare clocks; they only need to know how long a word takes there and back (`rtt`). */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const now = () => performance.now() / 1000;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const short = s => String(s || '').trim().slice(0, 24);

  /** Load a script from the first address that answers. */
  PB.load = async function load(urls) {
    for (const src of urls) {
      const ok = await new Promise(done => {
        const s = document.createElement('script');
        s.src = src; s.onload = () => done(true); s.onerror = () => { s.remove(); done(false); };
        document.head.append(s);
      });
      if (ok) return true;
    }
    return false;
  };

  PB.device = function device() {
    const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    const kind = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'iPad'
      : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android' : 'แท็บเล็ต') : 'คอมพิวเตอร์';
    const side = Math.min(root.screen ? root.screen.width : 999, root.screen ? root.screen.height : 999);
    return { name: kind, ios: kind === 'iPhone' || kind === 'iPad', phone: kind === 'iPhone' || kind === 'Android' || (touch && side < 560) };
  };

  class Link {
    constructor(role) {
      this.role = role; this.kind = ''; this.on = {};
      this.status = 'start';            // start, off, wait, choose, busy, linked, lost
      this.why = '';                    // more about 'off'
      this.partner = null;              // {id, name, mine}
      this.others = [];                 // screens a paddle may choose from
      this.act = role === 'screen' ? Date.now() : 0;      // a screen: last touched. A paddle: last asked for. The latest wins.
      this.ids = Math.floor(Math.random() * 1e6) * 100; this.recent = []; this.quick = []; this.seen = new Set(); this.last = {};
      this.offset = 0; this.rtt = null; this.samples = [];
      this.heard = 0;                   // when the partner's stream last changed
      this.rate = 24; this.lastPut = -9; this.next = null;
      setInterval(() => this.beat(), 250);
    }
    listen(name, f) { (this.on[name] = this.on[name] || []).push(f); return this; }
    fire(name, d) { (this.on[name] || []).forEach(f => f(d)); }
    set(status, why = '') {
      if (this.status === status && this.why === why) return;
      this.status = status; this.why = why;
      if (status !== 'linked') { this.samples = []; this.rtt = null; }
      this.fire('status', status);
    }
    get linked() { return this.status === 'linked'; }
    /** Seconds since the other side was last heard. */
    get silence() { return now() - this.heard; }
    meet(partner) { this.partner = partner; this.last = {}; this.samples = []; this.heard = now(); }

    /** Someone touched this screen: phones looking for one take the one in use. */
    touch() { if (this.role === 'screen') { this.act = Date.now(); this.put({ a: this.act }); this.pair(); } }

    /* ---------- sending ---------- */

    send(k, d) {
      const m = { i: ++this.ids, k, d };
      this.recent.push(m); if (this.recent.length > 4) this.recent.shift();
      this.shoot(m);
      this.put({ m: this.recent.slice() });            // a second road, in case the first one drops it
    }
    fast(k, d) { this.shoot({ k, d }); }
    stream(s) {
      this.latest = s;
      const wait = this.lastPut + 1 / this.rate - now();
      if (wait <= 0) this.flush(); else if (!this.next) this.next = setTimeout(() => this.flush(), wait * 1000);
    }
    flush() { clearTimeout(this.next); this.next = null; this.lastPut = now(); this.put({ s: this.latest }); }
    /** The first road is closed to this device, so quick messages take the second as well. */
    lane(m) { if (m.i == null) { this.quick = [...this.quick, { ...m, i: ++this.ids }].slice(-3); this.put({ f: this.quick }); } }

    /* ---------- receiving ---------- */

    hear(m) {
      if (!isObj(m) || typeof m.k !== 'string') return;
      if (m.i != null) {
        if (this.seen.has(m.i)) return;
        this.seen.add(m.i); if (this.seen.size > 80) this.seen.delete(this.seen.values().next().value);
      }
      if (m.k === 'pi') return this.fast('po', { a: m.d && m.d.a, b: now() });
      if (m.k === 'po') return this.pong(m.d);
      this.fire('msg', { k: m.k, d: isObj(m.d) ? m.d : {} });
    }
    /** The partner's standing state. `first`: what it said before we met is old news. */
    read(p, first) {
      const was = this.last; this.last = p;
      for (const k of ['m', 'f']) if (Array.isArray(p[k]) && (first || p[k] !== was[k])) for (const m of p[k]) if (isObj(m) && m.i != null) { if (first) this.seen.add(m.i); else this.hear(m); }
      if (isObj(p.s) && p.s !== was.s) { this.heard = now(); this.fire('stream', p.s); }
    }

    /* ---------- one clock ---------- */

    get pinging() { return this.role === 'paddle'; }
    beat() {
      if (!this.pinging || !this.linked) return;
      const n = this.samples.length, gap = n < 8 ? 0.2 : 2;
      if (now() - (this.pinged || -9) >= gap) { this.pinged = now(); this.fast('pi', { a: now() }); }
    }
    pong(d) {
      if (!isObj(d) || typeof d.a !== 'number' || typeof d.b !== 'number') return;
      const t = now(), rtt = t - d.a;
      if (!(rtt >= 0 && rtt < 3)) return;
      this.samples.push({ t, rtt, off: d.b - (d.a + t) / 2 });
      this.samples = this.samples.filter(s => t - s.t < 40).slice(-20);
      // The quickest round trip had the least queueing, so it says the most about the clocks.
      const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      this.offset = best.off;
      const sorted = this.samples.map(s => s.rtt).sort((a, b) => a - b);
      this.rtt = sorted[Math.floor(sorted.length / 2)];
    }
    toScreen(t) { return t + this.offset; }
    fromScreen(t) { return t - this.offset; }

    /** This device changed its mind about what it is. */
    switchTo(role) {
      if (this.rival) this.rival.leave();
      this.role = role; this.meet(null); this.others = []; this.recent = []; this.quick = []; this.act = role === 'screen' ? Date.now() : 0; this.rejoin();
    }

    put() {} shoot() {} pair() {} claim() {} rejoin() {} leave() {}
  }

  /* ---------- on claude.ai ---------- */

  const act = p => (typeof p.presence.a === 'number' ? p.presence.a : 0), to = p => p.presence.to || null;
  /** Two digits to tell apart several screens of one person's. Worked out the same way on every device. */
  const tag = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973; return 10 + h % 90; };

  class RoomLink extends Link {
    constructor(role) { super(role); this.kind = 'room'; this.chosen = null; this.names = {}; this.rival = new RoomRival(this); }

    async open() {
      const room = await root.claude.use('room').catch(() => null);
      if (!room) {                                                               // signed out, or somebody else's page opened with leave to look at it and no more
        this.close('room'); root.claude.use('user').then(async u => { if (u && !(await u.isOwner())) this.close((await u.canEdit()) ? 'guest' : 'level'); }).catch(() => {});
        return false;
      }
      this.room = room;
      const dead = e => this.close(e && e.code);
      room.on('pb', m => {
        if (m.sameTab || m.kind !== 'viewer' || !isObj(m.data) || m.data.to !== this.me) return;
        const l = m.data.c === 'v' ? this.rival : this;
        if (l.partner && m.peer === l.partner.id) l.hear(m.data);
      }, dead);
      room.onPeers(() => this.pair(), dead);
      room.onConnection(up => {
        clearTimeout(this.drop);
        if (up) this.pair(); else this.drop = setTimeout(() => { this.set('lost'); if (this.rival.want) this.rival.set('lost'); }, 2000);
      }, dead);
      root.claude.use('user').then(u => { this.user = u; if (u) this.pair(); }).catch(() => {});
      this.set('wait');
      this.put({ r: this.role, n: PB.device().name, a: this.act, to: null, ...(this.rival.want ? { v: this.rival.mine } : {}) });
      return true;
    }
    close(why) { this.set('off', why); this.rival.set('off', why); }
    put(patch) { if (this.room) this.room.presence(patch).catch(() => {}); }
    /** Straight to one device. Not everybody who was invited may do that; `other` is for those who may not. */
    direct(id, m, other) {
      if (!this.room) return;
      if (this.mute) return other();
      this.room.emit('pb', { ...m, to: id }).catch(e => { if (e && e.code === 'not_permitted') { this.mute = true; other(); } });
    }
    shoot(m) { if (this.partner) this.direct(this.partner.id, m, () => this.lane(m)); }

    /** What to call someone, once known. '' until then, and for one's own other devices. */
    nameOf(p) {
      const by = p.by;
      if (!this.user || !by || p.isMe) return '';
      if (this.names[by] === undefined) {
        this.names[by] = '';
        this.user.profiles([by]).then(r => { this.names[by] = short(r && r[by] && r[by].name); this.pair(); this.rival.fire('status', this.rival.status); }).catch(() => {});
      }
      return this.names[by];
    }

    /** Who belongs to whom. One's own devices find each other and then stay together; anyone else's screen has to be chosen. */
    pair() {
      if (!this.room || this.status === 'off' || !this.room.connected()) return;
      const all = this.room.peers(), self = all.find(p => p.sameTab);
      if (!self) return;
      this.me = self.peer; this.tag = tag(self.peer);
      const here = all.filter(p => !p.sameTab && p.kind === 'viewer' && isObj(p.presence)), had = this.partner && this.partner.id;
      let list = here.filter(p => p.presence.r === (this.role === 'screen' ? 'paddle' : 'screen')), mate;
      if (this.role === 'screen') {
        // Of the phones that point here: one that is awake, one's own, the last to ask for it, the one that has it already.
        list = list.filter(p => to(p) === this.me);
        const asleep = p => p.peer === had && this.silence > 3;
        mate = list.sort((a, b) => asleep(a) - asleep(b) || b.isMe - a.isMe || act(b) - act(a) || (b.peer === had) - (a.peer === had))[0];
        this.twins = here.some(p => p.isMe && p.presence.r === 'screen');
      } else {
        list.sort((a, b) => b.isMe - a.isMe || act(b) - act(a));
        const free = p => !to(p) || to(p) === this.me || !here.some(o => o.peer === to(p));
        const own = list.filter(p => p.isMe), cur = list.find(p => p.peer === had);
        mate = list.find(p => p.peer === this.chosen);
        if (mate && !free(mate) && act(here.find(o => o.peer === to(mate))) > this.act) mate = this.chosen = null;      // another phone has asked for it since
        if (!mate) mate = cur && cur.isMe && free(cur) && this.silence < 3 ? cur : own.find(p => p !== cur && free(p)) || (cur && cur.isMe ? cur : own[0]);
        this.busy = !!mate && !free(mate);
      }
      this.others = list.map(p => ({ id: p.peer, name: short(p.presence.n), mine: p.isMe, tag: tag(p.peer) }));

      const id = mate ? mate.peer : null, fresh = id !== had;
      if (fresh) { this.meet(mate ? { id, name: short(mate.presence.n), mine: mate.isMe, tag: tag(id) } : null); this.put({ to: id }); }
      if (mate) this.read(mate.presence, fresh);
      if (!mate) this.set(this.role === 'paddle' && list.length ? 'choose' : 'wait');
      else if (this.role === 'paddle' && to(mate) !== this.me) this.set(this.busy ? 'busy' : 'wait');
      else this.set('linked');
      if (this.role === 'screen') this.rival.pair(here);
    }
    /** This phone wants the paddle of screen `id` (or the one it already points at), even if another phone has it. */
    claim(id) {
      if (id) this.chosen = id;
      const all = this.room ? this.room.peers() : [];
      this.act = Math.max(Date.now(), ...all.filter(p => isObj(p.presence) && p.presence.r === 'paddle').map(p => act(p) + 1));
      this.put({ a: this.act }); this.pair();
    }
    rejoin() { this.chosen = null; if (this.status !== 'off') { this.set('wait'); this.put({ r: this.role, a: this.act, to: null, s: null, m: null, f: null, v: null }); this.pair(); } }
    beat() { super.beat(); if (this.partner && this.silence > 3) this.pair(); }
  }

  /** The other player's screen. It is in the same room already: each says whether it is up for a match, and with whom. */
  class RoomRival extends Link {
    constructor(link) { super('screen'); this.link = link; this.kind = 'room'; this.status = 'idle'; this.rate = 15; this.open = []; this.mine = {}; this.want = false; this.mid = null; this.chosen = null; this.boss = true; }
    get pinging() { return true; }
    put(patch) { this.mine = { ...this.mine, ...patch }; this.link.put({ v: this.mine }); }
    shoot(m) { if (this.partner) this.link.direct(this.partner.id, { ...m, c: 'v' }, () => this.lane(m)); }

    /** Look for someone to play. mid: only for the one that match is being played with. id: that one, please. */
    seek({ mid = null, id = null } = {}) { this.want = true; this.mid = mid; this.chosen = id; this.was = null; this.put({ on: 1 }); if (this.status !== 'off') { this.set('wait'); this.link.pair(); } }
    leave() {
      if (!this.want) return;
      this.want = false; this.mid = null; this.chosen = null; this.recent = []; this.quick = []; this.latest = null; clearTimeout(this.next); this.next = null;
      this.meet(null); this.mine = {}; this.put({ on: 0 }); if (this.status !== 'off') { this.set('idle'); this.link.pair(); }
    }
    pair(here) {
      const me = this.link.me, v = p => (isObj(p.presence.v) ? p.presence.v : {}), had = this.partner && this.partner.id;
      const free = p => !v(p).to || v(p).to === me || !here.some(o => o.peer === v(p).to);
      const up = here.filter(p => p.presence.r === 'screen' && v(p).on), open = up.filter(free);
      open.sort((a, b) => (v(b).to === me) - (v(a).to === me) || a.isMe - b.isMe || act(b) - act(a));
      const list = open.map(p => ({ id: p.peer, name: this.link.nameOf(p), mine: p.isMe, tag: tag(p.peer), calls: v(p).to === me })), key = JSON.stringify(list);
      this.open = list; if (key !== this.key) { this.key = key; this.fire('open', list); }
      if (!this.want) return;

      // In a match, stay with the same person: they may come back under another name after a reload, with the match or without it.
      const cur = up.find(p => p.peer === had && free(p)), m = p => (isObj(v(p).s) && v(p).s.m) || null;
      const back = p => m(p) === this.mid || (!m(p) && v(p).to === me && p.isMe === this.kin && p.by === this.who);
      let mate;
      if (this.mid) mate = (cur && this.silence < 3 ? cur : up.find(p => p !== cur && free(p) && back(p))) || cur;
      else mate = open.find(p => p.peer === this.chosen) || cur || (open.length && (open.length === 1 || v(open[0]).to === me) ? open[0] : null);
      const id = mate ? mate.peer : null, fresh = id !== had;
      if (fresh) { this.meet(mate ? { id } : null); this.put({ to: id }); }
      if (mate) { this.was = id; this.kin = mate.isMe; this.who = mate.by; this.boss = me < id; Object.assign(this.partner, { name: this.link.nameOf(mate), mine: mate.isMe, tag: tag(id) }); this.read(v(mate), fresh); }
      const old = here.find(p => p.peer === this.was);
      if (mate) this.set(v(mate).to === me ? 'linked' : 'wait');
      else this.set(this.mid ? (old && !(v(old).on && free(old)) ? 'left' : 'lost') : open.length ? 'choose' : 'wait');
    }
    beat() { super.beat(); if (this.want && this.partner && this.silence > 3) this.link.pair(); }
  }

  /* ---------- anywhere else ---------- */

  const PEERJS = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'];
  const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', address = code => (PB.APP || 'pickleball') + '-' + code;      // each game on this site has codes of its own

  /** Two channels to one other device: 'ev' keeps order and never loses anything, 'st' always carries the latest. */
  class Wire extends Link {
    constructor(role) { super(role); this.kind = 'peer'; this.rate = 40; this.mine = {}; }
    join(c) {
      if (!this.partner || this.partner.id !== c.peer) {                       // the newest one takes the place
        if (this.ev && this.ev.open) this.ev.send({ p: { bye: 1 } });          // tell the old one why, or it would dial straight back
        for (const o of [this.ev, this.st]) if (o) { o.removeAllListeners(); const old = o; setTimeout(() => old.close(), 400); }
        this.ev = this.st = null; this.meet({ id: c.peer, name: this.role === 'screen' ? this.named(c.metadata) : '', mine: true });
      }
      this[/st$/.test(c.label) ? 'st' : 'ev'] = c; this.heard = now();
      c.on('data', d => {
        if (!isObj(d) || !this.partner || c.peer !== this.partner.id) return;  // when both dialled again at once, each may be using another pair of channels
        if (!isObj(d.p)) return this.hear(d);
        if (d.p.bye) return this.gone('busy');
        if (d.p.n && this.partner) { this.partner.name = this.named(d.p); this.fire('status', this.status); }
        if ('on' in d.p) this.theirs(!!d.p.on);
        if (isObj(d.p.s)) { this.heard = now(); this.fire('stream', d.p.s); }
      });
      c.on('close', () => { if (c === this.ev || c === this.st) this.gone(); });
      if (this.ev && this.st) this.joined();
    }
    get wired() { return !!(this.ev && this.st); }
    joined() { this.set('linked'); this.ev.send({ p: { n: PB.device().name } }); if (this.mine.s) this.put({ s: this.mine.s }); }
    named(d) { return short(isObj(d) && d.n); }
    theirs() {}
    /** The link ended. */
    gone(status) {
      for (const o of [this.ev, this.st]) if (o) { o.removeAllListeners(); o.close(); }
      this.ev = this.st = null; this.partner = null; this.ended(status);
    }
    put(patch) {
      Object.assign(this.mine, patch);
      if (patch.s && this.st && this.st.open) this.st.send({ p: { s: patch.s } });
    }
    shoot(m) { if (this.ev && this.ev.open) this.ev.send(m); }
    beat() {
      super.beat();
      if (this.wired && this.silence > 6) this.gone();                         // a phone that went to sleep never says goodbye
    }
  }

  class PeerLink extends Wire {
    /** options: passed to PeerJS, for a private matchmaking server. */
    constructor(role, code, options) { super(role); this.code = code || ''; this.kept = !!code; this.options = options; this.rival = new PeerRival(this); }

    async open() {
      if (!root.Peer && !(await PB.load(PB.PEERJS || PEERJS))) { this.set('off', 'library'); this.rival.set('off', 'library'); return false; }
      if (this.role === 'screen') {
        if (!this.code) this.code = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
        this.host();
      } else if (this.code) this.dial(); else this.set('choose');
      return true;
    }
    broker(id) {
      const p = this.peer = id ? new root.Peer(id, this.options) : new root.Peer(this.options);
      p.on('disconnected', () => setTimeout(() => { if (p === this.peer && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
      return p;
    }
    host() {
      const p = this.broker(address(this.code));
      p.on('open', () => { this.kept = false; if (!this.linked) this.set('wait'); this.rival.call(); });
      p.on('error', e => {
        if (e.type === 'peer-unavailable') this.rival.missed(String(e.message));
        else if (e.type === 'unavailable-id') {
          p.destroy(); this.tries = (this.tries || 0) + 1;
          if (this.kept && this.tries < 6) { setTimeout(() => { if (p === this.peer) this.host(); }, 1500); return; }      // after a reload our own old self may still hold it
          this.code = ''; this.open(); this.fire('code', '');
        } else if (e.type === 'browser-incompatible') { this.set('off', 'webrtc'); this.rival.set('off', 'webrtc'); }
        else if (!this.linked) setTimeout(() => { if (p === this.peer && p.destroyed) this.host(); }, 3000);
      });
      p.on('connection', c => c.on('open', () => (/^v/.test(c.label) ? this.rival : this).join(c)));
    }
    dial() {
      this.set('wait', this.status === 'wait' ? this.why : '');
      const p = this.broker(), id = address(this.code);
      const later = ms => { clearTimeout(this.again); this.again = setTimeout(() => { p.destroy(); if (p === this.peer) this.dial(); }, ms); };
      // Found the screen but could not get through to it. PeerJS tells only the channel, so without this nobody would ever try again.
      const stuck = ms => { if (p === this.peer && !this.wired && this.status === 'wait') { this.set('wait', 'path'); later(ms); } };
      const call = () => {
        for (const label of ['ev', 'st']) {
          const c = p.connect(id, { label, reliable: label === 'ev', serialization: 'json', metadata: { n: PB.device().name } });
          if (!c) return;
          c.on('open', () => this.join(c)); c.on('error', () => stuck(1200));
        }
        clearTimeout(this.watch); this.watch = setTimeout(() => stuck(0), 12000);
      };
      p.on('open', call);
      p.on('error', e => { this.set('wait', e.type); later(2500); });
      this.redial = () => later(600);
    }
    /** When another phone took the paddle, stay away until someone taps this one. */
    ended(status) { this.set(status || 'wait', status ? '' : 'gone'); if (this.redial && !status) this.redial(); }
    claim() { if (this.status === 'busy' && this.redial) { this.set('wait'); this.redial(); } }
    rejoin() {
      if (this.peer) this.peer.destroy();
      this.ev = this.st = this.peer = null; this.redial = null; this.mine = {}; this.code = ''; this.set('wait'); this.open();
    }
  }

  /** The other player's screen, found by its code: one side reads the code out or sends a link, the other dials. */
  class PeerRival extends Wire {
    constructor(link) { super('screen'); this.link = link; this.status = 'idle'; this.rate = 30; this.open = []; this.want = false; this.mid = null; this.code = ''; this.up = false; this.boss = true; }
    get pinging() { return true; }
    /** code: the friend's, to dial. Without one, wait to be dialled. */
    seek({ mid = null, code = '' } = {}) { this.want = true; this.mid = mid; if (code) { this.code = code; this.failed = false; this.call(); } this.speak(); this.update(); }
    leave() { if (!this.want) return; this.want = false; this.mid = null; this.code = ''; clearTimeout(this.again); this.speak(); this.mine = {}; this.update(); }
    speak() { this.spoke = now(); if (this.ev && this.ev.open) this.ev.send({ p: { on: this.want ? 1 : 0 } }); }
    meet(partner) { super.meet(partner); this.up = false; }
    beat() { super.beat(); if (this.wired && now() - this.spoke > 1) this.speak(); }
    call() {
      const p = this.link.peer; clearTimeout(this.again);
      if (!this.code || !this.want || this.wired || !p || !p.open) return;     // host() calls again as soon as we are known to the broker
      if (this.code === this.link.code) return this.missed();
      for (const label of ['vev', 'vst']) { const c = p.connect(address(this.code), { label, reliable: label === 'vev', serialization: 'json', metadata: { n: PB.device().name } }); if (c) c.on('open', () => this.join(c)); }
      this.again = setTimeout(() => this.call(), 6000);
    }
    /** Nobody has that code. The answer takes seconds, and may be about one that was typed before. */
    missed(about) {
      if (!this.code || (about && !about.includes(address(this.code)))) return;
      this.failed = true; clearTimeout(this.again); this.again = setTimeout(() => this.call(), 2500); this.update();
    }
    join(c) {
      if (this.mid && this.was && c.peer !== this.was) { c.send({ p: { bye: 1 } }); setTimeout(() => c.close(), 400); return; }                // in the middle of a match with someone else
      super.join(c);
    }
    joined() {
      this.failed = false; clearTimeout(this.again); this.was = this.partner.id; this.partner.name = ''; this.partner.mine = false; this.partner.tag = 0;
      this.boss = this.link.peer.id < this.was; this.speak(); this.update(); if (this.mine.s) this.put({ s: this.mine.s });      // `up` stays: they may have spoken before the second channel opened
    }
    theirs(on) { this.up = on; this.update(); }
    ended(status) { this.up = false; if (status === 'busy') this.code = ''; if (this.want && this.code) this.again = setTimeout(() => this.call(), 1200); this.update(status); }
    update(status) {
      const open = this.wired && this.up && !this.want ? [{ id: this.partner.id, name: '', mine: false, tag: 0, calls: true }] : [];
      if (open.length !== this.open.length) { this.open = open; this.fire('open', open); }
      if (this.status === 'off') return;
      this.set(!this.want ? 'idle' : this.wired ? (this.up ? 'linked' : this.mid ? 'left' : 'wait') : this.mid ? 'lost' : 'wait', status || (this.wired || !this.code ? '' : this.failed ? 'missing' : 'calling'));
    }
    named() { return ''; }
  }

  /** The right link for wherever this page is running. */
  PB.connect = function connect(role, code, options) {
    const l = root.claude && typeof root.claude.use === 'function' ? new RoomLink(role) : new PeerLink(role, code, options);
    l.open();
    return l;
  };
  Object.assign(PB, { Link, RoomLink, PeerLink, now, isObj });
})(typeof window !== 'undefined' ? window : globalThis);
