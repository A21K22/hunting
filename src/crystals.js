// What grows here instead of trees: clusters of glowing crystal, and giant lantern mushrooms.
import * as THREE from 'three';

const COLOURS = [0x18e0ff, 0xff2fa8, 0x8a4bff, 0x2affc0];

// one six-sided shard, base at the origin; bottom dark, tip bright
function shard(r, h, lean, turn, x, z) {
  const g = new THREE.CylinderGeometry(r * 0.8, r, h * 0.78, 6, 3).translate(0, h * 0.39, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(r * 0.8, h * 0.22, 6).translate(0, h * 0.89, 0).toNonIndexed();
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, 0, 'YXZ')).setPosition(x, -0.3, z);
  const out = { pos: [], glow: [] };
  for (const part of [g, tip]) {
    const p = part.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = v.y / h, c = 0.1 + 0.9 * k * k;
      out.glow.push(c, c, c);
      v.applyMatrix4(m); out.pos.push(v.x, v.y, v.z);
    }
  }
  return out;
}
function merge(parts) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.pos), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.glow), 3));
  geo.computeVertexNormals(); // flat facets, because no corners are shared
  return geo;
}
function cluster(seed) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = [shard(0.62, 6 + rnd() * 3, 0.06 + rnd() * 0.1, rnd() * 6, 0, 0)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rnd() * 0.6, h = 1.1 + rnd() * 2.8;
    parts.push(shard(0.14 + h * 0.075, h, 0.3 + rnd() * 0.45, Math.PI / 2 - a, Math.cos(a) * 0.45, Math.sin(a) * 0.45));
  }
  return merge(parts);
}
function mushroom() {
  const stem = [[0.42, -0.3], [0.3, 0.6], [0.22, 2.2], [0.26, 4.2], [0.36, 4.7]];
  const cap = [[0.3, 4.62], [1.2, 4.3], [2.1, 4.12], [2.3, 4.2], [2.2, 4.6], [1.6, 5.3], [0.8, 5.75], [0, 5.9]];
  const lathe = (pts, shade) => {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20).toNonIndexed(), p = g.attributes.position;
    return { pos: [...p.array], nor: [...g.attributes.normal.array], glow: Array.from({ length: p.count }, (_, i) => shade(p.getY(i), Math.hypot(p.getX(i), p.getZ(i)))).flatMap((c) => [c, c, c]) };
  };
  const parts = [
    lathe(stem, (y) => 0.06 + 0.3 * Math.max(0, y / 5)),
    lathe(cap, (y, r) => (y < 4.25 ? 1 : 0.12 + 0.3 * (Math.sin(r * 9) > 0.5 ? 1 : 0))), // lit from below, ringed on top
  ];
  const geo = merge(parts);
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(parts.flatMap((p) => p.nor), 3));
  return geo;
}
// a scatter of splinters for the ground
const splinter = () => merge([shard(0.07, 0.5, 0.2, 0, 0, 0), shard(0.05, 0.34, 0.6, 2.1, 0.06, 0.03), shard(0.045, 0.28, 0.7, 4.2, -0.05, 0.02)]);

let cache;
const shapes = () => (cache ||= { tall: [cluster(3), cluster(91), cluster(1234)], cap: mushroom(), bit: splinter() });

// vertex colour = how brightly that spot glows, instance colour = in what colour
export function glowMaterial(strength, fx) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1, envMapIntensity: 0.55, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = fx.uTime; s.uniforms.uGlow = { value: strength }; s.uniforms.uBeat = fx.uBeat;
    s.fragmentShader = 'uniform float uTime, uGlow, uBeat;\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'vec3 glowCol = vColor; diffuseColor.rgb = vColor * vColor * 0.22;')
      .replace('#include <emissivemap_fragment>', `
        float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
        totalEmissiveRadiance += glowCol * uGlow * (0.8 + 0.9 * rim + 0.35 * uBeat);`);
  };
  return m;
}

export function makeGrowth(spots, height, material) {
  const { tall, cap } = shapes(), out = [];
  const m = new THREE.Object3D(), col = new THREE.Color();
  const kinds = [...tall, cap];
  kinds.forEach((geo, k) => {
    const list = spots.filter((s) => s[3] === k);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach(([x, z, s, , c, turn], i) => {
      m.position.set(x, height(x, z), z); m.rotation.set(0, turn, 0); m.scale.setScalar(s); m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, col.setHex(COLOURS[c]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    out.push(mesh);
  });
  return out;
}
export function makeSplinters(list, height, material) {
  const mesh = new THREE.InstancedMesh(shapes().bit, material, list.length);
  const m = new THREE.Object3D(), col = new THREE.Color();
  list.forEach(([x, z, s, turn, c], i) => {
    m.position.set(x, height(x, z), z); m.rotation.set(0, turn, 0); m.scale.setScalar(s); m.updateMatrix();
    mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, col.setHex(COLOURS[c]));
  });
  return mesh;
}

// launch pads: a disc on the sand with rings climbing off it
export function makePad(material) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 0.22, 32), new THREE.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.4, metalness: 0.5 }));
  g.add(base);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.05, 8, 40).rotateX(Math.PI / 2), material);
    ring.userData.k = i / 3; g.add(ring);
  }
  g.userData.tick = (time) => g.children.forEach((r) => {
    if (r === base) return;
    const k = (time * 0.7 + r.userData.k) % 1;
    r.position.y = 0.15 + k * 2.4; r.scale.setScalar(1 - k * 0.55);
  });
  return g;
}
