// The people. Each one is eight springy points (hips, chest, head, hands, feet, weapon tip) that
// chase a pose. Loose springs are what make them wobble; no springs at all is what makes them flop.
import * as THREE from 'three';
import { WEAPONS, weaponMesh, shieldMesh, matte, add } from './weapons.js';
import { dress } from './looks.js';
import { sfx } from './audio.js';

export const RING = 12.4; // how far from the middle you can walk
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PARTS = ['hip', 'chest', 'head', 'handR', 'handL', 'footR', 'footL', 'tip'];
const STIFF = { hip: 420, chest: 230, head: 130, handR: 420, handL: 260, footR: 600, footL: 600, tip: 480 };
const DAMP = { hip: 24, chest: 15, head: 10, handR: 26, handL: 16, footR: 34, footL: 34, tip: 24 };
const FOLLOW = { hip: 1, chest: 0.96, head: 0.86, handR: 0.96, handL: 0.9, footR: 1, footL: 1, tip: 0.94 };
const clamp = THREE.MathUtils.clamp, ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const tmp = V(), tmp2 = V(), up = V(0, 1, 0), X = V(), Y = V(), Z = V(), basis = new THREE.Matrix4();

export class Fighter {
  constructor(scene, def, x = 0, z = 0) {
    Object.assign(this, { size: 1, speed: 3, poise: 20, team: 'foe', def, scene, name: def.name });
    for (const k of ['size', 'speed', 'poise', 'team']) if (def[k] !== undefined) this[k] = def[k];
    this.hp = this.max = def.hp || 100;
    this.pos = V(x, 0, z); this.floor = 0; this.vel = V(); this.shove = V(); this.wish = V();
    this.yaw = this.face = z > 0 ? Math.PI : 0;
    Object.assign(this, { state: 'idle', t: 0, combo: 0, comboT: 0, phase: Math.random() * 6, spin: 0, limp: 0, safe: 0, hurtPoise: 0, stamina: 100, blockT: 0,
      blocking: false, dead: false, talking: 0, mood: null, cool: 1, wobble: 1, seed: Math.random() * 99, blink: 2, blinkT: 0 });
    this.radius = 0.36 * this.size;
    this.obj = new THREE.Group(); scene.add(this.obj);
    this.build(def.look || {});
    this.p = {}; this.v = {}; this.goal = {};
    for (const k of PARTS) { this.p[k] = V(x, 1, z); this.v[k] = V(); this.goal[k] = V(); }
    this.arm(def.weapon || 'fists'); if (def.shield) this.shieldUp(true);
    this.snap();
  }

  build(look) {
    const skin = look.skin ?? 0xd9a981, cloth = look.cloth ?? 0x8a7a5c, legs = look.legs ?? 0x5d5348;
    this.colour = cloth;
    this.torso = new THREE.Group(); this.head = new THREE.Group(); this.obj.add(this.torso, this.head);
    const fat = look.fat ?? 1;
    const body = add(this.torso, new THREE.CapsuleGeometry(0.24, 0.42, 6, 18), cloth); body.scale.set(fat, 1, 0.9 * fat);
    add(this.head, new THREE.SphereGeometry(0.27, 24, 18), skin).scale.set(1, 1.08, 0.98);
    this.eyes = [-1, 1].map((s) => {
      const eye = new THREE.Group(); eye.position.set(s * 0.105, 0.06, 0.215); this.head.add(eye);
      add(eye, new THREE.SphereGeometry(0.082, 16, 12), 0xf3efe4, 0, 0, 0, 0.4).castShadow = false;
      eye.pupil = add(eye, new THREE.SphereGeometry(0.036, 12, 8), 0x26221f, 0, 0, 0.062, 0.3); eye.pupil.scale.z = 0.6;
      return eye;
    });
    this.pupil = new THREE.Vector2(); this.pupilV = new THREE.Vector2();
    this.mouth = add(this.head, new THREE.SphereGeometry(0.055, 12, 8), 0x5a2f2a, 0, -0.1, 0.235); this.mouth.scale.set(1.2, 0.3, 0.5);
    const limb = (r, c) => { const m = add(this.obj, new THREE.CapsuleGeometry(r, 1, 4, 10), c); m.scale.set(1, 1, 1); return m; };
    const b = look.brawn ?? 1; // arm thickness
    this.limbs = { armR: [limb(0.07 * b, look.sleeve ?? skin), limb(0.062 * b, skin)], armL: [limb(0.07 * b, look.sleeve ?? skin), limb(0.062 * b, skin)], legR: [limb(0.085, legs), limb(0.075, legs)], legL: [limb(0.085, legs), limb(0.075, legs)] };
    this.hands = ['handR', 'handL'].map(() => add(this.obj, new THREE.SphereGeometry(0.098 * (0.4 + b * 0.6), 14, 10), look.glove ?? skin));
    this.feet = ['footR', 'footL'].map(() => { const f = add(this.obj, new THREE.SphereGeometry(0.115, 14, 10), look.boot ?? 0x4a3a2e); f.scale.set(0.9, 0.62, 1.45); return f; });
    this.cape = dress(this, look);
  }

  arm(kind) {
    if (this.weaponObj) this.obj.remove(this.weaponObj);
    this.weapon = kind; this.w = WEAPONS[kind];
    this.weaponObj = weaponMesh(kind); this.obj.add(this.weaponObj);
    if (this.off) { this.obj.remove(this.off); this.off = null; }
    if (this.def.dual) { this.off = weaponMesh(kind); this.obj.add(this.off); }
    if (this.shield) this.shield.visible = !(this.w.two && this.team === 'you'); // two-handed weapons leave no hand for it
  }
  shieldUp(on) {
    if (this.shield) this.obj.remove(this.shield);
    this.shield = on ? shieldMesh() : null;
    if (on) { this.obj.add(this.shield); if (this.w.two && this.team === 'you') this.shield.visible = false; }
  }
  get guarded() { return !!this.shield?.visible; }
  resize(k) { this.size = k; this.radius = 0.36 * k; }

  // put every point exactly where it wants to be
  snap() { this.pose(); for (const k of PARTS) { this.p[k].copy(this.goal[k]); this.v[k].set(0, 0, 0); } this.draw(0.016); }
  place(x, z, yaw, floor = 0) { this.pos.set(x, 0, z); this.floor = floor; this.yaw = this.face = yaw; this.vel.set(0, 0, 0); this.shove.set(0, 0, 0); this.snap(); }

  get busy() { return this.state !== 'idle'; }
  get ahead() { return tmp2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  go(state) { this.state = state; this.t = 0; }

  // move: { style, wind, swing, rest, reach, arc, damage, push, lunge, turn, ... }
  attack(move) { this.move = { ...move, struck: new Set() }; this.blocking = false; this.go('wind'); }
  dodge(dx, dz) {
    const l = Math.hypot(dx, dz) || 1; this.roll = V(dx / l, 0, dz / l);
    this.blocking = false; this.go('dodge'); this.safe = Math.max(this.safe, 0.34); sfx.roll(this.pos);
  }
  stagger(seconds, limp = 0) { this.staggerFor = seconds; this.limp = Math.max(this.limp, limp); this.blocking = false; this.go('stagger'); }
  // throw the body about: direction, and how hard
  knock(dx, dz, power) {
    const k = power / this.size;
    this.shove.x += dx * k * 0.75; this.shove.z += dz * k * 0.75;
    this.v.head.add(tmp.set(dx * k * 1.5, k * 0.25, dz * k * 1.5)); this.v.chest.add(tmp.set(dx * k * 0.9, k * 0.15, dz * k * 0.9));
    this.v.handR.add(tmp.set((Math.random() - 0.5) * k, k * 0.4, (Math.random() - 0.5) * k)); this.v.handL.add(tmp.set((Math.random() - 0.5) * k, k * 0.6, (Math.random() - 0.5) * k));
  }
  die(dx, dz, power) {
    this.dead = true; this.limp = 1e9; this.blocking = false; this.go('dead'); this.mood = null;
    for (const k of PARTS) this.v[k].add(tmp.set(dx * power * (0.5 + Math.random() * 0.5), 2 + Math.random() * power * 0.35, dz * power * (0.5 + Math.random() * 0.5)));
    this.v.head.multiplyScalar(1.4); this.v.footR.y += 2;
  }

  tick(dt, ring = true) {
    this.t += dt; this.safe -= dt; this.comboT -= dt; this.limp -= dt; this.talking -= dt;
    this.hurtPoise = Math.max(0, this.hurtPoise - dt * 9);
    this.stamina = Math.min(100, this.stamina + dt * (this.blocking ? 10 : 30));
    this.blockT = this.blocking ? this.blockT + dt : 0;
    const m = this.move;
    let pace = 1, turn = 11;
    if (this.state === 'wind') { pace = m.still ? 0 : 0.35; turn = m.turn ?? 7; if (this.t >= m.wind) { this.go('swing'); m.started = true; if (m.lunge) this.lungeDir = this.ahead.clone(); sfx.swing(this.pos, this.w.heavy); } }
    else if (this.state === 'swing') { pace = 0; turn = m.steer ?? 0.6; if (m.lunge) { this.lungeDir.lerp(this.ahead, m.steer ? 0.2 : 0); this.vel.copy(this.lungeDir).multiplyScalar(m.lunge); } if (this.t >= m.swing) { this.go('rest'); m.ended = true; } }
    else if (this.state === 'rest') { pace = 0.25; turn = 2; if (this.t >= m.rest) { this.go('idle'); this.comboT = 0.35; } }
    else if (this.state === 'stagger') { pace = 0; turn = 0; if (this.t >= this.staggerFor) this.go('idle'); }
    else if (this.state === 'dodge') { pace = 0; turn = 0; const k = this.t / 0.42; this.vel.copy(this.roll).multiplyScalar((this.def.rollSpeed ?? 9.5) * (1 - k * 0.6)); if (k >= 1) this.go('idle'); }
    else if (this.state === 'dead') { pace = 0; turn = 0; }
    else if (this.blocking) pace = 0.45;
    if (this.limp > 0) pace = turn = 0;

    const lunging = (this.state === 'swing' && m.lunge) || this.state === 'dodge';
    if (!lunging) this.vel.lerp(tmp.copy(this.wish).multiplyScalar(this.speed * pace), 1 - Math.exp(-10 * dt));
    this.yaw += clamp(turnTo(this.yaw, this.face), -turn * dt, turn * dt);
    if (this.limp > 0) { // wherever the body slides, that is where you are
      this.pos.x = this.p.hip.x; this.pos.z = this.p.hip.z; this.vel.set(0, 0, 0); this.shove.set(0, 0, 0);
    } else {
      this.pos.addScaledVector(this.vel, dt).addScaledVector(this.shove, dt);
      this.shove.multiplyScalar(Math.exp(-6 * dt));
    }
    if (ring) { const r = Math.hypot(this.pos.x, this.pos.z), max = RING - this.radius; if (r > max) { this.pos.x *= max / r; this.pos.z *= max / r; this.hitWall = true; } else this.hitWall = false; }
    this.phase += dt * (2 + Math.hypot(this.vel.x, this.vel.z) * 2.6 / this.size);
    const steps = Math.max(1, Math.min(4, Math.ceil(dt * 110)));
    this.pose();
    for (let i = 0; i < steps; i++) this.spring(dt / steps, ring);
    this.draw(dt);
  }

  // where each point wants to be: x = right, y = up, z = forward
  pose() {
    const s = Math.sin(this.phase), c = Math.cos(this.phase), go = clamp(Math.hypot(this.vel.x, this.vel.z) / 3, 0, 1), now = performance.now() / 1000 + this.seed;
    const sway = Math.sin(now * 1.9) * 0.035 * this.wobble, g = {
      hip: [sway * 0.4, 0.72 + Math.abs(s) * 0.05 * go, 0], chest: [sway, 1.16 + Math.abs(s) * 0.06 * go, 0.05 * go], head: [sway * 1.8 + s * 0.07 * go, 1.64 + Math.abs(c) * 0.05 * go, 0.05 + 0.1 * go],
      handR: [0.36, 0.98 + s * 0.05 * go, 0.3], handL: [-0.38, 0.95 - s * 0.12 * go, 0.2 + s * 0.2 * go], footR: [0.15, 0.08 + Math.max(0, c) * 0.24 * go, s * 0.36 * go], footL: [-0.15, 0.08 + Math.max(0, -c) * 0.24 * go, -s * 0.36 * go],
    };
    // legs swing along the way you are really going, not the way you face
    if (go > 0.05) { const a = Math.atan2(this.vel.x, this.vel.z) - this.yaw; for (const k of ['footR', 'footL']) { const z = g[k][2]; g[k][2] = z * Math.cos(a); g[k][0] -= z * Math.sin(a); } }
    let dir = [0.12, 0.85, 0.5]; // which way the weapon points
    let spin = 0, tumble = 0;
    const m = this.move, wind = this.state === 'wind' ? ease(this.t / (m.wind * 0.75)) : 1, cut = this.state === 'swing' ? ease(this.t / m.swing) : this.state === 'rest' ? 1 : 0;
    if (this.state === 'wind' || this.state === 'swing' || (this.state === 'rest' && this.t < m.rest * 0.55)) {
      const style = m.style;
      const lean = (x) => { g.chest[2] += x; g.head[2] += x * 1.5; };
      if (style === 'slash' || style === 'back' || style === 'spin') {
        const way = style === 'back' ? -1 : 1, a = (1.9 * wind - 3.1 * cut) * way, y = 1.2 - 0.18 * cut; // from one shoulder round to the other
        g.handR = [Math.sin(a) * 0.6 + 0.1, y, Math.cos(a) * 0.58]; dir = [Math.sin(a * 1.05), 0.25 - 0.2 * cut, Math.cos(a * 1.05)];
        g.chest[0] += Math.sin(a) * 0.08; lean(-0.08 * wind + 0.26 * cut);
        if (style === 'spin') { spin = -cut * Math.PI * 2 * (m.turns || 1); g.handR = [0.75, 1.1, 0.1]; dir = [1, 0.05, 0]; g.handL = [-0.75, 1.1, 0.1]; }
      } else if (style === 'over' || style === 'cast') {
        const a = -0.75 * wind + 2.45 * cut; // from behind the head down to the floor
        g.handR = [0.2, 1.2 + Math.cos(a) * 0.62, Math.sin(a) * 0.72]; dir = [0, Math.cos(a), Math.sin(a)];
        if (style === 'cast') { g.handR = [0.25, 1.15 + 0.35 * wind - 0.2 * cut, 0.2 + 0.4 * cut]; dir = [0, 1 - 0.6 * cut, 0.2 + cut]; g.handL = [-0.4, 1.3, 0.45]; }
        lean(-0.14 * wind + 0.42 * cut);
      } else if (style === 'thrust' || style === 'charge') {
        g.handR = [0.2, 1.05, -0.25 * wind + 1.0 * cut + 0.1]; dir = [0, 0.05, 1]; lean(-0.1 * wind + 0.35 * cut);
        if (style === 'charge') { g.hip[1] -= 0.12; g.chest[2] += 0.3; g.head[2] += 0.45; }
      } else if (style === 'jab') { const h = this.combo % 2 ? 'handL' : 'handR'; g[h] = [h === 'handR' ? 0.12 : -0.12, 1.25, -0.2 * wind + 1.0 * cut]; lean(0.2 * cut); }
      else if (style === 'throw') { const a = -1 * wind + 2 * cut; g.handR = [0.35, 1.3 + Math.cos(a) * 0.5, Math.sin(a) * 0.6]; dir = [0, Math.cos(a), Math.sin(a)]; lean(0.25 * cut - 0.1 * wind); }
      else if (style === 'ride') { // side-saddle on a broom, bristles behind
        const up = 0.55 * Math.min(1, wind + cut); for (const k in g) g[k][1] += up; g.handR = [0.06, 0.8 + up, 0.62]; g.handL = [-0.08, 0.84 + up, 0.42]; dir = [0, 0.02, -1]; g.footR = [0.14, 0.42 + up, 0.35]; g.footL = [-0.14, 0.42 + up, 0.25]; g.hip[1] += 0.12; lean(0.22 * wind); g.head[0] += Math.sin(now * 9) * 0.03;
      } else if (style === 'roar') { g.handR = [0.7, 1.7, 0]; g.handL = [-0.7, 1.7, 0]; dir = [0.2, 1, 0]; g.head[2] -= 0.15; }
      if (m.leap && this.state !== 'rest') { const h = Math.sin(clamp((this.state === 'wind' ? this.t / m.wind * 0.5 : 0.5 + this.t / m.swing * 0.5), 0, 1) * Math.PI) * m.leap; for (const k in g) g[k][1] += h; }
    } else if (this.blocking) {
      g.handR = [0.12, 1.2, 0.5]; dir = [-0.75, 0.75, 0.15]; g.hip[1] -= 0.08; g.chest[1] -= 0.08; g.head[1] -= 0.1;
      if (this.guarded) { g.handL = [-0.08, 1.18, 0.55]; g.handR = [0.42, 0.95, 0.05]; dir = [0.2, 0.9, 0.3]; }
    } else if (this.state === 'dodge') { tumble = ease(this.t / 0.4) * Math.PI * 2; for (const k of ['chest', 'head']) g[k][1] -= 0.18; g.footR[1] += 0.25; g.footL[1] += 0.25; g.handR = [0.25, 0.8, 0.3]; g.handL = [-0.25, 0.8, 0.3]; }
    else if (this.state === 'stagger') { g.head[2] -= 0.22; g.chest[2] -= 0.1; g.handR = [0.6, 1.1, -0.1]; g.handL = [-0.6, 1.2, 0]; dir = [0.6, 0.2, -0.4]; g.head[0] += Math.sin(now * 14) * 0.1; }
    if (this.mood === 'sit') {
      g.hip = [0, 0.62, -0.05]; g.chest = [sway, 1.08, -0.1]; g.head = [sway * 2, 1.56, -0.02]; g.footR = [0.2, 0.08, 0.5]; g.footL = [-0.2, 0.08, 0.5];
      g.handL = [-0.45, 0.85, 0.28]; g.handR = this.talking > 0 ? [0.5, 1.25 + Math.sin(now * 7) * 0.16, 0.4] : [0.45, 0.85, 0.28]; dir = [0.1, 1, 0.05];
    } else if (this.mood === 'cheer') { const b = Math.abs(Math.sin(now * 5)) * 0.22; for (const k in g) g[k][1] += b; g.handR = [0.35, 1.95 + b, 0.05]; g.handL = [-0.4, 1.95 + b, 0.05]; dir = [Math.sin(now * 5) * 0.4, 1, 0]; }
    else if (this.mood === 'kneel') { for (const k of ['hip', 'chest', 'head']) g[k][1] -= 0.34; g.head[2] += 0.18; g.head[1] -= 0.08; g.footR = [0.15, 0.08, 0.35]; g.footL = [-0.15, 0.1, -0.45]; g.handR = [0.3, 0.75, 0.35]; g.handL = [-0.2, 0.5, 0.3]; dir = [0, -0.3, 1]; }
    else if (this.mood === 'crown') { g.handR = [0.16, 1.95, 0.05]; g.handL = [-0.16, 1.95, 0.05]; dir = [0.3, 1, 0]; }
    else if (this.talking > 0 && this.state === 'idle') g.handL = [-0.45, 1.2 + Math.sin(now * 8) * 0.14, 0.45];
    if (this.w.two && !this.guarded && this.state !== 'dodge' && !this.mood && this.state !== 'stagger') { const l = Math.hypot(...dir); g.handL = [0, 1, 2].map((i) => g.handR[i] + dir[i] / l * 0.32); }
    if (this.talking > 0) g.head[1] += Math.abs(Math.sin(now * 9)) * 0.04;

    this.spin = spin;
    const y = this.yaw + spin, fx = Math.sin(y), fz = Math.cos(y), k = this.size;
    const set = (v, [lx, ly, lz]) => v.set((-fz * lx + fx * lz) * k, ly * k, (fx * lx + fz * lz) * k);
    const dl = Math.hypot(...dir) || 1, len = Math.max(0.15, this.w.len);
    g.tip = g.handR.map((v, i) => v + dir[i] / dl * len);
    for (const p of PARTS) {
      set(this.goal[p], g[p]);
      if (tumble) { tmp.set(this.roll.z, 0, -this.roll.x); this.goal[p].y -= 0.6 * k; this.goal[p].applyAxisAngle(tmp, tumble); this.goal[p].y += 0.6 * k; }
      this.goal[p].x += this.pos.x; this.goal[p].z += this.pos.z; this.goal[p].y += this.floor;
    }
  }

  spring(dt, ring) {
    const { p, v, goal } = this, loose = this.limp > 0, quick = this.state === 'swing' || this.state === 'wind' ? 2.6 : 1;
    for (const k of PARTS) {
      if (loose) { v[k].y -= 17 * dt; v[k].multiplyScalar(Math.exp(-0.7 * dt)); }
      else {
        const s = STIFF[k] * (k === 'handR' || k === 'tip' ? quick : 1) * (this.tumbling ? 2 : 1), d = DAMP[k] * (quick > 1 && (k === 'handR' || k === 'tip') ? 1.6 : 1), f = FOLLOW[k];
        v[k].addScaledVector(tmp.subVectors(goal[k], p[k]), s * dt);
        tmp.copy(this.vel).add(this.shove).multiplyScalar(f); v[k].sub(tmp).multiplyScalar(Math.exp(-d * dt)).add(tmp);
      }
      p[k].addScaledVector(v[k], dt);
    }
    const z = this.size, hold = (a, b, len, max, wa = 0.5) => {
      tmp.subVectors(p[b], p[a]); const d = tmp.length() || 0.001; if (max && d < len) return;
      const e = (d - len) / d; p[a].addScaledVector(tmp, e * wa); p[b].addScaledVector(tmp, -e * (1 - wa));
      if (loose) { const rel = tmp2.subVectors(v[b], v[a]).dot(tmp) / (d * d); v[a].addScaledVector(tmp, rel * wa); v[b].addScaledVector(tmp, -rel * (1 - wa)); }
    };
    for (let i = 0; i < (loose ? 3 : 1); i++) {
      hold('hip', 'chest', 0.45 * z); hold('chest', 'head', 0.49 * z, false, 0.3);
      hold('handR', 'tip', Math.max(0.15, this.w.len) * z, false, loose ? 0.3 : 0);
      if (loose) { hold('chest', 'handR', 0.72 * z, true, 0.3); hold('chest', 'handL', 0.72 * z, true, 0.3); hold('hip', 'footR', 0.68 * z, true, 0.3); hold('hip', 'footL', 0.68 * z, true, 0.3); }
    }
    if (loose) for (const k of PARTS) {
      const r = (k === 'head' ? 0.27 : k === 'chest' || k === 'hip' ? 0.22 : 0.08) * z;
      if (p[k].y < this.floor + r) { p[k].y = this.floor + r; if (v[k].y < 0) v[k].y *= -0.28; v[k].x *= Math.exp(-7 * dt); v[k].z *= Math.exp(-7 * dt); }
      const d = Math.hypot(p[k].x, p[k].z); if (ring && d > RING + 0.2) { p[k].x *= (RING + 0.2) / d; p[k].z *= (RING + 0.2) / d; v[k].x *= -0.3; v[k].z *= -0.3; }
    }
  }

  // hang the meshes on the points
  draw(dt) {
    const { p } = this, z = this.size, y = this.yaw + this.spin;
    Z.set(Math.sin(y), 0, Math.cos(y));
    const orient = (obj, from, to, fwd = Z) => { Y.subVectors(to, from).normalize(); X.crossVectors(Y, fwd); if (X.lengthSq() < 0.01) X.set(1, 0, 0); X.normalize(); tmp.crossVectors(X, Y); basis.makeBasis(X, Y, tmp); obj.quaternion.setFromRotationMatrix(basis); };
    this.torso.position.addVectors(p.hip, p.chest).multiplyScalar(0.5); orient(this.torso, p.hip, p.chest); this.torso.scale.setScalar(z);
    const left = X.clone(), rise = Y.clone();
    this.head.position.copy(p.head); orient(this.head, p.chest, p.head); this.head.scale.setScalar(z * (this.def.bighead || 1));
    // googly pupils lag behind the head
    const hv = this.v.head, side = hv.dot(left);
    this.pupilV.x += (-this.pupil.x * 260 - side * 9) * dt; this.pupilV.y += (-this.pupil.y * 260 - hv.y * 9) * dt; this.pupilV.multiplyScalar(Math.exp(-9 * dt)); this.pupil.addScaledVector(this.pupilV, dt).clampLength(0, 1);
    const shut = this.dead || this.limp > 0; this.blink -= dt; if (this.blink < 0) { this.blink = 2 + Math.random() * 3; this.blinkT = 0.12; } this.blinkT -= dt;
    for (const e of this.eyes) { e.pupil.position.set(this.pupil.x * 0.045, this.pupil.y * 0.045, 0.062); e.scale.y = shut ? 0.35 : this.blinkT > 0 ? 0.12 : 1; }
    this.mouth.scale.y = this.talking > 0 ? 0.35 + Math.abs(Math.sin(performance.now() * 0.013 + this.seed)) * 1.1 : this.state === 'wind' || shut ? 0.9 : 0.3;
    const shoulder = (s) => tmp.copy(p.chest).addScaledVector(left, -s * 0.23 * z).addScaledVector(rise, 0.08 * z).clone(), hipAt = (s) => tmp.copy(p.hip).addScaledVector(left, -s * 0.13 * z).addScaledVector(rise, -0.06 * z).clone();
    const limb = (pair, a, b, len, bend) => { // two bones and a knee
      const mid = a.clone().add(b).multiplyScalar(0.5), d = a.distanceTo(b), h = Math.sqrt(Math.max(0, len * len - d * d / 4));
      mid.addScaledVector(bend, h);
      for (const [m, f, t] of [[pair[0], a, mid], [pair[1], mid, b]]) { m.position.addVectors(f, t).multiplyScalar(0.5); orient(m, f, t); m.scale.set(z, f.distanceTo(t) / 1.08, z); }
    };
    const back = Z.clone().multiplyScalar(-0.6).add(V(0, -0.7, 0)).normalize(), front = Z.clone();
    limb(this.limbs.armR, shoulder(1), p.handR, 0.34 * z, back); limb(this.limbs.armL, shoulder(-1), p.handL, 0.34 * z, back);
    limb(this.limbs.legR, hipAt(1), p.footR, 0.33 * z, front); limb(this.limbs.legL, hipAt(-1), p.footL, 0.33 * z, front);
    this.hands[0].position.copy(p.handR); this.hands[1].position.copy(p.handL); this.hands.forEach((h) => h.scale.setScalar(z));
    [p.footR, p.footL].forEach((f, i) => { this.feet[i].position.copy(f); this.feet[i].rotation.set(0, y, 0); this.feet[i].scale.set(0.9 * z, 0.62 * z, 1.45 * z); });
    this.weaponObj.position.copy(p.handR); orient(this.weaponObj, p.handR, p.tip); this.weaponObj.scale.setScalar(z);
    if (this.off) { this.off.position.copy(p.handL); this.off.quaternion.copy(this.weaponObj.quaternion); this.off.scale.setScalar(z); }
    if (this.shield) { this.shield.position.copy(p.handL).addScaledVector(Z, 0.1 * z); this.shield.rotation.set(0, y + (this.blocking ? 0 : 0.7), 0); this.shield.scale.setScalar(z); }
    if (this.cape) { const flow = clamp(this.vel.dot(Z) * 0.16 + 0.12, -0.1, 1.1) + Math.sin(performance.now() * 0.004 + this.seed) * 0.05; this.cape.rotation.x += (flow - this.cape.rotation.x) * Math.min(1, dt * 7); }
  }
  remove() { this.scene.remove(this.obj); }
}
