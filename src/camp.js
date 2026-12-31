// The two places you gear up: a ranger's desk and gun rack at sunset, a bare bulb and a table by night.
import * as THREE from 'three';
import { makeGun } from './weapons.js';
import { startRifle, playRifle } from './rifle.js';
import { sfx } from './audio.js';

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const std = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const box = (parent, w, h, d, material, x, y, z) => mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// planks with grain, gaps and knots
function planks(base, rx = 1, ry = 1) {
  const t = canvas(1024, 1024, (g, w, h) => {
    let seed = 9;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let p = 0; p < 6; p++) {
      const x = p * w / 6;
      g.fillStyle = base; g.fillRect(x, 0, w / 6, h);
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.3})`; g.fillRect(x, 0, w / 6, h);
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = rnd() < 0.6 ? 'rgba(25,12,4,.35)' : 'rgba(190,130,75,.22)'; g.lineWidth = 0.6 + rnd() * 2.4;
        let gx = x + rnd() * w / 6; g.beginPath(); g.moveTo(gx, 0);
        for (let y = 0; y <= h; y += 64) g.lineTo(gx += (rnd() - 0.5) * 7, y);
        g.stroke();
      }
      const kx = x + 30 + rnd() * (w / 6 - 60), ky = rnd() * h;
      for (let r = 16; r > 2; r -= 3) { g.strokeStyle = 'rgba(30,14,5,.55)'; g.beginPath(); g.ellipse(kx, ky, r * 0.6, r, 0, 0, 6.3); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x, 0, 4, h);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
}
const wooden = (base, rx, ry, roughness = 0.6) => new THREE.MeshStandardMaterial({ map: planks(base, rx, ry), roughness });

function label(text, w = 0.5) {
  const t = canvas(512, 96, (g) => {
    g.fillStyle = '#000b'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#f4e9cc'; g.font = '40px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false }));
  s.scale.set(w, w * 96 / 512, 1); return s;
}

// a paper hunting tag with a punched hole and string
function tag(title, count, art) {
  const face = canvas(512, 800, (g) => {
    g.fillStyle = '#d8c393'; g.fillRect(0, 0, 512, 800);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(90,60,20,${Math.random() * 0.12})`; g.fillRect(Math.random() * 512, Math.random() * 800, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    g.strokeStyle = '#4a2f14'; g.lineWidth = 6; g.strokeRect(26, 26, 460, 748); g.lineWidth = 2; g.strokeRect(40, 40, 432, 720);
    g.fillStyle = '#4a2f14'; g.textAlign = 'center';
    g.font = 'bold 34px Georgia'; g.fillText('NEON WILDS', 256, 180); g.fillText('BOUNTY NOTICE', 256, 224);
    g.fillRect(90, 245, 332, 4);
    g.save(); g.translate(256, 410); g.fillStyle = '#2b1a0a'; g.strokeStyle = '#2b1a0a'; art(g); g.restore();
    g.font = 'bold 76px Georgia'; g.fillText(title, 256, 620);
    g.font = '40px Georgia'; g.fillText(`PAYS ×${count}`, 256, 690);
    g.strokeStyle = '#8c2a1c'; g.fillStyle = '#8c2a1c'; g.lineWidth = 4; g.save(); g.translate(385, 735); g.rotate(-0.18); g.strokeRect(-80, -24, 160, 44); g.font = 'bold 28px Georgia'; g.fillText('VALID', 0, 9); g.restore();
  });
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, -0.25); shape.lineTo(0.16, -0.25); shape.lineTo(0.16, 0.19); shape.lineTo(0.1, 0.25); shape.lineTo(-0.1, 0.25); shape.lineTo(-0.16, 0.19);
  const hole = new THREE.Path(); hole.absarc(0, 0.205, 0.016, 0, Math.PI * 2); shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape);
  const uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.32 + 0.5, p.getY(i) / 0.5 + 0.5);
  mesh(g, geo, new THREE.MeshStandardMaterial({ map: face, roughness: 0.9, side: THREE.DoubleSide }));
  const loop = new THREE.CatmullRomCurve3([[0, 0.205, 0.002], [0.05, 0.3, 0.01], [0.11, 0.33, 0], [0.09, 0.27, 0], [0.004, 0.205, -0.002]].map((v) => new THREE.Vector3(...v)));
  mesh(g, new THREE.TubeGeometry(loop, 30, 0.0035, 6), std(0xb8a27a, 1));
  return g;
}
const ART = {
  deer(g) {
    g.beginPath(); g.moveTo(-28, -20); g.lineTo(28, -20); g.lineTo(18, 60); g.lineTo(0, 100); g.lineTo(-18, 60); g.closePath(); g.fill();
    g.lineWidth = 12; g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 18, -20); g.quadraticCurveTo(s * 110, -40, s * 100, -120); g.moveTo(s * 66, -48); g.lineTo(s * 56, -110); g.moveTo(s * 100, -80); g.lineTo(s * 140, -116); g.stroke();
      g.beginPath(); g.ellipse(s * 52, 0, 28, 11, s * -0.4, 0, 6.3); g.fill();
    }
  },
  rabbit(g) {
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 28, -60, 18, 70, s * 0.22, 0, 6.3); g.fill(); }
    g.beginPath(); g.ellipse(0, 40, 58, 52, 0, 0, 6.3); g.fill();
  },
  turkey(g) {
    g.lineWidth = 24; g.lineCap = 'round';
    for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.36; g.beginPath(); g.moveTo(0, 20); g.lineTo(Math.cos(a) * 115, 20 + Math.sin(a) * 115); g.stroke(); }
    g.beginPath(); g.ellipse(0, 45, 55, 52, 0, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(0, -18, 17, 34, 0, 0, 6.3); g.fill();
  },
};

function torch() {
  const g = new THREE.Group();
  const lathe = (pts, m) => mesh(g, new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateZ(-Math.PI / 2), m);
  lathe([[0, -0.21], [0.045, -0.21], [0.048, -0.19], [0.04, -0.18], [0.04, 0.08], [0.048, 0.1], [0.072, 0.15], [0.072, 0.21], [0.062, 0.215]], std(0x1c1e22, 0.35, 0.8));
  for (let i = 0; i < 9; i++) mesh(g, new THREE.TorusGeometry(0.041, 0.004, 8, 32).rotateY(Math.PI / 2), std(0x33363c, 0.5, 0.8), -0.14 + i * 0.022);
  mesh(g, new THREE.CircleGeometry(0.062, 32).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfd0dd, metalness: 0.9, roughness: 0.08 }), 0.212);
  box(g, 0.035, 0.014, 0.02, std(0x8c2a1c, 0.4), -0.02, 0.044, 0);
  return g;
}
function knife() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, -0.032); s.lineTo(0.22, -0.034); s.quadraticCurveTo(0.29, -0.028, 0.33, 0.018); s.quadraticCurveTo(0.26, 0.016, 0.21, 0.03); s.lineTo(0, 0.03);
  const blade = mesh(g, new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelThickness: 0.004, bevelSize: 0.008, bevelOffset: -0.008, bevelSegments: 1 }).rotateX(Math.PI / 2), std(0xcdd3da, 0.22, 1));
  blade.position.y = 0.002;
  box(g, 0.022, 0.028, 0.11, std(0x6d5a34, 0.4, 0.9), -0.008, 0, 0);
  const grip = mesh(g, new THREE.CapsuleGeometry(0.024, 0.13, 6, 20).rotateZ(Math.PI / 2), wooden('#5a2f16', 1, 1, 0.45), -0.11);
  grip.scale.y = 0.75;
  mesh(g, new THREE.SphereGeometry(0.026, 20, 14), std(0x6d5a34, 0.4, 0.9), -0.2);
  return g;
}
export function shellMesh(type) {
  const g = new THREE.Group(), colour = type === 'slug' ? 0x1f6b3a : 0xa3201c;
  mesh(g, new THREE.CylinderGeometry(0.038, 0.038, 0.15, 28), std(colour, 0.38), 0, 0.115);
  mesh(g, new THREE.CylinderGeometry(0.033, 0.033, 0.008, 28), std(colour, 0.6), 0, 0.19);
  mesh(g, new THREE.CylinderGeometry(0.041, 0.041, 0.045, 28), std(0xc9a045, 0.3, 0.9), 0, 0.02);
  return g;
}
// a canvas hip pocket with a turned-back flap
function pocket() {
  const g = new THREE.Group();
  const cloth = canvas(256, 256, (c) => {
    c.fillStyle = '#4c4a30'; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) { c.fillStyle = y % 6 ? 'rgba(255,255,230,.07)' : 'rgba(0,0,0,.16)'; c.fillRect(0, y, 256, 1); c.fillRect(y, 0, 1, 256); }
  });
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(3, 2);
  const m = new THREE.MeshStandardMaterial({ map: cloth, roughness: 1, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: cloth, emissiveIntensity: 0.3 });
  const front = mesh(g, new THREE.CylinderGeometry(0.19, 0.17, 0.24, 40, 1, true, -1.25, 2.5), m, 0, -0.12, -0.1);
  front.scale.z = 0.6;
  const back = m.clone(); back.color.set(0x777766); back.emissiveIntensity = 0.12;
  box(g, 0.36, 0.31, 0.02, back, 0, -0.085, -0.115);
  const lip = mesh(g, new THREE.TorusGeometry(0.19, 0.007, 8, 48, 2.5).rotateZ(-1.25 + Math.PI / 2).rotateX(Math.PI / 2), std(0x2e2c1c, 1), 0, 0, -0.1);
  lip.scale.z = 0.6;
  for (let i = -8; i <= 8; i++) box(g, 0.012, 0.004, 0.004, std(0xc4b68a, 1), Math.sin(i * 0.14) * 0.188, -0.025, -0.1 + Math.cos(i * 0.14) * 0.115).rotation.y = i * 0.14;
  return g;
}

export function makeCamp(mode, { camera, shine, hint, name, onDone }) {
  const night = mode === 'night';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050302);
  const pick = { shells: [] };
  let items = [], hover = null, clock = 0;
  const tweens = [];
  const tween = (dur, fn, done, delay = 0) => tweens.push({ t: -delay, dur, fn, done });

  // an item is something you can point at: hit box, name plate, and what it does
  function item(obj, pos, text, onClick, { size, tagUp = 0.2, tagW, hover: onHover } = {}) {
    const holder = new THREE.Group(); holder.position.set(...pos); holder.add(obj); scene.add(holder);
    shine(obj, night ? 0.25 : 0.8);
    const hit = mesh(holder, new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    hit.castShadow = false;
    const plate = label(text, tagW); plate.position.y = tagUp; holder.add(plate);
    const it = { holder, obj, hit, plate, onClick, onHover, h: 0, base: obj.position.clone() };
    items.push(it);
    return it;
  }
  function clear() { items.forEach((i) => scene.remove(i.holder)); items = []; hover = null; }

  camera.fov = 55; camera.updateProjectionMatrix();
  camera.rotation.order = 'YXZ';

  /* ----- the room ----- */
  const floor = mesh(scene, new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), wooden('#4a3018', 3, 3, 0.8), 0, -0.02);
  floor.castShadow = false;
  let bulb, bulbLight, halo, pouch;

  if (!night) {
    scene.add(new THREE.HemisphereLight(0xff9ad8, 0x2a1440, 0.9));
    const wall = wooden('#7a5230', 3, 1, 0.85);
    for (const [x, z, ry] of [[0, -2.4, 0], [0, 2.4, Math.PI], [-3, 0, Math.PI / 2], [3, 0, -Math.PI / 2]]) mesh(scene, new THREE.PlaneGeometry(7, 3.6), wall, x, 1.75, z).rotation.y = ry;
    for (const [z, strength, tint] of [[-0.6, 6, 0xffb08a], [1.2, 7, 0xff5ac0]]) {
      const l = new THREE.PointLight(tint, strength, 9); l.position.set(0.5, 2.4, z); l.castShadow = true; l.shadow.bias = -0.002; scene.add(l);
    }
    // the desk
    const top = wooden('#6a3f1e', 1, 1, 0.45);
    box(scene, 2.2, 0.08, 1.0, top, 0, 0.78, -1.3);
    box(scene, 2.05, 0.16, 0.86, wooden('#4e2e16', 2, 1), 0, 0.66, -1.3);
    for (const x of [-1, 1]) for (const z of [-0.88, -1.72]) box(scene, 0.09, 0.76, 0.09, top, x, 0.38, z);
    box(scene, 1.6, 0.006, 0.7, std(0x23402c, 0.95), 0, 0.823, -1.28); // blotter
    mesh(scene, new THREE.CylinderGeometry(0.05, 0.045, 0.11, 24), std(0x8c2a1c, 0.35), 0.93, 0.875, -1.6); // mug
    mesh(scene, new THREE.CylinderGeometry(0.008, 0.008, 0.2, 10).rotateZ(Math.PI / 2), std(0xc9a045, 0.3, 0.9), -0.86, 0.832, -0.98).rotation.y = 0.5; // pen
    // the rack on the wall behind you
    box(scene, 2.9, 1.3, 0.05, wooden('#3d2410', 3, 1), 0, 1.35, 2.36);
    for (const y of [0.66, 2.04]) box(scene, 3.0, 0.09, 0.12, top, 0, y, 2.31);
    for (const x of [-1.47, 1.47]) box(scene, 0.09, 1.42, 0.12, top, x, 1.35, 2.31);
    const peg = (x, y) => { mesh(scene, new THREE.CylinderGeometry(0.018, 0.022, 0.16, 16).rotateX(Math.PI / 2), top, x, y, 2.27); mesh(scene, new THREE.SphereGeometry(0.028, 16, 10), top, x, y, 2.19); };
    peg(0.24, 1.27); peg(0.92, 1.25); peg(-0.72, 1.27);
    camera.position.set(0, 1.62, 0.02); camera.rotation.set(-0.62, 0, 0);
    tagStage();
  } else {
    scene.add(new THREE.HemisphereLight(0x8090b0, 0x100a06, 0.05));
    const wall = wooden('#33261a', 3, 1, 0.95);
    mesh(scene, new THREE.PlaneGeometry(7, 3.6), wall, 0, 1.75, -1.6);
    const top = wooden('#4a2c16', 1, 1, 0.55);
    box(scene, 2.3, 0.09, 1.15, top, 0, 0.75, -0.55);
    for (const x of [-1.05, 1.05]) for (const z of [-0.05, -1.05]) box(scene, 0.1, 0.72, 0.1, top, x, 0.36, z);
    bulb = mesh(scene, new THREE.SphereGeometry(0.055, 24, 18), new THREE.MeshBasicMaterial({ color: 0x1a1208 }), 0, 1.36, -0.95);
    mesh(scene, new THREE.CylinderGeometry(0.028, 0.035, 0.07, 16), std(0x6d5a34, 0.4, 0.9), 0, 1.435, -0.95);
    mesh(scene, new THREE.CylinderGeometry(0.005, 0.005, 1.4, 6), std(0x0a0a0a), 0, 2.17, -0.95);
    bulbLight = new THREE.PointLight(0xffb566, 0, 8, 1.6); bulbLight.position.copy(bulb.position); bulbLight.castShadow = true; bulbLight.shadow.bias = -0.002; scene.add(bulbLight);
    bulb.castShadow = false;
    const glow = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, '#ffe9bbcc'); r.addColorStop(0.25, '#ffb56655'); r.addColorStop(1, '#ff903000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(0.55, 0.55, 1); halo.position.copy(bulb.position); scene.add(halo);
    camera.position.set(0, 1.55, 0.72); camera.rotation.set(-0.56, 0, 0);
    // the bulb stutters on; the sound follows the same timings
    const flashes = [[0.15, 0.06], [0.3, 0.1], [0.5, 3]];
    sfx.bulb(flashes.map(([a, l]) => [a, Math.min(l, 0.5)]));
    bulb.userData = { flashes, next: 5 };
    gearStage();
  }
  scene.add(camera);

  /* ----- stages ----- */
  function tagStage() {
    hint(`${name}, pick a bounty. That animal pays double`);
    [['deer', 'DEER', 2, 'Deer: fast'], ['rabbit', 'RABBIT', 2, 'Rabbits: tiny'], ['turkey', 'TURKEY', 2, 'Turkeys: flocks']].forEach(([kind, title, n, text], i) => {
      const t = tag(title, n, ART[kind]);
      t.rotation.set(-Math.PI / 2 + 0.3, 0, [0.09, -0.04, -0.11][i]);
      t.position.y = 0.07;
      const it = item(t, [(i - 1) * 0.46, 0.835, -1.25], text, () => {
        if (pick.animal) return;
        pick.animal = kind; sfx.paper();
        const from = t.position.clone();
        items.forEach((o) => { o.plate.visible = false; o.onClick = null; });
        tween(0.28, (k) => { t.position.set(from.x, from.y + 0.3 * ease(k), from.z + 0.12 * ease(k)); t.rotation.x = -Math.PI / 2 + 0.3 + ease(k) * 0.75; t.rotation.z *= 1 - k; }, turnAround);
      }, { size: [0.36, 0.12, 0.54], tagUp: 0.34, tagW: 0.44 });
      it.lift = 0.09;
    });
  }
  function turnAround() {
    hint(''); sfx.whoosh();
    tween(0.7, (k) => { const e = ease(k); camera.rotation.y = Math.PI * e; camera.rotation.x = -0.62 + 0.53 * e; camera.position.z = 0.02 + 0.45 * e; }, () => { clear(); rackStage(); }, 0.05);
  }
  function rackStage() {
    hint('Kar98k: one shot, one deer.  Colt: rapid fire.');
    const spot = new THREE.PointLight(0xffe0b8, 5, 5); spot.position.set(0, 2.25, 1.15); scene.add(spot);
    for (const [kind, x, text, scale, w] of [['remington', 0.58, 'Kar98k', 1.05, 1.2], ['colt', -0.62, 'Colt Single Action', 2.1, 0.75]]) {
      const model = makeGun(kind), gun = new THREE.Group();
      model.position.z = -(model.userData.mid || 0); gun.add(model); gun.rotation.y = Math.PI / 2; gun.scale.setScalar(scale);
      const rig = model.userData.rifle, bolt = model.getObjectByName('bolt');
      let cyl = null;
      model.traverse((o) => { if (!cyl && /cylinder|drum/i.test(o.name)) cyl = o; });
      let act = null, u = 1, turned = 0;
      let out = 0;
      const animate = (dt, on, entered) => {
        // lifts off its pegs and tips toward you
        out += ((on ? 1 : 0) - out) * Math.min(1, dt * 9);
        if (items.some((i) => i.onClick)) { gun.position.z = -0.2 * out; gun.rotation.x = -0.4 * out; }
        if (kind === 'remington') {
          if (entered && !act && rig) act = startRifle(rig, 'show');
          if (act) { playRifle(rig, act, dt, sfx.bolt); if (act.t >= act.dur) act = null; }
          if (!rig && bolt) { if (entered && u >= 1) { u = 0; sfx.prime(kind); } u = Math.min(1, u + dt * 1.6); bolt.position.z = Math.sin(u * Math.PI) * 0.09; }
        } else if (cyl) {
          if (entered && u >= 1) { u = 0; turned = 0; }
          u = Math.min(1, u + dt / 2.6);
          const angle = u * u * u * (u * (u * 6 - 15) + 10) * Math.PI * 4; // from rest, up to speed, then clicks to a stop
          cyl.rotation.z += angle - turned;
          if (Math.floor(angle / 1.047) > Math.floor(turned / 1.047)) sfx.spin();
          turned = angle;
        }
      };
      item(gun, [x, 1.36, 2.17], text, () => { pick.gun = kind; sfx.prime(kind); items.forEach((o) => { o.onClick = null; }); tween(0.3, (k) => { gun.position.z = -0.5 * ease(k); }, () => onDone(pick)); },
        { size: [w, 0.34, 0.2], tagUp: 0.3, hover: animate });
    }
  }
  function gearStage() {
    hint('Flashlight to see them coming, or a knife that hits like a truck (F)');
    const done = (attach) => () => { pick.attach = attach; pick.gun = 'shotgun'; sfx.click(); clear(); shellStage(); };
    const t = torch(); t.rotation.y = 0.5; t.position.y = 0.075;
    item(t, [-0.42, 0.8, -0.55], 'Flashlight', done('flashlight'), { size: [0.5, 0.18, 0.3], tagUp: 0.25, tagW: 0.5 });
    const k = knife(); k.rotation.y = 2.5; k.position.y = 0.03; k.scale.setScalar(1.15);
    item(k, [0.45, 0.8, -0.55], 'Knife', done('bayonet'), { size: [0.56, 0.14, 0.36], tagUp: 0.25, tagW: 0.42 });
  }
  function shellStage() {
    pouch = pocket(); pouch.position.set(0, -0.17, -0.62); pouch.scale.setScalar(0.62); camera.add(pouch);
    pouch.traverse((o) => { o.castShadow = false; });
    const show = () => hint(`Pocket your shells in firing order (${pick.shells.length}/6). Every reload repeats it.` + (pick.shells.length ? `\n${pick.shells.map((s) => s === 'slug' ? 'SLUG' : 'BUCK').join('  ')}` : ''));
    show();
    for (const [type, x, text] of [['buck', -0.36, 'Buckshot'], ['slug', 0.36, 'Slug']]) {
      // six standing on the table; each one you take is gone from it
      const pile = new THREE.Group(), left = [];
      for (const [dx, dz] of [[-0.09, -0.05], [0, -0.05], [0.09, -0.05], [-0.09, 0.05], [0, 0.05], [0.09, 0.05]]) { const s = shellMesh(type); s.position.set(dx, 0, dz); s.rotation.y = dx * 20; pile.add(s); left.push(s); }
      item(pile, [x, 0.8, -0.62], text, () => {
        if (pick.shells.length >= 6 || !left.length) return;
        pick.shells.push(type); sfx.pocket(); show();
        const taken = left.pop(); // front row goes first
        camera.updateMatrixWorld(); scene.updateMatrixWorld();
        const from = camera.worldToLocal(taken.getWorldPosition(new THREE.Vector3()));
        taken.visible = false;
        const s = shellMesh(type); camera.add(s); shine(s, 0.25); s.position.copy(from);
        const aim = (Math.random() - 0.5) * 0.08;
        // carried over the mouth of the pocket, then dropped in to rest on the bottom of it
        const over = -0.09, rest = -0.315, deep = -0.65;
        tween(0.4, (k) => {
          const a = ease(k / 0.7), drop = ease((k - 0.7) / 0.3);
          s.position.set(from.x + (aim - from.x) * a, from.y + (over - from.y) * a + Math.sin(a * Math.PI) * 0.1 + (rest - over) * drop, from.z + (deep - from.z) * a);
          s.rotation.z = Math.sin(a * Math.PI) * 1.1;
          s.scale.setScalar(1 - 0.25 * a);
        }, () => { camera.remove(s); pouch.position.y = -0.17; });
        tween(0.2, (k) => { pouch.position.y = -0.17 - Math.sin(k * Math.PI) * 0.012; }, null, 0.28);
        if (pick.shells.length === 6) {
          items.forEach((o) => { o.onClick = null; o.plate.visible = false; });
          tween(0.1, () => {}, () => { sfx.click(); bulb.userData.off = true; }, 0.45);
          tween(0.5, () => {}, () => onDone(pick), 0.3);
        }
      }, { size: [0.28, 0.24, 0.24], tagUp: 0.3, tagW: 0.42 });
    }
  }

  /* ----- pointing and clicking ----- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function under(e) {
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    camera.updateMatrixWorld(); scene.updateMatrixWorld();
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects(items.filter((i) => i.onClick).map((i) => i.hit), false);
    return hits.length ? items.find((i) => i.hit === hits[0].object) : null;
  }

  return {
    scene,
    get items() { return items; },
    move(e) { const it = under(e); if (it !== hover) { hover = it; if (it) it.entered = true; } return !!it; },
    click(e) { under(e)?.onClick?.(); },
    update(dt) {
      clock += dt;
      for (const it of items) {
        const on = hover === it && !!it.onClick;
        it.h += ((on ? 1 : 0) - it.h) * Math.min(1, dt * 10);
        it.plate.material.opacity = 0.6 + it.h * 0.4;
        if (it.lift && it.onClick) it.obj.position.y = it.base.y + it.h * it.lift;
        else if (!it.onHover && it.onClick) it.obj.position.y = it.base.y + it.h * 0.04;
        it.onHover?.(dt, on, it.entered);
        it.entered = false;
      }
      for (const w of [...tweens]) {
        w.t += dt;
        if (w.t < 0) continue;
        const k = Math.min(1, w.t / w.dur);
        w.fn(k);
        if (k === 1) { tweens.splice(tweens.indexOf(w), 1); w.done?.(); }
      }
      if (bulb) {
        const b = bulb.userData;
        let on = b.flashes.some(([at, len], i) => clock >= at && (i === b.flashes.length - 1 || clock < at + len));
        // now and then it stutters again
        if (clock > b.next) { on = Math.random() < 0.5; if (!b.buzzed) { b.buzzed = true; sfx.bulb([[0, 0.08], [0.14, 0.12]]); } if (clock > b.next + 0.35) { b.next = clock + 3 + Math.random() * 5; b.buzzed = false; } }
        if (b.off) { on = false; pouch?.traverse((o) => { if (o.material) o.material.emissiveIntensity = 0; }); }
        bulbLight.intensity = on ? 4.2 * (0.93 + Math.random() * 0.07) : 0;
        bulb.material.color.setHex(on ? 0xffe2a8 : 0x1a1208);
        halo.visible = on;
      }
    },
    dispose() { if (pouch) camera.remove(pouch); camera.remove(...camera.children.filter((c) => c.isGroup)); scene.remove(camera); },
  };
}
