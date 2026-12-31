// Scoring, combos, pickups, sparks and the numbers that fly off things when you hit them.
import * as THREE from 'three';
import { height } from './world.js';
import { glow } from './ballistics.js';

const $ = (id) => document.getElementById(id);
export const POINTS = { rabbit: 100, turkey: 120, deer: 150, tiger: 200, bear: 300 };
export const COLOUR = { rabbit: 0x35e0ff, turkey: 0xff9a3c, deer: 0xff4fc0, tiger: 0xff5a2a, bear: 0xa05aff, gold: 0xffd23c };
const COMBO_TIME = 4.5;

/* ---------- score ---------- */
export class Score {
  constructor(mode, bounty) {
    Object.assign(this, { mode, bounty, points: 0, combo: 0, comboT: 0, bestCombo: 0, kills: 0, shots: 0, landed: 0, shown: 0 });
  }
  get times() { return Math.min(8, Math.max(1, this.combo)); }
  kill(a, { head, air, dist, melee, slide }) {
    this.kills++; this.combo++; this.comboT = COMBO_TIME; this.bestCombo = Math.max(this.bestCombo, this.combo);
    const extras = [];
    let pts = a.gold ? 500 : POINTS[a.kind];
    if (a.gold) extras.push('JACKPOT');
    else if (a.kind === this.bounty) { pts *= 2; extras.push('BOUNTY'); }
    if (head) { pts += 100; extras.push('HEADSHOT'); }
    if (air) { pts += 100; extras.push('AIRBORNE'); }
    if (slide) { pts += 75; extras.push('SLIDE SHOT'); }
    if (melee) { pts += 100; extras.push('UP CLOSE'); }
    if (dist > 45) { pts += 100; extras.push('LONG SHOT'); }
    pts *= this.times;
    this.points += pts;
    return { pts, extras };
  }
  drop() { this.combo = 0; this.comboT = 0; }
  tick(dt) {
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.drop();
    this.shown += Math.ceil((this.points - this.shown) * Math.min(1, dt * 12));
  }
  rank() {
    const goals = this.mode === 'night' ? [40000, 20000, 8000, 2500] : [60000, 30000, 12000, 4000];
    return 'SABCD'[goals.findIndex((g) => this.points >= g)] || 'D';
  }
  // returns the best score before this one, and saves this one if it beats it
  save() {
    const key = `neon-hunt-best-${this.mode}`;
    let before = 0;
    try { before = +localStorage.getItem(key) || 0; if (this.points > before) localStorage.setItem(key, this.points); } catch { /* storage is off */ }
    return before;
  }
}

/* ---------- floating numbers ---------- */
const at = new THREE.Vector3();
export function popup(camera, pos, text, extras = [], kind = '') {
  at.copy(pos).project(camera);
  const seen = at.z < 1 && Math.abs(at.x) < 0.9 && Math.abs(at.y) < 0.85;
  const el = document.createElement('div');
  el.className = `pop ${kind}`;
  el.style.left = `${(seen ? at.x * 0.5 + 0.5 : 0.5) * 100}%`; el.style.top = `${(seen ? 0.5 - at.y * 0.5 : 0.4) * 100}%`;
  el.append(text);
  if (extras.length) { const s = document.createElement('small'); s.textContent = extras.join(' · '); el.append(s); }
  el.addEventListener('animationend', () => el.remove());
  $('pops').append(el);
}
export function retrigger(id, name) { const e = $(id); e.classList.remove(name); void e.offsetWidth; e.classList.add(name); }

/* ---------- sparks: one pool of points for every burst ---------- */
const POOL = 1600;
export class Sparks {
  constructor(scene) {
    this.pos = new Float32Array(POOL * 3).fill(-999); this.col = new Float32Array(POOL * 3);
    this.base = new Float32Array(POOL * 3); this.vel = new Float32Array(POOL * 3);
    this.age = new Float32Array(POOL).fill(9); this.life = new Float32Array(POOL).fill(1);
    this.next = 0;
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.obj = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.2, map: glow(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.obj.frustumCulled = false; scene.add(this.obj);
  }
  burst(p, colour, count, power, radius = 0.3) {
    const c = new THREE.Color(colour), d = new THREE.Vector3();
    for (let n = 0; n < count; n++) {
      const i = this.next = (this.next + 1) % POOL, k = i * 3;
      d.randomDirection(); if (d.y < 0) d.y *= -0.5;
      this.pos.set([p.x + d.x * radius, p.y + d.y * radius, p.z + d.z * radius], k);
      const s = power * (0.3 + Math.random());
      this.vel.set([d.x * s, d.y * s + power * 0.25, d.z * s], k);
      const hot = Math.random() < 0.25 ? 1 : 0;
      this.base.set([c.r * 2 + hot, c.g * 2 + hot, c.b * 2 + hot], k);
      this.age[i] = 0; this.life[i] = 0.45 + Math.random() * 0.7;
    }
  }
  update(dt) {
    const { pos, vel, col, base } = this, drag = Math.exp(-1.6 * dt);
    for (let i = 0; i < POOL; i++) {
      if (this.age[i] > this.life[i]) continue;
      const k = i * 3, left = 1 - (this.age[i] += dt) / this.life[i];
      if (left <= 0) { pos[k + 1] = -999; continue; }
      vel[k + 1] -= 14 * dt;
      for (let a = 0; a < 3; a++) { vel[k + a] *= drag; pos[k + a] += vel[k + a] * dt; col[k + a] = base[k + a] * left; }
      const g = height(pos[k], pos[k + 2]) + 0.04;
      if (pos[k + 1] < g) { pos[k + 1] = g; vel[k + 1] *= -0.45; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
}

/* ---------- pickups: run through them ---------- */
const KINDS = {
  overdrive: { colour: 0xffd23c, geo: () => new THREE.OctahedronGeometry(0.34) },
  time: { colour: 0x35e0ff, geo: () => new THREE.TorusGeometry(0.28, 0.09, 10, 28) },
  heart: { colour: 0xff3a6e, geo: () => new THREE.IcosahedronGeometry(0.32) },
};
export class Pickups {
  constructor(scene, onTake) { this.scene = scene; this.onTake = onTake; this.list = []; }
  drop(kind, pos) {
    const k = KINDS[kind], colour = new THREE.Color(k.colour);
    const obj = new THREE.Mesh(k.geo(), new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 1.6, roughness: 0.3 }));
    // a beam, so you can find it over a dune
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 8, 1, true).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    const g = new THREE.Group(); g.add(obj, beam); g.position.set(pos.x, height(pos.x, pos.z) + 1, pos.z);
    this.scene.add(g); this.list.push({ kind, g, obj, age: 0 });
  }
  update(dt, player) {
    this.list = this.list.filter((p) => {
      p.age += dt; p.obj.rotation.y += dt * 3; p.obj.position.y = Math.sin(p.age * 4) * 0.12;
      p.g.visible = p.age < 11 || Math.sin(p.age * 24) > 0;
      const dx = player.pos.x - p.g.position.x, dz = player.pos.z - p.g.position.z, d = Math.hypot(dx, dz);
      if (d < 6 && d > 0) { const pull = Math.min(d, (7 - d) * 3.5 * dt); p.g.position.x += dx / d * pull; p.g.position.z += dz / d * pull; }
      const took = d < 1.6 && player.pos.y - p.g.position.y < 2.5;
      if (took) this.onTake(p.kind, p.g.position);
      if (took || p.age > 14) { this.scene.remove(p.g); return false; }
      return true;
    });
  }
  clear() { this.list.forEach((p) => this.scene.remove(p.g)); this.list = []; }
}
