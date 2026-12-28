import * as THREE from 'three';
import { loadModels } from './assets.js';
import { buildWorld, height, BOUND } from './world.js';
import { Animal } from './animals.js';
import { makeGun, Weapon } from './weapons.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initAudio, setListener, sfx, startAmbient, stopAmbient, pauseAudio, resumeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 5000);
camera.rotation.order = 'YXZ';
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// reflections so gun metal doesn't render flat black
const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
function shine(root, amount) {
  root.traverse((o) => { if (o.material?.metalness > 0.3) { o.material.envMap = envMap; o.material.envMapIntensity = amount; o.material.needsUpdate = true; } });
}
const loaded = loadModels();
// version tag, so you can tell which build is live
const VERSION = 'Version 5';
document.getElementById('menu').insertAdjacentHTML('beforeend', `<p class="small">${VERSION} · C crawl (daylight)</p><p class="small">Bear model by WildMesh 3D, CC BY 4.0</p>`);
const style = document.createElement('style');
style.textContent = '#marks{position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;animation:slam .35s ease-out}@keyframes slam{from{transform:scale(1.5);opacity:0}}#end>h2,#end>p,#end>button{position:relative;z-index:1;text-shadow:0 2px 8px #000}#end.mauled{justify-content:flex-end;padding-bottom:6vh;gap:12px;background:radial-gradient(#3b3530,#050404)}';
document.head.append(style);

// no blood: torn scratches for the bear, tooth punctures for the tiger
function marks(kind) {
  let shapes = '';
  if (kind === 'bear') {
    for (let i = 0; i < 4; i++) {
      const x = 250 + i * 135, y = 40 + Math.abs(i - 1.5) * 40;
      const d = `M${x} ${y} Q${x + 190} ${y + 190} ${x + 230} ${y + 500} Q${x + 130} ${y + 220} ${x} ${y}Z`;
      shapes += `<path d="${d}" fill="#000" stroke="#d8cbb8" stroke-width="5" stroke-linejoin="round"/>`;
    }
  } else {
    for (const [cy, dir] of [[70, 1], [400, -1]]) for (let i = 0; i < 9; i++) {
      const a = (i - 4) / 4, x = 500 + a * 250, y = cy + a * a * 90 * dir, big = Math.abs(i - 4) === 3;
      const w = big ? 30 : 15, h = big ? 120 : 45;
      shapes += `<path d="M${x - w} ${y} Q${x} ${y - 14 * dir} ${x + w} ${y} Q${x + w * 0.4} ${y + h * 0.6 * dir} ${x} ${y + h * dir} Q${x - w * 0.4} ${y + h * 0.6 * dir} ${x - w} ${y}Z" fill="#000" stroke="#d8cbb8" stroke-width="4"/>`;
    }
  }
  return `<svg id="marks" viewBox="0 0 1000 680" preserveAspectRatio="xMidYMid meet">${shapes}</svg>`;
}
const player = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, moving: false };
const keys = {};
let G = null; // current game
let playerName = '';

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', async () => {
  playerName = $('name').value.trim() || 'Hunter';
  initAudio(); await loaded;
  $('menu').classList.add('hidden');
  startCamp(b.dataset.mode);
}));
$('again').addEventListener('click', () => location.reload());

/* ---------- Camp: choose gear by clicking real objects ---------- */
function label(text, w = 0.7) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#000a'; g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#f4e9cc'; g.font = '40px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(w, w * 96 / 512, 1); return s;
}

function startCamp(mode) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(mode === 'day' ? 0x6d5138 : 0x0c0806);
  scene.add(new THREE.HemisphereLight(0xffe8c8, 0x2a1a0c, mode === 'day' ? 1.6 : 0.7));
  const lamp = new THREE.PointLight(0xffc27a, 7, 9); lamp.position.set(0.6, 2.2, 0.8); lamp.castShadow = true; scene.add(lamp);
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.7), new THREE.MeshStandardMaterial({ color: 0x6a4222, roughness: 0.7 }));
  table.position.y = -0.05; table.receiveShadow = true; scene.add(table);
  camera.position.set(0, 1.5, 1.55); camera.rotation.set(-0.73, 0, 0); camera.fov = 55; camera.updateProjectionMatrix();
  G = { state: 'camp', mode, scene, items: [], pick: { shells: [] }, t: 0 };
  step();
}

function addItem(obj, x, y, z, text, onClick, scale = 1) {
  const holder = new THREE.Group();
  obj.scale.multiplyScalar(scale); holder.add(obj); holder.position.set(x, y, z);
  shine(obj, 1);
  holder.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const hit = new THREE.Mesh(new THREE.BoxGeometry(Math.max(size.x, 0.12), Math.max(size.y, 0.12), Math.max(size.z, 0.12)), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.copy(c).sub(holder.position); holder.add(hit);
  const tag = label(text); tag.position.set(hit.position.x, hit.position.y + size.y / 2 + 0.12, hit.position.z); holder.add(tag);
  holder.userData = { onClick, hit, obj };
  G.scene.add(holder); G.items.push(holder);
  return holder;
}
function clearItems() { G.items.forEach((i) => G.scene.remove(i)); G.items = []; }
function hint(t) { $('hint').textContent = t; $('hint').classList.toggle('hidden', !t); }

function shellMesh(type) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 24), new THREE.MeshStandardMaterial({ color: type === 'slug' ? 0x1f6b3a : 0xa3201c, roughness: 0.4 }));
  const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 24), new THREE.MeshStandardMaterial({ color: 0xc9a045, metalness: 0.9, roughness: 0.3 }));
  hull.position.y = 0.14; brass.position.y = 0.028; g.add(hull, brass); return g;
}

function step() {
  clearItems();
  const { mode, pick } = G;
  if (mode === 'day' && !pick.animal) {
    hint(`${playerName}, click the animal you want to hunt`);
    for (const [kind, x, text, s] of [['deer', -0.95, 'Deer: 1', 0.3], ['rabbit', 0, 'Rabbits: 2', 1.1], ['turkey', 0.9, 'Turkeys: 3', 0.55]]) {
      const tmp = new THREE.Scene(); const a = new Animal(kind, tmp, 0, 0);
      a.pos.set(0, 0, 0); a.obj.rotation.y = 0.9;
      addItem(a.obj, x, 0, -0.1, text, () => { pick.animal = kind; step(); }, s);
    }
  } else if (!pick.gun) {
    hint('Click a gun to pick it up');
    const show = mode === 'day' ? [['remington', -0.55, 'Remington 700', 1.1], ['colt', 0.75, 'Colt Single Action', 2.4]] : [['shotgun', 0, '12 gauge', 1.5]];
    for (const [kind, x, text, s] of show) {
      const gun = makeGun(kind); gun.rotation.y = Math.PI / 2;
      addItem(gun, x, 0.12, 0, text, () => { pick.gun = kind; sfx.bolt(); step(); }, s);
    }
  } else if (mode === 'night' && !pick.attach) {
    hint('Click what to mount on the muzzle');
    const torch = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.7, roughness: 0.4 }));
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.12, 20).rotateZ(-Math.PI / 2), body.material);
    head.position.x = 0.27; torch.add(body, head);
    const knife = new THREE.Group();
    const bl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.5, 4).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8dee4, metalness: 0.8, roughness: 0.25 }));
    bl.scale.z = 0.25; bl.position.x = 0.15;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x3a2314 })); grip.position.x = -0.18;
    knife.add(bl, grip);
    addItem(torch, -0.55, 0.12, 0, 'Flashlight', () => { pick.attach = 'flashlight'; sfx.click(); step(); });
    addItem(knife, 0.55, 0.12, 0, 'Bayonet', () => { pick.attach = 'bayonet'; sfx.click(); step(); });
  } else if (mode === 'night' && pick.shells.length < 6) {
    const load = (type) => { pick.shells.push(type); sfx.shell(); step(); };
    hint(`Click shells to load them, in firing order (${pick.shells.length}/6)`);
    addItem(shellMesh('buck'), -0.55, 0, 0.05, 'Buckshot', () => load('buck'), 1.4);
    addItem(shellMesh('slug'), 0.55, 0, 0.05, 'Slug', () => load('slug'), 1.4);
    pick.shells.forEach((t, i) => {
      const s = shellMesh(t); s.position.set(-0.3 + i * 0.12, 0, 0.45); G.scene.add(s); G.items.push(s);
    });
  } else startHunt();
}

/* ---------- Hunt ---------- */
function randomSpot(min, max) {
  const a = Math.random() * 6.28, r = min + Math.random() * (max - min);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

function startHunt() {
  const { mode, pick } = G;
  const night = mode === 'night';
  clearItems(); hint('');
  const world = buildWorld(night);
  const gun = makeGun(pick.gun, pick.attach);
  const rest = pick.gun === 'colt' ? new THREE.Vector3(0.16, -0.14, -0.42) : new THREE.Vector3(0.19, -0.19, -0.46);
  gun.position.copy(rest);
  shine(gun, night ? 0.04 : 0.7);
  camera.add(gun); world.scene.add(camera);
  gun.traverse((o) => { o.frustumCulled = false; });

  let flash = null;
  if (pick.attach === 'flashlight') {
    flash = new THREE.SpotLight(0xfff1d0, 750, 60, 0.42, 0.55, 1.6);
    flash.position.set(0.17, -0.19, -1.05); flash.target.position.set(0, 0, -12);
    flash.userData.base = flash.intensity;
    flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024);
    camera.add(flash, flash.target);
  }
  // faint fill so the gun stays visible
  if (night) { const f = new THREE.PointLight(0x8899bb, pick.attach === 'bayonet' ? 0.5 : 0.12, 2); f.position.set(0, 0.2, 0); camera.add(f); }
  if (pick.attach === 'bayonet') { world.scene.fog.density = 0.035; world.scene.add(new THREE.HemisphereLight(0x52709f, 0x0a0d12, 0.35)); }
  const muzzle = new THREE.PointLight(0xffb45a, 0, 25); muzzle.position.set(0.15, -0.1, -1.2); camera.add(muzzle);

  player.pos.set(0, height(0, 0), 0); player.yaw = 0; player.pitch = 0; player.crawl = false; player.eye = 1.68;
  startAmbient(night);
  renderer.toneMappingExposure = night ? 0.8 : 0.55;
  camera.fov = 70; camera.updateProjectionMatrix();

  const animals = [];
  const spawn = (k, min, max) => animals.push(new Animal(k, world.scene, ...randomSpot(min, max)));
  if (night) {
    const a = Math.random() * 6.28;
    animals.push(new Animal('bear', world.scene, Math.cos(a) * 34, Math.sin(a) * 34));
    animals.push(new Animal('tiger', world.scene, Math.cos(a + 2.4) * 34, Math.sin(a + 2.4) * 34));
  } else {
    const count = { deer: 3, rabbit: 5, turkey: 6 }[pick.animal];
    for (let i = 0; i < count; i++) spawn(pick.animal, i ? 30 : 24, i ? 60 : 30);
    if (pick.animal !== 'deer') animals[0].pos.set(2, height(2, -20), -20);
    else animals[0].pos.set(3, height(3, -30), -30);
  }

  Object.assign(G, {
    state: 'play', world, scene: world.scene, gun, rest, flash, muzzle, animals, night,
    weapon: new Weapon(pick.gun, pick.shells), goal: { deer: 1, rabbit: 2, turkey: 3 }[pick.animal] || 2,
    kills: 0, time: 0, scope: false, recoil: 0, work: 0, msgT: 0, stepT: 0, cricketT: 1,
    fighting: false, fightT: 0, fightCooldown: 12, canFlee: false, stabT: 0, stabUsed: false,
  });
  $('hud').classList.remove('hidden');
  say(night ? 'Something is out there. Listen.' : 'Walk quietly. Standing still helps you get close.', 4);
  lock();
}

const lock = () => renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
function say(t, secs = 2) { $('msg').textContent = t; G.msgT = secs; }

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (G?.state === 'play' && !locked) { G.state = 'paused'; pauseAudio(); $('pause').classList.remove('hidden'); }
  else if (G?.state === 'paused' && locked) { G.state = 'play'; resumeAudio(); $('pause').classList.add('hidden'); }
});
$('pause').addEventListener('click', lock);

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function campHit(e) {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  camera.updateMatrixWorld(); ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(G.items.filter((i) => i.userData.hit).map((i) => i.userData.hit), false);
  return hits.length ? G.items.find((i) => i.userData.hit === hits[0].object) : null;
}
addEventListener('mousemove', (e) => {
  if (G?.state === 'camp') { G.hover = campHit(e); document.body.style.cursor = G.hover ? 'pointer' : 'default'; }
  else if (G?.state === 'play' && document.pointerLockElement) {
    const k = 0.0022 * (camera.fov / 70);
    player.yaw -= e.movementX * k;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * k, -1.3, 1.3);
  }
});
addEventListener('mousedown', (e) => {
  if (!G) return;
  if (G.state === 'camp') { if (e.button === 0) { document.body.style.cursor = 'default'; campHit(e)?.userData.onClick(); } return; }
  if (G.state !== 'play') return;
  if (!document.pointerLockElement) lock();
  if (e.button === 0) shoot();
  if (e.button === 2) stab();
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (G?.state !== 'play' || e.repeat) return;
  const w = G.weapon;
  if (e.code === 'KeyV') G.scope = !G.scope;
  if (e.code === 'KeyB') { const err = w.prime(); if (err) say(err); else { G.work = 0.5; sfx.bolt(); } }
  if (e.code === 'KeyR') { const err = w.reload(); if (err) say(err); else { G.work = 1; sfx.reload(); say('Reloaded. Press B to chamber a round'); } }
  if (e.code === 'KeyC') { if (G.night) say('Too dark to crawl out here'); else { player.crawl = !player.crawl; sfx.step(true); say(player.crawl ? 'Crawling' : 'Standing'); } }
  if (e.code === 'KeyE' && G.canFlee) finish(true, 'You slipped away while they fought each other.');
});

// distance along the ray to the nearest tree trunk, so trunks block shots
function blocked(origin, dir, max) {
  const h = Math.hypot(dir.x, dir.z), dx = dir.x / h, dz = dir.z / h;
  let best = max;
  for (const t of G.world.trunks) {
    const ox = t.x - origin.x, oz = t.z - origin.z, along = ox * dx + oz * dz;
    if (along < 0 || Math.abs(ox * dz - oz * dx) > t.r) continue;
    best = Math.min(best, along / h);
  }
  return best;
}
function rayAnimal(origin, dir) {
  const r = new THREE.Ray(origin, dir), tmp = new THREE.Vector3();
  let best = null, dist = blocked(origin, dir, 220);
  for (const a of G.animals) {
    if (a.dead) continue;
    for (const s of a.spheres()) if (r.intersectSphere(s, tmp) && tmp.distanceTo(origin) < dist) { dist = tmp.distanceTo(origin); best = a; }
  }
  return best && { animal: best, dist };
}

function shoot() {
  const r = G.weapon.fire();
  if (r.error) { sfx.click(); say(r.error); return; }
  sfx.shot(G.weapon.kind !== 'colt');
  G.recoil = 1; G.muzzle.intensity = 90;
  camera.updateMatrixWorld();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const fwd = camera.getWorldDirection(new THREE.Vector3());

  const hits = new Map(); // animal -> {n, dist}
  const add = (h) => { if (h) { const e = hits.get(h.animal) || { n: 0, dist: h.dist }; e.n++; hits.set(h.animal, e); } };
  if (r.shell === 'buck') {
    // 9 pellets: tight up close, wide far away
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.785, s = i === 8 ? 0 : 0.035 * (0.5 + Math.random() * 0.5);
      add(rayAnimal(origin, fwd.clone().addScaledVector(right, Math.cos(a) * s).addScaledVector(up, Math.sin(a) * s).normalize()));
    }
  } else add(rayAnimal(origin, fwd));

  for (const [a, h] of hits) damage(a, r.shell, h);
  if (!G.night) G.animals.forEach((a) => { a.scared = 6; });
  if (G.state === 'play' && G.weapon.empty) G.outT = 2.5;
}

function damage(a, shell, { n, dist }) {
  let dmg;
  if (!G.night) dmg = G.weapon.kind === 'colt' || a.kind !== 'deer' ? a.s.hp : 1;
  else {
    const close = shell === 'buck' && dist < 9 && n >= 4;
    if (a.kind === 'bear' && !a.shotOnce) { a.shotOnce = true; sfx.roar(a.pos); say('The bear did not even flinch'); return; }
    if (a.kind === 'tiger') dmg = shell === 'slug' || close ? 1 : 0;
    else dmg = shell === 'slug' || close ? 1 : dist < 20 ? n / 18 : 0;
    G.fighting = false; G.fightCooldown = 15;
  }
  a.hp -= dmg;
  if (a.hp <= 0.001) {
    a.kill(); G.kills++; say(`${a.kind[0].toUpperCase() + a.kind.slice(1)} down`);
    if (G.kills >= G.goal) G.winT = 1.6;
  } else if (dmg > 0) { a.scared = G.night ? 2 : 8; say('Hit'); }
  else { a.scared = 1.5; say('Too far for buckshot to stop it'); }
}

function stab() {
  if (G.pick.attach !== 'bayonet' || G.stabT > 0) return;
  G.stabT = 0.5;
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  const h = rayAnimal(camera.position, fwd);
  if (h && h.dist < 3.2) { h.animal.scared = 2.5; (h.animal.kind === 'bear' ? sfx.roar : sfx.snarl)(h.animal.pos); say(`You drove the ${h.animal.kind} back`); G.stabUsed = true; }
}

function startScare(a) {
  G.state = 'scare'; G.canFlee = false; G.scope = false;
  G.scare = { a, t: 0, hit: false, pitch: player.pitch, eye: player.eye, gun: G.gun.position.clone() };
  stopAmbient(); sfx.scream(a.kind); a.openMouth();
  $('hud').classList.add('hidden');
  G.gun.visible = true;
  camera.fov = 70; camera.updateProjectionMatrix();
  a.obj.rotation.order = 'YXZ';
  const fill = new THREE.PointLight(0x9fb4e0, 8, 6); fill.position.set(-0.9, 0.2, 0.2); camera.add(fill);
}
// the animal hits you, you land on your back with the gun thrown skyward, and it stands over you
function updateScare(dt) {
  const s = G.scare, a = s.a, t = (s.t += dt);
  const smooth = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const charge = Math.min(1, t / 0.28), fall = smooth((t - 0.28) / 0.6), loom = smooth((t - 0.7) / 0.9);
  if (!s.hit && t >= 0.28) { s.hit = true; sfx.slam(); }
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const ground = player.pos.y;
  G.muzzle.intensity = 0;
  const shake = s.hit ? 0.07 * Math.max(0, 1 - (t - 0.28) / 0.8) : 0.01;
  const bounce = Math.sin(Math.min(1, Math.max(0, (t - 0.88) / 0.25)) * Math.PI) * 0.07;
  camera.position.set(player.pos.x - fx * fall * 0.7, ground + s.eye + (0.32 - s.eye) * fall * fall + bounce, player.pos.z - fz * fall * 0.7);
  camera.rotation.set(s.pitch + (1.12 - s.pitch) * fall + (Math.random() - 0.5) * shake, player.yaw + (Math.random() - 0.5) * shake, -0.22 * fall + (Math.random() - 0.5) * shake);

  // gun is flung up and settles pointing at the sky
  const kick = Math.sin(Math.min(1, Math.max(0, (t - 0.28) / 0.7)) * Math.PI);
  G.gun.position.set(s.gun.x + 0.06 * fall, s.gun.y + 0.1 * kick - 0.02 * fall, s.gun.z - 0.06 * fall);
  G.gun.rotation.set(0.75 * kick + 0.28 * fall, 0.16 * fall, -0.5 * fall);

  // the animal: rushes in low, then rears over you
  const head = a.kind === 'bear' ? [1.3, 1.25] : [1.05, 1.35];
  const rear = 0.1 - 0.5 * fall;                                         // head comes down at you
  const hy = head[0] * Math.cos(rear) + head[1] * Math.sin(rear), hz = head[1] * Math.cos(rear) - head[0] * Math.sin(rear);
  const dist = 3.6 - 2.6 * charge * charge - 0.15 * loom;                 // head distance from where you stood
  const headY = 1.25 + 0.5 * fall - 0.25 * loom + Math.sin(t * 23) * 0.02;
  a.obj.rotation.set(-rear, player.yaw + Math.sin(t * 19) * 0.05 * fall, Math.sin(t * 27) * 0.02);
  const side = 0.22 * fall;                                             // left of the gun
  a.pos.set(player.pos.x + fx * (dist - 0.7 * fall + hz) + fz * side, ground + headY - hy, player.pos.z + fz * (dist - 0.7 * fall + hz) - fx * side);
  // downloaded models rear up with their own attack animation, so keep their feet on the ground
  if (!a.legs) {
    const away = dist - 0.7 * fall + 1.15 * Math.max(fall, 1 - charge);
    a.obj.rotation.set(0, player.yaw, 0);
    a.pos.set(player.pos.x + fx * away + fz * side, ground, player.pos.z + fz * away - fx * side);
  }
  a.obj.userData.mixer?.update(dt);

  if (G.flash) {
    G.flash.target.position.set(0, 7 * fall, -12);                        // the beam swings up with the gun
    G.flash.intensity = G.flash.userData.base * (t > 1.7 ? 0 : (0.6 + Math.random() * 0.3) * Math.pow(1 - fall, 2) * 0.35);
  }
  if (t > 2.3) finish(false, a.kind === 'bear' ? 'The bear got you.' : 'The tiger got you.', a.kind);
}
function flicker(dt) {
  if (!G.flash) return;
  G.nextFlicker = (G.nextFlicker ?? 3) - dt;
  let f = 0.93 + Math.random() * 0.07;
  if (G.nextFlicker < 0) {
    f = Math.random() < 0.45 ? 0.04 : 0.3 + Math.random() * 0.6;
    if (G.nextFlicker < -(G.burst ||= 0.15 + Math.random() * 0.45)) { G.nextFlicker = 1.5 + Math.random() * 5; G.burst = 0; }
  }
  G.flash.intensity = G.flash.userData.base * f;
}

function finish(won, text, mauledBy) {
  G.state = 'over'; G.canFlee = false; stopAmbient();
  if (mauledBy) { $('end').classList.add('mauled'); $('end').insertAdjacentHTML('afterbegin', marks(mauledBy)); }
  document.exitPointerLock?.();
  $('fade').style.opacity = mauledBy ? 1 : 0.7;
  setTimeout(() => {
    $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
    $('endTitle').textContent = won ? `Well done, ${playerName}` : `Hunt over, ${playerName}`;
    $('endText').textContent = text; $('end').classList.remove('hidden');
  }, mauledBy ? 150 : 900);
}

function update(dt) {
  G.time += dt;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  player.moving = !!(f || s);
  if (player.moving) {
    const v = (player.crawl ? 1.3 : G.scope ? 1.8 : 4.6) * dt / Math.hypot(f, s);
    let x = player.pos.x + (fx * f - fz * s) * v, z = player.pos.z + (fz * f + fx * s) * v;
    for (const t of G.world.trunks) {
      const ex = x - t.x, ez = z - t.z, e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) { x = t.x + ex / e * min; z = t.z + ez / e * min; }
    }
    x = THREE.MathUtils.clamp(x, -BOUND, BOUND); z = THREE.MathUtils.clamp(z, -BOUND, BOUND);
    player.pos.set(x, height(x, z), z);
    if ((G.stepT -= dt) < 0) { sfx.step(player.crawl); G.stepT = player.crawl ? 0.7 : 0.45; }
  }
  player.eye += ((player.crawl ? 0.72 : 1.68) - player.eye) * Math.min(1, dt * 7);
  const bob = player.moving ? Math.sin(G.time * (player.crawl ? 6 : 11)) * 0.025 : 0;
  camera.position.set(player.pos.x, player.pos.y + player.eye + bob, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  camera.updateMatrixWorld();
  const look = camera.getWorldDirection(new THREE.Vector3());
  setListener(camera.position, look);

  if (G.night) {
    const [bear, tiger] = G.animals;
    const apart = bear.pos.distanceTo(tiger.pos);
    G.fightCooldown -= dt;
    if (!G.fighting && !bear.dead && !tiger.dead && apart < 6 && G.fightCooldown < 0 && Math.min(bear.pos.distanceTo(player.pos), tiger.pos.distanceTo(player.pos)) > 8) { G.fighting = true; G.fightT = 16; }
    if (G.fighting && (G.fightT -= dt) < 0) { G.fighting = false; G.fightCooldown = 20; bear.timer = tiger.timer = 8; bear.prey = tiger.prey = 'player'; bear.scared = 1.5; }
    // "found them" = you are looking at the fight from within 28 m
    G.canFlee = false;
    if (G.fighting) {
      const mid = bear.pos.clone().lerp(tiger.pos, 0.5).add(new THREE.Vector3(0, 1, 0)).sub(camera.position);
      const d = mid.length();
      G.canFlee = d < 28 && mid.normalize().dot(look) > 0.75 && blocked(camera.position, mid, d) >= d - 1;
    }
    for (const a of G.animals) {
      const other = a === bear ? tiger : bear;
      if (a.updateHunter(dt, player, other, G, G.world.trunks) && G.state === 'play') {
        return startScare(a);
      }
    }
    flicker(dt);
  } else {
    G.animals.forEach((a) => a.updatePrey(dt, player, G.world.trunks));
    const { sun, sunDir } = G.scene.userData;
    G.scene.userData.flare.position.copy(sunDir).multiplyScalar(1000).add(camera.position);
    sun.target.position.copy(player.pos); sun.position.copy(player.pos).addScaledVector(sunDir, 80);
  }
  $('prompt').textContent = G.canFlee ? 'They are fighting each other. Press E to run away' : '';

  // gun animation
  G.recoil = Math.max(0, G.recoil - dt * 4); G.work = Math.max(0, G.work - dt); G.stabT = Math.max(0, G.stabT - dt);
  G.muzzle.intensity = Math.max(0, G.muzzle.intensity - dt * 900);
  const gun = G.gun, w = G.weapon;
  gun.position.copy(G.rest);
  gun.position.z += G.recoil * 0.12 - Math.sin(G.stabT / 0.5 * Math.PI) * 0.45;
  gun.rotation.set(G.recoil * (w.kind === 'colt' ? 0.5 : 0.16) - Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.12, 0, G.work > 0 ? Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.25 : 0);
  const bolt = gun.getObjectByName('bolt'), ham = gun.getObjectByName('hammer'), cyl = gun.getObjectByName('cylinder');
  if (bolt) bolt.position.z = Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.09;
  if (ham) ham.rotation.x = w.ready ? 0.7 : 0;
  if (cyl) cyl.rotation.z = -(6 - w.mag + (w.ready ? 0 : -1)) * Math.PI / 3;

  const scoped = G.scope && w.kind === 'remington';
  const fov = G.scope ? (scoped ? 16 : 45) : 70;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix();
  if (G.scope && !scoped) gun.position.set(0, w.kind === 'colt' ? -0.075 : -0.08, G.rest.z + G.recoil * 0.1);
  gun.visible = !scoped;
  $('scope').classList.toggle('hidden', !scoped);
  $('crosshair').classList.toggle('hidden', scoped);

  const target = G.night ? `Survive. Predators down: ${G.kills}/2` : `${G.pick.animal}: ${G.kills}/${G.goal}`;
  $('objective').textContent = `${playerName} · ${target}`;
  $('ammo').textContent = w.label();
  if (G.msgT > 0 && (G.msgT -= dt) <= 0) $('msg').textContent = '';
  if (G.winT && (G.winT -= dt) <= 0) finish(true, G.night ? 'You survived the night.' : `You got your ${G.goal === 1 ? G.pick.animal : G.goal + ' ' + G.pick.animal + 's'}.`);
  else if (!G.winT && G.outT && (G.outT -= dt) <= 0) finish(false, 'You ran out of ammunition.');
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!G || window.__hold) return;
  if (G.state === 'play') { update(dt); G.world.wind.value += dt; }
  else if (G.state === 'camp') G.items.forEach((i) => { const t = G.hover === i ? 0.07 : 0; if (i.userData.obj) i.userData.obj.position.y += (t - i.userData.obj.position.y) * 0.2; });
  else if (G.state === 'scare') updateScare(dt);
  renderer.render(G.scene, camera);
});
window.__game = { get G() { return G; }, player, camera, update, updateScare, startScare, render: () => renderer.render(G.scene, camera) };
