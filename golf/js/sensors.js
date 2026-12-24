/* Getting at the phone's motion sensors, with everything that can go wrong on the way.
   start() must run inside a tap. onReady once readings arrive; onHelp(kind) when they cannot. */
(function (root) {
  'use strict';
  const PB = root.PB;

  PB.HELP = {
    app: ['แอป Claude อ่านเซ็นเซอร์ไม่ได้', 'คัดลอกลิงก์แล้วเปิดใน Safari หรือ Chrome บนโทรศัพท์เครื่องนี้ ล็อกอินบัญชีเดียวกับที่ใช้บน iPad'],
    refused: ['ยังไม่ได้อนุญาตให้ใช้เซ็นเซอร์', 'แตะปุ่มเดิมอีกครั้งแล้วเลือกอนุญาต ถ้าหน้าต่างไม่ขึ้น ให้เปิดสิทธิ์การเคลื่อนไหวจากเมนู Permissions ของหน้านี้'],
    denied: ['เครื่องนี้เคยกดไม่อนุญาตไว้', 'ปิดแท็บนี้ เปิดลิงก์ใหม่ แล้วเลือกอนุญาตเมื่อเครื่องถามเรื่องการเคลื่อนไหว'],
    tap: ['แตะอีกครั้งเดียว', 'เครื่องต้องการการแตะสดเพื่อเปิดเซ็นเซอร์'],
    silent: ['เซ็นเซอร์ไม่ส่งข้อมูลมา', 'ลองปิดแท็บแล้วเปิดใหม่ใน Safari หรือ Chrome ถ้ายังไม่ได้ ใช้การปัดหน้าจอแทนได้'],
    ios26: ['iOS รุ่นนี้ไม่ส่งข้อมูลเซ็นเซอร์ให้หน้าเว็บ', 'iOS 26.0 และ 26.1 มีข้อบกพร่องเรื่องนี้ อัปเดตเป็นรุ่นใหม่กว่าแล้วลองอีกครั้ง ระหว่างนี้ใช้การปัดหน้าจอแทนได้'],
    none: ['เครื่องนี้ไม่มีเซ็นเซอร์การเคลื่อนไหว', 'เปิดหน้านี้บนโทรศัพท์ หรือใช้การปัดหน้าจอแทน']
  };

  class Sensors {
    constructor({ onSample, onReady, onHelp, onNote }) {
      Object.assign(this, { onReady, onHelp, onNote }); this.got = false;
      this.reader = new PB.MotionReader({ ios: PB.device().ios, onSample: s => onSample(s, s.t - this.reader.tq > 0.5 ? s.t : this.reader.tq) });
      this.asked = this.ask();
    }
    /** On claude.ai the page itself needs leave before the browser is asked. Find out early, so the tap can act at once. */
    async ask() {
      if (!root.claude || typeof root.claude.use !== 'function') return;
      this.perm = await root.claude.use('permissions').catch(() => null); await this.leave();
      if (this.access === 'unavailable') this.onHelp('app');
    }
    async leave() { try { this.access = this.perm ? await this.perm.state('motion') : undefined; } catch { this.access = undefined; } return this.access; }

    start() {
      if (!('DeviceMotionEvent' in root)) return this.onHelp('none');
      if (this.access === 'unavailable') return this.onHelp('app');
      if (this.perm && this.access !== 'granted') {
        this.onNote('เลือกอนุญาตในหน้าต่างที่ขึ้นมา หน้านี้จะโหลดใหม่หนึ่งครั้ง');
        this.perm.request(['motion']).then(() => this.leave()).then(a => (a === 'denied' || a === 'prompt' ? this.onHelp('refused') : this.browser()), () => this.onHelp('refused'));
        return;
      }
      this.browser();
    }
    browser() {
      const gates = [root.DeviceMotionEvent, root.DeviceOrientationEvent].filter(E => E && typeof E.requestPermission === 'function');
      Promise.all(gates.map(E => E.requestPermission().catch(e => 'failed ' + (e && e.name)))).then(r => {
        if (r.includes('denied')) return this.onHelp('denied');
        if (r.some(a => a.startsWith('failed'))) { const again = this.tapped; this.tapped = true; return this.onHelp(again ? 'app' : 'tap'); }
        this.listen();
      });
    }
    listen() {
      if (this.got) return this.onReady();
      if (!this.listening) {
        this.listening = true;
        const at = e => { const n = performance.now(), t = e.timeStamp; return (t > n - 250 && t <= n + 5 ? t : n) / 1000; };
        root.addEventListener('deviceorientation', e => this.reader.orientation(e, at(e)));
        root.addEventListener('devicemotion', e => {
          const g = e.accelerationIncludingGravity, r = e.rotationRate;
          if (!(g && g.x != null) && !(r && r.alpha != null)) return;             // desktops send one empty event
          if (!this.got) { this.got = true; clearTimeout(this.wait); this.onReady(); }
          this.reader.motion(e, at(e));
        });
      }
      this.onNote('กำลังรอสัญญาณจากเซ็นเซอร์…'); clearTimeout(this.wait);
      this.wait = setTimeout(() => this.onHelp(/Version\/26\.[01]\b|OS 26_[01]\b/.test(navigator.userAgent) ? 'ios26' : PB.device().phone ? 'silent' : 'none'), 1800);
    }
  }

  /** Golf's own noises, on top of the ones audio.js makes. */
  class GolfSound extends PB.Sound {
    /** power 0…1.2 */
    strike(kind, power = 0.8) {
      if (!this.ready) return;
      const k = Math.max(0.15, Math.min(1.2, power));
      if (kind === 'putter') { this.tone(1750, 1500, 0.05, 0.34 * k + 0.1); this.noise(2600, 1.2, 0.015, 0.2); return; }
      if (kind === 'wood' || kind === 'hybrid') { this.tone(2650, 2380, 0.13, 0.36 * k, { type: 'triangle' }); this.tone(1320, 1180, 0.09, 0.4 * k); this.noise(4200, 0.9, 0.03, 0.9 * k); this.tone(240, 120, 0.07, 0.4 * k); return; }
      this.noise(3300, 0.8, 0.026, 0.95 * k); this.tone(980, 700, 0.05, 0.42 * k); this.tone(190, 90, 0.1, 0.5 * k); this.noise(900, 0.7, 0.09, 0.3 * k, { at: 0.012 });
    }
    thud(power = 0.5) { if (this.ready) { this.tone(130, 60, 0.09, 0.35 * power); this.noise(500, 0.8, 0.06, 0.22 * power); } }
  }
  Object.assign(PB, { Sensors, GolfSound });
})(window);
