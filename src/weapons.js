import * as THREE from 'three';
import { getModel } from './assets.js';
import { rigRifle } from './rifle.js';

const steel = new THREE.MeshStandardMaterial({ color: 0x45494f, metalness: 0.9, roughness: 0.3 });
const black = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.45, roughness: 0.48 });
function woodTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#6b3d1c'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const y = (i * 97) % 512;
    g.strokeStyle = i % 3 ? 'rgba(38,18,6,.35)' : 'rgba(165,104,55,.3)'; g.lineWidth = 1 + (i % 4);
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 9);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.5, 6);
  return t;
}
const wood = new THREE.MeshPhysicalMaterial({ map: woodTex(), roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 });

function part(g, geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }
const tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 48).rotateX(Math.PI / 2);
const box = (w, h, d) => {
  const r = Math.min(w, h, d) * 0.25, sh = new THREE.Shape();
  const x = w / 2 - r, y = h / 2 - r;
  sh.absarc(x, y, r, 0, Math.PI / 2); sh.absarc(-x, y, r, Math.PI / 2, Math.PI); sh.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); sh.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  return new THREE.ExtrudeGeometry(sh, { depth: d - r * 2, bevelThickness: r, bevelSize: 0, bevelSegments: 4, curveSegments: 6 }).translate(0, 0, -d / 2 + r);
};
// profile = [[radius, z], ...] turned around the barrel axis
const lathe = (profile) => new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 48).rotateX(Math.PI / 2);
// side outline [z, y] with rounded edges; positive z is toward the shooter
function carved(width, draw) {
  const sh = new THREE.Shape(); draw(sh);
  const bevel = width * 0.3;
  return new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel * 0.45, bevelOffset: -bevel * 0.45, bevelSegments: 6, curveSegments: 24 })
    .translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
}
const guard = (g, y, z) => {
  part(g, new THREE.TorusGeometry(0.026, 0.0035, 12, 40).rotateY(Math.PI / 2), black, 0, y, z);
  part(g, new THREE.TorusGeometry(0.014, 0.0028, 10, 20, 2).rotateY(Math.PI / 2), steel, 0, y - 0.002, z + 0.006).rotation.x = 3.6;
};

// Stand-ins point down -Z, matching the camera.
const BUILD = {
  remington(g) {
    part(g, lathe([[0, -0.71], [0.012, -0.71], [0.013, -0.7], [0.012, -0.69], [0.014, -0.3], [0.019, -0.1], [0.019, -0.08]]), steel, 0, 0.03, 0);
    part(g, lathe([[0, -0.1], [0.024, -0.095], [0.026, -0.06], [0.026, 0.1], [0.022, 0.12], [0, 0.12]]), steel, 0, 0.028, 0);
    part(g, carved(0.052, (s) => {
      s.moveTo(-0.38, 0.018); s.lineTo(0.09, 0.016); s.quadraticCurveTo(0.14, -0.012, 0.19, 0.002);
      s.lineTo(0.44, -0.008); s.lineTo(0.452, -0.125); s.quadraticCurveTo(0.33, -0.1, 0.22, -0.07);
      s.bezierCurveTo(0.17, -0.05, 0.16, -0.085, 0.12, -0.08); s.quadraticCurveTo(0.09, -0.04, 0.03, -0.036);
      s.lineTo(-0.34, -0.026); s.quadraticCurveTo(-0.39, -0.018, -0.38, 0.018);
    }), wood, 0, 0, 0);
    part(g, box(0.05, 0.118, 0.022), black, 0, -0.066, 0.455);
    guard(g, -0.052, 0.07);
    part(g, lathe([[0, -0.2], [0.033, -0.2], [0.036, -0.19], [0.036, -0.15], [0.022, -0.11], [0.022, 0.07], [0.031, 0.11], [0.031, 0.16], [0.028, 0.165], [0, 0.165]]), black, 0, 0.095, -0.02);
    part(g, new THREE.CylinderGeometry(0.014, 0.014, 0.022, 32), black, 0, 0.122, -0.02);
    part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.02, 32).rotateZ(Math.PI / 2), black, 0.03, 0.095, -0.02);
    for (const z of [-0.08, 0.05]) part(g, box(0.02, 0.05, 0.022), black, 0, 0.064, z);
    const bolt = new THREE.Group(); bolt.name = 'bolt'; g.add(bolt);
    part(bolt, new THREE.CylinderGeometry(0.0065, 0.0065, 0.07, 24).rotateZ(Math.PI / 2 - 0.25), steel, 0.055, 0.022, 0.06);
    part(bolt, new THREE.SphereGeometry(0.015, 32, 24), steel, 0.092, 0.012, 0.06);
  },
  colt(g) {
    part(g, lathe([[0, -0.247], [0.01, -0.247], [0.012, -0.243], [0.012, -0.06], [0.015, -0.057]]), steel, 0, 0.038, 0);
    part(g, tube(0.0065, 0.15), steel, 0.004, 0.017, -0.13);
    const cyl = new THREE.Group(); cyl.name = 'cylinder'; cyl.position.set(0, 0.022, -0.025); g.add(cyl);
    part(cyl, lathe([[0, -0.034], [0.024, -0.034], [0.03, -0.027], [0.03, 0.033], [0.027, 0.035], [0, 0.035]]), steel, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      part(cyl, tube(0.0055, 0.071), black, Math.cos(i * 1.047) * 0.018, Math.sin(i * 1.047) * 0.018, 0);
      part(cyl, tube(0.0045, 0.036), black, Math.cos(i * 1.047 + 0.52) * 0.027, Math.sin(i * 1.047 + 0.52) * 0.027, -0.012);
    }
    part(g, box(0.02, 0.011, 0.1), steel, 0, 0.059, -0.02);
    part(g, carved(0.024, (s) => {
      s.moveTo(0.008, 0.064); s.quadraticCurveTo(0.045, 0.06, 0.056, 0.03); s.quadraticCurveTo(0.064, 0.005, 0.082, -0.012);
      s.lineTo(0.05, -0.02); s.lineTo(-0.075, -0.008); s.lineTo(-0.075, 0.012); s.lineTo(0.008, -0.004);
    }), steel, 0, 0, 0);
    part(g, carved(0.034, (s) => {
      s.moveTo(0.04, -0.006); s.quadraticCurveTo(0.075, 0.004, 0.084, -0.016); s.bezierCurveTo(0.082, -0.05, 0.1, -0.08, 0.122, -0.104);
      s.quadraticCurveTo(0.098, -0.122, 0.066, -0.112); s.bezierCurveTo(0.062, -0.075, 0.048, -0.04, 0.04, -0.006);
    }), wood, 0, 0, 0);
    const hammer = new THREE.Group(); hammer.name = 'hammer'; hammer.position.set(0, 0.035, 0.045); g.add(hammer);
    part(hammer, carved(0.01, (s) => {
      s.moveTo(-0.006, 0); s.lineTo(-0.008, 0.03); s.quadraticCurveTo(0, 0.042, 0.022, 0.034); s.quadraticCurveTo(0.008, 0.026, 0.008, 0);
    }), black, 0, 0, 0);
    guard(g, -0.024, 0.014);
    part(g, carved(0.004, (s) => { s.moveTo(-0.242, 0.048); s.lineTo(-0.232, 0.064); s.lineTo(-0.218, 0.048); }), black, 0, 0, 0);
  },
  shotgun(g) {
    part(g, lathe([[0, -0.69], [0.014, -0.69], [0.018, -0.686], [0.017, -0.05]]), steel, 0, 0.032, 0);
    part(g, lathe([[0, -0.575], [0.012, -0.573], [0.016, -0.56], [0.015, -0.05]]), steel, 0, -0.004, 0);
    const pump = new THREE.Group(); pump.name = 'bolt'; g.add(pump);
    const ribs = [[0, -0.42], [0.026, -0.42]];
    for (let i = 0; i < 9; i++) { const z = -0.405 + i * 0.019; ribs.push([0.031, z], [0.031, z + 0.011], [0.027, z + 0.015]); }
    ribs.push([0.026, -0.225], [0, -0.225]);
    part(pump, lathe(ribs), black, 0, -0.004, 0);
    part(g, carved(0.05, (s) => {
      s.moveTo(-0.09, 0.052); s.lineTo(0.08, 0.052); s.quadraticCurveTo(0.13, 0.04, 0.14, 0.02); s.lineTo(0.14, -0.035); s.lineTo(-0.09, -0.028);
    }), black, 0, 0, 0);
    part(g, carved(0.048, (s) => {
      s.moveTo(0.135, 0.018); s.quadraticCurveTo(0.2, -0.012, 0.25, 0); s.lineTo(0.45, -0.015); s.lineTo(0.462, -0.135);
      s.quadraticCurveTo(0.33, -0.1, 0.23, -0.078); s.bezierCurveTo(0.18, -0.06, 0.175, -0.095, 0.135, -0.09); s.quadraticCurveTo(0.14, -0.05, 0.135, 0.018);
    }), wood, 0, 0, 0);
    part(g, box(0.046, 0.122, 0.022), black, 0, -0.074, 0.466);
    guard(g, -0.05, 0.095);
    part(g, new THREE.SphereGeometry(0.006, 24, 16), steel, 0, 0.054, -0.68);
  },
};

// Seat the downloaded revolver where the stand-in sat, and give its cylinder and hammer
// pivots of their own so the game can turn them.
function rigColt(gun, model) {
  const cyl = model.getObjectByName('cylinder'), ham = model.getObjectByName('hammer');
  if (!cyl || !ham) return;
  gun.updateMatrixWorld(true);
  const axis = cyl.getWorldPosition(new THREE.Vector3());
  model.position.add(new THREE.Vector3(-axis.x, 0.022 - axis.y, -0.247 - new THREE.Box3().setFromObject(model).min.z));
  gun.updateMatrixWorld(true);
  for (const part of [cyl, ham]) {
    const pivot = new THREE.Group(), name = part.name;
    part.getWorldPosition(pivot.position);
    gun.add(pivot);
    gun.updateMatrixWorld(true);
    pivot.attach(part);
    pivot.name = name; part.name = `${name}Mesh`;
  }
  gun.userData.muzzle = new THREE.Vector3(0, 0.037, -0.247);
  // its blued steel is almost black as shipped: lift it so the shape reads in the hand
  gun.traverse((o) => { if (o.isMesh && !o.material.userData.lifted) { o.material = o.material.clone(); o.material.color.multiplyScalar(1.9); o.material.userData.lifted = true; } });
  const all = new THREE.Box3().setFromObject(gun);
  gun.userData.mid = (all.min.z + all.max.z) / 2;
}

export function makeGun(kind, attach) {
  const g = new THREE.Group();
  const model = getModel(kind);
  if (model) {
    model.rotation.y = Math.PI; g.add(model);
    if (kind === 'remington') g.userData.rifle = rigRifle(g, model);
    if (kind === 'colt') rigColt(g, model);
  } else BUILD[kind](g);
  if (attach === 'bayonet') {
    const blade = part(g, new THREE.ConeGeometry(0.018, 0.3, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 1, roughness: 0.18 }), 0, -0.002, -0.72);
    blade.scale.x = 0.35;
  }
  if (attach === 'flashlight') {
    part(g, tube(0.022, 0.14), black, 0, -0.034, -0.55);
    part(g, tube(0.028, 0.03), black, 0, -0.034, -0.63);
    part(g, new THREE.CircleGeometry(0.022, 20), new THREE.MeshBasicMaterial({ color: 0xfff3cc }), 0, -0.034, -0.647).rotation.y = Math.PI;
  }
  // where the flash and the shot come out of the stand-ins
  if (!g.userData.muzzle && kind === 'shotgun') g.userData.muzzle = new THREE.Vector3(0, 0.032, -0.7);
  if (!g.userData.muzzle && kind === 'colt') g.userData.muzzle = new THREE.Vector3(0, 0.038, -0.25);
  return g;
}

// the burst of burning gas you only really see in the dark: a ragged star with a hot centre
export function muzzleFlare() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  const glow = (r, inner, outer) => {
    const s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, inner); s.addColorStop(1, outer);
    g.fillStyle = s; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  };
  glow(120, 'rgba(255,150,50,0.55)', 'rgba(255,80,0,0)');
  for (let i = 0; i < 11; i++) {
    g.save(); g.rotate(i * 0.571 + (i % 3) * 0.13);
    const len = 70 + ((i * 47) % 55), s = g.createLinearGradient(0, 0, len, 0);
    s.addColorStop(0, 'rgba(255,240,190,1)'); s.addColorStop(1, 'rgba(255,110,10,0)');
    g.fillStyle = s; g.beginPath(); g.moveTo(0, -13); g.lineTo(len, 0); g.lineTo(0, 13); g.fill();
    g.restore();
  }
  glow(46, 'rgba(255,255,235,1)', 'rgba(255,200,90,0)');
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  sprite.visible = false; sprite.renderOrder = 5;
  return sprite;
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
    if (this.kind === 'remington') return `Kar98k\n${'▮'.repeat(this.mag)}${'▯'.repeat(3 - this.mag)}  mags left: ${this.spare}`;
    if (this.kind === 'colt') return `Colt Single Action\n${'●'.repeat(this.mag)}${'○'.repeat(6 - this.mag)}`;
    return `12 gauge\n${this.shells.slice(this.shells.length - this.mag).map((s) => s === 'slug' ? 'SLUG' : 'BUCK').join(' ') || 'empty'}`;
  }
}
