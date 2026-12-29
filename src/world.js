import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { groundMaterial } from './terrain.js';
import { makeCrowns, crownMaterial } from './trees.js';
import { HAZE, hazeSky, makeMist } from './haze.js';

export const BOUND = 90; // edge of the night forest; the daytime one never ends
// the land repeats every SIZE metres, so everything on it has to repeat too
export const SIZE = 200;
export const wrapD = (d) => d - SIZE * Math.round(d / SIZE);
const F = Math.PI * 2 / SIZE;
export const height = (x, z) =>
  Math.sin(x * F * 2) * Math.cos(z * F) * 2.2 + Math.sin(x * F * 4 + z * F * 3) * 0.5;
const CHUNKS = 8, STEP = SIZE / CHUNKS;
const chunkOf = (x, z) => Math.min(CHUNKS - 1, Math.floor((z + SIZE / 2) / STEP)) * CHUNKS + Math.min(CHUNKS - 1, Math.floor((x + SIZE / 2) / STEP));

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
// soft round dab, used to paint smooth textures and the sun glint
function dab(g, x, y, r, color, alpha = 1) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${color},${alpha})`); grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
}
const glow = (color, ring) => canvasTex(256, (g) => {
  if (!ring) { dab(g, 128, 128, 128, color, 0.6); dab(g, 128, 128, 30, '255,255,255', 1);
    g.strokeStyle = `rgba(${color},0.35)`; g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126); g.stroke(); }
  } else { const gr = g.createRadialGradient(128, 128, 60, 128, 128, 120); gr.addColorStop(0, `rgba(${color},0.05)`); gr.addColorStop(0.8, `rgba(${color},0.22)`); gr.addColorStop(1, `rgba(${color},0)`); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
});
const speckle = (base, colors, n) => (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 6);
  }
};

// bare: just the field, with no trees or rocks (the tutorial)
export function buildWorld(night, bare = false) {
  seed = 7;
  const scene = new THREE.Scene();
  const trunks = [];
  const wind = { value: 0 };

  if (night) {
    scene.background = new THREE.Color(0x020409);
    scene.fog = new THREE.FogExp2(0x020409, 0.045);
    scene.add(new THREE.HemisphereLight(0x4a628f, 0x080b10, 0.42));
    const moon = new THREE.DirectionalLight(0x8fadE6, 0.45);
    moon.position.set(30, 45, -70); scene.add(moon);
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('170,195,255'), fog: false, depthWrite: false }));
    disc.position.set(120, 140, -300); disc.scale.setScalar(55); scene.add(disc);
    // stars, so there is a sky to look up at
    const pts = [];
    for (let i = 0; i < 1400; i++) {
      const a = rnd() * 6.283, h = 0.08 + rnd() * 0.92, r = Math.sqrt(1 - h * h) * 400;
      pts.push(Math.cos(a) * r, h * 400, Math.sin(a) * r);
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xaebbd8, size: 1.6, sizeAttenuation: false, fog: false })));
    seed = 7;
  } else {
    scene.fog = new THREE.FogExp2(HAZE, 0.0115);
    const sky = new Sky(); sky.scale.setScalar(4000);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(73), THREE.MathUtils.degToRad(150));
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    sky.material.uniforms.turbidity.value = 2.5;
    sky.material.uniforms.rayleigh.value = 2.2;
    sky.material.uniforms.mieCoefficient.value = 0.002;
    sky.material.uniforms.mieDirectionalG.value = 0.85;
    scene.add(sky);
    hazeSky(sky);
    scene.userData.sky = sky;
    scene.add(new THREE.HemisphereLight(0xd6dcd6, 0x6a5a3c, 0.65));
    const sun = new THREE.DirectionalLight(0xffcf8a, 3.3);
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 220 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 6;
    const flare = new Lensflare();
    flare.addElement(new LensflareElement(glow('255,214,150'), 260, 0));
    for (const [size, at, c] of [[70, 0.3, '255,190,120'], [90, 0.55, '160,220,255'], [60, 0.75, '255,230,180'], [130, 1, '190,160,255']]) flare.addElement(new LensflareElement(glow(c, true), size, at));
    flare.position.copy(sunDir).multiplyScalar(1000);
    scene.add(flare);
    scene.userData.flare = flare;
    scene.add(sun, sun.target);
    scene.userData.sun = sun; scene.userData.sunDir = sunDir;
  }

  // the forest is cut into squares; in daylight each one hops to whichever side of you it is nearest
  const grassRoot = new THREE.Group(); scene.add(grassRoot);
  const chunks = Array.from({ length: CHUNKS * CHUNKS }, (_, i) => {
    const solid = new THREE.Group(), turf = new THREE.Group();
    scene.add(solid); grassRoot.add(turf);
    return { solid, turf, x: -SIZE / 2 + (i % CHUNKS + 0.5) * STEP, z: -SIZE / 2 + (Math.floor(i / CHUNKS) + 0.5) * STEP };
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
    // its material is painted last, once we know where the trees and rocks are
    const mesh = new THREE.Mesh(geo);
    mesh.receiveShadow = true;
    c.solid.add(mesh);
    return mesh;
  });

  // grass
  const blade = new THREE.PlaneGeometry(0.035, 0.55, 2, 6).translate(0, 0.27, 0);
  const bp = blade.attributes.position, shade = [];
  for (let i = 0; i < bp.count; i++) {
    const h = bp.getY(i) / 0.55;
    bp.setXYZ(i, bp.getX(i) * (1 - h * 0.92), bp.getY(i), h * h * 0.14);
    const v = 0.35 + h * 0.9; shade.push(v, v, v * 0.9);
  }
  blade.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  blade.computeVertexNormals();
  if (!night) for (let i = 0; i < bp.count; i++) { blade.attributes.normal.setXYZ(i, 0, 1, 0); const h = bp.getY(i) / 0.55, v = 0.6 + h * 0.6; blade.attributes.color.setXYZ(i, v, v, v * 0.85); }
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    // both sides of a daytime blade keep the upward normal, so neither side turns black
    if (!night) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       transformed.x += sin(uTime*1.7 + instanceMatrix[3].x*0.6 + instanceMatrix[3].z*0.4) * position.y*position.y*0.3;`);
  };
  grassMat.customProgramCacheKey = () => (night ? 'blade-night' : 'blade-day');
  const m = new THREE.Object3D(), col = new THREE.Color();
  const tufts = [];
  let clumpX = 0, clumpZ = 0;
  for (let i = 0; i < 120000; i++) {
    if (i % 9 === 0) { clumpX = (rnd() - 0.5) * SIZE; clumpZ = (rnd() - 0.5) * SIZE; }
    const x = wrapD(clumpX + (rnd() - 0.5) * 0.7), z = wrapD(clumpZ + (rnd() - 0.5) * 0.7);
    tufts.push([x, z, (rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.9, rnd(), rnd()]);
  }
  split(tufts).forEach((list, c) => {
    const grass = new THREE.InstancedMesh(blade, grassMat, list.length);
    list.forEach(([x, z, rx, ry, rz, s, h, l], i) => {
      m.position.set(x, height(x, z), z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s);
      m.updateMatrix(); grass.setMatrixAt(i, m.matrix);
      if (night) col.setHSL(0.19 + h * 0.07, 0.42, 0.22 + l * 0.12); else col.setHSL(0.14 + h * 0.09, 0.42, 0.34 + l * 0.16);
      grass.setColorAt(i, col);
    });
    grass.receiveShadow = true;
    chunks[c].turf.add(grass);
  });
  scene.userData.grass = grassRoot;

  // trees
  const spots = [];
  while (spots.length < (bare ? 0 : night ? 350 : 215)) {
    const x = (rnd() - 0.5) * SIZE, z = (rnd() - 0.5) * SIZE;
    if (Math.hypot(x, z) > 9) spots.push([x, z, 0.7 + rnd() * 0.8]);
  }
  const bark = canvasTex(256, speckle('#4a3b2c', ['#2c2219', '#66533d', '#3a2e22'], 2600), 2);
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.3, 8, 8).translate(0, 4, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 1 });
  const needles = crownMaterial(scene.userData.sunDir);
  split(spots).forEach((list, c) => {
    if (!list.length) return;
    const trunkI = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    list.forEach(([x, z, s], i) => {
      m.position.set(x, height(x, z) - 0.2, z); m.rotation.set(0, rnd() * 6, 0); m.scale.setScalar(s); m.updateMatrix();
      trunkI.setMatrixAt(i, m.matrix);
      trunks.push({ x, z, r: 0.25 * s });
    });
    trunkI.castShadow = true;
    chunks[c].solid.add(trunkI, ...makeCrowns(list, height, needles));
  });
  scene.userData.foliage = needles;

  // rocks
  const rock = new THREE.IcosahedronGeometry(1, 2);
  const rp = rock.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    v.multiplyScalar(1 + Math.sin(v.x * 5) * Math.cos(v.y * 4 + v.z * 3) * 0.22);
    rp.setXYZ(i, v.x, v.y * 0.6, v.z);
  }
  rock.computeVertexNormals();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b6a63, roughness: 0.95, map: bark });
  const stones = [];
  for (let i = 0; i < (bare ? 0 : 100); i++) stones.push([(rnd() - 0.5) * SIZE, (rnd() - 0.5) * SIZE, 0.15 + rnd() * 0.6, rnd(), rnd() * 6, rnd()]);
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
  const soil = groundMaterial(spots, stones, height, SIZE, !night);
  ground.forEach((g) => { g.material = soil; });

  const follow = night ? () => {} : (pos) => {
    for (const c of chunks) {
      const x = SIZE * Math.round((pos.x - c.x) / SIZE), z = SIZE * Math.round((pos.z - c.z) / SIZE);
      c.solid.position.set(x, 0, z); c.turf.position.set(x, 0, z);
    }
  };
  return { scene, trunks, wind, follow, mist: makeMist(scene, night) };
}
