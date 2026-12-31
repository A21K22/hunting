// The dungeon: a round sand pit, stone walls, a crowd on benches, and the king's balcony over the gate.
// North is -Z. Everything is matte and warm, with one soft shaft of daylight from above.
import * as THREE from 'three';
import { add, matte } from './weapons.js';
import { RING } from './fighter.js';

const R = RING + 0.6, WALL = 3.3;
export const THRONE = new THREE.Vector3(0, WALL + 0.15, -(R + 2.0));
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function paint(size, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
const blocks = (rows, cols, tones, gap = '#4d463d') => (g, s) => {
  g.fillStyle = gap; g.fillRect(0, 0, s, s);
  const h = s / rows, w = s / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
    const x = c * w + (r % 2) * w / 2; g.fillStyle = tones[Math.abs((r * 7 + ((c + cols) % cols) * 13)) % tones.length];
    g.beginPath(); g.roundRect(x + 3, r * h + 3, w - 6, h - 6, 8); g.fill();
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(255,245,225,.05)' : 'rgba(40,30,20,.06)'; g.fillRect(x + 6 + rnd() * (w - 22), r * h + 6 + rnd() * (h - 18), 4 + rnd() * 14, 2 + rnd() * 7); }
  }
};
const STONES = ['#8b8172', '#83796b', '#938979', '#7c7366', '#897e6c'];

export function buildArena(scene) {
  scene.background = new THREE.Color(0x2e2924); scene.fog = new THREE.Fog(0x2e2924, 26, 62);
  scene.add(new THREE.HemisphereLight(0xe6dccb, 0x6e6154, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0d6, 1.9); sun.position.set(5, 20, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 17, bottom: -15, near: 2, far: 45 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5; scene.add(sun);

  const put = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = shadow; scene.add(m); return m; };
  // sand, scuffed toward the middle
  const sand = paint(1024, (g, s) => {
    g.fillStyle = '#b39d78'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(150,126,92,.16)', 'rgba(205,184,146,.16)', 'rgba(120,100,74,.12)'][i % 3]; const r = 3 + rnd() * 26; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, r, r * 0.6, rnd() * 3, 0, 6.3); g.fill(); }
    g.strokeStyle = 'rgba(110,88,62,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(s / 2, s / 2, s * 0.24, 0, 6.3); g.stroke(); g.beginPath(); g.arc(s / 2, s / 2, s * 0.055, 0, 6.3); g.stroke();
  });
  put(new THREE.CircleGeometry(R + 0.2, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }), 0, 0, 0, false);

  // the wall, with a gate cut in the north side
  const wallMat = new THREE.MeshStandardMaterial({ map: paint(512, blocks(4, 2, STONES), 1, 1), roughness: 1 }), n = 44, w = 2 * Math.PI * R / n;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, gate = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.15;
    const m = put(new THREE.BoxGeometry(w + 0.08, gate ? 0.6 : WALL, 0.7), wallMat, Math.sin(a) * (R + 0.35), gate ? WALL - 0.3 : WALL / 2, Math.cos(a) * (R + 0.35)); m.rotation.y = a;
  }
  const cap = matte(0x9b907e), rim = put(new THREE.RingGeometry(R - 0.1, R + 0.85, 64).rotateX(-Math.PI / 2), cap, 0, WALL + 0.02, 0); rim.castShadow = false;
  // tunnel behind the gate, and its bars
  const dark = matte(0x3b342d);
  put(new THREE.BoxGeometry(0.4, WALL, 5), dark, -2.1, WALL / 2, -(R + 2.8)); put(new THREE.BoxGeometry(0.4, WALL, 5), dark, 2.1, WALL / 2, -(R + 2.8)); put(new THREE.BoxGeometry(4.4, 0.02, 5.4).translate(0, 0, 0), matte(0x6f6250), 0, 0, -(R + 2.6), false); put(new THREE.BoxGeometry(4.4, WALL, 0.3), dark, 0, WALL / 2, -(R + 5.2));
  const gate = new THREE.Group(); gate.position.z = -(R + 0.35); scene.add(gate);
  for (let x = -1.8; x <= 1.81; x += 0.36) add(gate, new THREE.CylinderGeometry(0.045, 0.045, WALL - 0.5, 8), 0x55504a, x, (WALL - 0.5) / 2, 0, 0.6);
  for (const y of [0.7, 1.6, 2.4]) add(gate, new THREE.BoxGeometry(3.9, 0.08, 0.08), 0x55504a, 0, y, 0, 0.6);

  // benches
  const bench = new THREE.MeshStandardMaterial({ map: paint(512, blocks(2, 6, ['#756b5d', '#7c7263', '#6e6557']), 10, 1), roughness: 1, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const r = R + 0.85 + i * 1.35, y = WALL + i * 0.75;
    put(new THREE.CylinderGeometry(r, r, 0.75, 64, 1, true), bench, 0, y + 0.37 - (i ? 0 : 0.75), 0, false);
    put(new THREE.RingGeometry(r, r + 1.35, 64).rotateX(-Math.PI / 2), matte(0x7a7061), 0, y + (i ? 0.75 : 0) - (i ? 0 : 0), 0, false);
  }
  const outer = R + 5.4;
  put(new THREE.CylinderGeometry(outer, outer, 13, 64, 1, true), new THREE.MeshStandardMaterial({ map: paint(512, blocks(4, 3, ['#6b6256', '#645b50', '#72685b'], '#443d35'), 12, 4), roughness: 1, side: THREE.BackSide }), 0, 6.5, 0, false);
  put(new THREE.RingGeometry(4.2, outer, 48).rotateX(Math.PI / 2), matte(0x453e36), 0, 12.6, 0, false);
  const sky = new THREE.Mesh(new THREE.CircleGeometry(4.3, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xcbd3d0, fog: false })); sky.position.y = 12.9; scene.add(sky);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4, 6.5, 12.6, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.035, side: THREE.BackSide, depthWrite: false, fog: false })); shaft.position.y = 6.3; scene.add(shaft);

  // pillars with banners and torches
  const flames = [], bannerCols = [0x8d4f48, 0x4f6f73];
  for (let i = 0; i < 10; i++) {
    const a = (i + 0.5) / 10 * Math.PI * 2, x = Math.sin(a) * (outer - 0.5), z = Math.cos(a) * (outer - 0.5);
    put(new THREE.CylinderGeometry(0.5, 0.6, 12.6, 14), matte(0x877c6c), x, 6.3, z, false); put(new THREE.CylinderGeometry(0.85, 0.55, 0.7, 14), matte(0x94897a), x, 11.9, z, false);
    const g = new THREE.Group(); g.position.set(Math.sin(a) * (outer - 1.15), 9.2, Math.cos(a) * (outer - 1.15)); g.rotation.y = a + Math.PI; scene.add(g);
    if (i % 2) {
      const s = new THREE.Shape(); s.moveTo(-0.6, 1.4); s.lineTo(0.6, 1.4); s.lineTo(0.6, -1.2); s.lineTo(0, -1.7); s.lineTo(-0.6, -1.2);
      add(g, new THREE.ShapeGeometry(s), bannerCols[(i >> 1) % 2]); add(g, new THREE.CircleGeometry(0.3, 5), 0xc9b27c, 0, 0.3, 0.02); add(g, new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8).rotateZ(Math.PI / 2), 0x6b5138, 0, 1.42, 0.02);
    } else flames.push(torch(g, -1.6));
  }
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 3.1, 2.3, -(R - 0.55)); scene.add(g); flames.push(torch(g, 0)); }
  for (const [x, y, z] of [[-9, 6, -6], [9, 6, -6], [-7, 6, 9], [7, 6, 9]]) { const l = new THREE.PointLight(0xffc387, 26, 17, 1.6); l.position.set(x, y, z); scene.add(l); }

  // the balcony
  const B = new THREE.Group(); B.position.set(0, WALL, -(R + 2.2)); scene.add(B);
  add(B, new THREE.BoxGeometry(6.4, 0.3, 4.6), 0x968b7b); add(B, new THREE.BoxGeometry(1.7, 0.03, 4.4), 0x8d4f48, 0, 0.16);
  for (let x = -3; x <= 3.01; x += 0.5) if (Math.abs(x) > 0.1 || true) add(B, new THREE.CylinderGeometry(0.07, 0.1, 0.42, 10), 0xa89d8b, x, 0.36, 2.15);
  add(B, new THREE.BoxGeometry(6.4, 0.1, 0.26), 0xa89d8b, 0, 0.6, 2.15);
  const throne = new THREE.Group(); throne.position.set(0, 0.15, -0.35); B.add(throne);
  add(throne, new THREE.BoxGeometry(1.25, 0.5, 0.95), 0x7b5a3c, 0, 0.25, 0); add(throne, new THREE.BoxGeometry(1.05, 0.1, 0.85), 0x8d4f48, 0, 0.53, 0.02);
  add(throne, new THREE.BoxGeometry(1.25, 2.3, 0.16), 0x7b5a3c, 0, 1.15, -0.45); add(throne, new THREE.BoxGeometry(0.95, 1.5, 0.06), 0x8d4f48, 0, 1.3, -0.35);
  for (const s of [-1, 1]) { add(throne, new THREE.BoxGeometry(0.16, 0.14, 0.95), 0xc3a058, s * 0.6, 0.86, 0, 0.5); add(throne, new THREE.SphereGeometry(0.13, 14, 10), 0xc3a058, s * 0.6, 2.4, -0.45, 0.5); add(B, new THREE.CylinderGeometry(0.1, 0.12, 4.2, 12), 0x8a6a48, s * 2.9, 2.1, -1.6); add(B, new THREE.CylinderGeometry(0.1, 0.12, 4.2, 12), 0x8a6a48, s * 2.9, 2.1, 1.7); }
  add(B, new THREE.BoxGeometry(6.6, 0.14, 4), 0x8d4f48, 0, 4.2, 0.05); for (let i = 0; i < 11; i++) add(B, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2 * 2), i % 2 ? 0xc3a058 : 0x8d4f48, -3 + i * 0.6, 4.14, 2.06);
  add(B, new THREE.BoxGeometry(6.4, 4.1, 0.1), 0x6f4440, 0, 2.05, -1.9);

  // the gong you strike to start the next fight
  const gong = new THREE.Group(); gong.position.set(8.2, 0, 7.6); gong.rotation.y = Math.PI + 0.82; scene.add(gong);
  for (const s of [-1, 1]) add(gong, new THREE.CylinderGeometry(0.06, 0.09, 2.3, 10), 0x6b5138, s * 0.85, 1.15); add(gong, new THREE.BoxGeometry(2.1, 0.12, 0.14), 0x6b5138, 0, 2.3);
  const plate = new THREE.Group(); plate.position.y = 2.2; gong.add(plate); add(plate, new THREE.CylinderGeometry(0.62, 0.62, 0.06, 32).rotateX(Math.PI / 2), 0xb8934f, 0, -0.95, 0, 0.5); add(plate, new THREE.SphereGeometry(0.16, 14, 10), 0xc9a45e, 0, -0.95, 0.03, 0.5); for (const s of [-1, 1]) add(plate, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), 0x4b4038, s * 0.35, -0.22);

  // the crowd: a body and a pair of eyes each, all bouncing
  const seats = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 60 + row * 6; i++) {
    const a = i / (60 + row * 6) * Math.PI * 2 + row * 0.03, off = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (off < 0.3 || rnd() < 0.16) continue;
    const r = R + 1.45 + row * 1.35; seats.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: WALL + (row ? row * 0.75 + 0.75 : 0), yaw: a + Math.PI, k: 0.8 + rnd() * 0.35, t: rnd() * 6.3, keen: 0.5 + rnd() });
  }
  const inst = (geo, colour, tint) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.95 }), seats.length); m.frustumCulled = false; if (tint) seats.forEach((s, i) => m.setColorAt(i, new THREE.Color(tint[(rnd() * tint.length) | 0]))); scene.add(m); return m; };
  const eye = (r, z) => { const l = new THREE.SphereGeometry(r, 8, 6).translate(-0.1, 0.92, z), rr = new THREE.SphereGeometry(r, 8, 6).translate(0.1, 0.92, z), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute([...l.attributes[k].array, ...rr.attributes[k].array], 3)); const n0 = l.attributes.position.count; g.setIndex([...l.index.array, ...[...rr.index.array].map((v) => v + n0)]); return g; };
  const crowd = [inst(new THREE.CapsuleGeometry(0.27, 0.42, 4, 12).translate(0, 0.42, 0), 0xffffff, [0x8b7d68, 0x7d6a5c, 0x6f7a72, 0x94846c, 0x7a6f7d, 0x9a7f63, 0x6d7683]), inst(new THREE.SphereGeometry(0.24, 14, 10).translate(0, 0.9, 0), 0xffffff, [0xd9a981, 0xc08c66, 0x9a6b4c, 0xe0b894, 0x7c553d]), inst(eye(0.07, 0.19), 0xf1ece0), inst(eye(0.032, 0.245), 0x2a2522)];
  const o = new THREE.Object3D();

  let open = 0, want = 0, time = 0;
  return {
    sun, gong, plate, cheer: 0.15, swingGong: 0,
    openGate(v) { want = v ? 1 : 0; },
    // excitement fades back to a murmur by itself
    update(dt) {
      time += dt; open += (want - open) * Math.min(1, dt * 2.2); gate.position.y = -open * (WALL - 0.4);
      this.cheer += (0.13 - this.cheer) * Math.min(1, dt * 0.45);
      this.swingGong *= Math.exp(-dt * 1.2); plate.rotation.x = Math.sin(time * 7) * this.swingGong;
      for (const f of flames) { const k = 0.92 + Math.sin(time * 5 + f.t) * 0.06 + Math.sin(time * 8.3 + f.t * 2) * 0.05; f.m.scale.set(1, k, 1); }
      seats.forEach((s, i) => {
        const e = this.cheer * s.keen, b = Math.abs(Math.sin(time * (2 + 3 * Math.min(1, e * 1.4)) + s.t));
        o.position.set(s.x, s.y + b * e * 0.55, s.z); o.rotation.set(0, s.yaw + Math.sin(time * 0.7 + s.t) * 0.15, Math.sin(time * 1.7 + s.t) * 0.07); o.scale.setScalar(s.k); o.updateMatrix();
        for (const c of crowd) c.setMatrixAt(i, o.matrix);
      });
      for (const c of crowd) c.instanceMatrix.needsUpdate = true;
    },
  };
}
function torch(g, y) {
  add(g, new THREE.CylinderGeometry(0.09, 0.05, 0.6, 10), 0x5b4230, 0, y, 0.1); add(g, new THREE.CylinderGeometry(0.15, 0.1, 0.16, 12), 0x55504a, 0, y + 0.33, 0.1);
  const m = new THREE.Group(); m.position.set(0, y + 0.4, 0.1); g.add(m);
  for (const [r, h, c] of [[0.13, 0.46, 0xdf9a55], [0.075, 0.28, 0xf2cf8a]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: c })); m.add(f); if (r < 0.1) f.position.z = 0.07; }
  return { m, t: Math.random() * 9 };
}
