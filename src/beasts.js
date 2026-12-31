// The beasts. Same springs as the people, on four legs: hands are front paws, feet are hind paws,
// and the point that would be a weapon's tip is the end of the tail.
import * as THREE from 'three';
import { Fighter } from './fighter.js';
import { WEAPONS, matte, add } from './weapons.js';
import { sfx } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const UP = V(0, 1, 0), F = V(), S = V(), U = V(), a1 = V(), mat = new THREE.Matrix4();
const face = (obj, fwd, up) => { F.copy(fwd).normalize(); S.crossVectors(up, F); if (S.lengthSq() < 1e-4) S.set(1, 0, 0); S.normalize(); U.crossVectors(F, S); obj.quaternion.setFromRotationMatrix(mat.makeBasis(S, U, F)); };
const ball = (r, w = 20) => new THREE.SphereGeometry(r, w, Math.round(w * 0.7));
const glow = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.5 });
const spike = (parent, r, len, colour, pos, dir) => { const m = add(parent, new THREE.ConeGeometry(r, len, 8).translate(0, len / 2, 0), colour, ...pos, 0.6); m.quaternion.setFromUnitVectors(UP, V(...dir).normalize()); return m; };
// a tapering, curved horn
function horn(parent, pts, r, colour) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n = 9;
  for (let i = 0; i < n; i++) { const a = c.getPoint(i / n), b = c.getPoint((i + 1) / n), m = add(parent, new THREE.CylinderGeometry(r * (1 - (i + 1) / n) + 0.003, r * (1 - i / n) + 0.003, a.distanceTo(b) * 1.12, 10), colour, 0, 0, 0, 0.6); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); }
}

const SHAPES = {
  lion: { spine: 1.02, neck: 0.62, tipOf: 'hip', tip: 0.95, arm: 0.95, leg: 0.95, girth: 0.32, wide: 0.6,
    stand: { hip: [0, 0.84, -0.55], chest: [0, 0.92, 0.46], head: [0, 1.24, 0.98], tip: [0, 0.62, -1.45], fore: [0.21, 0.5], hind: [0.21, -0.62] } },
  dragon: { spine: 1.06, neck: 1.06, tipOf: 'hip', tip: 1.75, arm: 1.05, leg: 1.05, girth: 0.34, wide: 0.66,
    stand: { hip: [0, 0.86, -0.6], chest: [0, 1.0, 0.45], head: [0, 1.78, 1.13], tip: [0, 0.2, -2.2], fore: [0.3, 0.5], hind: [0.32, -0.65] } },
};

export class Beast extends Fighter {
  shapeOf(def) { return SHAPES[def.beast]; }
  arm(kind) { this.weapon = kind; this.w = WEAPONS[kind]; this.weaponObj ||= new THREE.Group(); }
  // the mouth, for things that come out of it
  muzzle() { return V(0, -0.05, 0.6).multiplyScalar(this.size).applyQuaternion(this.head.quaternion).add(this.p.head); }
  // extra room in front, so nobody stands inside the teeth
  snout(x, z) { return Math.max(0, (x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) / (Math.hypot(x, z) || 1)) * 0.32 * this.size; }
  attack(m) { super.attack(m); const deep = this.def.voice.beast; if (m.style === 'roar') sfx.beast(this.pos, deep, { dur: 1.5, loud: 1.1, up: 1.5 }); else if (m.style !== 'clawL') sfx.beast(this.pos, deep, { dur: 0.45 + Math.random() * 0.2, loud: 0.42, up: 1.2 }); }
  die(x, z, k) { super.die(x, z, k * 0.7); sfx.beast(this.pos, this.def.voice.beast, { dur: 1.7, loud: 0.8, up: 1.25 }); }
  get lion() { return this.def.beast === 'lion'; }

  build() {
    const lion = this.def.beast === 'lion', skin = lion ? 0xb98a52 : 0x4a4f55, dark = lion ? 0x8a6238 : 0x33373d, pale = lion ? 0xd9b88a : 0x9a5f3e, bone = 0xe2d6ba, o = this.obj;
    this.colour = skin; this.open = 0; this.roll_ = 0; this.eyes = []; this.wings = [];
    const body = this.torso = new THREE.Group(), head = this.head = new THREE.Group(), jaw = this.jaw = new THREE.Group(); o.add(body, head); head.add(jaw);
    const part = (parent, r, c, p, s, w) => { const m = add(parent, ball(r, w), c, ...p); m.scale.set(...s); return m; };
    // chest, belly and haunches, along +Z
    part(body, 0.36, skin, [0, 0.03, 0.36], [0.95, 1.08, 1.15]); part(body, 0.3, skin, [0, 0.0, -0.05], [0.95, 0.95, 1.7]); part(body, 0.33, skin, [0, 0.02, -0.5], [0.95, 1, 1.05]); part(body, 0.28, pale, [0, -0.12, 0.08], [0.85, 0.8, 1.9]);
    for (const s of [-1, 1]) { part(body, 0.2, skin, [s * 0.24, -0.06, 0.42], [0.8, 1.35, 1.1]); part(body, 0.22, skin, [s * 0.22, -0.05, -0.52], [0.8, 1.35, 1.25]); }
    if (lion) {
      // skull, muzzle, jaw
      part(head, 0.25, skin, [0, 0.02, 0], [1, 0.95, 1.05]); part(head, 0.15, pale, [0, -0.06, 0.24], [1.05, 0.75, 1.1]); add(head, new THREE.BoxGeometry(0.13, 0.1, 0.24), skin, 0, 0.04, 0.22).rotation.x = 0.18; part(head, 0.055, 0x3a2a24, [0, 0.01, 0.38], [1.25, 0.8, 0.8], 12);
      jaw.position.set(0, -0.1, 0.08); part(jaw, 0.13, pale, [0, -0.045, 0.14], [0.95, 0.45, 1.25]); part(jaw, 0.09, 0x7a3a34, [0, 0.0, 0.15], [0.9, 0.25, 1.3], 12); part(jaw, 0.09, 0x3d2a20, [0, -0.1, 0.17], [0.8, 1, 0.7], 12);
      for (const s of [-1, 1]) {
        spike(head, 0.026, 0.13, bone, [s * 0.075, -0.1, 0.33], [0, -1, 0.05]); spike(jaw, 0.022, 0.09, bone, [s * 0.065, -0.02, 0.27], [0, 1, 0.1]);
        part(head, 0.085, skin, [s * 0.19, 0.22, -0.02], [1, 1, 0.5], 12); part(head, 0.05, dark, [s * 0.19, 0.22, 0.03], [1, 1, 0.4], 10);
        this.eye(head, s, 0.105, 0.085, 0.215, 0.05, 0xe0a83c); const b = add(head, new THREE.BoxGeometry(0.15, 0.05, 0.08), dark, s * 0.1, 0.145, 0.215); b.rotation.set(0.2, 0, s * 0.42);
        for (let i = 0; i < 3; i++) add(head, new THREE.BoxGeometry(0.012, 0.075, 0.02), 0x7a4a3a, s * 0.17, 0.02, 0.17).position.y += (i - 1) * 0.001; // scars
      }
      // a mane of dark spikes, three rings deep
      const mane = this.mane = new THREE.Group(); head.add(mane);
      for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 15; i++) { const a = (i + ring * 0.5) / 15 * Math.PI * 2, low = Math.cos(a) < -0.3 ? 1.35 : 1, r = 0.2 + ring * 0.035; spike(mane, 0.095, (0.27 + ring * 0.05) * low, [0x5a3822, 0x4a2d1c, 0x3d2518, 0x6b4429][(i + ring) % 4], [Math.sin(a) * r, Math.cos(a) * r, 0.03 - ring * 0.1], [Math.sin(a), Math.cos(a), -0.25 - ring * 0.42]); }
      part(body, 0.34, 0x4a2d1c, [0, 0.1, 0.5], [1.05, 1.1, 0.85]);
      // the collar he broke
      add(body, new THREE.TorusGeometry(0.385, 0.045, 8, 26), 0x6d6f72, 0, 0.05, 0.3, 0.5); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; spike(body, 0.035, 0.13, 0x9aa0a4, [Math.sin(a) * 0.42, 0.05 + Math.cos(a) * 0.42, 0.3], [Math.sin(a), Math.cos(a), 0]); }
      this.neckR = [0.24, 0.2]; this.tailR = [0.05, 0.035]; this.tuft = part(o, 0.1, 0x4a2d1c, [0, 0, 0], [1, 1, 1.5], 12);
    } else {
      part(head, 0.2, skin, [0, 0.02, 0], [1.05, 0.95, 1.25]); const sn = add(head, new THREE.CylinderGeometry(0.1, 0.17, 0.42, 14).rotateX(Math.PI / 2), skin, 0, 0.0, 0.32); sn.scale.y = 0.72; part(head, 0.1, skin, [0, 0, 0.53], [1.05, 0.75, 0.7], 14);
      jaw.position.set(0, -0.09, 0.05); const j = add(jaw, new THREE.CylinderGeometry(0.075, 0.14, 0.46, 12).rotateX(Math.PI / 2), dark, 0, -0.035, 0.27); j.scale.y = 0.45; this.throat = new THREE.Mesh(ball(0.1, 12), glow(0xc8733a)); this.throat.scale.set(0.9, 0.35, 1.9); this.throat.position.set(0, 0.01, 0.22); jaw.add(this.throat);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) { spike(head, 0.02, i ? 0.075 : 0.13, bone, [s * (0.085 + i * 0.016), -0.055, 0.52 - i * 0.085], [s * 0.1, -1, 0]); spike(jaw, 0.017, 0.07, bone, [s * (0.06 + i * 0.016), -0.01, 0.46 - i * 0.09], [s * 0.1, 1, 0]); }
        part(head, 0.028, 0x1f2124, [s * 0.05, 0.05, 0.585], [1, 1, 1], 8);
        this.eye(head, s, 0.125, 0.09, 0.14, 0.05, 0xe39a3f); const b = add(head, new THREE.BoxGeometry(0.1, 0.055, 0.2), dark, s * 0.125, 0.15, 0.13); b.rotation.set(0.25, s * -0.25, s * 0.35);
        horn(head, [[s * 0.11, 0.12, -0.1], [s * 0.2, 0.26, -0.28], [s * 0.24, 0.34, -0.52], [s * 0.17, 0.5, -0.72]], 0.062, bone); horn(head, [[s * 0.17, 0.0, -0.1], [s * 0.3, 0.0, -0.24], [s * 0.36, 0.06, -0.4]], 0.04, bone);
        // wings: an arm, three fingers and the skin between them
        const w = new THREE.Group(); w.position.set(s * 0.2, 0.26, 0.28); body.add(w); this.wings.push(w); w.side = s;
        const tips = [[1.15, 0.95, -0.05], [1.75, 0.5, -0.35], [1.6, -0.05, -0.75], [1.05, -0.3, -1.0], [0.1, -0.1, -0.95]], wrist = [0.75, 0.75, 0], pts = [[0, 0, 0], wrist, ...tips].map(([x, y, z]) => [s * x, y, z]), tri = [[0, 1, 6], [1, 2, 3], [1, 3, 4], [1, 4, 5], [1, 5, 6]], arr = [];
        for (const t of tri) for (const i of s > 0 ? t : [t[0], t[2], t[1]]) arr.push(...pts[i]);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); const skinM = matte(0x7d4238).clone(); skinM.side = THREE.DoubleSide; const m = new THREE.Mesh(g, skinM); m.castShadow = true; w.add(m);
        for (const [i, k, r] of [[0, 1, 0.055], [1, 2, 0.035], [1, 3, 0.032], [1, 4, 0.03], [1, 5, 0.028]]) { const A = V(...pts[i]), B = V(...pts[k]), f = add(w, new THREE.CylinderGeometry(r * 0.45, r, A.distanceTo(B), 8), dark); f.position.addVectors(A, B).multiplyScalar(0.5); f.quaternion.setFromUnitVectors(UP, B.sub(A).normalize()); }
        spike(w, 0.035, 0.16, bone, pts[1], [s * 0.2, 1, 0.3]);
      }
      for (let i = 0; i < 6; i++) spike(body, 0.07, 0.2 - Math.abs(i - 2.5) * 0.015, dark, [0, 0.3 - Math.abs(i - 3) * 0.015, 0.55 - i * 0.23], [0, 1, -0.5]);
      this.neckR = [0.24, 0.15]; this.tailR = [0.2, 0.04]; this.tuft = new THREE.Group(); o.add(this.tuft); for (const s of [-1, 1]) spike(this.tuft, 0.07, 0.26, bone, [0, 0, 0], [s * 0.8, 0.15, -0.7]); spike(this.tuft, 0.06, 0.3, bone, [0, 0, 0], [0, 0.1, -1]);
    }
    const chain = (n, c, back) => Array.from({ length: n }, () => { const m = add(o, ball(1, 14), c); if (back) spike(m, 0.32, 0.95, dark, [0, 0.8, 0], [0, 1, -0.45]); return m; });
    this.neck = chain(lion ? 4 : 9, skin, !lion); this.tail = chain(lion ? 12 : 14, skin, !lion);
    const bone1 = (r1, r2) => add(o, new THREE.CylinderGeometry(r1, r2, 1, 12), skin);
    this.legs = [0, 1, 2, 3].map((i) => { const fat = lion ? 1 : 0.95; const g = { a: bone1(0.13 * fat, 0.09 * fat), b: bone1(0.09 * fat, 0.075 * fat), k: add(o, ball(0.095 * fat, 12), skin), paw: new THREE.Group() }; o.add(g.paw); add(g.paw, ball(0.125, 14), lion ? pale : dark, 0, 0, 0.04).scale.set(1, 0.62, 1.3); for (const x of [-0.07, 0, 0.07]) spike(g.paw, 0.024, 0.12, lion ? bone : 0xcfc2a4, [x, -0.01, 0.17], [0, -0.35, 1]); g.fore = i < 2; g.s = i % 2 ? -1 : 1; return g; });
  }
  eye(head, s, x, y, z, r, colour) {
    const e = new THREE.Group(); e.position.set(s * x, y, z); head.add(e); const m = new THREE.Mesh(ball(r, 12), glow(colour)); m.scale.z = 0.6; e.add(m);
    const p = add(e, ball(r * 0.55, 8), 0x17130f, s * 0.006, 0, r * 0.45); p.scale.set(0.38, 1.4, 0.5); e.rotation.y = s * (this.lion ? 0.25 : 0.7); this.eyes.push(e);
  }

  pose() {
    const st = this.bones.stand, go = clamp(Math.hypot(this.vel.x, this.vel.z) / 3.4, 0, 1), s = Math.sin(this.phase), c = Math.cos(this.phase), now = performance.now() / 1000 + this.seed, breathe = Math.sin(now * 1.7) * 0.018;
    const paw = (side, [x, z], k) => [side * x, 0.08 + Math.max(0, Math.cos(this.phase + k)) * 0.24 * go, z + Math.sin(this.phase + k) * 0.36 * go];
    const g = { hip: [...st.hip], chest: [...st.chest], head: [...st.head], tip: [...st.tip], handR: paw(1, st.fore, 0), handL: paw(-1, st.fore, Math.PI), footR: paw(1, st.hind, Math.PI), footL: paw(-1, st.hind, 0) };
    g.chest[1] += breathe + Math.abs(s) * 0.06 * go; g.hip[1] += Math.abs(c) * 0.06 * go; g.head[1] += breathe * 2 + s * 0.05 * go; g.head[0] += Math.sin(now * 0.9) * 0.05; g.tip[0] += Math.sin(now * 2.2) * 0.42; g.tip[1] += Math.sin(now * 1.3) * 0.12;
    if (go > 0.05) { const a = Math.atan2(this.vel.x, this.vel.z) - this.yaw; for (const [k, z0] of [['handR', st.fore[1]], ['handL', st.fore[1]], ['footR', st.hind[1]], ['footL', st.hind[1]]]) { const z = g[k][2] - z0; g[k][2] = z0 + z * Math.cos(a); g[k][0] -= z * Math.sin(a); } }
    if (this.free && !this.lion && this.pos.z < -8) { g.head[1] -= 0.75; g.head[2] += 0.15; } // ducks under the gate
    let spin = 0, open = this.talking > 0 ? 0.35 + Math.abs(Math.sin(now * 7)) * 0.5 : 0.08, wing = 0.12 + Math.sin(now * 1.6) * 0.05, pitch = 0;
    const m = this.move, wind = this.state === 'wind' ? ease(this.t / (m.wind * 0.75)) : 1, cut = this.state === 'swing' ? ease(this.t / m.swing) : this.state === 'rest' ? 1 : 0;
    // rear up: weight goes back over the hips
    const rear = (k) => { g.hip[1] -= 0.08 * k; g.chest[1] += 0.62 * k; g.chest[2] -= 0.32 * k; g.head[1] += 0.72 * k; g.head[2] -= 0.42 * k; for (const h of ['handR', 'handL']) { g[h][1] += 0.85 * k; g[h][2] += 0.12 * k; } };
    if (this.state === 'wind' || this.state === 'swing' || (this.state === 'rest' && this.t < m.rest * 0.5)) {
      const st_ = m.style;
      if (st_ === 'claw' || st_ === 'clawL') { const way = st_ === 'claw' ? 1 : -1, h = way > 0 ? 'handR' : 'handL', a = (1.25 * wind - 2.3 * cut) * way; rear(0.32 * wind * (1 - cut)); g[h] = [Math.sin(a) * 0.95, 1.2 - 0.75 * cut, 0.65 + Math.cos(a) * 0.55]; g.head[0] -= Math.sin(a) * 0.16; g.chest[2] += 0.22 * cut; open = 0.5; }
      else if (st_ === 'bite') { g.head[2] += -0.42 * wind + 1.05 * cut; g.head[1] += 0.16 * wind - 0.62 * cut; g.chest[2] += -0.16 * wind + 0.42 * cut; g.chest[1] -= 0.12 * wind; g.hip[2] -= 0.08 * wind; open = cut < 0.75 ? 1 : 0.1; }
      else if (st_ === 'pounce') { const low = wind * (1 - cut); g.hip[1] -= 0.16 * low; g.chest[1] -= 0.34 * low; g.head[1] -= 0.36 * low; g.head[2] += 0.1; if (this.state === 'swing') { g.handR = [0.26, 1.05, 1.15]; g.handL = [-0.26, 1.05, 1.15]; g.footR[2] -= 0.35; g.footL[2] -= 0.35; } open = this.state === 'swing' ? 1 : 0.3; wing = 0.15 + 0.85 * wind; }
      else if (st_ === 'stomp') { rear(wind * (1 - cut)); open = 0.6; wing = wind; }
      else if (st_ === 'tail') { spin = 0.5 * wind - cut * (Math.PI * 2 + 0.5); g.tip = [0.4, 0.4, -2.15]; g.hip[1] -= 0.1; g.chest[1] -= 0.08; if (this.lion) g.tip[2] = -1.4; wing = 0.5; }
      else if (st_ === 'breath' || st_ === 'spit') { g.head[2] += -0.38 * wind + 0.62 * cut; g.head[1] += 0.3 * wind - (m.show ? -0.05 : st_ === 'breath' ? 0.72 : 0.45) * (this.state === 'wind' ? 0 : 1); if (st_ === 'breath' && this.state === 'swing') g.head[0] += Math.sin(this.t / m.swing * Math.PI * 2) * 0.4; open = this.state === 'wind' ? 0.35 : 1; pitch = this.state === 'wind' || m.show ? -0.5 : 0.16; wing = 0.7; }
      else if (st_ === 'roar') { g.head[1] += 0.3; g.head[2] += 0.05 * Math.sin(now * 40); g.chest[1] += 0.05; pitch = -0.45; open = this.state === 'wind' ? 0.3 : 1; wing = 1; }
      if (m.leap && this.state !== 'rest') { const h = this.state === 'wind' ? 0 : Math.sin(clamp(this.t / m.swing, 0, 1) * Math.PI) * m.leap; for (const k in g) g[k][1] += h; }
    } else if (this.state === 'stagger') { g.head[0] += Math.sin(now * 12) * 0.2; g.head[1] -= 0.25; g.chest[1] -= 0.12; open = 0.4; }
    else if (this.state === 'dodge') { for (const k of ['hip', 'chest', 'head']) g[k][1] -= 0.12; }
    if (this.mood === 'cheer') { rear(0.75 + Math.sin(now * 5) * 0.25); g.handR[0] += Math.sin(now * 9) * 0.15; g.handL[0] += Math.sin(now * 9) * 0.15; open = 0.7; wing = 0.6 + Math.sin(now * 5) * 0.4; }
    if (this.dead) { open = 0.5; wing = 0.75; }
    this.want = { open, wing, pitch }; this.plant(g, spin);
  }

  draw(dt) {
    const { p } = this, z = this.size, y = this.yaw + this.spin, q = (r) => 1 - Math.exp(-r * dt), fwd = V(Math.sin(y), 0, Math.cos(y));
    this.open += (this.want.open - this.open) * q(16); this.wingAt = (this.wingAt ?? 0.1) + (this.want.wing - (this.wingAt ?? 0.1)) * q(7); this.pitch = (this.pitch || 0) + (this.want.pitch - (this.pitch || 0)) * q(10);
    this.roll_ += ((this.dead ? 1.35 : this.limp > 0 ? 0.45 : 0) - this.roll_) * q(5);
    const spine = V().subVectors(p.chest, p.hip), up = V(0, 1, 0).applyAxisAngle(spine.clone().normalize(), this.roll_);
    this.torso.position.addVectors(p.hip, p.chest).multiplyScalar(0.5); face(this.torso, spine, up); this.torso.scale.setScalar(z); const side = S.clone(), top = U.clone();
    // the head looks where it is going, not where the neck points
    const look = fwd.clone().addScaledVector(V().subVectors(p.head, p.chest).setY(0).multiplyScalar(1 / z), 0.35); look.normalize(); look.y -= this.pitch + (this.lion ? 0.02 : 0.22); face(this.head, look, up); this.head.position.copy(p.head); this.head.scale.setScalar(z * (this.def.bighead || 1));
    this.jaw.rotation.x = 0.06 + this.open * 0.62; if (this.throat) this.throat.material.emissiveIntensity = 0.3 + this.open * 0.9;
    this.blink -= dt; if (this.blink < 0) { this.blink = 2.5 + Math.random() * 4; this.blinkT = 0.13; } this.blinkT -= dt; for (const e of this.eyes) e.scale.y = this.dead ? 0.15 : this.blinkT > 0 ? 0.1 : 1;
    const strand = (list, a, c, b, [r0, r1], squash = 1) => list.forEach((m, i) => { const t = (i + 0.5) / list.length, u = 1 - t; m.position.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(c, 2 * u * t).addScaledVector(b, t * t); const r = (r0 + (r1 - r0) * t) * z, L = a.distanceTo(b) / list.length * 0.72; a1.set(0, 0, 0).addScaledVector(a, -2 * u).addScaledVector(c, 2 * (u - t)).addScaledVector(b, 2 * t); face(m, a1, up); m.scale.set(r, r * squash, Math.max(r, L)); });
    const n0 = p.chest.clone().addScaledVector(spine, 0.16).addScaledVector(top, 0.12 * z), n1 = p.head.clone().addScaledVector(look, -0.1 * z); strand(this.neck, n0, n0.clone().lerp(n1, 0.5).addScaledVector(fwd, (this.lion ? 0 : 0.24) * z).addScaledVector(top, (this.lion ? 0 : -0.05) * z), n1, this.neckR);
    const t0 = p.hip.clone().addScaledVector(spine, -0.26).addScaledVector(top, 0.08 * z); strand(this.tail, t0, t0.clone().lerp(p.tip, 0.5).add(V(0, (this.lion ? -0.12 : -0.16) * z, 0)), p.tip, this.tailR); this.tuft.position.copy(p.tip); this.tuft.quaternion.copy(this.tail.at(-1).quaternion); if (!this.lion) this.tuft.rotateY(Math.PI); this.tuft.scale.set(z, z, z * (this.lion ? 1.5 : 1));
    this.legs.forEach((g, i) => {
      const foot = [p.handR, p.handL, p.footR, p.footL][i], a = (g.fore ? p.chest : p.hip).clone().addScaledVector(side, -g.s * 0.22 * z).addScaledVector(top, -0.1 * z), d = a.distanceTo(foot), len = 0.47 * z, h = Math.sqrt(Math.max(0, len * len - d * d / 4)), k = a.clone().add(foot).multiplyScalar(0.5).addScaledVector(fwd, g.fore ? -h * 0.8 : h * 0.8);
      for (const [m, f, t] of [[g.a, a, k], [g.b, k, foot]]) { m.position.addVectors(f, t).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, a1.subVectors(f, t).normalize()); m.scale.set(z, f.distanceTo(t), z); }
      g.k.position.copy(k); g.k.scale.setScalar(z); g.paw.position.copy(foot); g.paw.rotation.set(foot.y > this.floor + 0.35 * z && !this.dead ? -0.5 : 0, y, 0); g.paw.scale.setScalar(z);
    });
    const flap = this.move?.leap && this.state === 'swing' ? Math.sin(performance.now() * 0.02) * 0.35 : 0;
    for (const w of this.wings) { const k = this.wingAt; w.rotation.set(-0.15 + (1 - k) * 0.5, w.side * (1 - k) * 1.05, w.side * (0.05 - (1 - k) * 0.5 + flap), 'YXZ'); w.scale.set(0.45 + k * 0.6, 0.65 + k * 0.4, 1.05); }
  }
}
