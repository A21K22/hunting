import * as THREE from 'three';
import { getModel } from './assets.js';

const steel = new THREE.MeshStandardMaterial({ color: 0x3b3e42, metalness: 0.85, roughness: 0.35 });
const wood = new THREE.MeshStandardMaterial({ color: 0x5a3318, roughness: 0.55 });
const black = new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: 0.4, roughness: 0.5 });

function part(g, geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }
const tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 20).rotateX(Math.PI / 2);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Stand-ins point down -Z, matching the camera.
const BUILD = {
  remington(g) {
    part(g, tube(0.016, 0.66), steel, 0, 0.03, -0.38);
    part(g, tube(0.026, 0.24), steel, 0, 0.028, 0.0);
    part(g, box(0.055, 0.055, 0.42), wood, 0, -0.012, -0.12);
    part(g, box(0.05, 0.095, 0.3), wood, 0, -0.04, 0.24).rotation.x = 0.16;
    part(g, tube(0.028, 0.22), black, 0, 0.092, -0.02);
    part(g, tube(0.038, 0.06), black, 0, 0.092, -0.15);
    part(g, tube(0.034, 0.05), black, 0, 0.092, 0.11);
    for (const z of [-0.06, 0.04]) part(g, box(0.02, 0.04, 0.02), black, 0, 0.062, z);
    const bolt = new THREE.Group(); bolt.name = 'bolt'; g.add(bolt);
    part(bolt, new THREE.CylinderGeometry(0.007, 0.007, 0.07, 10).rotateZ(Math.PI / 2), steel, 0.055, 0.025, 0.05);
    part(bolt, new THREE.SphereGeometry(0.016, 14, 10), steel, 0.095, 0.018, 0.05);
  },
  colt(g) {
    part(g, tube(0.012, 0.19), steel, 0, 0.035, -0.15);
    part(g, tube(0.006, 0.15), steel, 0, 0.013, -0.13);
    const cyl = new THREE.Group(); cyl.name = 'cylinder'; cyl.position.set(0, 0.022, -0.025); g.add(cyl);
    part(cyl, tube(0.03, 0.065), steel, 0, 0, 0);
    for (let i = 0; i < 6; i++) part(cyl, tube(0.006, 0.067), black, Math.cos(i * 1.047) * 0.02, Math.sin(i * 1.047) * 0.02, 0);
    part(g, box(0.022, 0.014, 0.11), steel, 0, 0.058, -0.02);
    part(g, box(0.026, 0.035, 0.05), steel, 0, 0.012, 0.03);
    part(g, box(0.03, 0.115, 0.045), wood, 0, -0.045, 0.072).rotation.x = -0.42;
    const hammer = new THREE.Group(); hammer.name = 'hammer'; hammer.position.set(0, 0.035, 0.045); g.add(hammer);
    part(hammer, box(0.01, 0.038, 0.014), black, 0, 0.018, 0);
    part(g, new THREE.TorusGeometry(0.022, 0.004, 8, 20).rotateY(Math.PI / 2), steel, 0, -0.018, 0.015);
    part(g, box(0.004, 0.012, 0.008), black, 0, 0.052, -0.24);
  },
  shotgun(g) {
    part(g, tube(0.017, 0.66), steel, 0, 0.032, -0.36);
    part(g, tube(0.015, 0.54), steel, 0, -0.002, -0.3);
    const bolt = new THREE.Group(); bolt.name = 'bolt'; g.add(bolt);
    part(bolt, tube(0.029, 0.17), black, 0, -0.004, -0.32);
    part(g, box(0.05, 0.085, 0.22), black, 0, 0.012, 0.03);
    part(g, box(0.048, 0.095, 0.3), black, 0, -0.035, 0.28).rotation.x = 0.17;
    part(g, new THREE.SphereGeometry(0.006, 8, 8), steel, 0, 0.055, -0.68);
  },
};

export function makeGun(kind, attach) {
  const g = new THREE.Group();
  const model = getModel(kind);
  if (model) { model.rotation.y = Math.PI; g.add(model); } else BUILD[kind](g);
  if (attach === 'bayonet') {
    const blade = part(g, new THREE.ConeGeometry(0.018, 0.3, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 1, roughness: 0.18 }), 0, -0.002, -0.72);
    blade.scale.x = 0.35;
  }
  if (attach === 'flashlight') {
    part(g, tube(0.022, 0.14), black, 0, -0.034, -0.55);
    part(g, tube(0.028, 0.03), black, 0, -0.034, -0.63);
    part(g, new THREE.CircleGeometry(0.022, 20), new THREE.MeshBasicMaterial({ color: 0xfff3cc }), 0, -0.034, -0.647).rotation.y = Math.PI;
  }
  return g;
}

export class Weapon {
  // ready = a round is chambered / hammer cocked. The first round starts ready.
  constructor(kind, shells) {
    this.kind = kind; this.ready = true; this.shells = shells;
    if (kind === 'remington') { this.mag = 3; this.spare = 2; }
    else if (kind === 'colt') { this.mag = 6; this.spare = 0; }
    else { this.mag = shells.length; this.spare = 0; }
  }
  get empty() { return this.mag === 0 && this.spare === 0; }
  fire() {
    if (!this.mag) return { error: this.spare ? 'Magazine empty. Press R to reload' : 'Out of ammo' };
    if (!this.ready) return { error: this.kind === 'colt' ? 'Press B to cock the hammer' : 'Press B to work the action' };
    this.ready = false; this.mag--;
    return { shell: this.kind === 'shotgun' ? this.shells[this.shells.length - this.mag - 1] : 'bullet' };
  }
  prime() {
    if (this.ready) return 'Already primed';
    if (!this.mag) return this.spare ? 'Magazine empty. Press R to reload' : 'Out of ammo';
    this.ready = true; return null;
  }
  reload() {
    if (this.kind !== 'remington') return this.kind === 'colt' ? 'The Colt has one cylinder of 6' : 'You only brought 6 shells';
    if (this.mag) return 'Finish this magazine first';
    if (!this.spare) return 'No magazines left';
    this.spare--; this.mag = 3; this.ready = false; return null;
  }
  label() {
    if (this.kind === 'remington') return `Remington 700\n${'▮'.repeat(this.mag)}${'▯'.repeat(3 - this.mag)}  mags left: ${this.spare}`;
    if (this.kind === 'colt') return `Colt Single Action\n${'●'.repeat(this.mag)}${'○'.repeat(6 - this.mag)}`;
    return `12 gauge\n${this.shells.slice(this.shells.length - this.mag).map((s) => s === 'slug' ? 'SLUG' : 'BUCK').join(' ') || 'empty'}`;
  }
}
