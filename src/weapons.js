// Every weapon: how it looks, how it swings, and how it feels.
// Meshes are built upright: grip at the origin, business end up +Y.
import * as THREE from 'three';

const M = {};
export const matte = (colour, rough = 0.9) => (M[`${colour}:${rough}`] ||= new THREE.MeshStandardMaterial({ color: colour, roughness: rough, flatShading: false }));
const WOOD = 0x8a6242, DARK = 0x5b4230, STEEL = 0xaab0b5, GOLD = 0xc9a14a, STONE = 0x8d877c;

export function add(parent, geo, colour, x = 0, y = 0, z = 0, rough) {
  const m = new THREE.Mesh(geo, matte(colour, rough)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
const rod = (r, len, r2 = r) => new THREE.CylinderGeometry(r2, r, len, 10).translate(0, len / 2, 0);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
function blade(w, len, d = 0.035) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w * 0.42, len * 0.86); s.lineTo(0, len); s.lineTo(-w * 0.42, len * 0.86);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}
function axeHead(g, y, k = 1) {
  const s = new THREE.Shape(); s.moveTo(0, -0.07 * k); s.lineTo(0.12 * k, -0.08 * k); s.quadraticCurveTo(0.3 * k, -0.24 * k, 0.32 * k, -0.24 * k); s.quadraticCurveTo(0.4 * k, 0, 0.32 * k, 0.24 * k); s.quadraticCurveTo(0.3 * k, 0.24 * k, 0.12 * k, 0.08 * k); s.lineTo(0, 0.07 * k);
  add(g, new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025), STEEL, 0, y, 0, 0.5);
}

// wind = seconds of warning, swing = seconds it can hurt, rest = seconds to recover, arc = half angle it covers
export const WEAPONS = {
  fists: { name: 'Bare hands', damage: 7, len: 0.12, reach: 1.25, wind: 0.2, swing: 0.13, rest: 0.16, arc: 0.8, push: 3, styles: ['jab', 'jab', 'jab'], build() {} },
  wooden: { name: 'Practice sword', damage: 11, len: 0.85, reach: 1.75, wind: 0.24, swing: 0.16, rest: 0.2, arc: 1.05, push: 4, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.035, 0.22), DARK, 0, -0.1); add(g, box(0.28, 0.05, 0.07), WOOD, 0, 0.11); add(g, box(0.1, 0.75, 0.05), 0xb08a5e, 0, 0.14); } },
  pin: { name: 'Rolling pin', damage: 13, len: 0.75, reach: 1.7, wind: 0.27, swing: 0.17, rest: 0.22, arc: 1.05, push: 6, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.035, 0.9), DARK, 0, -0.1); add(g, rod(0.095, 0.56), 0xc79a66, 0, 0.12); } },
  fork: { name: 'Pitchfork', damage: 14, len: 1.45, reach: 2.6, wind: 0.3, swing: 0.16, rest: 0.26, arc: 0.42, push: 5, two: true, styles: ['thrust', 'thrust', 'slash'],
    build(g) { add(g, rod(0.03, 1.75), WOOD, 0, -0.6); add(g, box(0.34, 0.045, 0.045), STEEL, 0, 1.14); for (const x of [-0.15, 0, 0.15]) add(g, rod(0.018, 0.34, 0.006), STEEL, x, 1.16, 0, 0.5); } },
  cleaver: { name: 'Orcish cleaver', damage: 22, len: 0.95, reach: 1.85, wind: 0.24, swing: 0.16, rest: 0.22, arc: 1.1, push: 7, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.042, 0.42), DARK, 0, -0.14); for (const y of [-0.06, 0.06, 0.18]) add(g, new THREE.TorusGeometry(0.046, 0.014, 6, 12).rotateX(Math.PI / 2), 0x8c5a48, 0, y); const s = new THREE.Shape(); s.moveTo(-0.05, 0.24); s.lineTo(0.1, 0.24); s.lineTo(0.26, 0.4); s.lineTo(0.3, 0.92); s.lineTo(0.17, 0.86); s.lineTo(0.12, 0.98); s.lineTo(-0.02, 0.9); s.lineTo(-0.07, 0.6); s.closePath(); add(g, new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false }).translate(0, 0, -0.022), 0x7d8286, 0, 0, 0, 0.5); add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 12).rotateX(Math.PI / 2), 0x4b3f35, 0.12, 0.74); } },
  broom: { name: 'Witch’s broom', damage: 27, len: 1.4, reach: 2.4, wind: 0.22, swing: 0.16, rest: 0.2, arc: 1.15, push: 9, two: true, styles: ['slash', 'back', 'spin'],
    build(g) { add(g, rod(0.036, 1.45, 0.03), 0x6b4d35, 0, -0.35); add(g, new THREE.TorusGeometry(0.075, 0.026, 8, 16).rotateX(Math.PI / 2), 0x8c5a48, 0, 1.06); add(g, new THREE.CylinderGeometry(0.19, 0.07, 0.46, 14), 0xb99a5c, 0, 1.28); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, m = add(g, new THREE.ConeGeometry(0.035, 0.3, 6), 0xa5874c, Math.sin(a) * 0.15, 1.5, Math.cos(a) * 0.15); m.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); } } },
  sword: { name: 'Squire’s sword', damage: 17, len: 0.95, reach: 1.9, wind: 0.24, swing: 0.16, rest: 0.19, arc: 1.05, push: 4, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.03, 0.2), DARK, 0, -0.1); add(g, new THREE.SphereGeometry(0.05, 10, 8), GOLD, 0, -0.11); add(g, box(0.32, 0.05, 0.07), GOLD, 0, 0.1); add(g, blade(0.11, 0.85), 0xc3c8cb, 0, 0.14, 0, 0.45); } },
  ladle: { name: 'Soup ladle of doom', damage: 19, len: 0.9, reach: 1.85, wind: 0.2, swing: 0.15, rest: 0.16, arc: 1.05, push: 7, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.028, 0.85), 0x9a8f80, 0, -0.1); const b = add(g, new THREE.SphereGeometry(0.16, 16, 10, 0, 6.3, 0, 1.6), 0x9a8f80, 0, 0.85, 0.04, 0.5); b.rotation.x = Math.PI / 2; b.material = matte(0x9a8f81, 0.5); b.material.side = THREE.DoubleSide; } },
  axe: { name: 'Bjorn’s axe', damage: 24, len: 0.95, reach: 1.9, wind: 0.29, swing: 0.17, rest: 0.22, arc: 1.15, push: 6, styles: ['slash', 'back', 'spin'],
    build(g) { add(g, rod(0.035, 1.05), WOOD, 0, -0.15); axeHead(g, 0.72); } },
  hammer: { name: 'Great hammer', damage: 38, len: 1.3, reach: 2.3, wind: 0.46, swing: 0.2, rest: 0.36, arc: 1.0, push: 13, two: true, styles: ['slash', 'over', 'over'], heavy: true,
    build(g) { add(g, rod(0.045, 1.4), DARK, 0, -0.25); add(g, new THREE.BoxGeometry(0.62, 0.36, 0.36), STONE, 0, 1.15); for (const x of [-0.27, 0.27]) add(g, new THREE.BoxGeometry(0.06, 0.4, 0.4), 0x6d6a66, x, 1.15); } },
  staff: { name: 'Mort’s staff', damage: 9, len: 1.35, reach: 1.9, wind: 0.32, swing: 0.16, rest: 0.26, arc: 0.9, push: 4, styles: ['slash', 'back', 'over'], stick: true, // the magic was Mort's, not the staff's
    build(g) { add(g, rod(0.035, 1.6), 0x4d4038, 0, -0.5); const t = add(g, new THREE.TorusGeometry(0.15, 0.03, 8, 20, 4.6), 0x4d4038, 0, 1.24); t.rotation.z = 2.4; add(g, new THREE.SphereGeometry(0.09, 14, 10), 0x8fb3a0, 0, 1.24, 0, 0.35); } },
  katana: { name: 'Quiet blade', damage: 27, len: 1.1, reach: 2.1, wind: 0.17, swing: 0.13, rest: 0.15, arc: 1.05, push: 3, styles: ['slash', 'back', 'thrust'],
    build(g) { add(g, rod(0.028, 0.3), 0x3a3a44, 0, -0.15); add(g, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), GOLD, 0, 0.16); const b = add(g, blade(0.06, 0.95, 0.02), 0xccd1d4, 0, 0.17, 0, 0.4); b.rotation.x = -0.05; } },
  trunk: { name: 'Actual tree', damage: 48, len: 1.7, reach: 2.7, wind: 0.5, swing: 0.24, rest: 0.4, arc: 1.35, push: 16, two: true, styles: ['slash', 'back', 'over'], heavy: true,
    build(g) { add(g, rod(0.07, 1.9, 0.19), 0x7a5a40, 0, -0.25); add(g, rod(0.03, 0.3), 0x7a5a40, 0.12, 0.9).rotation.z = -0.9; for (const [x, y] of [[0.36, 1.12], [-0.05, 1.72], [0.12, 1.66]]) add(g, new THREE.SphereGeometry(0.17, 9, 7), 0x6f8455, x, y); } },
  club: { name: 'Little club', damage: 12, len: 0.6, reach: 1.5, wind: 0.24, swing: 0.16, rest: 0.18, arc: 1, push: 5, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.035, 0.7, 0.1), WOOD, 0, -0.1); } },
  bone: { name: 'Somebody’s leg', damage: 17, len: 0.7, reach: 1.65, wind: 0.21, swing: 0.15, rest: 0.17, arc: 1, push: 5, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.04, 0.75), 0xd9d0bb, 0, -0.1); for (const x of [-0.05, 0.05]) for (const y of [-0.1, 0.66]) add(g, new THREE.SphereGeometry(0.065, 10, 8), 0xd9d0bb, x, y); } },
  royal: { name: 'The royal sword', damage: 34, len: 1.25, reach: 2.25, wind: 0.26, swing: 0.17, rest: 0.2, arc: 1.15, push: 7, styles: ['slash', 'back', 'over'],
    build(g) { add(g, rod(0.035, 0.28), 0x7a3b3b, 0, -0.15); add(g, new THREE.SphereGeometry(0.065, 12, 10), 0x9c4545, 0, -0.18); add(g, box(0.42, 0.07, 0.09), GOLD, 0, 0.12); add(g, blade(0.17, 1.1, 0.045), 0xd2d0c4, 0, 0.18, 0, 0.45); } },
  scepter: { name: 'The royal sceptre', damage: 40, len: 1.35, reach: 2.4, wind: 0.36, swing: 0.2, rest: 0.26, arc: 1.15, push: 12, two: true, styles: ['slash', 'over', 'spin'], heavy: true,
    build(g) { add(g, rod(0.05, 1.45), GOLD, 0, -0.25, 0, 0.5); add(g, new THREE.IcosahedronGeometry(0.26), 0x9c4545, 0, 1.28, 0, 0.5); add(g, new THREE.TorusGeometry(0.27, 0.035, 8, 24).rotateX(Math.PI / 2), GOLD, 0, 1.28, 0, 0.5); } },
};
export function weaponMesh(kind) { const g = new THREE.Group(); WEAPONS[kind].build(g); return g; }

export function shieldMesh() {
  const g = new THREE.Group();
  const disc = add(g, new THREE.CylinderGeometry(0.42, 0.42, 0.07, 24).rotateX(Math.PI / 2), 0x6c7f93); disc.scale.y = 1.15;
  const rim = add(g, new THREE.TorusGeometry(0.42, 0.04, 8, 28), STEEL, 0, 0, 0.02, 0.5); rim.scale.y = 1.15;
  add(g, new THREE.SphereGeometry(0.1, 14, 8), STEEL, 0, 0, 0.05, 0.5);
  return g;
}
