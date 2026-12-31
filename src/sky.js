// The sky: a gradient dome with a striped sun and jagged peaks at sunset, or aurora and a ringed
// planet at midnight. It follows the camera, so you never reach it.
import * as THREE from 'three';
import { HAZE, TINT } from './haze.js';

export function makeSky(night, sunDir) {
  const haze = new THREE.Color(night ? HAZE.night : HAZE.day);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir }, uHaze: { value: haze }, uTime: { value: 0 }, uNight: { value: night ? 1 : 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
varying vec3 vDir;
uniform vec3 uSun, uHaze; uniform float uTime, uNight;
${TINT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// jagged skyline: height above the horizon for a compass direction
float ridge(float a, float k) {
  float h = abs(sin(a * 3.0 + k)) * 0.4 + abs(sin(a * 7.0 + k * 2.3)) * 0.33 + abs(sin(a * 17.0 + k * 5.1)) * 0.17 + abs(sin(a * 41.0 + k)) * 0.06;
  return h;
}
void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0), a = atan(d.x, d.z);
  vec3 low = mix(vec3(0.62, 0.1, 0.2), vec3(0.03, 0.06, 0.22), uNight);
  vec3 mid = mix(vec3(0.16, 0.022, 0.27), vec3(0.018, 0.012, 0.09), uNight);
  vec3 top = mix(vec3(0.014, 0.008, 0.075), vec3(0.002, 0.003, 0.02), uNight);
  vec3 c = mix(mix(low, mid, smoothstep(0.0, 0.32, y)), top, smoothstep(0.25, 0.85, y));

  // stars
  vec2 cell = vec2(a * 60.0, d.y * 75.0), id = floor(cell);
  float star = step(0.93, hash(id)) * smoothstep(0.16, 0.0, length(fract(cell) - 0.5 - 0.25 * (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5)));
  c += star * (0.5 + 0.5 * sin(uTime * 2.0 + hash(id) * 40.0)) * smoothstep(0.15, 0.5, y) * (0.7 + 0.9 * uNight);

  // aurora
  vec2 way = normalize(d.xz + 1e-5); // a direction, not an angle, so there is no seam behind you
  float curtain = noise(way * 3.0 + uTime * 0.04 + 9.0) * 0.35 + 0.22;
  float ray = pow(noise(way * 24.0 + vec2(uTime * 0.2, 40.0)), 1.5);
  float au = exp(-pow((y - curtain) * 6.0, 2.0)) * (0.35 + ray);
  c += au * mix(vec3(0.2, 0.02, 0.22), mix(vec3(0.0, 0.75, 0.5), vec3(0.45, 0.1, 0.9), smoothstep(0.2, 0.6, y)), uNight) * mix(0.35, 0.75, uNight);

  // the big striped sun
  float toSun = acos(clamp(dot(d, uSun), -1.0, 1.0)), size = 0.17;
  float within = (d.y - uSun.y) / size; // -1 at its foot, 1 at its top
  float slats = smoothstep(0.0, 0.06, abs(fract(within * 4.5 + uTime * 0.05) - 0.5) - max(0.0, 0.22 - within * 0.32) * 0.6);
  float disc = smoothstep(size, size - 0.004, toSun) * mix(slats, 1.0, step(0.3, within));
  vec3 sunCol = mix(vec3(0.95, 0.05, 0.3), vec3(1.25, 0.62, 0.08), smoothstep(-0.9, 0.9, within));
  c += (exp(-toSun * 3.2) * vec3(0.42, 0.09, 0.08) + exp(-toSun * 9.0) * vec3(0.16, 0.05, 0.02)) * (1.0 - uNight);
  c = mix(c, sunCol, disc * (1.0 - uNight));

  // a ringed planet, across from the sun by day and overhead of it by night
  vec3 pc = normalize(mix(vec3(-0.75, 0.42, 0.35), vec3(0.45, 0.42, -0.8), uNight));
  vec3 px = normalize(cross(vec3(0, 1, 0), pc)), py = cross(pc, px);
  vec2 q = vec2(dot(d, px), dot(d, py)) / 0.15;
  if (dot(d, pc) > 0.0) {
    float r = length(q), lit = clamp(dot(normalize(vec3(q, sqrt(max(0.0, 1.0 - r * r)))), normalize(vec3(-0.7, 0.5, 0.45))), 0.0, 1.0);
    float bands = 0.75 + 0.25 * sin(q.y * 16.0 + noise(q * 5.0) * 2.5);
    vec3 planet = mix(vec3(0.06, 0.02, 0.14), mix(vec3(0.95, 0.45, 0.5), vec3(0.2, 0.75, 0.95), uNight) * bands, lit);
    float body = smoothstep(1.0, 0.985, r);
    vec2 e = mat2(0.94, 0.34, -0.34, 0.94) * q; e.y *= 4.2;
    float R = length(e), ring = smoothstep(1.35, 1.4, R) * smoothstep(2.15, 2.1, R) * (0.55 + 0.45 * sin(R * 34.0));
    c = mix(c, planet, body);
    c += ring * vec3(0.55, 0.42, 0.75) * (e.y < 0.0 ? 1.0 : 1.0 - body);
  }

  // two rows of peaks, then the same haze that swallows the dunes
  vec3 hz = hazeTint(uHaze, d);
  float far = ridge(a, 1.0) * 0.15 + 0.02, near = ridge(a + 2.0, 4.0) * 0.09 + 0.01;
  c = mix(c, mix(hz, mid, 0.4), smoothstep(0.002, -0.002, d.y - far));
  c = mix(c, mix(hz, mid, 0.62), smoothstep(0.002, -0.002, d.y - near));
  c = mix(hz, c, smoothstep(0.0, 0.11, d.y));
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), material);
  dome.frustumCulled = false; dome.renderOrder = -10;
  return dome;
}
