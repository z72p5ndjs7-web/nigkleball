/* The players: jointed toy figures posed in world space, and the paddle in their hand. */
(function (root) {
  'use strict';
  const PB = root.PB;
  const D = Math.PI / 180;
  const ease = u => u * u * (3 - 2 * u);
  const mix = (a, b, k) => a + (b - a) * k;

  /** Direction from azimuth (0 = straight ahead, + towards the paddle side) and elevation, facing -z. */
  const dirOf = (az, el, side = 1) => [Math.cos(el * D) * Math.sin(az * D) * side, Math.sin(el * D), -Math.cos(el * D) * Math.cos(az * D)];

  /* key poses: tip azimuth, tip elevation, hand offset from the chest (paddle side, up, back) */
  const POSE = {
    ready: [8, 52, 0.24, -0.2, -0.36],
    f: { back: [128, 8, 0.52, -0.16, 0.14], hit: [80, -6, 0.5, -0.26, -0.26], end: [-42, 46, -0.14, 0.14, -0.42] },
    b: { back: [-128, 8, -0.36, -0.16, -0.04], hit: [-78, -4, -0.3, -0.24, -0.4], end: [42, 40, 0.5, 0.06, -0.34] },
    smash: { back: [165, 52, 0.3, 0.32, 0.12], hit: [12, 68, 0.26, 0.6, -0.24], end: [-24, -52, -0.12, -0.3, -0.42] },
    serve: { back: [172, -34, 0.36, -0.42, 0.26], hit: [22, -52, 0.34, -0.5, -0.24], end: [-10, 48, 0.08, 0.1, -0.5] }
  };
  /** A complete stroke as a function of time from contact. */
  function strokePose(phi, kind) {
    const k = POSE[kind] || POSE.f, R = POSE.ready, lerpPose = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
    if (phi <= -0.62) return R;
    if (phi < -0.2) return lerpPose(R, k.back, ease((phi + 0.62) / 0.42));
    if (phi < 0) { const u = (phi + 0.2) / 0.2; return lerpPose(k.back, k.hit, u * u); }
    if (phi < 0.2) { const u = 1 - phi / 0.2; return lerpPose(k.hit, k.end, 1 - u * u); }
    if (phi < 0.75) return lerpPose(k.end, R, ease((phi - 0.2) / 0.55));
    return R;
  }

  /** kind: the normal one is squarish with a stripe, the spin one round with rings, the power one long with chevrons. */
  function makePaddle(face, edge, kind = 'all', grip = 0x22304a) {
    const T = root.THREE, g = new T.Group();
    const shape = (w, h, r) => {
      const s = new T.Shape(), x = -w / 2, y = -h / 2;
      s.moveTo(x + r * 0.8, y); s.lineTo(x + w - r * 0.8, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r * 0.8, y); return s;
    };
    const round = r => { const s = new T.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); return s; };
    const part = (geo, color, y, z) => { const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color })); m.position.set(0, y, z); m.castShadow = true; g.add(m); return m; };
    const ex = (s, d) => new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 });
    const [outer, inner] = kind === 'spin' ? [round(0.132), round(0.12)] : kind === 'power' ? [shape(0.186, 0.32, 0.055), shape(0.164, 0.298, 0.046)] : [shape(0.215, 0.285, 0.07), shape(0.192, 0.262, 0.06)];
    part(ex(outer, 0.016), edge, 0.225, -0.008); part(ex(inner, 0.022), face, 0.225, -0.011);
    const mark = (geo, y) => { for (const s of [-1, 1]) { const m = part(geo, edge, y, s * 0.0125); if (s < 0) m.rotation.y = Math.PI; } };
    if (kind === 'spin') { mark(new T.RingGeometry(0.066, 0.086, 32), 0.225); mark(new T.RingGeometry(0.018, 0.038, 24), 0.225); }
    else if (kind === 'power') {
      const v = new T.Shape(); v.moveTo(-0.06, -0.022); v.lineTo(0, 0.03); v.lineTo(0.06, -0.022); v.lineTo(0.06, -0.05); v.lineTo(0, 0.002); v.lineTo(-0.06, -0.05); v.closePath();
      for (const y of [0.15, 0.225, 0.3]) mark(new T.ShapeGeometry(v), y);
    } else { mark(new T.PlaneGeometry(0.19, 0.035), 0.175); mark(new T.CircleGeometry(0.038, 20), 0.27); }
    part(new T.CylinderGeometry(0.018, 0.021, 0.15, 10), grip, 0.01, 0);
    part(new T.CylinderGeometry(0.026, 0.026, 0.014, 10), edge, -0.068, 0);
    g.scale.setScalar(1.3);
    g.userData.reach = 0.225 * 1.3;       // hand to the middle of the face
    return g;
  }

  class Figure {
    /** look: colours, plus sgn (+1 stands near and faces away from the camera). */
    constructor(look) {
      const T = root.THREE, L = this.look = look;
      this.group = new T.Group(); this.m = {};
      const lam = c => new T.MeshLambertMaterial({ color: c });
      const mk = (name, geo, color) => { const m = new T.Mesh(geo, lam(color)); m.castShadow = true; this.group.add(m); this.m[name] = m; return m; };
      const cyl = (a, b) => new T.CylinderGeometry(a, b, 1, 12), sph = (r, d = 14) => new T.SphereGeometry(r, d, Math.round(d * 0.7));
      mk('torso', new T.CapsuleGeometry(0.175, 0.26, 5, 16), L.shirt); mk('chest', new T.CylinderGeometry(0.182, 0.182, 0.055, 18), L.trim);
      mk('hips', new T.CapsuleGeometry(0.168, 0.05, 4, 16), L.shorts); mk('neck', cyl(0.06, 0.07), L.skin);
      for (const s of ['R', 'L']) {
        mk('upper' + s, cyl(0.066, 0.06), L.shirt); mk('shoulder' + s, sph(0.07), L.shirt); mk('elbow' + s, sph(0.052), L.skin); mk('fore' + s, cyl(0.05, 0.04), L.skin); mk('hand' + s, sph(0.062), L.skin);
        mk('thigh' + s, cyl(0.098, 0.082), L.shorts); mk('knee' + s, sph(0.068), L.skin); mk('shin' + s, cyl(0.066, 0.05), L.skin); mk('sock' + s, cyl(0.056, 0.054), 0xffffff); mk('shoe' + s, sph(0.1), L.shoes);
      }
      const h = this.head = new T.Group(), add = (geo, color, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new T.Mesh(geo, lam(color)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; h.add(m); return m; };
      add(sph(0.185, 20), L.skin, 0, 0, 0, 1, 1.06, 1);
      const top = add(new T.SphereGeometry(0.204, 24, 12, 0, Math.PI * 2, 0, 1.5), L.cap || L.hair, 0, 0.02, 0.004, 1, 1.02, 1);
      if (!L.cap) {                                                    // bare head: hairline up off the brow, and a headband
        top.rotation.x = 0.62;
        const band = add(new T.TorusGeometry(0.196, 0.016, 8, 32), 0xffffff, 0, 0.075, 0); band.rotation.x = Math.PI / 2 + 0.2;
      }
      add(new T.SphereGeometry(0.194, 24, 14, 0, Math.PI, 0.9, 1.1), L.hair, 0, 0, 0.006, 1, 1.04, 1);
      for (const s of [-1, 1]) add(sph(0.04, 8), L.skin, s * 0.185, -0.01, 0, 0.6, 1, 1);
      if (L.cap) add(new T.CylinderGeometry(0.15, 0.15, 0.016, 20, 1, false, Math.PI / 2, Math.PI), L.cap, 0, 0.055, -0.12, 1, 1, 1.15);
      for (const s of [-1, 1]) { add(sph(0.027, 10), 0x2a1c18, s * 0.066, 0.0, -0.17, 1, 1.35, 0.5); add(sph(0.03, 8), 0xf08c7a, s * 0.112, -0.055, -0.145, 1, 0.6, 0.4); }
      const smile = new T.Mesh(new T.TorusGeometry(0.045, 0.009, 6, 14, Math.PI), lam(0x8d3b2f)); smile.position.set(0, -0.058, -0.17); smile.rotation.z = Math.PI; h.add(smile);
      if (L.tail) { add(sph(0.075, 10), L.hair, 0, 0.03, 0.21, 0.8, 1, 1.2); add(sph(0.06, 10), L.hair, 0, -0.07, 0.25, 0.8, 1.7, 0.9); }
      this.group.add(h);
      this.paddles = {}; this.setPaddle('all');
      this.walk = 0; this.twist = 0; this.crouch = 0.06; this.lean = [0, 0]; this.handPos = null; this.off = null;
      this.vA = new T.Vector3(); this.vB = new T.Vector3(); this.vC = new T.Vector3(); this.up = new T.Vector3(0, 1, 0); this.qT = new T.Quaternion(); this.mB = new T.Matrix4();
    }

    setPaddle(kind) {
      if (this.kind === kind) return;
      this.kind = kind; if (this.paddle) this.paddle.visible = false;
      if (!this.paddles[kind]) this.group.add(this.paddles[kind] = makePaddle(this.look.paddle, (this.look.marks || {})[kind] || this.look.paddleEdge, kind));
      this.paddle = this.paddles[kind]; this.paddle.visible = true;
    }
    bone(name, a, b, r = 1) {
      const m = this.m[name], d = this.vA.subVectors(b, a), l = d.length() || 1e-4;
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(this.up, d.multiplyScalar(1 / l)); m.scale.set(r, l, r);
    }
    /** Middle joint of a two-bone limb from a to b, bending towards `pole`. */
    joint(a, b, l1, l2, pole, out) {
      const d = this.vA.subVectors(b, a), len = Math.max(0.05, d.length()), n = d.multiplyScalar(1 / len), c = Math.min(len, l1 + l2 - 0.002);
      const x = (l1 * l1 - l2 * l2 + c * c) / (2 * c), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const p = this.vB.copy(pole).addScaledVector(n, -pole.dot(n)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
      return out.copy(a).addScaledVector(n, x * (len > c ? len / c : 1)).addScaledVector(p, h);
    }

    /** s: {x, z, vx, vz, sgn, hand, phi, kind, contact, phone (quaternion | null), magnet, hold, lookAt} */
    update(dt, time, s) {
      const T = root.THREE, V = (x, y, z) => new T.Vector3(x, y, z), g = s.sgn, side = s.hand;
      const w = (x, y, z) => V(s.x + x * g, y, s.z + z * g);           // figure space (faces -z) → world
      const speed = Math.hypot(s.vx, s.vz), k = 1 - Math.exp(-dt * 10);
      const low = s.contact && s.phi > -0.5 && s.phi < 0.25 ? Math.max(0, 0.75 - s.contact.y) * 0.34 : 0;
      this.crouch += ((s.idle ? 0.03 : 0.075) + low + Math.min(speed, 4) * 0.012 - this.crouch) * k;
      this.lean[0] += (Math.max(-0.16, Math.min(0.16, s.vx * g * 0.035)) - this.lean[0]) * k; this.lean[1] += ((s.idle ? 0.02 : 0.1) + low * 0.6 - this.lean[1]) * k;
      const bob = Math.sin(time * 3.1 + g) * 0.008 + (speed > 0.6 ? Math.abs(Math.sin(this.walk)) * 0.025 : 0);
      const hip = w(0, 0.86 - this.crouch + bob, 0.02), chest = w(this.lean[0], 1.28 - this.crouch * 1.15 + bob, -this.lean[1]);

      /* the paddle: from the phone if there is one, else from the stroke animation */
      let tip, face, hand;
      const pose = strokePose(s.phi, s.kind);
      if (s.phone) {
        const t = PB.qRot(s.phone, [0, 1, 0]), f = PB.qRot(s.phone, [0, 0, 1]);
        tip = V(t[0] * g, t[1], t[2] * g); face = V(f[0] * g, f[1], f[2] * g);
        // Arm model: the hand follows where the paddle points, a little behind it.
        const o = V(t[0] * 0.62 + side * 0.2, t[1] * 0.4 - 0.26, t[2] * 0.42 - 0.2), n = Math.max(0.3, Math.min(0.62, o.length())); o.setLength(n);
        hand = V(chest.x + o.x * g, chest.y + 0.04 + o.y, chest.z + o.z * g);
      } else {
        const t = dirOf(pose[0], pose[1], side), f = dirOf(pose[0] - (s.kind === 'b' ? -90 : 90), s.kind === 'smash' ? -8 : 10, side);
        tip = V(t[0] * g, t[1], t[2] * g); face = V(f[0] * g, f[1], f[2] * g);
        if (s.kind === 'smash' || s.kind === 'serve') face.set(0, 0.15, -g);
        hand = V(chest.x + pose[2] * side * g, chest.y + pose[3], chest.z + pose[4] * g);
      }
      face.addScaledVector(tip, -face.dot(tip)); if (face.lengthSq() < 1e-4) face.set(0, 1, 0).addScaledVector(tip, -tip.y); face.normalize();
      const reach = this.paddle.userData.reach;
      if (s.contact && s.magnet > 0.002) {                             // bring the face onto the ball around contact
        const c = this.vC.set(s.contact.x, s.contact.y, s.contact.z).addScaledVector(tip, -reach).sub(hand);
        hand.addScaledVector(c, s.magnet);
      }
      if (!this.handPos) this.handPos = hand.clone();
      this.handPos.lerp(hand, 1 - Math.exp(-dt * (s.magnet > 0.3 ? 60 : 24)));
      const H = this.handPos;
      this.mB.makeBasis(this.vA.crossVectors(tip, face).clone(), tip, face); this.paddle.quaternion.setFromRotationMatrix(this.mB); this.paddle.position.copy(H);

      const want = Math.max(-0.55, Math.min(0.75, ((H.x - chest.x) * g * side) * 1.1 - 0.2)) * -side;
      this.twist += (want - this.twist) * (1 - Math.exp(-dt * 14));
      const yaw = (g > 0 ? 0 : Math.PI) + this.twist, ry = V(Math.cos(yaw), 0, -Math.sin(yaw));

      /* body */
      const spine = chest.clone().sub(hip), M = this.m;
      M.torso.position.copy(hip).addScaledVector(spine, 0.62); this.qT.setFromUnitVectors(this.up, spine.clone().normalize());
      M.torso.quaternion.copy(this.qT); M.torso.scale.set(1.12, 1, 0.86);
      M.chest.position.copy(hip).addScaledVector(spine, 0.68); M.chest.quaternion.copy(this.qT); M.chest.scale.set(1.12, 1, 0.88);
      M.hips.position.copy(hip); M.hips.quaternion.copy(this.qT); M.hips.scale.set(1.08, 1, 0.9);
      const neckTop = chest.clone().add(V(0, 0.24, -0.02 * g)); this.bone('neck', chest.clone().add(V(0, 0.1, 0)), neckTop);
      this.head.position.copy(neckTop).add(V(0, 0.13, -0.02 * g));
      if (s.lookAt) { const l = this.vA.set(s.lookAt.x, s.lookAt.y, s.lookAt.z).sub(this.head.position); this.head.rotation.set(0, 0, 0); const ty = Math.atan2(-l.x, -l.z), tx = Math.atan2(l.y, Math.hypot(l.x, l.z)); let dy = ty - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.head.rotation.order = 'YXZ'; this.lookY = mix(this.lookY || 0, Math.max(-0.9, Math.min(0.9, dy)), k); this.lookX = mix(this.lookX || 0, Math.max(-0.5, Math.min(0.6, tx)), k); this.head.rotation.y = yaw + this.lookY; this.head.rotation.x = this.lookX; }

      /* arms */
      const E = V(0, 0, 0), sh = d => chest.clone().addScaledVector(ry, d * 0.215).add(V(0, 0.09, 0));
      const arm = (n, S, P, pole) => { const e = this.joint(S, P, 0.27, 0.27, pole, E.clone()); this.bone('upper' + n, S, e); this.bone('fore' + n, e, P); M['shoulder' + n].position.copy(S); M['elbow' + n].position.copy(e); M['hand' + n].position.copy(P); };
      arm('R', sh(side), H, V(side * 0.5 * g, -1, 0.5 * g));
      const free = s.hold ? V(s.hold.x, s.hold.y - 0.06, s.hold.z) : chest.clone().add(V((-side * 0.3 + this.lean[0]) * g, -0.12 + Math.sin(time * 2.4) * 0.01, -0.28 * g));
      if (!this.freePos) this.freePos = free.clone(); this.freePos.lerp(free, 1 - Math.exp(-dt * 12));
      arm('L', sh(-side), this.freePos, V(-side * 0.6 * g, -1, 0.4 * g));

      /* legs: a stride while moving, a wide stance at rest */
      this.walk += speed * dt * 4.6;
      const go = Math.min(1, speed / 1.2), ux = speed > 0.05 ? s.vx / speed : 0, uz = speed > 0.05 ? s.vz / speed : 0;
      for (const [n, d] of [['R', 1], ['L', -1]]) {
        const ph = this.walk + (d > 0 ? 0 : Math.PI), sw = Math.sin(ph) * 0.24 * go, lift = Math.max(0, Math.cos(ph)) * 0.13 * go;
        const root_ = hip.clone().add(V(d * 0.095, -0.05, 0)), foot = V(s.x + d * (s.idle ? 0.13 : 0.2) + ux * sw, 0.085 + lift, s.z + uz * sw + (d * side * 0.05) * g);
        const kn = this.joint(root_, foot, 0.4, 0.4, V(d * 0.25, 0, -g), E.clone());
        this.bone('thigh' + n, root_, kn.clone().lerp(root_, 0.12)); M['knee' + n].position.copy(kn); this.bone('shin' + n, kn, foot);
        const ank = foot.clone().lerp(kn, 0.3); this.bone('sock' + n, foot, ank);
        M['shoe' + n].position.copy(foot).add(V(0, -0.035, -0.045 * g)); M['shoe' + n].scale.set(0.78, 0.62, 1.35);
      }
    }
  }

  Object.assign(PB, { Figure, makePaddle, strokePose });
})(window);
