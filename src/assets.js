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
  colt:    { size: 0.36, turn: 0 },
  shotgun: { size: 1.05, turn: 0 },
};

const cache = {};
export async function loadModels() {
  const loader = new GLTFLoader();
  await Promise.all(Object.keys(MODELS).map(async (key) => {
    try {
      const gltf = await loader.loadAsync(`models/${key}.glb`);
      await restoreColours(gltf);
      gltf.animations.filter((c) => !/death/i.test(c.name)).forEach(keepInPlace); // a fall has to move the body
      cache[key] = gltf;
    } catch { /* use stand-in */ }
  }));
}

// Many Sketchfab files use an older material type that three.js no longer reads,
// which leaves the model plain grey. Put its colour texture back.
async function restoreColours(gltf) {
  const { parser } = gltf, jobs = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const index = parser.associations.get(o.material)?.materials;
    const old = parser.json.materials?.[index]?.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!old) return;
    jobs.push((async () => {
      const m = o.material;
      if (old.diffuseTexture) {
        const map = await parser.getDependency('texture', old.diffuseTexture.index);
        map.colorSpace = THREE.SRGBColorSpace;
        m.map = map;
      }
      if (old.diffuseFactor) m.color.fromArray(old.diffuseFactor);
      m.metalness = 0;
      m.roughness = 1 - (old.glossinessFactor ?? 0.2) * 0.6;
      m.needsUpdate = true;
    })());
  });
  await Promise.all(jobs);
}

// The game moves animals itself, so remove any forward travel baked into a clip.
function keepInPlace(clip) {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const v = track.values, t = track.times, n = t.length;
    if (n < 2) continue;
    const drift = [0, 1, 2].map((a) => v[(n - 1) * 3 + a] - v[a]);
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) v[i * 3 + a] -= drift[a] * (t[i] - t[0]) / (t[n - 1] - t[0]);
  }
}

function measure(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.skeleton?.update();
    const n = o.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 3) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  return box;
}

export function getModel(key) {
  const gltf = cache[key];
  if (!gltf) return null;
  const cfg = MODELS[key];
  const obj = clone(gltf.scene);
  obj.rotation.y = cfg.turn;
  const wrap = new THREE.Group();
  wrap.add(obj);
  // pose the model first, then measure where its skin really is. Animated models often
  // carry hidden 0.01x scales that make a plain bounding box wildly wrong.
  const clips = gltf.animations;
  const pick = (...res) => {
    const usable = clips.filter((c) => !/trans|hit|death|lying|sitting/i.test(c.name));
    for (const re of res) { const a = usable.find((c) => re.test(c.name)); if (a) return a; }
    return null;
  };
  const idle = pick(/^stand_?idle/i, /idle|breath/i, /eat|graz/i);
  let mixer = null;
  if (clips.length) {
    mixer = new THREE.AnimationMixer(obj);
    if (idle) { mixer.clipAction(idle).play(); mixer.update(0.01); }
  }
  const box = (gltf.userData.box ||= measure(wrap)); // slow, and always the same, so only once per model
  const s = box.getSize(new THREE.Vector3());
  const k = cfg.size / Math.max(s.x, s.z);
  const c = box.getCenter(new THREE.Vector3());
  mixer?.stopAllAction();
  obj.position.set(-c.x, -box.min.y, -c.z);
  const out = new THREE.Group();
  wrap.scale.setScalar(k);
  out.add(wrap);
  out.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  if (mixer) {
    const act = (clip) => (clip ? mixer.clipAction(clip) : null);
    out.userData.mixer = mixer;
    out.userData.actions = {
      idle: act(idle),
      walk: act(pick(/^walk$/i, /walk/i)),
      run: act(pick(/^run$/i, /gallop|hop|^trot$/i, /^(?!attack).*run/i)),
      attack: act(pick(/attack.*angry.*high/i, /attack|bite|fight/i, /roar/i)),
      trot: act(pick(/trot/i)),
      death: act([/^death_stand_r\d+$/i, /^(death|die|dying)(?!.*(pose|lying|sitting))/i].map((re) => clips.find((c) => re.test(c.name))).find(Boolean)),
    };
  }
  return out;
}
