// Texture splatting: four ground materials, blended by a painted control map.
import * as THREE from 'three';

const SPAN = 260, MAP = 512;

function noiseAt(x, z) {
  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x, z) => noiseAt(x, z) * 0.55 + noiseAt(x * 2.3 + 17, z * 2.3 + 5) * 0.3 + noiseAt(x * 5.1 + 3, z * 5.1 + 29) * 0.15;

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
function controlMap(trees, rocks, height) {
  const data = new Uint8Array(MAP * MAP * 4), litter = new Float32Array(MAP * MAP), stone = new Float32Array(MAP * MAP);
  const texel = SPAN / MAP;
  const stamp = (field, x, z, radius) => {
    const cx = (x + SPAN / 2) / texel, cz = (z + SPAN / 2) / texel, r = radius / texel;
    for (let j = Math.max(0, (cz - r) | 0); j <= Math.min(MAP - 1, cz + r); j++) for (let i = Math.max(0, (cx - r) | 0); i <= Math.min(MAP - 1, cx + r); i++) {
      const w = 1 - Math.hypot(i - cx, j - cz) / r;
      if (w > 0) field[j * MAP + i] = Math.min(1, field[j * MAP + i] + w * 1.8);
    }
  };
  for (const [x, z, s] of trees) stamp(litter, x, z, 3.4 * s);
  for (const [x, z, s] of rocks) stamp(stone, x, z, 1 + s * 3);
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const k = j * MAP + i, x = i * texel - SPAN / 2, z = j * texel - SPAN / 2;
    const slope = Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;
    const bare = THREE.MathUtils.smoothstep(fbm(x * 0.09, z * 0.09), 0.46, 0.66);
    const rock = Math.min(1, stone[k] * fbm(x * 0.9, z * 0.9) * 1.6 + THREE.MathUtils.smoothstep(slope, 0.13, 0.2) * bare);
    const lit = Math.min(1 - rock, litter[k] * (0.4 + fbm(x * 0.6, z * 0.6)));
    const dirt = (1 - rock - lit) * bare;
    data.set([(1 - rock - lit - dirt) * 255, lit * 255, rock * 255, 255], k * 4);
  }
  const t = new THREE.DataTexture(data, MAP, MAP);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

let cache;
export function groundMaterial(trees, rocks, height) {
  const tex = (cache ||= textures());
  const material = new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1 });
  const control = controlMap(trees, rocks, height);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uControl: { value: control }, uGrass: { value: tex.grass }, uLitter: { value: tex.litter }, uRock: { value: tex.rock } });
    shader.vertexShader = 'varying vec2 vGround;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = position.xz;');
    shader.fragmentShader = `varying vec2 vGround;
uniform sampler2D uControl, uGrass, uLitter, uRock;
// two scales of the same tile, so the repeat doesn't show
vec3 ground(sampler2D t, float size) {
  return mix(texture2D(t, vGround / size).rgb, texture2D(t, vGround.yx / (size * 4.7) + 0.37).rgb, 0.35);
}
` + shader.fragmentShader.replace('#include <map_fragment>', `
  vec3 w = texture2D(uControl, vGround / ${SPAN.toFixed(1)} + 0.5).rgb;
  vec3 cGrass = ground(uGrass, 3.1), cLitter = ground(uLitter, 2.6), cRock = ground(uRock, 3.7), cDirt = ground(map, 3.4);
  // brighter bits of each material poke through first, which gives ragged, natural edges
  vec4 b = vec4(w, max(0.0, 1.0 - w.r - w.g - w.b));
  b *= 0.35 + sqrt(vec4(dot(cGrass, vec3(0.33)), dot(cLitter, vec3(0.33)), dot(cRock, vec3(0.33)), dot(cDirt, vec3(0.33)))) * 1.6;
  float top = max(max(b.r, b.g), max(b.b, b.a)) - 0.18;
  b = max(b - top, 0.0); b /= dot(b, vec4(1.0));
  diffuseColor.rgb *= cGrass * b.r + cLitter * b.g + cRock * b.b + cDirt * b.a;
`);
  };
  return material;
}
