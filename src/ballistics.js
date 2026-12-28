// Bullets you can watch fly. Where they land is decided when you fire (so the guns stay
// perfectly accurate); the effect happens when the bullet gets there.
import * as THREE from 'three';
import { height } from './world.js';

const SPEED = 95; // metres a second: far slower than life, so you can see them
let glowTex;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.3, 'rgba(255,255,255,0.7)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
const sprite = (color, opacity) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, opacity, transparent: true, depthWrite: false, fog: false }));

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

  fire(scene, from, to, onArrive) {
    const dir = to.clone().sub(from), length = dir.length();
    dir.normalize();
    // a brass-dark slug inside a hot halo, so it shows against both bright sky and night
    const head = sprite(0xff8a1e, 1);
    const core = sprite(0xfff3c4, 1); core.scale.setScalar(0.45);
    const shell = sprite(0x2a1a08, 1); shell.scale.setScalar(0.22);
    core.renderOrder = 2; shell.renderOrder = 3;
    head.add(core, shell);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.004, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
      new THREE.MeshBasicMaterial({ color: 0xffa23c, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    head.position.copy(from); tail.position.copy(from); tail.scale.z = 0.01;
    scene.add(head, tail);
    this.flying.push({ scene, from, dir, length, d: 0, head, tail, onArrive });
  }

  // a puff of dust or fur where the bullet ends up, and smoke along the way
  puff(scene, at, color, count, size, life, spread) {
    for (let i = 0; i < count; i++) {
      const s = sprite(color, 0.55);
      s.position.copy(at); s.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      scene.add(s);
      const v = new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * spread * 0.7, (Math.random() - 0.5) * spread);
      this.fading.push({ s, v, age: 0, life: life * (0.7 + Math.random() * 0.6), grow: size * 2 });
    }
  }

  update(dt, camera) {
    this.flying = this.flying.filter((b) => {
      const was = b.d;
      b.d = Math.min(b.length, b.d + SPEED * dt);
      b.head.position.copy(b.from).addScaledVector(b.dir, b.d);
      // never smaller than a few pixels, however far away
      b.head.scale.setScalar(Math.max(0.2, camera.position.distanceTo(b.head.position) * 0.075));
      b.tail.position.copy(b.head.position);
      // just out of the barrel it draws over the gun, which would otherwise hide it
      for (const o of [b.head, ...b.head.children]) { o.material.depthTest = b.d > 9; if (o === b.head) o.renderOrder = 1; }
      b.tail.scale.z = Math.max(0.01, Math.min(6, b.d));
      for (let d = Math.ceil(was / 1.5) * 1.5 + 1.5; d < b.d; d += 1.5) {
        this.puff(b.scene, b.from.clone().addScaledVector(b.dir, d), 0xd8d4cc, 1, 0.05, 0.45, 0.15);
      }
      if (b.d < b.length) return true;
      b.scene.remove(b.head, b.tail);
      b.head.material.dispose(); b.head.children.forEach((c) => c.material.dispose()); b.tail.geometry.dispose(); b.tail.material.dispose();
      b.onArrive(b.head.position);
      return false;
    });
    this.fading = this.fading.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) { p.s.removeFromParent(); p.s.material.dispose(); return false; }
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.addScalar(p.grow * dt);
      p.s.material.opacity = 0.5 * (1 - p.age / p.life);
      return true;
    });
  }
}
