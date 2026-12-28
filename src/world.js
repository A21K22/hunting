import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';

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

export function buildWorld(night) {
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
    scene.fog = new THREE.FogExp2(0xd8c9ae, 0.0085);
    const sky = new Sky(); sky.scale.setScalar(4000);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(73), THREE.MathUtils.degToRad(150));
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    sky.material.uniforms.turbidity.value = 2.5;
    sky.material.uniforms.rayleigh.value = 2.2;
    sky.material.uniforms.mieCoefficient.value = 0.002;
    sky.material.uniforms.mieDirectionalG.value = 0.85;
    scene.add(sky);
    scene.add(new THREE.HemisphereLight(0xbdd6ff, 0x5a4526, 0.85));
    const sun = new THREE.DirectionalLight(0xffcf8a, 4);
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 220 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    const flare = new Lensflare();
    flare.addElement(new LensflareElement(glow('255,214,150'), 260, 0));
    for (const [size, at, c] of [[70, 0.3, '255,190,120'], [150, 0.55, '160,220,255'], [60, 0.75, '255,230,180'], [260, 1, '190,160,255']]) flare.addElement(new LensflareElement(glow(c, true), size, at));
    flare.position.copy(sunDir).multiplyScalar(1000);
    scene.add(flare);
    scene.userData.flare = flare;
    scene.add(sun, sun.target);
    scene.userData.sun = sun; scene.userData.sunDir = sunDir;
  }

  const groundGeo = new THREE.PlaneGeometry(260, 260, 200, 200).rotateX(-Math.PI / 2);
  const p = groundGeo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  groundGeo.computeVertexNormals();
  const soil = canvasTex(1024, (g, s) => {
    g.fillStyle = '#4c5230'; g.fillRect(0, 0, s, s);
    const tones = ['66,82,36', '92,102,48', '112,96,58', '52,58,30', '84,92,44'];
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * s, y = rnd() * s, r = 8 + rnd() * 46, c = tones[(rnd() * tones.length) | 0];
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) dab(g, x + dx, y + dy, r, c, 0.45);
    }
    g.lineCap = 'round'; g.lineWidth = 1.5;
    for (let i = 0; i < 5000; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(150,150,80,.22)' : 'rgba(38,48,20,.25)';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 10, y - 7, x + (rnd() - 0.5) * 18, y - 8 - rnd() * 12); g.stroke();
    }
  }, 30);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: soil, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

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
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       transformed.x += sin(uTime*1.7 + instanceMatrix[3].x*0.6 + instanceMatrix[3].z*0.4) * position.y*position.y*0.3;`);
  };
  const N = 110000;
  const grass = new THREE.InstancedMesh(blade, grassMat, N);
  const m = new THREE.Object3D(), col = new THREE.Color();
  let clumpX = 0, clumpZ = 0;
  for (let i = 0; i < N; i++) {
    if (i % 9 === 0) { clumpX = (rnd() - 0.5) * 190; clumpZ = (rnd() - 0.5) * 190; }
    const x = clumpX + (rnd() - 0.5) * 0.7, z = clumpZ + (rnd() - 0.5) * 0.7;
    m.position.set(x, height(x, z), z);
    m.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4);
    m.scale.setScalar(0.5 + rnd() * 0.9);
    m.updateMatrix(); grass.setMatrixAt(i, m.matrix);
    grass.setColorAt(i, col.setHSL(0.19 + rnd() * 0.07, 0.42, 0.22 + rnd() * 0.12));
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
  const needles = canvasTex(512, (g, s) => {
    g.lineCap = 'round';
    const greens = ['#1d3b22', '#2b5230', '#3b673a', '#4d7a42', '#20422a'];
    for (let b = 0; b < 46; b++) {
      const t = b / 46, y = 24 + t * (s - 90), side = b % 2 ? 1 : -1, len = (0.1 + t * 0.38) * s * (0.8 + rnd() * 0.3);
      const at = (u) => [s / 2 + side * len * u, y + u * u * 46 - u * 8];
      g.strokeStyle = '#33291c'; g.lineWidth = 4; g.beginPath(); g.moveTo(...at(0));
      for (let u = 0.1; u <= 1; u += 0.1) g.lineTo(...at(u));
      g.stroke();
      for (let i = 0; i < 70; i++) {
        const [x, yy] = at(rnd());
        g.strokeStyle = greens[(rnd() * greens.length) | 0]; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + side * 9, yy + 4, x + side * (6 + rnd() * 16), yy + (rnd() - 0.3) * 30); g.stroke();
      }
    }
  });
  const trunkI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.3, 8, 8).translate(0, 4, 0),
    new THREE.MeshStandardMaterial({ map: bark, roughness: 1 }), spots.length);
  const card = new THREE.PlaneGeometry(3.6, 3.2);
  const LEAVES = 24;
  const leafI = new THREE.InstancedMesh(card,
    new THREE.MeshLambertMaterial({ map: needles, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide }), spots.length * LEAVES);
  let n = 0;
  spots.forEach(([x, z, s], i) => {
    const y = height(x, z) - 0.2;
    m.position.set(x, y, z); m.rotation.set(0, rnd() * 6, 0); m.scale.setScalar(s); m.updateMatrix();
    trunkI.setMatrixAt(i, m.matrix);
    trunks.push({ x, z, r: 0.25 * s });
    for (let j = 0; j < LEAVES; j++) {
      const tier = Math.floor(j / 4);
      m.position.set(x, y + (2.9 + tier * 1.12 + (j % 4) * 0.12) * s, z);
      m.rotation.set((rnd() - 0.5) * 0.25, (j % 4) * Math.PI / 4 + tier * 0.55, (rnd() - 0.5) * 0.12);
      m.scale.setScalar(s * (1.2 - tier * 0.165)); m.updateMatrix();
      leafI.setMatrixAt(n, m.matrix);
      leafI.setColorAt(n++, col.setHSL(0.25 + rnd() * 0.08, 0.15, 0.78 + rnd() * 0.22));
    }
  });
  trunkI.castShadow = leafI.castShadow = true;
  leafI.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: needles, alphaTest: 0.35 });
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
