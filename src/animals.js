import * as THREE from 'three';
import { getModel } from './assets.js';
import { height, wrapD } from './world.js';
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

// hit spheres in animal space: [x, y, z, radius]. The last one is the head.
const HITS = {
  deer: [[0, 1.13, 0.4, 0.38], [0, 1.12, -0.35, 0.36], [0, 1.68, 1.0, 0.22]],
  rabbit: [[0, 0.2, -0.02, 0.27], [0, 0.31, 0.13, 0.14]],
  turkey: [[0, 0.57, 0, 0.34], [0, 0.95, 0.34, 0.11]],
  bear: [[0, 1.05, 0.5, 0.65], [0, 1.0, -0.5, 0.62], [0, 1.3, 1.15, 0.34]],
  tiger: [[0, 0.8, 0.6, 0.45], [0, 0.78, -0.6, 0.45], [0, 1.05, 1.3, 0.3]],
};
const TIGER_MODEL = [[0, 0.85, 0.35, 0.44], [0, 0.88, -0.45, 0.42], [0, 1.12, 0.95, 0.3]];
const STATS = {
  deer: { walk: 1.6, run: 9.5, hp: 90, spook: 26, turn: 5 },
  rabbit: { walk: 1.4, run: 8, hp: 20, spook: 17, turn: 10 },
  turkey: { walk: 1.1, run: 6.5, hp: 40, spook: 20, turn: 7 },
  bear: { walk: 1.6, run: 9, hp: 185, turn: 3.5 },
  tiger: { walk: 2.2, run: 10.2, hp: 75, turn: 6 },
};

// Everything alive here has an outline of light, so you can pick it out at a glance and at speed.
const rims = new Map();
function rimmed(material, colour) {
  const key = `${material.uuid}:${colour}`;
  if (rims.has(key)) return rims.get(key);
  const m = material.clone();
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(colour) };
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1.0 - abs(dot(normalize(vViewPosition), normal));
      totalEmissiveRadiance += uRim * (pow(rim, 2.4) * 1.7 + 0.06);`);
  };
  rims.set(key, m);
  return m;
}

export class Animal {
  constructor(kind, scene, x, z, { colour = 0xffffff, gold = false } = {}) {
    this.kind = kind; this.s = { ...STATS[kind] }; this.gold = gold; this.colour = colour;
    if (gold) { this.s.run *= 1.35; this.s.walk = 6; }
    this.hp = this.s.hp;
    this.obj = getModel(kind);
    if (!this.obj) { this.obj = new THREE.Group(); this.legs = BUILD[kind](this.obj); }
    this.obj.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material = rimmed(o.material, colour); });
    this.obj.position.set(x, height(x, z), z);
    this.obj.rotation.y = Math.random() * 6.28;
    this.obj.userData.animal = this;
    this.obj.scale.setScalar(0.01);
    scene.add(this.obj);
    this.pos = this.obj.position;
    this.size = gold ? 1.7 : kind === 'rabbit' ? 1.35 : 1;
    this.born = 0;
    this.target = new THREE.Vector2(x, z);
    this.timer = Math.random() * 4; this.phase = 0; this.soundT = 1 + Math.random() * 2;
    this.dead = false; this.gone = false; this.fall = 0; this.scared = 0; this.stagger = 0;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.mode = 'chase'; this.modeT = 0; this.rest = 1 + Math.random() * 1.5; // time until its next attack
    this.push = new THREE.Vector2();
  }

  // pops into the world at full size in a third of a second
  grow(dt) {
    if (this.born >= 1) return;
    this.born = Math.min(1, this.born + dt * 3);
    const k = this.born - 1;
    this.obj.scale.setScalar(Math.max(0.01, this.size * (1 + 2.7 * k * k * k + 1.7 * k * k)));
  }

  spheres() {
    this.obj.updateMatrixWorld();
    // the downloaded tiger is shaped a little differently from the stand-in
    const shape = this.kind === 'tiger' && this.obj.userData.mixer ? TIGER_MODEL : HITS[this.kind], k = this.obj.scale.x;
    return shape.map(([x, y, z, r]) => new THREE.Sphere(this.obj.localToWorld(new THREE.Vector3(x, y, z)), r * k));
  }

  play(name) {
    const a = this.obj.userData.actions;
    if (!a) return;
    const next = a[name] || a.walk || a.idle;
    if (next && next !== this.current) { this.current?.fadeOut(0.18); next.reset().fadeIn(0.18).play(); this.current = next; }
  }

  // walk to a new spot, sliding round anything solid
  step(nx, nz, trunks) {
    for (const t of trunks) {
      const ex = wrapD(nx - t.x), ez = wrapD(nz - t.z), e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) { nx += ex / e * (min - e); nz += ez / e * (min - e); }
    }
    this.pos.set(nx, height(nx, nz), nz);
  }

  move(dt, speed, tx, tz, trunks) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    let diff = Math.atan2(dx, dz) - this.obj.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.obj.rotation.y += THREE.MathUtils.clamp(diff, -this.s.turn * dt, this.s.turn * dt);
    if (speed <= 0 || d < 0.2) return this.animate(dt, 0);
    const a = this.obj.rotation.y;
    this.step(this.pos.x + Math.sin(a) * speed * dt, this.pos.z + Math.cos(a) * speed * dt, trunks);
    this.animate(dt, speed);
  }

  animate(dt, speed) {
    this.grow(dt);
    const brisk = speed > this.s.walk * 1.5;
    this.play(speed === 0 ? 'idle' : brisk && speed < this.s.run * 0.6 && this.obj.userData.actions?.trot ? 'trot' : brisk ? 'run' : 'walk');
    this.obj.userData.mixer?.update(dt * (brisk ? 1.35 : 1));
    this.phase += dt * speed * (this.kind === 'rabbit' ? 3 : 2);
    this.legs?.forEach((l, i) => { l.rotation.x = speed ? Math.sin(this.phase + (i % 2) * Math.PI) * 0.75 : 0; });
    if (speed && this.kind !== 'turkey' && this.legs) this.pos.y += Math.abs(Math.sin(this.phase * 0.5)) * (this.kind === 'rabbit' ? 0.4 : brisk ? 0.35 : 0);
  }

  kill() { this.dead = true; }

  // No blood: it collapses into light.
  updateDead(dt) {
    this.fall = Math.min(1, this.fall + dt * 5);
    this.obj.scale.setScalar(Math.max(0.001, this.size * (1 + this.fall * 0.5) * (1 - this.fall ** 2)));
    this.pos.y += dt * 2.5;
    if (this.fall === 1) { this.gone = true; this.obj.visible = false; }
  }

  // the land repeats, so an animal left far behind turns up again ahead of you
  wrap(player) {
    const sx = wrapD(this.pos.x - player.pos.x) + player.pos.x - this.pos.x, sz = wrapD(this.pos.z - player.pos.z) + player.pos.z - this.pos.z;
    if (Math.abs(sx) < 1 && Math.abs(sz) < 1) return;
    this.pos.x += sx; this.pos.z += sz; this.target.x += sx; this.target.y += sz;
  }

  spook(flock) {
    if (this.scared <= 0 && !(this.freeze > 0)) {
      if (this.kind === 'deer') this.freeze = 0.25 + Math.random() * 0.25;
      if (this.kind === 'turkey') {
        this.veer = (Math.random() - 0.5) * 2.6;
        this.scared = 3;
        for (const t of flock) if (t !== this && !t.dead && t.pos.distanceTo(this.pos) < 10) t.spook(flock);
      }
    }
    this.scared = Math.max(this.scared, 3);
  }

  updatePrey(dt, player, trunks, flock) {
    if (this.dead) return this.updateDead(dt);
    this.wrap(player);
    const dx = this.pos.x - player.pos.x, dz = this.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < this.s.spook * (player.moving ? 1 : 0.6)) this.spook(flock);
    this.timer -= dt;
    if (this.freeze > 0) { // a deer stops dead and stares before it bolts
      this.freeze -= dt;
      return this.move(dt, 0, player.pos.x, player.pos.z, trunks);
    }
    if (this.scared > 0) {
      this.scared -= dt;
      let veer = 0;
      if (this.kind === 'rabbit') { // zigzag
        if ((this.zagT = (this.zagT || 0) - dt) < 0) { this.zagT = 0.35 + Math.random() * 0.35; this.side = -this.side; }
        veer = this.side * 0.95;
      } else if (this.kind === 'turkey') veer = this.veer || 0; // the flock bursts apart
      else veer = Math.sin(this.phase * 0.12) * 0.7; // deer weave
      const away = Math.atan2(dx, dz) + veer;
      return this.move(dt, this.s.run, this.pos.x + Math.sin(away) * 10, this.pos.z + Math.cos(away) * 10, trunks);
    }
    if (this.timer < 0) {
      this.timer = 2 + Math.random() * 4;
      this.target.set(this.pos.x + (Math.random() - 0.5) * 24, this.pos.z + (Math.random() - 0.5) * 24);
      this.graze = !this.gold && Math.random() < 0.3;
    }
    this.move(dt, this.graze ? 0 : this.s.walk, this.target.x, this.target.y, trunks);
  }

  // hit hard enough to break its stride
  flinch(x, z, power) {
    this.push.set(x * power, z * power);
    this.stagger = this.kind === 'bear' ? 0.18 : 0.35;
    if (this.mode === 'windup') this.setMode('chase', 0);
  }
  setMode(mode, seconds) { this.mode = mode; this.modeT = seconds; }

  // knockdown: models with an attack clip play it
  openMouth() { this.play('attack'); }

  // Predators run you down, then commit to an attack you can see coming: the tiger crouches and
  // leaps, the bear rears and charges in a straight line. Jump it, dash it, or shoot it first.
  // Returns true when this animal gets you.
  updateHunter(dt, player, trunks) {
    if (this.dead) { this.updateDead(dt); return false; }
    this.wrap(player);
    const bear = this.kind === 'bear';
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 0.01;
    if (this.push.lengthSq() > 0.01) {
      this.step(this.pos.x + this.push.x * dt, this.pos.z + this.push.y * dt, trunks);
      this.push.multiplyScalar(Math.exp(-7 * dt));
    }
    this.rest -= dt; this.modeT -= dt; this.soundT -= dt;
    if (this.stagger > 0 && this.mode !== 'attack') { this.stagger -= dt; this.move(dt, 0, player.pos.x, player.pos.z, trunks); return false; }

    if (this.mode === 'chase') {
      // spread out while far away, so a pack arrives from more than one side
      const bend = d > 9 ? this.side * Math.min(0.4, d / 50) : 0, toward = Math.atan2(dx, dz) + bend;
      const hurry = 1 + THREE.MathUtils.clamp((d - 12) / 25, 0, 0.7); // you can't simply outrun it
      this.move(dt, this.s.run * hurry, this.pos.x + Math.sin(toward) * 8, this.pos.z + Math.cos(toward) * 8, trunks);
      if (d < (bear ? 15 : 10) && this.rest < 0 && this.born >= 1) {
        this.setMode('windup', bear ? 0.6 : 0.42);
        if (bear) sfx.roar(this.pos); else sfx.snarl(this.pos);
      }
    } else if (this.mode === 'windup') {
      this.move(dt, 0, player.pos.x, player.pos.z, trunks);
      const squash = Math.min(1, this.modeT * 8);
      this.obj.scale.set(this.size, this.size * (bear ? 1 + 0.12 * squash : 1 - 0.2 * squash), this.size);
      if (this.modeT < 0) {
        this.obj.scale.setScalar(this.size);
        this.aim = Math.atan2(dx, dz); this.obj.rotation.y = this.aim;
        this.reach = bear ? 1.15 : 0.62;
        this.setMode('attack', this.reach);
      }
    } else if (this.mode === 'attack') {
      const speed = (bear ? 15 : 19) * dt, k = 1 - Math.max(0, this.modeT) / this.reach;
      this.step(this.pos.x + Math.sin(this.aim) * speed, this.pos.z + Math.cos(this.aim) * speed, trunks);
      this.play('run'); this.obj.userData.mixer?.update(dt * 1.6);
      if (!bear) this.pos.y += Math.sin(k * Math.PI) * 1.7;
      if (this.modeT < 0) this.back(bear ? 0.9 : 0.7);
    } else { // getting its feet back under it: your opening
      const out = Math.atan2(-dx, -dz) + this.side * 1.1;
      this.move(dt, bear ? 0 : this.s.run * 0.55, this.pos.x + Math.sin(out) * 8, this.pos.z + Math.cos(out) * 8, trunks);
      if (this.modeT < 0) this.setMode('chase', 0);
    }

    if (this.soundT < 0) {
      if (bear) { sfx.stomp(this.pos); this.soundT = 0.34; } else { sfx.rustle(this.pos); this.soundT = d < 12 ? 0.9 : 1.8; }
    }
    // clear over the top of it and it misses
    return this.mode !== 'recover' && this.born >= 1 && d < (bear ? 1.9 : 1.6) && Math.abs(player.pos.y - this.pos.y) < (bear ? 1.7 : 1.4);
  }
  back(seconds) { this.obj.scale.setScalar(this.size); this.setMode('recover', seconds); this.rest = 1.2 + Math.random() * 1.6; }
}
