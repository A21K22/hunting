// Texture splatting: four ground materials, blended by a painted control map.
import * as THREE from 'three';

const MAP = 512;

// noise that repeats every `p` cells, so the painted ground matches up across the repeat
function noiseAt(x, z, p) {
  const hash = (a, b) => { const i = ((a % p) + p) % p, j = ((b % p) + p) % p; const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x, z, freq, span) => {
  const p = Math.round(span * freq), u = x * p / span, v = z * p / span;
  return noiseAt(u, v, p) * 0.55 + noiseAt(u * 2 + 17, v * 2 + 5, p * 2) * 0.3 + noiseAt(u * 5 + 3, v * 5 + 29, p * 5) * 0.15;
};

function tile(draw) {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // draw something and its copies across the edges, so the tile repeats without seams
  const wrap = (x, y, r, fn) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) fn(x + dx, y + dy); };
  draw(g, s, rnd, wrap);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function blobs(g, s, rnd, wrap, base, colours, n, min, max, squash = 1) {
  if (base) { g.fillStyle = base; g.fillRect(0, 0, s, s); }
  for (let i = 0; i < n; i++) {
    const r = min + rnd() * (max - min), a = rnd() * 6.28;
    g.fillStyle = colours[(rnd() * colours.length) | 0];
    wrap(rnd() * s, rnd() * s, r, (x, y) => { g.beginPath(); g.ellipse(x, y, r, r * squash, a, 0, 6.29); g.fill(); });
  }
}
const meadow = () => tile((g, s, rnd, wrap) => {
  blobs(g, s, rnd, wrap, '#6d7040', ['#666a3a', '#747644', '#6a6c3c', '#77713f'], 500, 10, 40);
  g.lineCap = 'round';
  for (let i = 0; i < 11000; i++) {
    const lean = (rnd() - 0.5) * 9, len = 4 + rnd() * 9;
    g.lineWidth = 0.8 + rnd() * 1.1;
    g.strokeStyle = ['#8a8c4e', '#9c9858', '#585e31', '#b0a466', '#747d40', '#62683a'][(rnd() * 6) | 0];
    wrap(rnd() * s, rnd() * s, 16, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke(); });
  }
});
const textures = () => ({
  dirt: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#6a5238', ['#5a442d', '#76603f', '#63492f'], 500, 6, 30);
    blobs(g, s, rnd, wrap, null, ['#8b7758', '#44331f', '#9a8a6c', '#3b2c1b'], 2600, 1, 4, 0.7);
  }),
  grass: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#47552a', ['#3c4a22', '#556430', '#4a5a28'], 420, 8, 34);
    g.lineCap = 'round'; g.lineWidth = 1.8;
    for (let i = 0; i < 4200; i++) {
      const lean = (rnd() - 0.5) * 16, len = 7 + rnd() * 15;
      g.strokeStyle = ['#6f8238', '#829446', '#33411b', '#9a9a55', '#4f6427'][(rnd() * 5) | 0];
      wrap(rnd() * s, rnd() * s, 24, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.3, y - len * 0.7, x + lean, y - len); g.stroke(); });
    }
  }),
  litter: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#4a3420', ['#3d2a18', '#573d24'], 300, 8, 30);
    g.lineWidth = 1.6;
    for (let i = 0; i < 3200; i++) { // fallen needles
      const a = rnd() * 6.28, l = 6 + rnd() * 14;
      g.strokeStyle = ['#9a6b36', '#b08246', '#6e4a26', '#2e2012', '#84602f'][(rnd() * 5) | 0];
      wrap(rnd() * s, rnd() * s, l, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
    }
    blobs(g, s, rnd, wrap, null, ['#8a5a2a', '#a4773c', '#5e3d1e'], 90, 5, 10, 0.5);
  }),
  rock: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#6c6a61', ['#5c5a52', '#7b786d', '#66645c'], 380, 8, 40);
    blobs(g, s, rnd, wrap, null, ['#8f8c80', '#454440', '#a09d90', '#56603f'], 1800, 1, 6, 0.6);
    g.strokeStyle = 'rgba(30,30,28,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      let x = rnd() * s, y = rnd() * s; const pts = [[0, 0]];
      for (let k = 0; k < 5; k++) pts.push([pts[k][0] + (rnd() - 0.5) * 34, pts[k][1] + rnd() * 22]);
      wrap(x, y, 120, (px, py) => { g.beginPath(); pts.forEach(([a, b]) => g.lineTo(px + a, py + b)); g.stroke(); });
    }
  }),
});

// where each material goes: needles under trees, stone round rocks and on slopes, bare dirt in patches
function controlMap(trees, rocks, height, SPAN, day) {
  const data = new Uint8Array(MAP * MAP * 4), litter = new Float32Array(MAP * MAP), stone = new Float32Array(MAP * MAP);
  const texel = SPAN / MAP;
  const stamp = (field, x, z, radius) => {
    const cx = (x + SPAN / 2) / texel, cz = (z + SPAN / 2) / texel, r = radius / texel;
    for (let j = Math.floor(cz - r); j <= cz + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) {
      const w = 1 - Math.hypot(i - cx, j - cz) / r, k = ((j + MAP) % MAP) * MAP + ((i + MAP) % MAP);
      if (w > 0) field[k] = Math.min(1, field[k] + w * 1.8);
    }
  };
  for (const [x, z, s] of trees) stamp(litter, x, z, 3.4 * s);
  for (const [x, z, s] of rocks) stamp(stone, x, z, 1 + s * 3);
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const k = j * MAP + i, x = i * texel - SPAN / 2, z = j * texel - SPAN / 2;
    const slope = Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;
    const bare = THREE.MathUtils.smoothstep(fbm(x, z, 0.09, SPAN), 0.46, 0.66);
    const rock = Math.min(1, stone[k] * fbm(x, z, 0.9, SPAN) * 1.6 + THREE.MathUtils.smoothstep(slope, 0.13, 0.2) * bare) * (day ? 0.3 : 1);
    const lit = Math.min(1 - rock, litter[k] * (0.4 + fbm(x, z, 0.6, SPAN)));
    const dirt = (1 - rock - lit) * bare * (day ? 0.75 : 1);
    data.set([(1 - rock - lit - dirt) * 255, lit * 255, rock * 255, 255], k * 4);
  }
  const t = new THREE.DataTexture(data, MAP, MAP);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

let cache;
export function groundMaterial(trees, rocks, height, span, day) {
  const tex = { ...(cache ||= textures()) };
  if (day) tex.grass = (cache.meadow ||= meadow());
  const material = new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1 });
  const control = controlMap(trees, rocks, height, span, day);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uControl: { value: control }, uGrass: { value: tex.grass }, uLitter: { value: tex.litter }, uRock: { value: tex.rock } });
    shader.vertexShader = 'varying vec2 vGround;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = position.xz;');
    shader.fragmentShader = `varying vec2 vGround;
uniform sampler2D uControl, uGrass, uLitter, uRock;
// two scales of the same tile, so the repeat doesn't show
vec3 ground(sampler2D t, float size) {
  return mix(texture2D(t, vGround / size).rgb, texture2D(t, vGround.yx / (size * 4.0) + 0.37).rgb, 0.35);
}
` + shader.fragmentShader.replace('#include <map_fragment>', `
  vec3 w = texture2D(uControl, vGround / ${span.toFixed(1)} + 0.5).rgb;
  vec3 cGrass = ground(uGrass, 3.125), cLitter = ground(uLitter, 2.5), cRock = ground(uRock, 5.0), cDirt = ground(map, 3.125);
  // brighter bits of each material poke through first, which gives ragged, natural edges
  vec4 b = vec4(w, max(0.0, 1.0 - w.r - w.g - w.b));
  b *= 0.35 + sqrt(vec4(dot(cGrass, vec3(0.33)), dot(cLitter, vec3(0.33)), dot(cRock, vec3(0.33)), dot(cDirt, vec3(0.33)))) * 1.6;
  float top = max(max(b.r, b.g), max(b.b, b.a)) - 0.18;
  b = max(b - top, 0.0); b /= dot(b, vec4(1.0));
  diffuseColor.rgb *= cGrass * b.r + cLitter * b.g + cRock * b.b + cDirt * b.a;
  ${day ? `vec2 q = vGround * 6.28318 / ${span.toFixed(1)};
  float sweep = sin(q.x * 5.0 + 2.0 * sin(q.y * 3.0)) * sin(q.y * 7.0 + 2.0 * sin(q.x * 4.0));
  diffuseColor.rgb *= mix(vec3(0.86, 0.95, 0.9), vec3(1.2, 1.08, 0.88), smoothstep(-0.7, 0.7, sweep));` : ''}
`);
  };
  material.customProgramCacheKey = () => (day ? 'meadow' : 'ground');
  return material;
}
