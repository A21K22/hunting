// Coloured haze. It pools in the hollows, glows toward the sun, and closes completely
// before the edge of what has been built, so crystals come out of it instead of popping in.
import * as THREE from 'three';
import { height } from './world.js';

export const HAZE = { day: 0x9a3568, night: 0x101a44 };
const SUN = 'vec3(0.478, 0.292, -0.829)'; // same direction as the sun in world.js
// haze lit by the sun: hot orange looking into it, violet looking away. Midnight haze stays as it is.
export const TINT = `
vec3 hazeTint(vec3 base, vec3 dir) {
  float day = step(0.1, base.r);
  float s = dot(dir, ${SUN});
  vec3 cool = mix(base, vec3(0.2, 0.035, 0.26), smoothstep(0.3, -0.8, s) * 0.8 * day);
  return mix(cool, vec3(0.7, 0.16, 0.11), pow(max(s, 0.0), 3.0) * 0.85 * day);
}`;

// Teach every fogged material about it.
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length(mvPosition.xyz); vFogWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  ${TINT}
  float hazeNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5453)
    return mix(mix(H(vec2(0.0, 0.0)), H(vec2(1.0, 0.0)), f.x), mix(H(vec2(0.0, 1.0)), H(vec2(1.0, 1.0)), f.x), f.y);
  }
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  vec3 hazeColor = fogColor;
  #ifdef FOG_EXP2
  {
    float low = exp(-max(vFogWorld.y + 2.0, 0.0) * 0.2);
    float patchy = 0.35 + 1.3 * hazeNoise(vFogWorld.xz * 0.06);
    float mist = 1.0 - exp(-max(vFogDepth - 6.0, 0.0) * 0.014 * low * patchy);
    fogFactor = 1.0 - (1.0 - fogFactor) * (1.0 - mist * 0.7);
    fogFactor = max(fogFactor, smoothstep(52.0, 84.0, vFogDepth));
    hazeColor = hazeTint(fogColor, normalize(vFogWorld - cameraPosition));
  }
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, fogFactor);
#endif`;

// soft ragged cloud for the drifting wisps
function wisp() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = 128 + (rnd() - 0.5) * 170, y = 70 + (rnd() - 0.5) * 46, r = 14 + rnd() * 26;
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(255,255,255,0.14)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// patches of low mist that drift about near you; at night they show up in the flashlight
export function makeMist(scene, night) {
  const map = wisp(), BOX = 34;
  const around = (d) => d - BOX * 2 * Math.round(d / (BOX * 2));
  const puffs = Array.from({ length: night ? 30 : 42 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    s.scale.set(9 + Math.random() * 9, 2.4 + Math.random() * 2, 1);
    s.position.set((Math.random() - 0.5) * BOX * 2, 0, (Math.random() - 0.5) * BOX * 2);
    s.userData = { lift: 0.5 + Math.random() * 1.1, drift: 0.2 + Math.random() * 0.35, thick: 0.6 + Math.random() * 0.6 };
    scene.add(s);
    return s;
  });
  const dim = new THREE.Color(0x2b3f8c), lit = new THREE.Color(0x9ad8ff), warm = new THREE.Color(0xff9a5c), grey = new THREE.Color(0xc05a9c);
  const to = new THREE.Vector3(), sun = new THREE.Vector3(0.478, 0, -0.829);
  return function update(dt, camera, look, beam) {
    for (const s of puffs) {
      const u = s.userData;
      s.position.x = camera.position.x + around(s.position.x + u.drift * dt - camera.position.x);
      s.position.z = camera.position.z + around(s.position.z + u.drift * 0.4 * dt - camera.position.z);
      s.position.y = height(s.position.x, s.position.z) + u.lift;
      to.subVectors(s.position, camera.position);
      const d = to.length();
      to.divideScalar(d);
      // fade out close up (no wall of white) and at the edge of the box (no popping)
      const fade = THREE.MathUtils.smoothstep(d, 3, 10) * (1 - THREE.MathUtils.smoothstep(d, BOX - 10, BOX));
      if (night) {
        const inBeam = beam * THREE.MathUtils.smoothstep(look.dot(to), 0.9, 0.98) * (1 - THREE.MathUtils.smoothstep(d, 10, 30));
        s.material.color.copy(dim).lerp(lit, inBeam);
        s.material.opacity = fade * u.thick * (0.07 + 0.22 * inBeam);
      } else {
        const sunward = Math.max(0, to.dot(sun));
        s.material.color.copy(grey).lerp(warm, sunward ** 3);
        s.material.opacity = fade * u.thick * (0.13 + 0.12 * sunward ** 3);
      }
    }
  };
}
