// Hats, beards, aprons and capes. Head parts sit in head space (the head is a 0.27 ball looking down +Z).
import * as THREE from 'three';
import { add } from './weapons.js';

const dome = (r, cut = 1.5) => new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, cut);
const HATS = {
  chef(h) { add(h, new THREE.CylinderGeometry(0.21, 0.2, 0.2, 20), 0xe9e4d8, 0, 0.3); for (const [x, z] of [[-0.1, 0.05], [0.1, 0.05], [0, -0.1], [0, 0.08]]) add(h, new THREE.SphereGeometry(0.15, 14, 10), 0xe9e4d8, x, 0.45, z); },
  gladiator(h) {
    // the brim sits above the eyes, tipped back a touch
    const g = new THREE.Group(); g.position.set(0, 0.1, -0.02); g.rotation.x = -0.16; h.add(g);
    add(g, dome(0.3, 1.5), 0xb08d57, 0, 0.02, 0, 0.55); add(g, new THREE.TorusGeometry(0.298, 0.028, 8, 32).rotateX(Math.PI / 2), 0x94733f, 0, 0.045, 0, 0.55);
    for (let i = 0; i < 9; i++) { const a = -0.75 + i * 0.27; add(g, new THREE.BoxGeometry(0.06, 0.18, 0.1), 0x4f7f86, 0, 0.02 + Math.cos(a) * 0.36, -Math.sin(a) * 0.36).rotation.x = -a; }
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.03, 0.26, 0.13), 0xb08d57, s * 0.275, -0.1, 0.03, 0.55);
  },
  pot(h) { add(h, dome(0.31, 1.4), 0x8f9498, 0, 0.03, 0, 0.55); add(h, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), 0x8f9498, 0, 0.4); add(h, new THREE.ConeGeometry(0.06, 0.2, 10).rotateZ(1.5), 0xa5684f, 0.1, 0.46); },
  horns(h) { add(h, dome(0.3, 1.4), 0x7d7f80, 0, 0.04, 0, 0.55); for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[0.26, 0.14], [0.42, 0.2], [0.46, 0.42]].map(([x, y]) => new THREE.Vector3(s * x, y, 0))); add(h, new THREE.TubeGeometry(c, 10, 0.05, 8), 0xdccfae); add(h, new THREE.ConeGeometry(0.05, 0.12, 8), 0xdccfae, s * 0.465, 0.47); } add(h, new THREE.ConeGeometry(0.2, 0.42, 12).rotateX(Math.PI), 0xb06a3a, 0, -0.32, 0.12).scale.z = 0.6; },
  bucket(h) { add(h, new THREE.CylinderGeometry(0.3, 0.32, 0.52, 20), 0x9aa0a4, 0, 0.0, -0.045, 0.5); add(h, new THREE.CylinderGeometry(0.02, 0.3, 0.12, 20), 0x9aa0a4, 0, 0.32, -0.045, 0.5); add(h, new THREE.BoxGeometry(0.36, 0.035, 0.02), 0x5f6367, 0, -0.06, 0.29); for (const x of [-0.1, 0, 0.1]) add(h, new THREE.SphereGeometry(0.018, 8, 6), 0x3f4246, x, -0.15, 0.285); },
  hood(h) { const m = add(h, new THREE.SphereGeometry(0.34, 24, 16, 0.75, Math.PI * 2 - 1.5, 0, 2.3).rotateY(-Math.PI / 2), 0x4f4a5c, 0, 0.02, -0.03); m.material = m.material.clone(); m.material.side = THREE.DoubleSide; add(h, new THREE.ConeGeometry(0.16, 0.34, 12), 0x4f4a5c, 0, 0.36, -0.14).rotation.x = -0.7; },
  ninja(h) { add(h, new THREE.SphereGeometry(0.285, 24, 16), 0x3c4350, 0, -0.045, -0.025).scale.set(1, 0.95, 0.98); add(h, dome(0.29, 1.1), 0x3c4350, 0, 0.03, 0); add(h, new THREE.TorusGeometry(0.285, 0.03, 6, 28).rotateX(Math.PI / 2 - 0.12), 0x9c5a50, 0, 0.14, 0); for (const s of [-1, 1]) { const t = add(h, new THREE.BoxGeometry(0.06, 0.34, 0.015), 0x9c5a50, s * 0.05, 0.0, -0.33); t.rotation.set(0.5, 0, s * 0.2); } },
  braids(h) { add(h, dome(0.3, 1.5), 0xc79a52, 0, 0.03, -0.03); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(h, new THREE.SphereGeometry(0.085 - i * 0.01, 10, 8), 0xc79a52, s * (0.28 + i * 0.015), -0.05 - i * 0.12, 0); },
  crown(h) { h.crown = crownMesh(); h.crown.position.y = 0.2; h.add(h.crown); HATS.beard(h, 0xd8d2c6); },
  beard(h, c = 0xd8d2c6) { add(h, new THREE.SphereGeometry(0.22, 16, 12), c, 0, -0.2, 0.09).scale.set(1, 1, 0.7); for (const s of [-1, 1]) add(h, new THREE.SphereGeometry(0.085, 10, 8), c, s * 0.08, -0.055, 0.25).scale.set(1.3, 0.5, 0.6); },
  // heavy jaw, tusks, torn ears and a topknot
  orc(h) {
    const G = 0x71875a, B = 0xe2d6ba; add(h, new THREE.SphereGeometry(0.2, 18, 12), G, 0, -0.165, 0.085).scale.set(1.18, 0.68, 1); add(h, new THREE.BoxGeometry(0.42, 0.075, 0.1), 0x5f7349, 0, 0.165, 0.21).rotation.x = 0.25; add(h, new THREE.SphereGeometry(0.055, 12, 8), 0x64794e, 0, -0.005, 0.27).scale.set(1.5, 0.8, 0.8);
    for (const s of [-1, 1]) {
      const t = add(h, new THREE.ConeGeometry(0.034, 0.19, 8), B, s * 0.12, -0.075, 0.262, 0.5); t.rotation.set(0.15, 0, s * -0.22);
      const e = add(h, new THREE.ConeGeometry(0.08, 0.34, 8), G, s * 0.38, 0.09, -0.03); e.rotation.z = s * -1.15; e.scale.z = 0.45; add(h, new THREE.TorusGeometry(0.035, 0.01, 6, 12), 0xc3a058, s * 0.4, 0.0, -0.01, 0.4);
    }
    add(h, new THREE.CylinderGeometry(0.05, 0.075, 0.1, 10), 0x8c5a48, 0, 0.31, -0.05); const k = add(h, new THREE.ConeGeometry(0.085, 0.34, 10), 0x2f2a26, 0, 0.48, -0.1); k.rotation.x = -0.45; add(h, new THREE.BoxGeometry(0.02, 0.2, 0.02), 0xa07a6a, 0.14, 0.05, 0.255).rotation.z = 0.35;
  },
  // crooked hat, long nose, long chin, longer grudges
  witch(h) {
    const H = 0x3f3850, S = 0xa9b08e; const brim = add(h, new THREE.CylinderGeometry(0.47, 0.5, 0.03, 26), H, 0, 0.18, -0.02); brim.rotation.x = -0.1; add(h, new THREE.CylinderGeometry(0.245, 0.27, 0.09, 22), 0x8d6a3c, 0, 0.225, -0.02); add(h, new THREE.BoxGeometry(0.1, 0.09, 0.03), 0xc9a45e, 0, 0.225, 0.25, 0.4);
    let x = 0, y = 0.26, z = -0.02; for (let i = 0; i < 6; i++) { const r = 0.235 * (1 - i / 6), m = add(h, new THREE.CylinderGeometry(0.235 * (1 - (i + 1) / 6) + 0.012, r + 0.012, 0.15, 16), H, x, y + 0.065, z); m.rotation.set(-i * 0.09, 0, -i * 0.1); x += i * 0.018; y += 0.115; z -= i * 0.014; }
    const n = add(h, new THREE.ConeGeometry(0.055, 0.27, 10), S, 0, -0.02, 0.36); n.rotation.x = 1.95; add(h, new THREE.SphereGeometry(0.02, 8, 6), 0x7d6a4c, 0.03, 0.02, 0.36); add(h, new THREE.ConeGeometry(0.07, 0.2, 10), S, 0, -0.27, 0.16).rotation.x = 2.5;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const l = add(h, new THREE.ConeGeometry(0.06, 0.5 + (i % 2) * 0.1, 7), i % 2 ? 0x8f8c88 : 0xa5a29c, s * (0.25 - i * 0.035), -0.1, 0.06 - i * 0.1); l.rotation.set(0.05, 0, Math.PI + s * 0.12); }
  },
  skull(h) { for (const s of [-1, 1]) add(h, new THREE.SphereGeometry(0.1, 12, 10), 0x4a453e, s * 0.105, 0.06, 0.18); add(h, new THREE.BoxGeometry(0.2, 0.07, 0.06), 0xd9d0bb, 0, -0.19, 0.18); },
  leaf(h) { add(h, dome(0.29, 1.2), 0x6b5a45, 0, 0.03, 0); add(h, new THREE.SphereGeometry(0.1, 8, 6), 0x7d9160, 0.05, 0.34, 0).scale.set(0.6, 1.3, 0.3); },
};
export function crownMesh() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.235, 0.22, 0.1, 20, 1, true), 0xcda64e, 0, 0.03, 0, 0.45).material.side = THREE.DoubleSide;
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; add(g, new THREE.ConeGeometry(0.052, 0.16, 6), 0xcda64e, Math.sin(a) * 0.228, 0.14, Math.cos(a) * 0.228, 0.45); add(g, new THREE.SphereGeometry(0.026, 8, 6), i % 2 ? 0x9c4545 : 0x4f7f86, Math.sin(a) * 0.24, 0.03, Math.cos(a) * 0.24, 0.4); }
  return g;
}

export function dress(f, look) {
  const t = f.torso, h = f.head;
  if (look.hat) HATS[look.hat]?.(h);
  if (look.beard) HATS.beard(h, look.beard);
  if (look.brow) f.brows = [-1, 1].map((s) => { const b = add(h, new THREE.BoxGeometry(0.15, 0.035, 0.04), look.brow, s * 0.105, 0.165, 0.27); b.rotation.z = s * -0.25 * -1; return b; });
  add(t, new THREE.TorusGeometry(0.235 * (look.fat ?? 1), 0.035, 8, 24).rotateX(Math.PI / 2), look.belt ?? 0x5a4334, 0, -0.14).scale.z = 0.92;
  if (look.skirt) add(t, new THREE.CylinderGeometry(0.22, 0.34, 0.28, 18, 1), look.skirt, 0, -0.28);
  if (look.apron) { const a = add(t, new THREE.CapsuleGeometry(0.2, 0.36, 4, 14), look.apron, 0, -0.03, 0.07 * (look.fat ?? 1)); a.scale.set((look.fat ?? 1) * 0.85, 1, (look.fat ?? 1) * 0.85); }
  if (look.plate) { const a = add(t, new THREE.CapsuleGeometry(0.255, 0.2, 6, 18), look.plate, 0, 0.09, 0, 0.5); a.scale.set(look.fat ?? 1, 1, 0.95 * (look.fat ?? 1)); for (const s of [-1, 1]) add(t, new THREE.SphereGeometry(0.13, 14, 10), look.plate, s * 0.27 * (look.fat ?? 1), 0.25, 0, 0.5); }
  if (look.spikes) for (const s of [-1, 1]) { add(t, new THREE.SphereGeometry(0.15, 14, 10), look.spikes, s * 0.27 * (look.fat ?? 1), 0.24, 0, 0.6).scale.y = 0.75; for (const [a, z] of [[0.15, 0], [0.75, 0.05], [0.6, -0.08]]) { const c = add(t, new THREE.ConeGeometry(0.035, 0.16, 8), 0xe2d6ba, s * (0.27 * (look.fat ?? 1) + Math.sin(a) * 0.16), 0.24 + Math.cos(a) * 0.15, z); c.rotation.z = -s * a; } }
  if (look.strap) add(t, new THREE.TorusGeometry(0.262, 0.035, 8, 28), look.strap, 0, 0.06).rotation.set(0, Math.PI / 2, 0.75, 'ZYX');
  if (look.fur) add(t, new THREE.TorusGeometry(0.2, 0.1, 10, 18).rotateX(Math.PI / 2), look.fur, 0, 0.26);
  if (look.ribs) for (let i = 0; i < 3; i++) add(t, new THREE.TorusGeometry(0.235, 0.022, 6, 20).rotateX(Math.PI / 2), look.ribs, 0, 0.02 + i * 0.1);
  if (!look.cape) return null;
  const pivot = new THREE.Group(); pivot.position.set(0, 0.3, -0.2 * (look.fat ?? 1)); t.add(pivot);
  const geo = new THREE.PlaneGeometry(0.62, 0.95, 6, 6).translate(0, -0.475, 0), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = -p.getY(i) / 0.95; p.setX(i, p.getX(i) * (0.75 + y * 0.6)); p.setZ(i, -Math.cos(p.getX(i) * 4) * 0.05 - y * 0.03); }
  geo.computeVertexNormals();
  const m = add(pivot, geo, look.cape); m.material = m.material.clone(); m.material.side = THREE.DoubleSide;
  return pivot;
}
