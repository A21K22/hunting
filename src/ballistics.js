// Bullets you can watch fly. Where they land is decided when you fire (so the guns stay
// perfectly accurate); the effect happens when the bullet gets there.
import * as THREE from 'three';
import { height } from './world.js';

const SPEED = 340; // metres a second: slower than life, so you can still see them
let glowTex;
export function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.3, 'rgba(255,255,255,0.7)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
const sprite = (color, opacity, additive) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, opacity, transparent: true, depthWrite: false, fog: false,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));

// what actually leaves the barrel: [radius, length, colour], in metres
const ROUNDS = {
  remington: [0.008, 0.055, 0xb8763f], // pointed copper jacket
  colt: [0.011, 0.028, 0x8a8c92], // blunt lead
  slug: [0.016, 0.035, 0x85878e],
  buck: [0.007, 0.014, 0x7b7d84],
};
const shapes = {};
function shape(kind) {
  if (shapes[kind]) return shapes[kind];
  const [r, len] = ROUNDS[kind];
  if (kind === 'buck') return (shapes[kind] = new THREE.SphereGeometry(r, 10, 8));
  const nose = kind === 'remington' ? [[1, 0.5], [0.8, 0.72], [0.45, 0.9], [0, 1]] : [[1, 0.6], [0.85, 0.85], [0.5, 0.97], [0, 1]];
  const points = [[0, 0], [0.85, 0], [1, 0.08], ...nose].map(([x, y]) => new THREE.Vector2(x * r, (y - 0.5) * len));
  return (shapes[kind] = new THREE.LatheGeometry(points, 14).rotateX(Math.PI / 2));
}
// the faint blur behind it, fading to nothing
function streak() {
  const geo = new THREE.CylinderGeometry(1, 0.2, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
  const p = geo.attributes.position, rgba = [];
  for (let i = 0; i < p.count; i++) rgba.push(1, 1, 1, p.getZ(i) > -0.5 ? 1 : 0);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
  return geo;
}
let tailGeo;

// how far along the ray the ground is
export function groundHit(origin, dir, max = 200) {
  const p = new THREE.Vector3();
  for (let d = 1; d < max; d += 0.6) {
    p.copy(origin).addScaledVector(dir, d);
    if (p.y < height(p.x, p.z)) return d;
  }
  return null;
}

export class Bullets {
  constructor() { this.flying = []; this.fading = []; }

  fire(scene, from, to, onArrive, kind = 'remington') {
    const dir = to.clone().sub(from), length = dir.length();
    dir.normalize();
    const [radius, , colour] = ROUNDS[kind];
    const head = new THREE.Mesh(shape(kind), new THREE.MeshStandardMaterial({ color: colour, metalness: 0.75, roughness: 0.32,
      emissive: colour, emissiveIntensity: 0.22 })); // a touch of its own light so it still reads at night
    const tail = new THREE.Mesh((tailGeo ||= streak()),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6ff0ff).multiplyScalar(2.2), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    tail.quaternion.copy(head.quaternion);
    head.position.copy(from); tail.position.copy(from); tail.scale.set(radius, radius, 0.01);
    scene.add(head, tail);
    this.flying.push({ scene, from, dir, length, radius, d: 0, head, tail, onArrive });
  }

  clear() { for (const b of this.flying) b.scene.remove(b.head, b.tail); for (const p of this.fading) p.s.removeFromParent(); this.flying = []; this.fading = []; }

  // one flash and a drift of smoke at the muzzle (once per shot, however many pellets)
  muzzle(scene, at, dir) {
    const flash = sprite(0xffb45a, 1, true);
    flash.position.copy(at); flash.scale.setScalar(0.22); flash.material.rotation = Math.random() * 6.28;
    scene.add(flash);
    this.fading.push({ s: flash, v: new THREE.Vector3(), age: 0, life: 0.06, grow: 1.5, opacity: 1 });
    for (let i = 0; i < 5; i++) {
      const s = sprite(0xbdb9b2, 0.09);
      s.position.copy(at).addScaledVector(dir, i * 0.09); s.scale.set(0.04 + Math.random() * 0.06, 0.03 + Math.random() * 0.04, 1);
      s.position.x += (Math.random() - 0.5) * 0.08; s.position.y += (Math.random() - 0.5) * 0.06;
      scene.add(s);
      const v = dir.clone().multiplyScalar(0.5 - i * 0.06); v.y += 0.12 + Math.random() * 0.1;
      this.fading.push({ s, v, age: 0, life: 0.6 + Math.random() * 0.5, grow: 0.2, opacity: 0.09 });
    }
  }

  // a puff of dust or fur where the bullet ends up, and smoke along the way
  puff(scene, at, color, count, size, life, spread) {
    for (let i = 0; i < count; i++) {
      const s = sprite(color, 0.55);
      s.position.copy(at); s.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      scene.add(s);
      const v = new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * spread * 0.7, (Math.random() - 0.5) * spread);
      this.fading.push({ s, v, age: 0, life: life * (0.7 + Math.random() * 0.6), grow: size * 2, opacity: 0.5 });
    }
  }

  update(dt, camera) {
    this.flying = this.flying.filter((b) => {
      b.d = Math.min(b.length, b.d + SPEED * dt);
      b.head.position.copy(b.from).addScaledVector(b.dir, b.d);
      // swells a little with distance, so it doesn't vanish to less than a pixel
      const far = Math.max(1, camera.position.distanceTo(b.head.position) * 0.13);
      b.head.scale.setScalar(far);
      // just out of the barrel it draws over the gun, which would otherwise hide it
      for (const o of [b.head, b.tail]) { o.material.depthTest = b.d > 4; o.renderOrder = 2; }
      b.tail.position.copy(b.head.position);
      b.tail.scale.set(b.radius * far * 1.5, b.radius * far * 1.5, Math.max(0.01, Math.min(11, b.d)));
      if (b.d < b.length) return true;
      b.scene.remove(b.head, b.tail);
      b.head.material.dispose(); b.tail.material.dispose(); // shapes are shared
      b.onArrive(b.head.position);
      return false;
    });
    this.fading = this.fading.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) { p.s.removeFromParent(); p.s.material.dispose(); return false; }
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.addScalar(p.grow * dt);
      p.s.material.opacity = p.opacity * (1 - p.age / p.life);
      return true;
    });
  }
}
