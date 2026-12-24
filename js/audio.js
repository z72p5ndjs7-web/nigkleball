/* All sounds are made on the spot, so there is nothing to download and no delay before the "pop". */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class Sound {
    constructor() { this.level = 0.9; this.muted = false; this.ctx = null; }

    /** Browsers only allow sound after a tap: call this from every tap until it works. */
    unlock() {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return;
      if (!this.ctx) {
        // An iPhone switched to silent would mute the pop, and the pop is the only thing it can answer a hit with.
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
        const c = this.ctx = new C({ latencyHint: 'interactive' });
        this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : this.level;
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.12;
        this.out.connect(comp); comp.connect(c.destination);
        const n = this.hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }
    get ready() { return !!this.ctx && this.ctx.state === 'running'; }
    mute(on) { this.muted = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : this.level, this.ctx.currentTime, 0.02); }

    /* ---------- building blocks ---------- */

    tone(f0, f1, dur, vol, { type = 'sine', at = 0, pan = 0 } = {}) {
      const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); this.place(g, pan); o.start(t); o.stop(t + dur + 0.02);
    }
    noise(freq, q, dur, vol, { at = 0, pan = 0, type = 'bandpass', rise = 0.001, to = freq } = {}) {
      const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); this.place(g, pan); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    }
    place(node, pan) {
      if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(this.out); } else node.connect(this.out);
    }

    /* ---------- the game's sounds ---------- */

    /** The hollow pop of a plastic ball on a hard paddle. power 0…1.3, far: the opponent's. */
    pop(power = 0.5, { perfect = false, far = false, pan = 0 } = {}) {
      if (!this.ready) return;
      const k = clamp(power, 0, 1.3), v = (far ? 0.35 : 0.55 + 0.45 * k), f = (far ? 1020 : 1130) * (1 + 0.1 * k) * (1 + (Math.random() - 0.5) * 0.03);
      this.tone(f, f * 0.86, 0.07, 0.75 * v, { pan }); this.tone(f * 2.42, f * 2.2, 0.03, 0.22 * v, { pan });
      this.tone(330 + 60 * k, 150, 0.09, 0.55 * v * k, { pan }); this.noise(3200, 0.8, 0.018, 0.6 * v, { pan });
      if (perfect) { this.tone(1568, 1568, 0.28, 0.13, { at: 0.02 }); this.tone(2349, 2349, 0.34, 0.1, { at: 0.06 }); }
    }
    bounce(speed = 5, pan = 0) {
      if (!this.ready) return;
      const v = clamp(speed / 9, 0.12, 0.8); this.tone(620, 380, 0.05, 0.3 * v, { pan }); this.noise(1500, 1, 0.02, 0.22 * v, { pan });
    }
    net() { if (this.ready) { this.noise(420, 0.7, 0.16, 0.5); this.noise(1900, 1.2, 0.07, 0.16); } }
    whoosh(speed = 6) { if (this.ready) this.noise(500, 1.4, 0.2, clamp(speed / 26, 0.05, 0.4), { rise: 0.08, to: 1500 }); }
    tick() { if (this.ready) this.tone(880, 860, 0.05, 0.16, { type: 'triangle' }); }

    /** Short marimba phrases. */
    chime(kind) {
      if (!this.ready) return;
      const bar = (f, at, v = 0.26) => { this.tone(f, f, 0.42, v, { at }); this.tone(f * 3.98, f * 3.9, 0.07, v * 0.35, { at }); };
      ({
        ready: () => { bar(784, 0, 0.2); bar(1175, 0.08, 0.2); },
        point: () => { bar(659, 0); bar(880, 0.09); bar(1319, 0.18); },
        lost: () => { bar(440, 0, 0.2); bar(349, 0.12, 0.2); },
        side: () => { bar(587, 0, 0.18); bar(587, 0.12, 0.18); },
        bull: () => { [784, 988, 1175, 1568].forEach((f, i) => bar(f, i * 0.065)); },
        win: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => bar(f, i * 0.12, 0.3)); },
        lose: () => { [523, 440, 392, 330].forEach((f, i) => bar(f, i * 0.17, 0.22)); },
        link: () => { bar(523, 0, 0.2); bar(784, 0.1, 0.2); }
      }[kind] || (() => {}))();
    }
    /** A small stand full of people. */
    cheer(amount = 1) {
      if (!this.ready) return;
      const c = this.ctx, t = c.currentTime, dur = 0.9 + amount * 0.9;
      for (const [f, q, v] of [[520, 1.1, 0.5], [980, 1.5, 0.4], [1900, 1.3, 0.16]]) {
        const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
        s.buffer = this.hiss; s.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(f * 0.85, t); b.frequency.linearRampToValueAtTime(f * 1.12, t + 0.3); b.frequency.linearRampToValueAtTime(f * 0.92, t + dur); b.Q.value = q;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.34 * amount, t + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        lfo.frequency.value = 7 + Math.random() * 6; depth.gain.value = f * 0.12; lfo.connect(depth); depth.connect(b.frequency);
        s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
      }
      for (let i = 0; i < 16 * amount; i++) this.noise(1300 + Math.random() * 1400, 2, 0.02, 0.07, { at: 0.1 + Math.random() * dur * 0.8, pan: Math.random() * 2 - 1 });
    }
  }

  /* ---------- keeping the screen on ---------- */

  /* Nobody touches the iPad during a match, and the phone is being swung about, so both would go to sleep.
     The proper way first; where the page is not allowed that, a tiny silent film keeps iOS awake.
     (It must have sound, not loop, and be longer than a second, or iOS lets the screen sleep anyway.) */
  class Awake {
    constructor(film) { this.film = film; this.on = false; document.addEventListener('visibilitychange', () => { if (this.on && !document.hidden) this.start(); }); }
    async start() {
      this.on = true;
      if (this.lock && !this.lock.released) return;
      this.play();                                             // must begin inside the tap itself
      try { this.lock = await navigator.wakeLock.request('screen'); this.video.pause(); } catch { /* the film carries on */ }
    }
    play() {
      if (!this.video) {
        const v = this.video = document.createElement('video');
        v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.disableRemotePlayback = true;
        v.className = 'awake'; v.src = this.film; document.body.append(v);
        v.addEventListener('timeupdate', () => { if (v.currentTime > 5) v.currentTime = Math.random(); });
      }
      const p = this.video.play(); if (p) p.catch(() => {});
    }
  }

  Object.assign(PB, { Sound, Awake });
})(typeof window !== 'undefined' ? window : globalThis);
