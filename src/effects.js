// Image based lighting from the sky, and crepuscular rays (sunbeams).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// capture the sky (and the ground bouncing light back up) as the light source for every surface
export function skyLight(renderer, scene) {
  const sky = scene.userData.sky;
  const env = new THREE.Scene();
  const copy = new Sky(); copy.scale.setScalar(100);
  for (const k of ['sunPosition', 'turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) {
    const v = sky.material.uniforms[k].value;
    copy.material.uniforms[k].value = v.isVector3 ? v.clone() : v;
  }
  copy.material.fragmentShader = copy.material.fragmentShader.replace(/}\s*$/, ' gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(3.0)) * 0.7; }');
  const floor = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 8, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
    new THREE.MeshBasicMaterial({ color: 0x3b3420, side: THREE.BackSide }));
  env.add(copy, floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(env, 0.02).texture;
  pmrem.dispose();
  scene.environment = map;
  return map;
}

export function makeRays(renderer) {
  const size = new THREE.Vector2();
  const target = new THREE.WebGLRenderTarget(2, 2);
  target.depthTexture = new THREE.DepthTexture(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: target.depthTexture }, uSun: { value: new THREE.Vector2() }, uStrength: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDepth; uniform vec2 uSun; uniform float uStrength, uAspect; varying vec2 vUv;
      void main() {
        const int STEPS = 60;
        vec2 step = (uSun - vUv) / float(STEPS);
        // random start hides the banding
        vec2 uv = vUv + step * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float light = 0.0, total = 1e-4, fade = 1.0;
        for (int i = 0; i < STEPS; i++) {
          vec2 d = (uv - uSun) * vec2(uAspect, 1.0);
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
            float weight = exp(-dot(d, d) * 9.0) * fade;
            light += step_sky(texture2D(tDepth, uv).x) * weight; total += weight;
          }
          uv += step; fade *= 0.975;
        }
        vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
        // how much of the way to the sun is open sky; raising it to a power carves out the shadows
        float shaft = pow(light / total, 2.4) * uStrength * exp(-length(d) * 2.2);
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.52) * shaft, 1.0);
      }`.replace('void main() {\n        const', 'float step_sky(float z) { return z >= 0.99999 ? 1.0 : 0.0; }\n      void main() {\n        const'),
    blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const forward = new THREE.Vector3(), sun = new THREE.Vector3();

  return function rays(scene, camera) {
    const sunDir = scene.userData.sunDir;
    if (!sunDir) return;
    camera.getWorldDirection(forward);
    const facing = THREE.MathUtils.smoothstep(forward.dot(sunDir), 0.35, 0.85);
    if (facing <= 0) return;
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, size.x >> 2), h = Math.max(2, size.y >> 2);
    if (target.width !== w || target.height !== h) target.setSize(w, h);

    // find what blocks the sky: draw the scene small, without the sky, glint or grass
    const hidden = [scene.userData.sky, scene.userData.flare, scene.userData.grass].filter((o) => o && o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // thin the needles for this pass, so more light leaks through the trees
    const foliage = scene.userData.foliage;
    if (foliage) foliage.alphaTest = 0.72;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    if (foliage) foliage.alphaTest = 0.3;
    renderer.shadowMap.autoUpdate = shadows;
    hidden.forEach((o) => { o.visible = true; });

    sun.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    material.uniforms.uSun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
    material.uniforms.uStrength.value = 0.45 * facing;
    material.uniforms.uAspect.value = camera.aspect;
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(quad, flat);
    renderer.autoClear = clear;
  };
}
