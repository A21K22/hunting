import * as THREE from 'three';
import { getModel } from './assets.js';
import { height, BOUND, wrapD } from './world.js';
import { sfx } from './audio.js';

/* ---------- smooth skin: blend rounded shapes, then wrap one surface around them ---------- */
// cap: [ax,ay,az, bx,by,bz, ra, rb]  (a rounded cone; a == b gives a ball)
const cap = (a, b, ra, rb = ra) => ({ a, b, ra, rb });
const ball = (p, r) => cap(p, p, r);

function sdf(shapes, k, x, y, z) {
  let d = 1e9;
  for (const { a, b, ra, rb } of shapes) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const l = bx * bx + by * by + bz * bz;
    const t = l ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l)) : 0;
    const e = Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25; // smooth union
  }
  return d;
}

const noise = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };

// surface nets
function skin(shapes, k, cell, paint) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const s of shapes) for (const [p, r] of [[s.a, s.ra], [s.b, s.rb]]) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], p[i] - r - cell * 2); hi[i] = Math.max(hi[i], p[i] + r + cell * 2);
  }
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1);
  const at = (i, j, m) => i + nx * (j + ny * m);
  const val = new Float32Array(nx * ny * nz);
  for (let m = 0; m < nz; m++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    val[at(i, j, m)] = sdf(shapes, k, lo[0] + i * cell, lo[1] + j * cell, lo[2] + m * cell);
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [], col = [], index = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let m = 0; m < nz - 1; m++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corner.map(([a, b, c]) => val[at(i + a, j + b, m + c)]);
    const sum = [0, 0, 0]; let n = 0;
    for (const [p, q] of edges) {
      if (v[p] < 0 === v[q] < 0) continue;
      const t = v[p] / (v[p] - v[q]);
      for (let ax = 0; ax < 3; ax++) sum[ax] += corner[p][ax] + (corner[q][ax] - corner[p][ax]) * t;
      n++;
    }
    if (!n) continue;
    const x = lo[0] + (i + sum[0] / n) * cell, y = lo[1] + (j + sum[1] / n) * cell, z = lo[2] + (m + sum[2] / n) * cell;
    const h = cell * 0.5, f = (dx, dy, dz) => sdf(shapes, k, x + dx, y + dy, z + dz);
    const g = new THREE.Vector3(f(h, 0, 0) - f(-h, 0, 0), f(0, h, 0) - f(0, -h, 0), f(0, 0, h) - f(0, 0, -h)).normalize();
    const c = paint(x, y, z, g);
    const shade = 0.88 + noise(x, y, z) * 0.24; // fur grain
    id[at(i, j, m)] = pos.length / 3;
    pos.push(x, y, z); nor.push(g.x, g.y, g.z); col.push(c.r * shade, c.g * shade, c.b * shade);
  }
  const dims = [nx, ny, nz];
  for (let m = 0; m < nz - 1; m++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const p = [i, j, m], v0 = val[at(i, j, m)];
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3;
      if (p[u] === 0 || p[w] === 0 || p[ax] >= dims[ax] - 1) continue;
      const q = [...p]; q[ax]++;
      if (v0 < 0 === val[at(...q)] < 0) continue;
      const quad = [[1, 1], [0, 1], [0, 0], [1, 0]].map(([du, dw]) => { const c = [...p]; c[u] -= du; c[w] -= dw; return id[at(...c)]; });
      if (v0 >= 0) quad.reverse();
      index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  return geo;
}

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
const furMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
const C = (h) => new THREE.Color(h);
const mix = (a, b, t) => a.clone().lerp(b, THREE.MathUtils.clamp(t, 0, 1));
const geoCache = {};
function addMesh(parent, geo, material = furMat) {
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function smooth(parent, key, shapes, k, cell, paint) {
  return addMesh(parent, geoCache[key] ||= skin(shapes(), k, cell, paint));
}
function eyes(g, x, y, z, r) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0603, roughness: 0.08, metalness: 0.2 });
  for (const s of [-1, 1]) addMesh(g, new THREE.SphereGeometry(r, 20, 14), m).position.set(s * x, y, z);
}
// legs: order front-left, front-right, back-right, back-left. path = [[dy, dz, radius], ...] from the hip down
function legs4(g, key, x, hipY, frontZ, backZ, front, back, cell, paint) {
  return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * x, hipY, sz > 0 ? frontZ : backZ); g.add(pivot);
    const path = sz > 0 ? front : back;
    smooth(pivot, key + sz, () => path.slice(1).map((p, i) => cap([0, path[i][0], path[i][1]], [0, p[0], p[1]], path[i][2], p[2])), cell * 2, cell,
      (px, py, pz, n) => paint(py + hipY, pz, n));
    return pivot;
  });
}
// a tapered tube along a curve, for antlers
function horn(g, points, r0, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 24, r0, 10);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= 24; i++) {
    const c = curve.getPointAt(i / 24), k = 1 - 0.8 * (i / 24);
    for (let j = 0; j <= 10; j++) { const n = i * 11 + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); }
  }
  addMesh(g, geo, material);
}

const BUILD = {
  deer(g) {
    const coat = C(0x8c5c34), dark = C(0x4a2f1c), pale = C(0xd9ccb4), black = C(0x120d0a);
    smooth(g, 'deer', () => [
      cap([0, 1.12, 0.38], [0, 1.13, -0.36], 0.29, 0.27), ball([0, 1.06, 0.34], 0.3), ball([0, 1.17, -0.42], 0.27),
      cap([0, 1.2, 0.5], [0, 1.64, 0.86], 0.19, 0.095),
      ball([0, 1.7, 0.94], 0.125), cap([0, 1.69, 0.99], [0, 1.6, 1.22], 0.095, 0.052),
      cap([-0.08, 1.77, 0.9], [-0.24, 1.9, 0.84], 0.045, 0.014), cap([0.08, 1.77, 0.9], [0.24, 1.9, 0.84], 0.045, 0.014),
      cap([0, 1.24, -0.65], [0, 1.12, -0.76], 0.07, 0.045),
    ], 0.14, 0.022, (x, y, z, n) => {
      if (z > 1.2) return black;
      if (z < -0.6 && n.z < 0.2) return pale;
      if (y < 1.02 && n.y < -0.35) return pale;
      if (z > 1.08) return mix(pale, dark, (y - 1.6) * 12);
      return mix(coat, dark, (y - 1.3) * 2.5 * Math.max(0, n.y));
    });
    eyes(g, 0.098, 1.73, 1.02, 0.02);
    const bone = new THREE.MeshStandardMaterial({ color: 0xc9b48c, roughness: 0.6 });
    for (const s of [-1, 1]) {
      horn(g, [[s * 0.05, 1.8, 0.93], [s * 0.19, 2.0, 0.86], [s * 0.31, 2.14, 0.96], [s * 0.27, 2.2, 1.14]], 0.028, bone);
      horn(g, [[s * 0.11, 1.9, 0.89], [s * 0.12, 2.01, 0.98], [s * 0.11, 2.08, 1.01]], 0.018, bone);
      horn(g, [[s * 0.24, 2.08, 0.9], [s * 0.31, 2.24, 0.9], [s * 0.3, 2.34, 0.93]], 0.018, bone);
    }
    return legs4(g, 'deerleg', 0.17, 1.0, 0.38, -0.42,
      [[0.08, 0, 0.13], [-0.34, 0.02, 0.06], [-0.52, 0.03, 0.045], [-0.91, 0.02, 0.028], [-0.97, 0.05, 0.042]],
      [[0.08, 0.04, 0.17], [-0.3, 0.06, 0.08], [-0.55, -0.12, 0.045], [-0.91, -0.04, 0.028], [-0.97, -0.01, 0.042]],
      0.016, (y) => (y < 0.09 ? black : mix(pale, coat, (y - 0.3) * 3)));
  },
  rabbit(g) {
    const coat = C(0x8f7c66), dark = C(0x57493a), pale = C(0xe8e1d4), pink = C(0xb98a7c);
    smooth(g, 'rabbit', () => [
      cap([0, 0.17, -0.09], [0, 0.18, 0.04], 0.12, 0.085), ball([-0.07, 0.13, -0.09], 0.075), ball([0.07, 0.13, -0.09], 0.075),
      cap([0, 0.2, 0.07], [0, 0.27, 0.12], 0.065, 0.055), ball([0, 0.29, 0.14], 0.072), cap([0, 0.285, 0.16], [0, 0.27, 0.215], 0.052, 0.028),
      cap([-0.03, 0.34, 0.12], [-0.058, 0.49, 0.085], 0.022, 0.018), cap([0.03, 0.34, 0.12], [0.058, 0.49, 0.085], 0.022, 0.018),
    ], 0.04, 0.0065, (x, y, z, n) => {
      if (y > 0.36) return n.z > 0.5 ? pink : mix(coat, dark, (y - 0.45) * 20);
      if (z > 0.232) return dark;
      return mix(coat, pale, (-n.y - 0.25) * 2);
    });
    eyes(g, 0.058, 0.305, 0.178, 0.013);
    addMesh(g, geoCache.tail ||= skin([ball([0, 0.19, -0.215], 0.048)], 0.02, 0.007, () => C(0xf6f2ea)));
    return legs4(g, 'rabbitleg', 0.065, 0.13, 0.08, -0.09,
      [[0, 0, 0.035], [-0.105, 0.015, 0.02], [-0.113, 0.045, 0.018]],
      [[0, 0, 0.05], [-0.095, -0.04, 0.028], [-0.11, 0.07, 0.022]], 0.006, () => coat);
  },
  turkey(g) {
    const body = C(0x35241a), bronze = C(0x7d5a34), red = C(0xa63a32), blue = C(0x7d93a8), cream = C(0xd8c8a4);
    smooth(g, 'turkey', () => [
      cap([0, 0.55, -0.12], [0, 0.57, 0.08], 0.2, 0.23), ball([0, 0.52, 0.12], 0.19),
      cap([-0.17, 0.6, 0.08], [-0.15, 0.52, -0.26], 0.085, 0.035), cap([0.17, 0.6, 0.08], [0.15, 0.52, -0.26], 0.085, 0.035),
      cap([0, 0.68, 0.19], [0, 0.82, 0.3], 0.07, 0.033), cap([0, 0.82, 0.3], [0, 0.95, 0.31], 0.033, 0.03),
      ball([0, 0.96, 0.34], 0.052), cap([0, 0.94, 0.37], [0, 0.82, 0.37], 0.018, 0.024),
    ], 0.07, 0.011, (x, y, z, n) => {
      if (y > 0.9) return mix(blue, red, -n.y * 2 + 0.2);
      if (y > 0.74 && z > 0.2) return red;
      const scallop = (Math.sin(z * 62 + Math.abs(x) * 40) * Math.sin(y * 58)) > 0.35;
      if (Math.abs(x) > 0.17 && z < 0.02) return Math.sin(z * 90) > 0 ? cream : body;
      return scallop ? bronze : body;
    });
    eyes(g, 0.043, 0.975, 0.362, 0.01);
    addMesh(g, geoCache.beak ||= skin([cap([0, 0.955, 0.38], [0, 0.935, 0.455], 0.022, 0.004)], 0.01, 0.005, () => C(0xd8b24a)));
    // fan of feathers
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.bezierCurveTo(0.05, 0.14, 0.085, 0.36, 0.055, 0.45); shape.quadraticCurveTo(0, 0.52, -0.055, 0.45); shape.bezierCurveTo(-0.085, 0.36, -0.05, 0.14, 0, 0);
    const feather = new THREE.ShapeGeometry(shape, 16);
    const fp = feather.attributes.position, fc = [];
    for (let i = 0; i < fp.count; i++) { const y = fp.getY(i); const c = y > 0.45 ? cream : y > 0.38 ? C(0x1a100a) : y % 0.1 < 0.05 ? bronze : body; fc.push(c.r, c.g, c.b); }
    feather.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });
    for (let i = -8; i <= 8; i++) {
      const f = addMesh(g, feather, fm);
      f.position.set(0, 0.6, -0.27 - Math.abs(i) * 0.002 - (i & 1) * 0.008);
      f.rotation.set(-0.25, 0, i * 0.17);
    }
    const scale = C(0xa77a63);
    return [-1, 1].map((s) => {
      const pivot = new THREE.Group(); pivot.position.set(s * 0.1, 0.38, 0); g.add(pivot);
      smooth(pivot, 'turkeyleg', () => [
        cap([0, 0.02, 0], [0, -0.14, 0.01], 0.062, 0.028), cap([0, -0.14, 0.01], [0, -0.36, 0], 0.019, 0.017),
        cap([0, -0.36, 0], [0, -0.372, 0.09], 0.015, 0.006), cap([0, -0.36, 0], [0.055, -0.372, 0.06], 0.015, 0.006),
        cap([0, -0.36, 0], [-0.055, -0.372, 0.06], 0.015, 0.006), cap([0, -0.36, 0], [0, -0.372, -0.045], 0.013, 0.006),
      ], 0.015, 0.0055, (x, y) => (y > -0.12 ? body : scale));
      return pivot;
    });
  },
  bear(g) {
    const coat = C(0x3a2417), dark = C(0x1d110a), muzzle = C(0x8a6744), black = C(0x0a0706);
    smooth(g, 'bear', () => [
      cap([0, 1.02, 0.42], [0, 0.98, -0.5], 0.52, 0.56), ball([0, 1.3, 0.28], 0.4), ball([0, 1.04, -0.62], 0.5),
      cap([0, 1.14, 0.62], [0, 1.27, 1.06], 0.38, 0.23),
      ball([0, 1.31, 1.16], 0.26), cap([0, 1.26, 1.28], [0, 1.18, 1.58], 0.15, 0.092),
      cap([-0.17, 1.48, 1.08], [-0.21, 1.6, 1.07], 0.075, 0.062), cap([0.17, 1.48, 1.08], [0.21, 1.6, 1.07], 0.075, 0.062),
      ball([0, 1.02, -1.08], 0.09),
    ], 0.24, 0.036, (x, y, z, n) => {
      if (z > 1.62) return black;
      if (z > 1.34) return muzzle;
      return mix(coat, dark, (0.95 - y) * 1.6 + noise(Math.floor(x * 9), Math.floor(y * 9), Math.floor(z * 9)) * 0.25);
    });
    eyes(g, 0.135, 1.37, 1.37, 0.026);
    return legs4(g, 'bearleg', 0.36, 0.86, 0.55, -0.6,
      [[0.08, 0, 0.23], [-0.34, 0.04, 0.17], [-0.71, 0.02, 0.13], [-0.75, 0.16, 0.11]],
      [[0.08, 0, 0.27], [-0.34, 0.1, 0.19], [-0.71, -0.04, 0.13], [-0.75, 0.14, 0.11]],
      0.028, () => dark);
  },
  tiger(g) {
    const coat = C(0xc8691c), white = C(0xeee4d2), black = C(0x140d08);
    const stripe = (a) => Math.sin(a) > 0.62;
    const paint = (x, y, z, n) => {
      const face = z > 1.18;
      if (face && z > 1.55 && y > 1.02) return C(0x9a5a50);
      const under = (face && y < 1.02) || (n.y < -0.3 && y < 0.8);
      const base = under ? white : coat;
      if (face) return Math.abs(x) > 0.07 && y > 1.03 && stripe(y * 95 + Math.abs(x) * 40) ? black : base;
      return stripe(z * 30 + Math.sin(y * 11) * 2 + Math.sin(x * 7)) && n.y > -0.6 ? black : base;
    };
    smooth(g, 'tiger', () => [
      cap([0, 0.8, 0.55], [0, 0.76, -0.55], 0.33, 0.3), ball([0, 0.84, 0.52], 0.37), ball([0, 0.82, -0.62], 0.33),
      cap([0, 0.86, 0.72], [0, 1.03, 1.17], 0.27, 0.19),
      ball([0, 1.07, 1.3], 0.215), cap([0, 1.01, 1.4], [0, 0.99, 1.55], 0.125, 0.09),
      ball([-0.13, 1.02, 1.34], 0.1), ball([0.13, 1.02, 1.34], 0.1),
      cap([-0.13, 1.21, 1.24], [-0.17, 1.32, 1.23], 0.062, 0.042), cap([0.13, 1.21, 1.24], [0.17, 1.32, 1.23], 0.062, 0.042),
    ], 0.13, 0.017, paint);
    smooth(g, 'tigertail', () => {
      const p = [[0, 0.9, -0.88], [0, 0.72, -1.22], [0, 0.55, -1.5], [0, 0.55, -1.76], [0, 0.72, -1.95]];
      return p.slice(1).map((q, i) => cap(p[i], q, 0.09 - i * 0.008, 0.082 - i * 0.008));
    }, 0.05, 0.018, (x, y, z) => (z < -1.88 || stripe(z * 34) ? black : coat));
    eyes(g, 0.085, 1.12, 1.485, 0.022);
    return legs4(g, 'tigerleg', 0.23, 0.68, 0.6, -0.65,
      [[0.1, 0, 0.19], [-0.27, -0.02, 0.11], [-0.56, 0.03, 0.08], [-0.6, 0.13, 0.085]],
      [[0.1, 0.02, 0.23], [-0.22, 0.09, 0.13], [-0.43, -0.11, 0.075], [-0.57, -0.02, 0.075], [-0.6, 0.09, 0.085]],
      0.018, (y, z, n) => (y < 0.09 ? white : stripe(y * 38 + z * 9) && n.z < 0.4 ? black : coat));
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
const TIGER_MODEL = [[0, 0.85, 0.35, 0.44], [0, 0.88, -0.45, 0.42], [0, 1.12, 0.95, 0.3]];
const STATS = {
  deer: { walk: 1.0, run: 7, hp: 2, spook: 22, turn: 3 },
  rabbit: { walk: 0.8, run: 4.5, hp: 1, spook: 11, turn: 6 },
  turkey: { walk: 0.7, run: 3.2, hp: 1, spook: 16, turn: 4 },
  bear: { walk: 1.2, run: 5.5, hp: 2, turn: 3 },
  tiger: { walk: 1.1, run: 6, hp: 1, turn: 5 },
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
    this.side = Math.random() < 0.5 ? -1 : 1;
  }

  spheres() {
    this.obj.updateMatrixWorld();
    // the downloaded tiger is shaped a little differently from the stand-in
    const shape = this.kind === 'tiger' && this.obj.userData.mixer ? TIGER_MODEL : HITS[this.kind];
    return shape.map(([x, y, z, r]) => new THREE.Sphere(this.obj.localToWorld(new THREE.Vector3(x, y, z)), r));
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
      const ex = wrapD(nx - t.x), ez = wrapD(nz - t.z), e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) { nx += ex / e * (min - e); nz += ez / e * (min - e); }
    }
    if (!this.endless) { nx = THREE.MathUtils.clamp(nx, -BOUND, BOUND); nz = THREE.MathUtils.clamp(nz, -BOUND, BOUND); }
    this.pos.set(nx, height(nx, nz), nz);
    this.animate(dt, speed);
  }

  animate(dt, speed) {
    const brisk = speed > this.s.walk * 1.5;
    this.play(speed === 0 ? 'idle' : brisk && speed < this.s.run * 0.6 && this.obj.userData.actions?.trot ? 'trot' : brisk ? 'run' : 'walk');
    this.obj.userData.mixer?.update(dt);
    this.phase += dt * speed * (this.kind === 'rabbit' ? 5 : 3);
    this.legs?.forEach((l, i) => { l.rotation.x = speed ? Math.sin(this.phase + (i % 2) * Math.PI) * 0.55 : 0; });
    if (this.kind === 'rabbit' && speed) this.pos.y += Math.abs(Math.sin(this.phase)) * 0.18;
  }

  kill() {
    this.dead = true;
    const death = this.obj.userData.actions?.death;
    if (!death) { this.obj.userData.mixer?.stopAllAction(); return; }
    this.current?.fadeOut(0.2);
    death.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.2).play();
    death.clampWhenFinished = true;
    this.current = death;
  }

  // No blood: the animal simply tips over and lies still.
  updateDead(dt) {
    // downloaded models with a death animation play it instead
    if (this.obj.userData.actions?.death) { this.obj.userData.mixer.update(dt); return; }
    this.fall = Math.min(1, this.fall + dt * 2);
    this.obj.rotation.z = this.fall * this.fall * Math.PI / 2;
    const lift = { bear: 0.55, tiger: 0.35, deer: 0.27, turkey: 0.23, rabbit: 0.1 }[this.kind];
    this.pos.y = height(this.pos.x, this.pos.z) + this.fall * lift;
  }

  spook(flock) {
    if (this.scared <= 0 && !(this.freeze > 0)) {
      if (this.kind === 'deer') this.freeze = 0.7 + Math.random() * 0.6;
      if (this.kind === 'turkey') {
        this.veer = (Math.random() - 0.5) * 2.6;
        this.scared = 3;
        for (const t of flock) if (t !== this && !t.dead && t.pos.distanceTo(this.pos) < 10) t.spook(flock);
      }
    }
    this.scared = Math.max(this.scared, 3);
  }

  updatePrey(dt, player, trunks, flock) {
    // the woods repeat, so an animal left far behind turns up again ahead of you
    const sx = wrapD(this.pos.x - player.pos.x) + player.pos.x - this.pos.x, sz = wrapD(this.pos.z - player.pos.z) + player.pos.z - this.pos.z;
    if (sx || sz) {
      this.pos.x += sx; this.pos.z += sz; this.target.x += sx; this.target.y += sz;
      this.pos.y = height(this.pos.x, this.pos.z) + (this.dead ? this.pos.y - height(this.pos.x - sx, this.pos.z - sz) : 0);
    }
    if (this.dead) return this.updateDead(dt);
    const dx = this.pos.x - player.pos.x, dz = this.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < this.s.spook * (player.moving ? (player.sprint ? 1.5 : 1) : 0.45) * (player.crawl ? 0.35 : 1)) this.spook(flock);
    this.timer -= dt;
    if (this.freeze > 0) { // a deer stops dead and stares before it bolts
      this.freeze -= dt;
      const face = Math.atan2(-dx, -dz), diff = Math.atan2(Math.sin(face - this.obj.rotation.y), Math.cos(face - this.obj.rotation.y));
      this.obj.rotation.y += diff * Math.min(1, dt * 2);
      return this.move(dt, 0, this.pos.x, this.pos.z, trunks);
    }
    if (this.scared > 0) {
      this.scared -= dt;
      let veer = 0;
      if (this.kind === 'rabbit') { // zigzag
        if ((this.zagT = (this.zagT || 0) - dt) < 0) { this.zagT = 0.3 + Math.random() * 0.25; this.side = -this.side; }
        veer = this.side * 0.95;
      } else if (this.kind === 'turkey') veer = this.veer || 0; // the flock bursts apart
      const away = Math.atan2(dx, dz) + veer;
      return this.move(dt, this.s.run, this.pos.x + Math.sin(away) * 10, this.pos.z + Math.cos(away) * 10, trunks);
    }
    if (this.timer < 0) {
      this.timer = 3 + Math.random() * 6;
      this.target.set(this.pos.x + (Math.random() - 0.5) * 18, this.pos.z + (Math.random() - 0.5) * 18);
      this.graze = Math.random() < 0.45;
    }
    this.move(dt, this.graze ? 0 : this.s.walk, this.target.x, this.target.y, trunks);
  }

  // is there a trunk between here and the player?
  sees(player, trunks) {
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, len = Math.hypot(dx, dz);
    for (const t of trunks) {
      const ox = t.x - this.pos.x, oz = t.z - this.pos.z, along = (ox * dx + oz * dz) / len;
      if (along > 0.5 && along < len - 0.5 && Math.abs(ox * dz - oz * dx) / len < t.r) return false;
    }
    return true;
  }

  // The bear walks up on you. Catch it in the beam (or bring only a knife) and it charges, for good.
  bear(dt, player, d, trunks) {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const inFront = ((this.pos.x - player.pos.x) * fx + (this.pos.z - player.pos.z) * fz) / d; // 1 = dead ahead of you
    const lit = player.beam && d < 34 && inFront > 0.88 && this.sees(player, trunks);
    this.litT = lit ? (this.litT || 0) + dt : Math.max(0, (this.litT || 0) - dt * 2);
    if (!this.charging && (player.knife || this.litT > 0.25 || d < 9)) this.enrage();
    if (this.stagger > 0) { this.stagger -= dt; return [0, player.pos.x, player.pos.z]; }
    return [this.charging ? this.s.run : this.s.walk, player.pos.x, player.pos.z];
  }

  enrage() {
    if (this.charging) return;
    this.charging = true; this.soundT = 0.2;
    if (!this.seen) { this.seen = true; sfx.growl(this.pos); } // only the first time it finds you
  }

  // The tiger stalks in from your flank. The first time the light finds it, it melts back into
  // the forest; when it comes back the light no longer bothers it.
  tiger(dt, player, d, trunks) {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const rx = this.pos.x - player.pos.x, rz = this.pos.z - player.pos.z;
    const inFront = (rx * fx + rz * fz) / d;
    if (!this.spooked) {
      const lit = player.beam && d < 34 && inFront > 0.88 && this.sees(player, trunks);
      this.litT = lit ? (this.litT || 0) + dt : Math.max(0, (this.litT || 0) - dt * 2);
      if (this.litT > 0.35) { this.spooked = true; this.still = 0.5; this.fleeing = true; this.fleeT = 0; this.committed = false; }
    }
    if (this.still > 0) { this.still -= dt; return [0, player.pos.x, player.pos.z]; } // eyes on you
    if (this.fleeing) {
      this.fleeT += dt;
      if (d > 32 || this.fleeT > 6) this.fleeing = false;
      else return [this.s.run, this.pos.x + rx / d * 10, this.pos.z + rz / d * 10];
    }
    if (d < 7) {
      return [this.s.run, player.pos.x, player.pos.z];
    }
    // walk off and it keeps pace behind you; stop and it goes back to stalking.
    // Faster than your walk (4.6), slower than your sprint (7.2).
    if (player.moving && d > 14) return [5.6, player.pos.x, player.pos.z];
    if (d < 11) this.committed = true;
    const toward = Math.atan2(-rx, -rz);
    if (!this.spooked && !this.committed && inFront > -0.2) {
      // circle one way round to get behind you; it never changes its mind half way
      const next = Math.atan2(rx, rz) + this.side * 0.6, r = Math.max(13, Math.min(d, 24));
      return [this.s.walk * 2.2, player.pos.x + Math.sin(next) * r, player.pos.z + Math.cos(next) * r];
    }
    // creep in on a curve
    const curve = toward + (d > 11 ? this.side * 0.55 : 0);
    return [this.s.walk * (this.spooked ? 1.6 : 1), this.pos.x + Math.sin(curve) * 8, this.pos.z + Math.cos(curve) * 8];
  }

  // knockdown: models with an attack clip play it
  openMouth() { this.play('attack'); }

  // Night predators. Returns true when this animal reaches the player.
  updateHunter(dt, player, night, trunks) {
    if (this.dead) { this.updateDead(dt); return false; }
    const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    this.soundT -= dt;
    let speed = 0, tx = player.pos.x, tz = player.pos.z;
    if (night.time < 8) { /* a few quiet seconds to start */ }
    else if (this.scared > 0) { // driven back by the knife
      this.scared -= dt; this.charging = false;
      speed = this.s.run; tx = this.pos.x * 2 - player.pos.x; tz = this.pos.z * 2 - player.pos.z;
    } else if (this.kind === 'bear') [speed, tx, tz] = this.bear(dt, player, d, trunks);
    else [speed, tx, tz] = this.tiger(dt, player, d, trunks);
    this.move(dt, speed, tx, tz, trunks);
    if (this.soundT < 0 && speed > 0) {
      if (this.kind === 'bear') {
        sfx.stomp(this.pos);
        this.soundT = this.charging ? 0.3 : 0.75;
      } else {
        sfx.rustle(this.pos); // grass is all you get
        this.soundT = d < 12 ? 1.4 : 2.8;
      }
    }
    return d < (this.kind === 'bear' ? 1.9 : 1.7) && night.time > 8 && this.scared <= 0;
  }
}
