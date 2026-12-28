import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const BOUND = 90;
export const height = (x, z) =>
  Math.sin(x * 0.045) * Math.cos(z * 0.038) * 2.2 + Math.sin(x * 0.13 + z * 0.09) * 0.5;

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
const speckle = (base, colors, n) => (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 6);
  }
};

export function buildWorld(night) {
  seed = 7;
  const scene = new THREE.Scene();
  const trunks = [];
  const wind = { value: 0 };

  if (night) {
    scene.background = new THREE.Color(0x020409);
    scene.fog = new THREE.FogExp2(0x020409, 0.045);
    scene.add(new THREE.HemisphereLight(0x3a4d70, 0x05070a, 0.22));
    const moon = new THREE.DirectionalLight(0x7f9bd1, 0.18);
    moon.position.set(30, 60, -20); scene.add(moon);
  } else {
    scene.fog = new THREE.FogExp2(0xbfd0dc, 0.0085);
    const sky = new Sky(); sky.scale.setScalar(4000);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(140));
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    sky.material.uniforms.turbidity.value = 3;
    sky.material.uniforms.rayleigh.value = 1.6;
    scene.add(sky);
    scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x4a4028, 1.1));
    const sun = new THREE.DirectionalLight(0xffe9c4, 2.6);
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 200 });
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);
    scene.userData.sun = sun; scene.userData.sunDir = sunDir;
  }

  const groundGeo = new THREE.PlaneGeometry(260, 260, 200, 200).rotateX(-Math.PI / 2);
  const p = groundGeo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({
    map: canvasTex(512, speckle('#4b4a2a', ['#5d6b2e', '#3c4a22', '#7a6a42', '#33301d', '#6f7c38'], 14000), 45), roughness: 1,
  }));
  ground.receiveShadow = true;
  scene.add(ground);

  // grass
  const blade = new THREE.PlaneGeometry(0.05, 0.55, 1, 3).translate(0, 0.27, 0);
  const bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) * (1 - bp.getY(i) / 0.6));
  const grassMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       transformed.x += sin(uTime*1.7 + instanceMatrix[3].x*0.6 + instanceMatrix[3].z*0.4) * position.y*position.y*0.35;`);
  };
  const N = 70000;
  const grass = new THREE.InstancedMesh(blade, grassMat, N);
  const m = new THREE.Object3D(), col = new THREE.Color();
  let clumpX = 0, clumpZ = 0;
  for (let i = 0; i < N; i++) {
    if (i % 9 === 0) { clumpX = (rnd() - 0.5) * 190; clumpZ = (rnd() - 0.5) * 190; }
    const x = clumpX + (rnd() - 0.5) * 0.7, z = clumpZ + (rnd() - 0.5) * 0.7;
    m.position.set(x, height(x, z), z);
    m.rotation.set((rnd() - 0.5) * 0.4, rnd() * Math.PI, (rnd() - 0.5) * 0.4);
    m.scale.setScalar(0.5 + rnd() * 0.9);
    m.updateMatrix(); grass.setMatrixAt(i, m.matrix);
    grass.setColorAt(i, col.setHSL(0.17 + rnd() * 0.08, 0.45, 0.2 + rnd() * 0.18));
  }
  grass.receiveShadow = true;
  scene.add(grass);

  // trees
  const spots = [];
  while (spots.length < (night ? 420 : 260)) {
    const x = (rnd() - 0.5) * 220, z = (rnd() - 0.5) * 220;
    if (Math.hypot(x, z) > 9) spots.push([x, z, 0.7 + rnd() * 0.8]);
  }
  const bark = canvasTex(256, speckle('#4a3b2c', ['#2c2219', '#66533d', '#3a2e22'], 2600), 2);
  const needles = canvasTex(256, (g, s) => {
    for (let i = 0; i < 900; i++) {
      const y = rnd() * s, half = (y / s) * s * 0.48, x = s / 2 + (rnd() - 0.5) * 2 * half;
      g.strokeStyle = ['#1f3a1c', '#2e5228', '#3d6330', '#182d17'][(rnd() * 4) | 0];
      g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 26, y + 6 + rnd() * 16); g.stroke();
    }
  });
  const trunkI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.3, 8, 8).translate(0, 4, 0),
    new THREE.MeshStandardMaterial({ map: bark, roughness: 1 }), spots.length);
  const card = new THREE.PlaneGeometry(3.6, 3.2);
  const LEAVES = 15;
  const leafI = new THREE.InstancedMesh(card,
    new THREE.MeshLambertMaterial({ map: needles, alphaTest: 0.4, side: THREE.DoubleSide }), spots.length * LEAVES);
  let n = 0;
  spots.forEach(([x, z, s], i) => {
    const y = height(x, z) - 0.2;
    m.position.set(x, y, z); m.rotation.set(0, rnd() * 6, 0); m.scale.setScalar(s); m.updateMatrix();
    trunkI.setMatrixAt(i, m.matrix);
    trunks.push({ x, z, r: 0.25 * s });
    for (let j = 0; j < LEAVES; j++) {
      const tier = Math.floor(j / 3);
      m.position.set(x, y + (3.2 + tier * 1.35) * s, z);
      m.rotation.set(0, (j % 3) * Math.PI / 3 + tier * 0.4, 0);
      m.scale.setScalar(s * (1.15 - tier * 0.17)); m.updateMatrix();
      leafI.setMatrixAt(n++, m.matrix);
    }
  });
  trunkI.castShadow = leafI.castShadow = true;
  leafI.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: needles, alphaTest: 0.4 });
  scene.add(trunkI, leafI);

  // rocks
  const rock = new THREE.IcosahedronGeometry(1, 2);
  const rp = rock.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    v.multiplyScalar(1 + Math.sin(v.x * 5) * Math.cos(v.y * 4 + v.z * 3) * 0.22);
    rp.setXYZ(i, v.x, v.y * 0.6, v.z);
  }
  rock.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0x6b6a63, roughness: 0.95, map: bark }), 90);
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 180, z = (rnd() - 0.5) * 180;
    m.position.set(x, height(x, z), z); m.rotation.set(rnd(), rnd() * 6, rnd()); m.scale.setScalar(0.15 + rnd() * 0.6);
    m.updateMatrix(); rocks.setMatrixAt(i, m.matrix);
  }
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);

  return { scene, trunks, wind };
}
