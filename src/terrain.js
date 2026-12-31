// Texture splatting: four ground materials, blended by a painted control map,
// with glowing contour lines and a shockwave that rolls out from each kill.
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
const textures = () => ({
  // packed sand
  dirt: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#3a2148', ['#331c42', '#43274f', '#3b2050'], 500, 6, 30);
    blobs(g, s, rnd, wrap, null, ['#5b3a66', '#26142f', '#6d4873', '#201028'], 2600, 1, 4, 0.7);
  }),
  // loose sand, combed by the wind
  sand: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#6b3566', ['#643060', '#733b6a', '#6a3270', '#7a3f66'], 420, 10, 38);
    for (let y = 0; y < s; y += 16) {
      for (const [dy, colour] of [[0, 'rgba(255,170,190,.16)'], [6, 'rgba(25,5,45,.22)']]) {
        g.strokeStyle = colour; g.lineWidth = 5; g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + dy + Math.sin(x / s * Math.PI * 4 + y * 0.05) * 5 + Math.sin(x / s * Math.PI * 10) * 2);
        g.stroke();
      }
    }
    blobs(g, s, rnd, wrap, null, ['#a0608c', '#4a2350', '#c98aa8'], 2200, 0.5, 1.6);
  }),
  // crystal dust round the clusters; it glows
  dust: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#10203a', ['#0d1830', '#142a48'], 300, 8, 30);
    blobs(g, s, rnd, wrap, null, ['#1fa8c8', '#35e0ff', '#1b6f9a', '#8f5cff', '#0c3c58'], 1500, 0.8, 3.4, 0.6);
  }),
  rock: tile((g, s, rnd, wrap) => {
    blobs(g, s, rnd, wrap, '#2a2238', ['#221b30', '#362c46', '#2c2440'], 380, 8, 40);
    blobs(g, s, rnd, wrap, null, ['#4c3f60', '#181222', '#5d4d74', '#33264a'], 1800, 1, 6, 0.6);
    g.strokeStyle = 'rgba(30,30,28,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      let x = rnd() * s, y = rnd() * s; const pts = [[0, 0]];
      for (let k = 0; k < 5; k++) pts.push([pts[k][0] + (rnd() - 0.5) * 34, pts[k][1] + rnd() * 22]);
      wrap(x, y, 120, (px, py) => { g.beginPath(); pts.forEach(([a, b]) => g.lineTo(px + a, py + b)); g.stroke(); });
    }
  }),
});

// where each material goes: glowing dust round the crystals, stone round rocks and on slopes, packed sand in patches
function controlMap(trees, rocks, height, SPAN) {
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
    const rock = Math.min(1, stone[k] * fbm(x, z, 0.9, SPAN) * 1.6 + THREE.MathUtils.smoothstep(slope, 0.13, 0.2) * bare);
    const lit = Math.min(1 - rock, litter[k] * (0.4 + fbm(x, z, 0.6, SPAN)));
    const dirt = (1 - rock - lit) * bare;
    data.set([(1 - rock - lit - dirt) * 255, lit * 255, rock * 255, 255], k * 4);
  }
  const t = new THREE.DataTexture(data, MAP, MAP);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

let cache;
export function groundMaterial(trees, rocks, height, span, fx) {
  const tex = (cache ||= textures());
  const material = new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1 });
  const control = controlMap(trees, rocks, height, span);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uControl: { value: control }, uGrass: { value: tex.sand }, uLitter: { value: tex.dust }, uRock: { value: tex.rock } }, fx);
    shader.vertexShader = 'varying vec2 vGround; varying float vHigh;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = position.xz; vHigh = position.y;');
    shader.fragmentShader = `varying vec2 vGround; varying float vHigh;
uniform float uTime, uBeat, uPower; uniform vec4 uPulse; uniform vec3 uLine;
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
`).replace('#include <emissivemap_fragment>', `
  totalEmissiveRadiance += cLitter * cLitter * b.g * 2.2;
  // contour lines, always about a pixel and a half wide, fading before they get dense enough to shimmer
  float level = vHigh * 1.25, wide = fwidth(level);
  float line = 1.0 - smoothstep(0.6, 1.8, abs(fract(level - 0.5) - 0.5) / max(wide, 1e-4));
  line *= 1.0 - smoothstep(0.12, 0.4, wide);
  float flow = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vHigh * 1.6 - uTime * 1.8), 2.0);
  totalEmissiveRadiance += uLine * line * flow * uPower * (0.8 + 0.8 * uBeat);
  // the shockwave: uPulse = x, z, radius, strength
  vec2 away = vGround - uPulse.xy; away -= ${span.toFixed(1)} * floor(away / ${span.toFixed(1)} + 0.5);
  float ringD = length(away) - uPulse.z;
  totalEmissiveRadiance += mix(uLine, vec3(1.0), 0.3) * uPulse.w * exp(-ringD * ringD * 1.6) * 1.6;
`);
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
