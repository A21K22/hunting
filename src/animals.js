import * as THREE from 'three';
import { getModel } from './assets.js';
import { height, BOUND } from './world.js';
import { sfx } from './audio.js';

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
function blob(parent, material, [sx, sy, sz], [x, y, z], rx = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), material);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.x = rx;
  m.castShadow = true; parent.add(m); return m;
}
function leg(parent, material, x, y, z, len, r) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.6, len, 10), material);
  m.position.y = -len / 2; m.castShadow = true; pivot.add(m);
  blob(pivot, material, [r * 0.8, r * 0.5, r * 1.1], [0, -len, r * 0.3]);
  parent.add(pivot); return pivot;
}
function quadruped(g, fur, { bw, bh, bl, legLen, legR, headR, neck }) {
  const y = legLen + bh * 0.6;
  blob(g, fur, [bw, bh, bl * 0.75], [0, y, 0]);
  blob(g, fur, [bw * 0.95, bh * 1.05, bl * 0.45], [0, y + bh * 0.08, bl * 0.4]);
  blob(g, fur, [bw * 0.95, bh, bl * 0.42], [0, y, -bl * 0.45]);
  const hz = bl * 0.85 + neck * 0.5, hy = y + neck;
  blob(g, fur, [headR * 0.75, headR * 0.8, neck * 0.9 + headR], [0, y + neck * 0.5, bl * 0.7], -Math.atan2(neck, neck * 0.7));
  blob(g, fur, [headR, headR * 0.95, headR * 1.15], [0, hy, hz]);
  blob(g, fur, [headR * 0.55, headR * 0.45, headR * 0.8], [0, hy - headR * 0.25, hz + headR]);
  blob(g, mat(0x111111), [headR * 0.18, headR * 0.15, headR * 0.15], [0, hy - headR * 0.2, hz + headR * 1.75]);
  for (const s of [-1, 1]) blob(g, mat(0x050505), [headR * 0.11, headR * 0.11, headR * 0.11], [s * headR * 0.65, hy + headR * 0.3, hz + headR * 0.8]);
  const legs = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => leg(g, fur, sx * bw * 0.65, y - bh * 0.3, sz * bl * 0.55, y - bh * 0.3, legR));
  return { legs, y, hy, hz };
}

function tigerFur() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c96f1e'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#17100a';
  for (let x = 0; x < 256; x += 22) {
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) g.lineTo(x + 8 + Math.sin(y * 0.11 + x) * 7, y);
    for (let y = 256; y >= 0; y -= 32) g.lineTo(x + Math.sin(y * 0.13 + x) * 5, y);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.center.set(0.5, 0.5); t.rotation = Math.PI / 2;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
}

const BUILD = {
  deer(g) {
    const fur = mat(0x8a5a32);
    const q = quadruped(g, fur, { bw: 0.27, bh: 0.32, bl: 0.75, legLen: 0.8, legR: 0.075, headR: 0.15, neck: 0.55 });
    const horn = mat(0xcbb893);
    for (const s of [-1, 1]) {
      blob(g, fur, [0.05, 0.13, 0.03], [s * 0.17, q.hy + 0.14, q.hz - 0.03]).rotation.z = -s * 0.7;
      for (const [dx, dy, dz, len, tilt] of [[0.1, 0.32, -0.02, 0.45, 0.45], [0.2, 0.42, 0.06, 0.25, 0.05], [0.24, 0.52, -0.08, 0.25, 0.9]]) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, len, 8), horn);
        a.position.set(s * dx, q.hy + dy, q.hz + dz); a.rotation.z = -s * tilt; g.add(a);
      }
    }
    blob(g, mat(0xe9e2d0), [0.09, 0.13, 0.07], [0, q.y + 0.08, -0.72]);
    return q.legs;
  },
  rabbit(g) {
    const fur = mat(0x93836f);
    blob(g, fur, [0.11, 0.12, 0.17], [0, 0.16, -0.03]);
    blob(g, fur, [0.075, 0.075, 0.085], [0, 0.28, 0.14]);
    for (const s of [-1, 1]) {
      blob(g, fur, [0.022, 0.11, 0.014], [s * 0.035, 0.42, 0.11]).rotation.z = -s * 0.15;
      blob(g, mat(0x050505), [0.011, 0.011, 0.011], [s * 0.052, 0.3, 0.2]);
    }
    blob(g, mat(0xf2eee4), [0.05, 0.05, 0.05], [0, 0.19, -0.2]);
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => leg(g, fur, x * 0.065, 0.11, z * 0.09, 0.1, 0.028));
  },
  turkey(g) {
    const body = mat(0x33241a), bare = mat(0xa8463c), band = mat(0x7a5a38);
    blob(g, body, [0.23, 0.26, 0.32], [0, 0.55, 0]);
    for (let i = -6; i <= 6; i++) {
      const f = new THREE.Group(); f.position.set(0, 0.6, -0.27); f.rotation.z = i * 0.22;
      blob(f, i % 2 ? body : band, [0.05, 0.24, 0.012], [0, 0.27, 0]); g.add(f);
    }
    for (const s of [-1, 1]) blob(g, band, [0.06, 0.16, 0.26], [s * 0.2, 0.56, -0.02], 0.15);
    blob(g, bare, [0.045, 0.16, 0.045], [0, 0.8, 0.28], 0.35);
    blob(g, bare, [0.065, 0.06, 0.08], [0, 0.96, 0.35]);
    blob(g, mat(0xd8b24a), [0.02, 0.018, 0.055], [0, 0.95, 0.44]);
    return [-1, 1].map((s) => leg(g, mat(0x9c7458), s * 0.1, 0.34, 0, 0.32, 0.022));
  },
  bear(g) {
    const fur = mat(0x2b1b12);
    const q = quadruped(g, fur, { bw: 0.55, bh: 0.6, bl: 1.05, legLen: 0.65, legR: 0.2, headR: 0.29, neck: 0.28 });
    for (const s of [-1, 1]) blob(g, fur, [0.1, 0.1, 0.05], [s * 0.2, q.hy + 0.27, q.hz - 0.05]);
    blob(g, fur, [0.5, 0.35, 0.4], [0, q.y + 0.4, 0.3]);
    return q.legs;
  },
  tiger(g) {
    const fur = tigerFur();
    const q = quadruped(g, fur, { bw: 0.34, bh: 0.38, bl: 1.15, legLen: 0.55, legR: 0.12, headR: 0.24, neck: 0.25 });
    for (const s of [-1, 1]) blob(g, fur, [0.07, 0.08, 0.03], [s * 0.17, q.hy + 0.22, q.hz - 0.05]);
    for (let i = 0; i < 9; i++) blob(g, fur, [0.055, 0.055, 0.11], [0, q.y + Math.pow(i / 8, 2) * 0.5 - i * 0.04, -0.98 - i * 0.11]);
    return q.legs;
  },
};

// hit spheres in animal space: [x, y, z, radius]
const HITS = {
  deer: [[0, 1.13, 0.4, 0.38], [0, 1.12, -0.35, 0.36], [0, 1.68, 1.0, 0.22]],
  rabbit: [[0, 0.18, -0.02, 0.19], [0, 0.29, 0.13, 0.11]],
  turkey: [[0, 0.57, 0, 0.34], [0, 0.95, 0.34, 0.11]],
  bear: [[0, 1.05, 0.5, 0.65], [0, 1.0, -0.5, 0.62], [0, 1.3, 1.15, 0.34]],
  tiger: [[0, 0.8, 0.6, 0.45], [0, 0.78, -0.6, 0.45], [0, 1.05, 1.3, 0.3]],
};
const STATS = {
  deer: { walk: 1.0, run: 7, hp: 2, spook: 22, turn: 3 },
  rabbit: { walk: 0.8, run: 4.5, hp: 1, spook: 11, turn: 6 },
  turkey: { walk: 0.7, run: 3.2, hp: 1, spook: 16, turn: 4 },
  bear: { walk: 1.6, run: 3.4, hp: 2, turn: 2.5 },
  tiger: { walk: 1.3, run: 4.2, hp: 1, turn: 4 },
};

export class Animal {
  constructor(kind, scene, x, z) {
    this.kind = kind; this.s = STATS[kind]; this.hp = this.s.hp;
    this.obj = getModel(kind);
    if (!this.obj) { this.obj = new THREE.Group(); this.legs = BUILD[kind](this.obj); }
    this.obj.position.set(x, height(x, z), z);
    this.obj.rotation.y = Math.random() * 6.28;
    this.obj.userData.animal = this;
    scene.add(this.obj);
    this.pos = this.obj.position;
    this.target = new THREE.Vector2(x, z);
    this.timer = Math.random() * 4; this.phase = 0; this.soundT = 2 + Math.random() * 2;
    this.dead = false; this.fall = 0; this.scared = 0; this.shotOnce = false;
  }

  spheres() {
    this.obj.updateMatrixWorld();
    return HITS[this.kind].map(([x, y, z, r]) => new THREE.Sphere(this.obj.localToWorld(new THREE.Vector3(x, y, z)), r));
  }

  play(name) {
    const a = this.obj.userData.actions;
    if (!a) return;
    const next = a[name] || a.walk || a.idle;
    if (next && next !== this.current) { this.current?.fadeOut(0.25); next.reset().fadeIn(0.25).play(); this.current = next; }
  }

  move(dt, speed, tx, tz, trunks) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    let diff = Math.atan2(dx, dz) - this.obj.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.obj.rotation.y += THREE.MathUtils.clamp(diff, -this.s.turn * dt, this.s.turn * dt);
    if (speed <= 0 || d < 0.2) return this.animate(dt, 0);
    const a = this.obj.rotation.y;
    let nx = this.pos.x + Math.sin(a) * speed * dt, nz = this.pos.z + Math.cos(a) * speed * dt;
    for (const t of trunks) {
      const ex = nx - t.x, ez = nz - t.z, e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) { nx = t.x + ex / e * min; nz = t.z + ez / e * min; }
    }
    nx = THREE.MathUtils.clamp(nx, -BOUND, BOUND); nz = THREE.MathUtils.clamp(nz, -BOUND, BOUND);
    this.pos.set(nx, height(nx, nz), nz);
    this.animate(dt, speed);
  }

  animate(dt, speed) {
    this.play(speed === 0 ? 'idle' : speed > this.s.walk * 1.5 ? 'run' : 'walk');
    this.obj.userData.mixer?.update(dt);
    this.phase += dt * speed * (this.kind === 'rabbit' ? 5 : 3);
    this.legs?.forEach((l, i) => { l.rotation.x = speed ? Math.sin(this.phase + (i % 2) * Math.PI) * 0.55 : 0; });
    if (this.kind === 'rabbit' && speed) this.pos.y += Math.abs(Math.sin(this.phase)) * 0.18;
  }

  kill() { this.dead = true; this.obj.userData.mixer?.stopAllAction(); }

  // No blood: the animal simply tips over and lies still.
  updateDead(dt) {
    this.fall = Math.min(1, this.fall + dt * 2);
    this.obj.rotation.z = this.fall * this.fall * Math.PI / 2;
    const lift = { bear: 0.55, tiger: 0.35, deer: 0.27, turkey: 0.23, rabbit: 0.1 }[this.kind];
    this.pos.y = height(this.pos.x, this.pos.z) + this.fall * lift;
  }

  updatePrey(dt, player, trunks) {
    if (this.dead) return this.updateDead(dt);
    const dx = this.pos.x - player.pos.x, dz = this.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < this.s.spook * (player.moving ? 1 : 0.45)) this.scared = Math.max(this.scared, 3);
    this.timer -= dt;
    if (this.scared > 0) {
      this.scared -= dt;
      let tx = this.pos.x + dx / d * 10, tz = this.pos.z + dz / d * 10;
      if (Math.abs(tx) > BOUND - 5 || Math.abs(tz) > BOUND - 5) { tx = -dz; tz = dx; }
      return this.move(dt, this.s.run, tx, tz, trunks);
    }
    if (this.timer < 0) {
      this.timer = 3 + Math.random() * 6;
      this.target.set(THREE.MathUtils.clamp(this.pos.x + (Math.random() - 0.5) * 18, -70, 70), THREE.MathUtils.clamp(this.pos.z + (Math.random() - 0.5) * 18, -70, 70));
      this.graze = Math.random() < 0.45;
    }
    this.move(dt, this.graze ? 0 : this.s.walk, this.target.x, this.target.y, trunks);
  }

  // Night predators. Returns true when this animal reaches the player.
  updateHunter(dt, player, other, night, trunks) {
    if (this.dead) { this.updateDead(dt); return false; }
    const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    this.soundT -= dt;
    if (night.fighting && !other.dead) {
      const dir = Math.sin(night.time * 3 + (this.kind === 'bear' ? 0 : 3));
      this.move(dt, dir > 0 ? 1.2 : 0, other.pos.x, other.pos.z, trunks);
      this.obj.rotation.x = Math.max(0, dir) * -0.25;
      if (this.soundT < 0) { this.soundT = 0.6 + Math.random(); (this.kind === 'bear' ? sfx.roar : sfx.snarl)(this.pos); }
      return false;
    }
    this.obj.rotation.x = 0;
    // alternate between stalking the player and stalking the other animal
    this.timer -= dt;
    if (this.timer < 0) { this.timer = 8 + Math.random() * 10; this.prey = !other.dead && Math.random() < 0.45 ? 'other' : 'player'; }
    if (d < 7) this.prey = 'player';
    const goal = this.prey === 'other' && !other.dead ? other.pos : player.pos;
    let speed = d < 14 ? this.s.run : this.s.walk * 1.4;
    if (night.time < 8) speed = 0;
    if (this.scared > 0) {
      this.scared -= dt;
      this.move(dt, this.s.run * 1.4, this.pos.x * 2 - player.pos.x, this.pos.z * 2 - player.pos.z, trunks);
    } else this.move(dt, speed, goal.x, goal.z, trunks);
    if (this.soundT < 0 && speed > 0) {
      if (this.kind === 'bear') {
        sfx.stomp(this.pos);
        if (Math.random() < 0.12) sfx.roar(this.pos);
        this.soundT = d < 14 ? 0.45 : 0.75;
      } else {
        sfx.rustle(this.pos); // the tiger only ever makes grass noise
        this.soundT = d < 12 ? 1.1 : 2.2;
      }
    }
    return d < (this.kind === 'bear' ? 1.9 : 1.7) && night.time > 8;
  }
}
