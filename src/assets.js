import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Drop a .glb with one of these names into /models and it replaces the stand-in.
// size = longest horizontal side in metres. turn = radians, if a model faces the wrong way.
export const MODELS = {
  deer:    { size: 1.9, turn: 0 },
  rabbit:  { size: 0.45, turn: 0 },
  turkey:  { size: 0.9, turn: 0 },
  bear:    { size: 2.2, turn: 0 },
  tiger:   { size: 2.6, turn: 0 },
  remington: { size: 1.1, turn: 0 },
  colt:    { size: 0.33, turn: 0 },
  shotgun: { size: 1.05, turn: 0 },
};

const cache = {};
export async function loadModels() {
  const loader = new GLTFLoader();
  await Promise.all(Object.keys(MODELS).map(async (key) => {
    try { cache[key] = await loader.loadAsync(`models/${key}.glb`); } catch { /* use stand-in */ }
  }));
}

export function getModel(key) {
  const gltf = cache[key];
  if (!gltf) return null;
  const cfg = MODELS[key];
  const obj = clone(gltf.scene);
  obj.rotation.y = cfg.turn;
  const wrap = new THREE.Group();
  wrap.add(obj);
  const box = new THREE.Box3().setFromObject(wrap);
  const s = box.getSize(new THREE.Vector3());
  const k = cfg.size / Math.max(s.x, s.z);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.set(-c.x, -box.min.y, -c.z);
  const out = new THREE.Group();
  wrap.scale.setScalar(k);
  out.add(wrap);
  out.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  if (gltf.animations.length) {
    const mixer = new THREE.AnimationMixer(obj);
    const find = (re) => { const a = gltf.animations.find((c) => re.test(c.name)); return a ? mixer.clipAction(a) : null; };
    out.userData.mixer = mixer;
    out.userData.actions = { idle: find(/idle|eat|graz/i), walk: find(/walk/i), run: find(/run|gallop|hop/i), attack: find(/attack|bite|fight/i) };
  }
  return out;
}
