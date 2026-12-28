// Fir crowns built branch by branch, so they have depth and let light through.
import * as THREE from 'three';

// one branch seen from above: a twig with side shoots full of needles, and sky between them
function branchTexture() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const greens = ['#2c5230', '#3b6638', '#4f7d42', '#638f4a', '#35603a'];
  g.lineCap = 'round';
  const shoot = (x0, y0, x1, y1, width) => {
    g.strokeStyle = '#3a2c1d'; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    for (let d = 0; d < len; d += 3.5) {
      for (const side of [-1, 1]) {
        const x = x0 + dx * d / len, y = y0 + dy * d / len, b = a + side * (0.7 + rnd() * 0.5), l = 14 + rnd() * 14;
        g.strokeStyle = greens[(rnd() * greens.length) | 0]; g.lineWidth = 4;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
      }
    }
  };
  shoot(s / 2, s, s / 2, 20, 9); // canvas bottom is the trunk end
  for (let i = 0; i < 7; i++) {
    const y = s - 40 - i * 62, reach = (1 - i / 9) * 215;
    for (const side of [-1, 1]) shoot(s / 2, y + rnd() * 16, s / 2 + side * reach * (0.8 + rnd() * 0.2), y - reach * 0.45 - rnd() * 20, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// a whole crown as one geometry: whorls of branches that droop and fold like real ones
function crown(seed) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = [], nor = [], uv = [], col = [], index = [];
  const n = new THREE.Vector3();
  const branch = (y, angle, length, droop, shade) => {
    const ox = Math.cos(angle), oz = Math.sin(angle), first = pos.length / 3, ROWS = 4;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, out = 0.08 + t * length;
      const sag = y - droop * length * Math.sin(t * 2.3) * 0.75;
      for (const [across, lift] of [[-1, -0.16], [0, 0.07], [1, -0.16]]) {
        const w = across * length * 0.36;
        const x = ox * out - oz * w, z = oz * out + ox * w;
        pos.push(x, sag + lift * length * (0.4 + t * 0.6), z);
        // normals point out of the crown, which shades it like one soft volume
        n.set(x, 0.75 + length * 0.2, z).normalize(); nor.push(n.x, n.y, n.z);
        uv.push(0.5 + across * 0.5, t);
        const v = shade * (0.6 + t * 0.55); // darker near the trunk
        col.push(v, v, v);
      }
    }
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < 2; k++) {
      const a = first + r * 3 + k;
      index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
    // clumps of needles standing off the branch at all angles give the leaves thickness
    for (let i = 0; i < 6; i++) {
      const t = 0.3 + (i / 6) * 0.7 + rnd() * 0.08, out = 0.08 + t * length;
      const at = new THREE.Vector3(ox * out, y - droop * length * Math.sin(t * 2.3) * 0.75, oz * out);
      const heading = angle + (rnd() - 0.5) * 1.6;
      const along = new THREE.Vector3(Math.cos(heading), -0.45 + rnd() * 0.5, Math.sin(heading)).normalize();
      const side = new THREE.Vector3(-along.z, 0, along.x).normalize().applyAxisAngle(along, (i % 2 ? 1 : -1) * (0.6 + rnd() * 0.9));
      const size = (0.22 + length * 0.22) * (0.7 + rnd() * 0.6), v = shade * (0.55 + t * 0.6) * (0.75 + rnd() * 0.5);
      const start = pos.length / 3;
      for (const [u, k] of [[0, -1], [1, -1], [0, 1], [1, 1]]) {
        const q = at.clone().addScaledVector(along, u * size * 1.3 - size * 0.3).addScaledVector(side, k * size * 0.45);
        pos.push(q.x, q.y, q.z);
        n.set(q.x, 0.75 + length * 0.2, q.z).normalize(); nor.push(n.x, n.y, n.z);
        uv.push(0.5 + k * 0.5, u); col.push(v, v, v);
      }
      index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  };
  const WHORLS = 17;
  for (let w = 0; w < WHORLS; w++) {
    const h = w / (WHORLS - 1), y = 2.3 + h * 6.5, reach = 2.3 * (1 - h) + 0.45;
    const count = 5, turn = rnd() * 6.28;
    for (let b = 0; b < count; b++) {
      branch(y + (rnd() - 0.5) * 0.35, turn + b * 6.283 / count + (rnd() - 0.5) * 0.5, reach * (0.7 + rnd() * 0.45), 0.34 - h * 0.3, 0.85 + rnd() * 0.3);
    }
  }
  for (let b = 0; b < 4; b++) branch(8.75, b * 1.571, 0.55, -0.9, 1.1); // the tip
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  return geo;
}

let cache;
export function crownMaterial(sunDir) {
  cache ||= { map: branchTexture(), shapes: [crown(3), crown(91), crown(1234)] };
  const { map } = cache;
  const material = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uSun = { value: sunDir ? sunDir.clone() : new THREE.Vector3() };
    s.fragmentShader = 'uniform vec3 uSun;\n' + s.fragmentShader
      // keep the outward normal on both faces, or half of every branch turns black
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // sunlight coming through the needles when you look toward the sun
      .replace('#include <opaque_fragment>', `
        float through = pow(max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(uSun, 0.0)).xyz + 1e-5)), 0.0), 5.0);
        outgoingLight += diffuseColor.rgb * vec3(2.0, 1.8, 0.7) * through * step(0.1, length(uSun));
        #include <opaque_fragment>`);
  };
  material.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.3 });
  return material;
}
export function makeCrowns(spots, height, material) {
  const { shapes } = cache;
  const meshes = shapes.map((g, v) => new THREE.InstancedMesh(g, material, Math.max(0, Math.ceil((spots.length - v) / shapes.length))));
  const m = new THREE.Object3D(), col = new THREE.Color();
  spots.forEach(([x, z, s], i) => {
    const v = i % shapes.length, k = (i / shapes.length) | 0;
    m.position.set(x, height(x, z) - 0.2, z); m.rotation.set(0, i * 2.4, 0); m.scale.setScalar(s); m.updateMatrix();
    meshes[v].setMatrixAt(k, m.matrix);
    meshes[v].setColorAt(k, col.setHSL(0.24 + (i % 7) * 0.012, 0.18, 0.78 + (i % 5) * 0.05));
  });
  meshes.forEach((mesh) => { mesh.castShadow = true; mesh.customDepthMaterial = material.userData.depth; });
  return meshes.filter((mesh) => mesh.count);
}
