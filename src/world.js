import * as THREE from 'three';
import { groundMaterial } from './terrain.js';
import { makeGrowth, makeSplinters, glowMaterial, makePad } from './crystals.js';
import { HAZE, makeMist } from './haze.js';
import { glow as dot } from './ballistics.js';
import { makeSky } from './sky.js';

// the land repeats every SIZE metres, so everything on it has to repeat too
export const SIZE = 200;
export const wrapD = (d) => d - SIZE * Math.round(d / SIZE);
const F = Math.PI * 2 / SIZE;
// dunes big enough to slide down and jump off
export const height = (x, z) =>
  Math.sin(x * F * 2) * Math.cos(z * F) * 2.8 + Math.sin(x * F * 4 + z * F * 3) * 1.1 + Math.cos(z * F * 6 - x * F * 2) * 0.6;
const CHUNKS = 8, STEP = SIZE / CHUNKS;
const chunkOf = (x, z) => Math.min(CHUNKS - 1, Math.floor((z + SIZE / 2) / STEP)) * CHUNKS + Math.min(CHUNKS - 1, Math.floor((x + SIZE / 2) / STEP));

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const MOTES = 700, MOTE_BOX = 30;

// bare: just the dunes, with nothing standing on them (the tutorial)
export function buildWorld(night, bare = false) {
  seed = 7;
  const scene = new THREE.Scene();
  const trunks = []; // everything solid enough to stop you or a bullet
  // shared by the ground, the crystals and the sky
  const fx = {
    uTime: { value: 0 }, uBeat: { value: 0 }, uPower: { value: night ? 1.1 : 0.75 },
    uPulse: { value: new THREE.Vector4(0, 0, 0, 0) }, uLine: { value: new THREE.Color(night ? 0x12b8ff : 0xff5ac0) },
  };

  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(73), THREE.MathUtils.degToRad(150));
  const sky = makeSky(night, sunDir);
  sky.material.uniforms.uTime = fx.uTime;
  scene.add(sky);
  scene.userData.sky = sky;
  scene.fog = new THREE.FogExp2(night ? HAZE.night : HAZE.day, night ? 0.017 : 0.0105);
  if (night) {
    scene.add(new THREE.HemisphereLight(0x6f8cff, 0x2a1450, 1.1));
    const moon = new THREE.DirectionalLight(0x7fb4ff, 1.3);
    moon.position.set(40, 45, -70); scene.add(moon);
  } else {
    scene.add(new THREE.HemisphereLight(0xb48cff, 0x7a3050, 0.85));
    const sun = new THREE.DirectionalLight(0xff9a5a, 3.6);
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 220 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    scene.add(sun, sun.target);
    scene.userData.sun = sun; scene.userData.sunDir = sunDir;
  }

  // the land is cut into squares; each one hops to whichever side of you it is nearest
  const chunks = Array.from({ length: CHUNKS * CHUNKS }, (_, i) => {
    const solid = new THREE.Group();
    scene.add(solid);
    return { solid, x: -SIZE / 2 + (i % CHUNKS + 0.5) * STEP, z: -SIZE / 2 + (Math.floor(i / CHUNKS) + 0.5) * STEP };
  });
  const split = (items) => {
    const parts = chunks.map(() => []);
    for (const it of items) parts[chunkOf(it[0], it[1])].push(it);
    return parts;
  };
  const ground = chunks.map((c) => {
    const geo = new THREE.PlaneGeometry(STEP, STEP, 25, 25).rotateX(-Math.PI / 2).translate(c.x, 0, c.z);
    const p = geo.attributes.position, nrm = geo.attributes.normal, n = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, height(x, z));
      // normals from the slope itself, so no seams between squares
      n.set(height(x - 0.5, z) - height(x + 0.5, z), 1, height(x, z - 0.5) - height(x, z + 0.5)).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    // its material is painted last, once we know where the crystals and rocks are
    const mesh = new THREE.Mesh(geo);
    mesh.receiveShadow = true;
    c.solid.add(mesh);
    return mesh;
  });
  const m = new THREE.Object3D();

  // launch pads, spread out on a loose grid
  const pads = [], padGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3dffb0).multiplyScalar(1.6), fog: false });
  for (let i = 0; i < (bare ? 0 : 16); i++) {
    const x = ((i % 4) + 0.5) * 50 - 100 + (rnd() - 0.5) * 24, z = (Math.floor(i / 4) + 0.5) * 50 - 100 + (rnd() - 0.5) * 24;
    pads.push({ x, z });
  }
  pads.forEach((p) => {
    p.obj = makePad(padGlow); p.obj.position.set(p.x, height(p.x, p.z) + 0.05, p.z);
    chunks[chunkOf(p.x, p.z)].solid.add(p.obj);
  });

  // crystals and mushrooms: [x, z, size, shape, colour, turn]
  const spots = [];
  while (spots.length < (bare ? 0 : 150)) {
    const x = (rnd() - 0.5) * SIZE, z = (rnd() - 0.5) * SIZE;
    if (Math.hypot(x, z) < 10 || pads.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
    const kind = rnd() < 0.28 ? 3 : (rnd() * 3) | 0;
    spots.push([x, z, 0.6 + rnd() * 0.8, kind, (rnd() * 4) | 0, rnd() * 6]);
  }
  const glow = glowMaterial(night ? 1.25 : 0.95, fx);
  split(spots).forEach((list, c) => {
    if (!list.length) return;
    chunks[c].solid.add(...makeGrowth(list, height, glow));
    for (const [x, z, s, kind] of list) trunks.push({ x, z, r: (kind === 3 ? 0.35 : 0.7) * s });
  });

  // splinters, thickest round the clusters. They give the ground something to rush past.
  const bits = [];
  for (let i = 0; i < 4200; i++) {
    const near = spots.length && rnd() < 0.55 && spots[(rnd() * spots.length) | 0];
    const a = rnd() * 6.28, r = 0.8 + rnd() * rnd() * 7;
    const x = near ? wrapD(near[0] + Math.cos(a) * r) : (rnd() - 0.5) * SIZE, z = near ? wrapD(near[1] + Math.sin(a) * r) : (rnd() - 0.5) * SIZE;
    bits.push([x, z, 0.4 + rnd() * 1.1, rnd() * 6.28, near ? near[4] : (rnd() * 4) | 0]);
  }
  split(bits).forEach((list, c) => { if (list.length) chunks[c].solid.add(makeSplinters(list, height, glow)); });

  // rocks
  const rock = new THREE.IcosahedronGeometry(1, 2);
  const rp = rock.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    v.multiplyScalar(1 + Math.sin(v.x * 5) * Math.cos(v.y * 4 + v.z * 3) * 0.22);
    rp.setXYZ(i, v.x, v.y * 0.6, v.z);
  }
  rock.computeVertexNormals();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3d2f52, roughness: 0.8 });
  const stones = [];
  for (let i = 0; i < (bare ? 0 : 130); i++) stones.push([(rnd() - 0.5) * SIZE, (rnd() - 0.5) * SIZE, 0.15 + rnd() * 0.6, rnd(), rnd() * 6, rnd()]);
  split(stones).forEach((list, c) => {
    if (!list.length) return;
    const rocks = new THREE.InstancedMesh(rock, stoneMat, list.length);
    list.forEach(([x, z, s, rx, ry, rz], i) => {
      m.position.set(x, height(x, z), z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s);
      m.updateMatrix(); rocks.setMatrixAt(i, m.matrix);
    });
    rocks.castShadow = rocks.receiveShadow = true;
    chunks[c].solid.add(rocks);
  });
  const soil = groundMaterial(spots, stones, height, SIZE, fx);
  ground.forEach((g) => { g.material = soil; });

  // sparks hanging in the air; they stream past when you move fast
  const mp = new Float32Array(MOTES * 3), mc = new Float32Array(MOTES * 3), c = new THREE.Color();
  for (let i = 0; i < MOTES; i++) {
    mp.set([(rnd() - 0.5) * MOTE_BOX * 2, rnd() * 9, (rnd() - 0.5) * MOTE_BOX * 2], i * 3);
    c.setHex([0x18e0ff, 0xff6ac8, 0xffb060][i % 3]).toArray(mc, i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3)); moteGeo.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ size: 0.09, map: dot(), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false; scene.add(motes);
  scene.userData.motes = motes;

  let pulseAge = 9;
  return {
    scene, trunks, pads, fx, mist: makeMist(scene, night),
    pulse(x, z, strength = 1) { fx.uPulse.value.set(wrapD(x), wrapD(z), 0, strength); pulseAge = 0; },
    follow(pos) {
      for (const k of chunks) k.solid.position.set(SIZE * Math.round((pos.x - k.x) / SIZE), 0, SIZE * Math.round((pos.z - k.z) / SIZE));
    },
    update(dt, camera) {
      fx.uTime.value += dt;
      fx.uBeat.value = Math.max(0, fx.uBeat.value - dt * 3.5);
      pulseAge += dt;
      fx.uPulse.value.z = pulseAge * 26; fx.uPulse.value.w *= Math.exp(-dt * 2.6);
      sky.position.copy(camera.position);
      pads.forEach((p) => p.obj.userData.tick(fx.uTime.value));
      const box = MOTE_BOX * 2, floor = height(camera.position.x, camera.position.z);
      for (let i = 0; i < MOTES; i++) {
        const dx = mp[i * 3] - camera.position.x, dz = mp[i * 3 + 2] - camera.position.z;
        mp[i * 3] -= box * Math.round(dx / box); mp[i * 3 + 2] -= box * Math.round(dz / box);
        const y = mp[i * 3 + 1] + dt * (0.25 + (i % 7) * 0.06);
        mp[i * 3 + 1] = y > floor + 10 ? floor - 1 : y < floor - 2 ? floor + 9 : y;
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
  };
}
