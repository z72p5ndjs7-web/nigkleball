/* The player on the mat: a plain figure whose club copies the phone. The arms, shoulders and hips follow the club.
   Everything is worked out for a right-handed player; a left-handed one is the mirror image. */
(function (root) {
  'use strict';
  const PB = root.PB, { qMul, qAxis, qRot, qNorm, addressPose, shaftAt, phase, slerp } = PB;
  const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), GRIP = 0.12;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = a => Math.hypot(a[0], a[1], a[2]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const mirror = q => [q[0], q[1], -q[2], -q[3]];
  const INK = { skin: 0xd9a07a, shirt: 0xf6f3ea, pants: 0x24364a, shoe: 0xffffff, cap: 0xe8452f, belt: 0x141c24, steel: 0xc9d1d8, dark: 0x1c2126, grip: 0x15181b, putt: 0xb9c2ca };

  class Golfer {
    constructor(scene) {
      const T = root.THREE, g = this.g = new T.Group(), mat = c => new T.MeshLambertMaterial({ color: c });
      this.m = Object.fromEntries(Object.entries(INK).map(([k, c]) => [k, mat(c)]));
      const make = (geo, m) => { const o = new T.Mesh(geo, this.m[m]); o.castShadow = true; g.add(o); return o; };
      const bone = (r0, r1, m) => { const o = make(new T.CylinderGeometry(r1, r0, 1, 12), m); o.userData.bone = true; return o; }, knob = (r, m) => make(new T.SphereGeometry(r, 16, 12), m);
      this.head = knob(0.105, 'skin'); this.cap = make(new T.SphereGeometry(0.115, 16, 8, 0, Math.PI * 2, 0, 1.5), 'cap'); this.peak = make(new T.BoxGeometry(0.13, 0.014, 0.15), 'cap'); this.neck = bone(0.05, 0.05, 'skin');
      this.torso = make(new T.CylinderGeometry(0.165, 0.14, 1, 18), 'shirt'); this.yoke = make(new T.SphereGeometry(0.165, 18, 12), 'shirt'); this.hips = make(new T.SphereGeometry(0.165, 16, 12), 'pants');
      this.side = [-1, 1].map(() => ({ shoulder: knob(0.075, 'shirt'), sleeve: bone(0.066, 0.056, 'shirt'), fore: bone(0.044, 0.034, 'skin'), elbow: knob(0.046, 'skin'), thigh: bone(0.088, 0.068, 'pants'), shin: bone(0.066, 0.052, 'pants'), knee: knob(0.07, 'pants'), shoe: make(new T.BoxGeometry(0.27, 0.08, 0.1), 'shoe') }));
      this.hand = [knob(0.05, 'skin'), knob(0.048, 'skin')];
      this.club = new T.Group(); g.add(this.club);
      scene.add(g);
      this.u = 0; this.q = null; this.set(PB.clubOf('7i'), 1);
    }

    /** Which club, which hand. */
    set(club, hand) {
      if (this.kind === club && this.side0 === hand) return;
      const T = root.THREE; this.kind = club; this.side0 = hand; this.g.scale.x = hand;
      this.K = addressPose(club.lie, 1); this.q = null; this.s0 = shaftAt(club.lie, 1);
      this.reach = club.length - GRIP; const c = this.club; for (const o of c.children.slice()) { c.remove(o); o.geometry.dispose(); }
      const lie = club.lie * D, out = 0.032, hx = out * Math.sin(lie), hy = out * Math.cos(lie);              // from the end of the shaft to the middle of the head
      const put = (geo, m, x, y, z) => { const o = new T.Mesh(geo, this.m[m]); o.position.set(x, y, z); o.castShadow = true; c.add(o); return o; };
      // Along +y down the shaft from the hands; z out of the face; at address the head's length lies level, square to the target.
      const L = this.reach; put(new T.CylinderGeometry(0.0065, 0.0055, L, 8), 'steel', 0, L / 2, 0); put(new T.CylinderGeometry(0.0125, 0.015, 0.28, 10), 'grip', 0, 0.02, 0);
      if (club.kind === 'wood' || club.kind === 'hybrid') { const k = club.id === '1w' ? 1 : club.kind === 'wood' ? 0.82 : 0.68, h = put(new T.SphereGeometry(1, 18, 12), 'dark', hx, L + hy, -0.045 * k); h.scale.set(0.034 * k, 0.062 * k, 0.056 * k); h.rotation.z = -lie; const f = put(new T.BoxGeometry(0.05 * k, 0.1 * k, 0.006), 'steel', hx, L + hy, 0.008); f.rotation.z = h.rotation.z; }
      else if (club.kind === 'putter') { const h = put(new T.BoxGeometry(0.026, 0.115, 0.03), 'putt', hx, L + hy, 0); h.rotation.z = -lie; }
      else { const h = put(new T.BoxGeometry(0.055, 0.078, 0.011), 'steel', hx, L + hy, 0); h.rotation.set(0, club.loft * D, -lie, 'ZYX'); }
      // At address the head sits right behind the ball, which fixes where the hands are and so where to stand.
      this.hands0 = add([-out, 0.03, 0.05], this.s0, -this.reach);
      const w = club.kind === 'putter' ? 0.85 : 1; this.chest = [this.hands0[0] - 0.13, 1.32 * (0.985 + 0.015 * w), 0.03]; this.hip = [this.chest[0] - 0.27, 0.9, 0.03]; this.stance = club.id === '1w' ? 0.29 : club.kind === 'putter' ? 0.16 : 0.22;
      const d = sub(this.hands0, this.chest); this.arm = len(d); this.d0 = unit(d);
    }

    /** q: the club's attitude in the range's world, or null for a quiet address. u: how far round the swing, radians. */
    update(dt, q, u, time) {
      const want = q ? (this.side0 < 0 ? mirror(q) : q) : this.K, f = q ? 1 - Math.exp(-dt * 34) : 1 - Math.exp(-dt * 5);
      this.q = this.q ? slerp(this.q, want, f) : want.slice(); const to = q ? u : 0; this.u = Math.abs(to - this.u) > 3.6 ? to : this.u + (to - this.u) * f;      // a fresh address starts the count again
      const Q = this.q, s = qRot(Q, [0, 1, 0]);
      const swing = clamp(this.u, -4.9, 4.7), a = clamp(swing * 0.62, -2.85, 2.75), quiet = this.kind.kind === 'putter' ? 0.25 : 1, turn = a * 0.52 * quiet, twist = (a < 0 ? a * 0.22 : a * 0.42) * quiet;
      const breathe = q ? 0 : Math.sin(time * 1.6) * 0.004, shift = (a < 0 ? 0.03 : -0.07) * Math.min(1, Math.abs(a)) * quiet;         // weight goes back, then through
      const hip = add(this.hip, [0, 0, shift]), chest = add(this.chest, [a > 1 ? -0.08 * (a - 1) : 0, breathe + (a > 1 ? 0.05 * (a - 1) : 0), shift * 0.7]);

      /* hands on their arc round the chest */
      const grow = 1 - 0.1 * Math.min(1, Math.abs(a) / 2.6), dir = [this.d0[0] * Math.cos(a), this.d0[1] * Math.cos(a), this.d0[2] * Math.cos(a) - Math.sin(a)];
      const hands = add(chest, dir, this.arm * grow);
      this.club.position.set(...hands); this.club.quaternion.set(Q[1], Q[2], Q[3], Q[0]);
      this.put(this.hand[0], add(hands, s, -0.035)); this.put(this.hand[1], add(hands, s, 0.035));

      /* trunk: turned about the spine */
      const spine = unit(sub(chest, hip)), yaw = qAxis(...spine, turn), top = add(chest, spine, 0.02), mid = add(add(hip, chest).map(v => v / 2), spine, 0.035);
      this.torso.position.set(...mid); this.torso.scale.set(0.82, len(sub(chest, hip)) + 0.09, 1.12);
      this.orient(this.torso, spine, qRot(yaw, unit(cross(spine, cross([1, 0, 0], spine)))));
      this.yoke.position.set(...add(chest, spine, 0.055)); this.yoke.scale.set(0.8, 0.46, 1.16); this.orient(this.yoke, spine, qRot(yaw, unit(cross(spine, cross([1, 0, 0], spine)))));
      this.put(this.hips, add(hip, [0.01, 0, 0])); this.hips.scale.set(0.95, 0.85, 1.12);
      const look = this.kind.kind === 'putter' ? 0 : clamp(a - 0.9, 0, 1.3), head = add(add(chest, spine, 0.25), [0.055, 0, 0]);
      this.put(this.head, head); this.bone(this.neck, top, head);
      const nod = qNorm(qMul(qAxis(0, 1, 0, look), qAxis(0, 0, 1, -0.62 * (1 - look / 1.7)))), up = qRot(nod, [0, 1, 0]), fore = qRot(nod, [1, 0, 0]);
      this.cap.position.set(...add(head, up, 0.012)); this.orient(this.cap, up, fore); this.peak.position.set(...add(add(head, up, 0.035), fore, 0.13)); this.orient(this.peak, up, fore);

      /* arms and legs. side 0 is the trailing (right) one, nearer the camera */
      [1, -1].forEach((z, i) => {
        const b = this.side[i], sh = add(chest, qRot(yaw, [0.0, -0.015, 0.185 * z])), hd = add(hands, s, i ? -0.035 : 0.035);
        const el = this.bend(sh, hd, 0.31, 0.31, add([0.12, -1, 0], [0, 0, z], 0.35 + (i === 0 && a < 0 ? 0.3 : 0)));
        this.put(b.shoulder, sh); this.bone(b.sleeve, sh, el); this.put(b.elbow, el); this.bone(b.fore, el, hd);
        const ft = [this.hip[0] + 0.1, 0.045, 0.03 + z * this.stance], hj = add(hip, qRot(qAxis(0, 1, 0, twist), [0.02, -0.04, 0.095 * z])), heel = i === 0 ? clamp(a - 0.5, 0, 1.6) * 0.075 : 0, an = add(ft, [-0.04, 0.05 + heel, 0]);
        const kn = this.bend(hj, an, 0.44, 0.42, [1, 0, i === 0 ? -clamp(a, 0, 1.6) * 0.8 : 0]);
        this.bone(b.thigh, hj, kn); this.put(b.knee, kn); this.bone(b.shin, kn, an); b.shoe.position.set(ft[0] + 0.03, ft[1] + heel * 0.45, ft[2]); b.shoe.rotation.set(0, i === 0 ? clamp(a, 0, 1.4) * 0.5 : 0.2, -heel * 2.2);
      });
    }
    put(o, p) { o.position.set(p[0], p[1], p[2]); }
    bone(o, a, b) { const d = sub(b, a), l = len(d); o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.scale.y = l; const T = root.THREE; o.quaternion.setFromUnitVectors(this.t0 || (this.t0 = new T.Vector3(0, 1, 0)), (this.t1 || (this.t1 = new T.Vector3())).set(d[0] / l, d[1] / l, d[2] / l)); }
    /** Object's y along `up`, its x as near `fore` as that allows. */
    orient(o, up, fore) { const z = unit(cross(fore, up)), x = cross(up, z), T = root.THREE, m = this.m4 || (this.m4 = new T.Matrix4()); m.set(x[0], up[0], z[0], 0, x[1], up[1], z[1], 0, x[2], up[2], z[2], 0, 0, 0, 0, 1); o.quaternion.setFromRotationMatrix(m); }
    /** The middle joint of a two-part limb, bent towards `pole`. */
    bend(a, b, l1, l2, pole) {
      const d = sub(b, a), n = Math.max(0.05, len(d)), far = Math.min(n, l1 + l2 - 0.002), u = unit(d), x = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const k = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2]; return add(add(a, u, x * n / far), unit(add(pole, u, -k)), h);
    }
  }

  /** A stock swing for when there is no phone: [attitude, u] at time t. The club meets the ball at PB.CANNED s. */
  PB.CANNED = 1.12;
  PB.canned = function (t, club, hand, size = 1) {
    const e = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, top = (club.kind === 'putter' ? 22 : 238) * size, end = (club.kind === 'putter' ? 26 : 225) * size;
    let u = t < 0.8 ? -top * e(t / 0.8) : t < PB.CANNED ? -top * (1 - Math.pow((t - 0.8) / (PB.CANNED - 0.8), 1.7)) : t < 2.7 ? end * (1 - Math.pow(1 - clamp((t - PB.CANNED) / 0.55, 0, 1), 2.2)) : end * (1 - e((t - 2.7) / 0.9));
    u *= D; const s0 = shaftAt(club.lie, hand), N = cross(s0, [0, 0, -1]), roll = -u * 0.32 * hand * (club.kind === 'putter' ? 0 : 1);
    return { q: qMul(qAxis(...unit(N), u), qMul(addressPose(club.lie, hand), qAxis(0, 1, 0, roll))), u, done: t > 3.6 };
  };
  void phase; PB.Golfer = Golfer;
})(window);
