import * as THREE from 'three';
import { loadModels } from './assets.js';
import { buildWorld, height, BOUND, wrapD } from './world.js';
import { createTutorial } from './tutorial.js';
import { makeCamp } from './camp.js';
import { skyLight, makeRays } from './effects.js';
import { Bullets, groundHit } from './ballistics.js';
import { Animal } from './animals.js';
import { makeGun, muzzleFlare, Weapon } from './weapons.js';
import { startRifle, playRifle } from './rifle.js';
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
const rays = makeRays(renderer);
function draw() {
  renderer.render(G.scene, camera);
  if (G.world && G.scene === G.world.scene && !G.night) rays(G.scene, camera);
}
function shine(root, amount, map = envMap) {
  root.traverse((o) => { if (o.material?.metalness > 0.3) { o.material.envMap = map; o.material.envMapIntensity = amount; o.material.needsUpdate = true; } });
}
const loaded = loadModels();
// version tag, so you can tell which build is live
const VERSION = 'Version 31';
document.getElementById('menu').insertAdjacentHTML('beforeend', `<p class="small">${VERSION}</p><p class="small">Bear model by WildMesh 3D, CC BY 4.0</p><p class="small">Siberian tiger by Animal Animator (animalanimator.com), CC BY 4.0, simplified</p><p class="small">Kar98k model by ARIA, CC BY 4.0</p><p class="small">Colt revolver model by Dan (solidmodelsproject), CC BY 4.0, textures resized</p>`);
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
$('tutorial').addEventListener('click', async () => {
  initAudio(); await loaded;
  $('menu').classList.add('hidden');
  startTutorial();
});
$('again').addEventListener('click', () => location.reload());

/* ---------- Camp: choose gear by clicking real objects (see camp.js) ---------- */
function startCamp(mode) {
  const camp = makeCamp(mode, { camera, shine, hint, name: playerName, onDone: (pick) => { G.pick = pick; startHunt(); } });
  G = { state: 'camp', mode, scene: camp.scene, camp };
}
function hint(t) { $('hint').textContent = t; $('hint').classList.toggle('hidden', !t); }

/* ---------- Tutorial: an open field and one step at a time (see tutorial.js) ---------- */
const can = (what) => !G.allow || G.allow.has(what);
function startTutorial() {
  G = { mode: 'day', pick: { gun: 'remington' } };
  const enterField = (night) => {
    const world = buildWorld(night, true);
    // a little extra moonlight so the lesson can be seen
    if (night) world.scene.add(new THREE.HemisphereLight(0x8aa4d8, 0x2a3440, 1.5));
    Object.assign(G, { world, scene: world.scene, night, animals: [] });
    bullets = new Bullets();
    stopAmbient(); startAmbient(night);
    renderer.toneMappingExposure = night ? 0.8 : 0.55;
  };
  const hold = (gun, attach) => {
    G.pick = { gun, attach };
    Object.assign(G, equip(G.world, G.night, G.pick), { weapon: new Weapon(gun, Array(6).fill('buck')), act: null, work: 0, recoil: 0, shake: 0, flareT: 0 });
  };
  Object.assign(G, { kills: 0, goal: Infinity, time: 0, scope: false, msgT: 0, stepT: 0, cricketT: 1, stabT: 0, stabUsed: false, beatT: 1, surge: 0, fear: 0 });
  player.pos.set(0, height(0, 0), 0); player.yaw = 0; player.pitch = 0; player.crawl = false; player.sprint = false; player.eye = 1.68;
  camera.fov = 70; camera.updateProjectionMatrix();
  enterField(false);
  hold('remington');
  G.tutorial = createTutorial({
    G, player, equip: hold, night: () => { enterField(true); player.crawl = false; player.sprint = false; },
    ammo: (mag, spare = 0) => { Object.assign(G.weapon, { mag, spare, ready: true }); },
    stand: (kind, dist, turn) => {
      G.animals.forEach((a) => G.scene.remove(a.obj));
      player.pos.y = height(0, 0);
      const a = new Animal(kind, G.scene, 0, dist);
      a.obj.rotation.y = turn;
      G.animals = [a];
      return a;
    },
  });
  $('msg').textContent = ''; $('hud').classList.remove('hidden');
  G.state = 'play';
  G.tutorial.start();
  lock();
}

/* ---------- Hunt ---------- */
function randomSpot(min, max) {
  const a = Math.random() * 6.28, r = min + Math.random() * (max - min);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// put a gun (and at night its knife or flashlight) in your hands
function equip(world, night, pick) {
  camera.clear();
  const gun = makeGun(pick.gun, pick.attach);
  const rest = pick.gun === 'colt' ? new THREE.Vector3(0.14, -0.115, -0.43) : new THREE.Vector3(0.19, -0.19, -0.46);
  gun.position.copy(rest);
  let flare = null;
  if (night) { flare = muzzleFlare(); flare.position.copy(gun.userData.muzzle); flare.position.z -= 0.04; gun.add(flare); }
  shine(gun, night ? 0.04 : 0.9, night ? envMap : skyLight(renderer, world.scene));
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
  const muzzle = new THREE.PointLight(0xffb45a, 0, 25); muzzle.position.set(0.15, -0.1, -1.2); camera.add(muzzle);

  return { gun, rest, flash, muzzle, flare };
}

function startHunt() {
  const { mode, pick } = G;
  const night = mode === 'night';
  G.camp.dispose(); document.body.style.cursor = 'default'; hint('');
  const world = buildWorld(night);
  const gear = equip(world, night, pick);
  if (pick.attach === 'bayonet') { world.scene.fog.density = 0.035; world.scene.add(new THREE.HemisphereLight(0x52709f, 0x0a0d12, 0.35)); }

  bullets = new Bullets();
  player.pos.set(0, height(0, 0), 0); player.yaw = 0; player.pitch = 0; player.crawl = false; player.sprint = false; player.eye = 1.68;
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
    const count = { deer: 3, rabbit: 18, turkey: 16 }[pick.animal];
    for (let i = 0; i < count; i++) {
      if (pick.animal === 'deer') spawn('deer', i ? 30 : 24, i ? 60 : 30);
      else if (pick.animal === 'turkey' && i % 4) { // turkeys keep in small flocks
        const lead = animals[i - (i % 4)].pos;
        animals.push(new Animal('turkey', world.scene, lead.x + (Math.random() - 0.5) * 6, lead.z + (Math.random() - 0.5) * 6));
      } else spawn(pick.animal, i ? 16 : 18, i ? 85 : 22);
    }
    animals.forEach((a) => { a.endless = true; });
    if (pick.animal !== 'deer') animals[0].pos.set(2, height(2, -20), -20);
    else animals[0].pos.set(3, height(3, -30), -30);
  }

  Object.assign(G, {
    state: 'play', world, scene: world.scene, ...gear, flareT: 0, shake: 0, fear: 0, surge: 0, animals, night,
    weapon: new Weapon(pick.gun, pick.shells), goal: { deer: 1, rabbit: 2, turkey: 3 }[pick.animal] || 2,
    kills: 0, time: 0, scope: false, recoil: 0, work: 0, msgT: 0, stepT: 0, cricketT: 1,
    act: null, beatT: 1, stabT: 0, stabUsed: false,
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

addEventListener('mousemove', (e) => {
  if (G?.state === 'camp') document.body.style.cursor = G.camp.move(e) ? 'pointer' : 'default';
  else if (G?.state === 'play' && document.pointerLockElement && can('look')) {
    const k = 0.0022 * (camera.fov / 70);
    player.yaw -= e.movementX * k;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * k, -1.3, 1.3);
  }
});
addEventListener('mousedown', (e) => {
  if (!G) return;
  if (G.state === 'camp') { if (e.button === 0) { document.body.style.cursor = 'default'; G.camp.click(e); } return; }
  if (G.state !== 'play') return;
  if (!document.pointerLockElement) lock();
  if (e.button === 0 && can('fire')) shoot();
  if (e.button === 2 && can('stab')) stab();
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (G?.state !== 'play' || e.repeat) return;
  const w = G.weapon;
  G.tutorial?.key(e.code);
  if (e.code === 'KeyV' && can('scope')) G.scope = !G.scope;
  const rig = G.gun.userData.rifle;
  if (e.code === 'KeyB' && !G.act && can('prime')) {
    const err = w.prime();
    if (err) say(err);
    else if (rig) G.act = startRifle(rig, rig.open ? 'close' : 'cycle');
    else { G.work = 0.5; sfx.prime(w.kind); }
  }
  if (e.code === 'KeyR' && !G.act && can('reload')) {
    const err = w.reload();
    if (err) say(err);
    else {
      if (rig) G.act = startRifle(rig, 'reload'); else { G.work = 1; sfx.reload(); }
      say('Reloading. Press B to close the bolt');
    }
  }
  if (e.code === 'KeyC' && can('crawl')) { if (G.night) say('Too dark to crawl out here'); else { player.crawl = !player.crawl; if (player.crawl) player.sprint = false; sfx.step(true); say(player.crawl ? 'Crawling' : 'Standing'); } }
  if (e.code === 'KeyE' && !e.repeat && can('sprint')) {
    player.sprint = !player.sprint; if (player.sprint) player.crawl = false; say(player.sprint ? 'Sprinting' : 'Walking');
  }
});

// distance along the ray to the nearest tree trunk, so trunks block shots
function blocked(origin, dir, max) {
  const h = Math.hypot(dir.x, dir.z), dx = dir.x / h, dz = dir.z / h;
  let best = max;
  for (const t of G.world.trunks) {
    const ox = wrapD(t.x - origin.x), oz = wrapD(t.z - origin.z), along = ox * dx + oz * dz;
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

let bullets = new Bullets();
function shoot() {
  if (G.act) return; // hands are busy with the bolt
  const r = G.weapon.fire();
  if (r.error) { sfx.click(); say(r.error); return; }
  sfx.shot(G.weapon.kind);
  G.recoil = 1; G.shake = 1; G.muzzle.intensity = G.night ? 420 : 90;
  if (G.flare) { G.flareT = 0.09; G.flare.material.rotation = Math.random() * 6.28; }
  camera.updateMatrixWorld();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const fwd = camera.getWorldDirection(new THREE.Vector3());

  const hits = new Map(); // animal -> {n, dist}
  const tip = G.gun.userData.muzzle;
  const muzzle = camera.localToWorld(G.scope ? new THREE.Vector3(0, -0.06, -1) : tip ? tip.clone().add(G.rest) : new THREE.Vector3(0.14, -0.11, -1.1));
  const dirs = [];
  const add = (h, dir) => {
    dirs.push({ dir, animal: h?.animal, dist: h ? h.dist : groundHit(origin, dir) });
    if (h) { const e = hits.get(h.animal) || { n: 0, dist: h.dist }; e.n++; hits.set(h.animal, e); }
  };
  if (r.shell === 'buck') {
    // 9 pellets: tight up close, wide far away
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.785, s = i === 8 ? 0 : 0.035 * (0.5 + Math.random() * 0.5);
      const dir = fwd.clone().addScaledVector(right, Math.cos(a) * s).addScaledVector(up, Math.sin(a) * s).normalize();
      add(rayAnimal(origin, dir), dir);
    }
  } else add(rayAnimal(origin, fwd), fwd);

  const scene = G.scene, game = G, landed = new Set();
  bullets.muzzle(scene, muzzle, fwd);
  const round = r.shell === 'bullet' ? G.weapon.kind : r.shell;
  for (const { dir, animal, dist } of dirs) {
    const to = origin.clone().addScaledVector(dir, dist ?? 200);
    bullets.fire(scene, muzzle.clone(), to, (at) => {
      if (dist == null) return; // off into the sky
      bullets.puff(scene, at, animal ? 0xb9a88c : 0x8a7452, animal ? 4 : 7, animal ? 0.12 : 0.16, 0.6, animal ? 0.8 : 1.6);
      if (landed.has(animal || 'ground')) return; // pellets land together: one sound, one result
      landed.add(animal || 'ground');
      sfx.impact(at, !!animal);
      if (animal && !animal.dead && G === game) damage(animal, r.shell, hits.get(animal));
    }, round);
  }
  if (!G.night) G.animals.forEach((a) => { a.scared = 6; });
  if (G.state === 'play' && G.weapon.empty) G.outT = 3.5;
}

function fell(a) {
  a.kill(); G.kills++; say(`${a.kind[0].toUpperCase() + a.kind.slice(1)} down`);
  if (G.night) { G.surge = 6; G.fear = 0; G.beatT = Math.min(G.beatT, 0.25); }
  // at night, leave time to hear yourself breathe out before the end screen
  if (G.kills >= G.goal) G.winT = G.night ? 6.5 : 2.3;
}

function damage(a, shell, { n, dist }) {
  if (G.tutorial && G.night) return; // the practice bear just stands there
  let dmg;
  if (!G.night) dmg = G.weapon.kind === 'colt' || a.kind !== 'deer' ? a.s.hp : 1;
  else {
    const close = shell === 'buck' && dist < 9 && n >= 4;
    if (a.kind === 'bear' && !a.shotOnce) { a.shotOnce = true; a.enrage(); say('The bear did not even flinch'); return; }
    if (a.kind === 'tiger' && !a.roared) { a.roared = true; sfx.snarl(a.pos); }
    if (a.kind === 'tiger') dmg = shell === 'slug' || close ? 1 : 0;
    else dmg = shell === 'slug' || close ? 1 : dist < 20 ? n / 18 : 0;
  }
  a.hp -= dmg;
  if (a.hp <= 0.001) { fell(a);
  } else if (a.kind === 'bear' && G.night) { a.enrage(); if (dmg > 0) a.stagger = 0.7; say(dmg > 0 ? 'Hit' : 'Too far for buckshot to hurt it'); }
  else if (dmg > 0) { a.scared = G.night ? 2 : 8; say('Hit'); }
  else say('Too far for buckshot to hurt it');
}

function stab() {
  if (G.pick.attach !== 'bayonet' || G.stabT > 0) return;
  G.stabT = 0.5;
  // a forgiving swing: whatever is close and roughly where you are looking
  const fwd = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
  let best = null, near = 4.2;
  for (const a of G.animals) {
    const to = a.pos.clone().sub(camera.position).setY(0), d = to.length();
    if (!a.dead && d < near && to.normalize().dot(fwd) > 0.7) { best = a; near = d; }
  }
  if (!best) return;
  G.stabUsed = true;
  if (best.kind === 'tiger') { sfx.snarl(best.pos); fell(best); return; }
  best.scared = 2.5; say(G.tutorial ? 'Good stab' : 'You drove the bear back');
}

// two points of light where the beam finds the tiger's eyes
const eyeMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(240,255,200,1)'); r.addColorStop(0.3, 'rgba(190,255,110,0.8)'); r.addColorStop(1, 'rgba(120,200,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
function eyeshine(a) {
  if (a.kind !== 'tiger') return;
  if (!a.eyes) {
    const m = new THREE.SpriteMaterial({ map: eyeMap, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    a.eyes = [new THREE.Sprite(m), new THREE.Sprite(m)];
    a.eyes.forEach((e) => G.world.scene.add(e));
    a.sockets = [];
    a.obj.traverse((o) => { if (o.name.startsWith('DEF-head')) a.head = o; if (/^DEF-eye/.test(o.name)) a.sockets.push(o); });
  }
  const at = a.head ? a.head.getWorldPosition(new THREE.Vector3()) : a.obj.localToWorld(new THREE.Vector3(0, 1.1, 1.1));
  const toCam = camera.position.clone().sub(at), d = toCam.length();
  toCam.divideScalar(d);
  const face = new THREE.Vector3(Math.sin(a.obj.rotation.y), 0, Math.cos(a.obj.rotation.y));
  const look = camera.getWorldDirection(new THREE.Vector3());
  const on = !a.dead && player.beam && d > 5 && d < 40 && face.dot(toCam) > 0.5 && -look.dot(toCam) > 0.9
    && blocked(camera.position, toCam.clone().negate(), d) >= d - 1;
  const side = new THREE.Vector3(face.z, 0, -face.x);
  a.eyes.forEach((e, i) => {
    e.visible = on;
    // sit on the model's own eyeballs; the stand-in tiger has none, so guess from its head
    if (a.sockets.length === 2) a.sockets[i].getWorldPosition(e.position).addScaledVector(toCam, 0.07);
    else e.position.copy(at).addScaledVector(toCam, 0.45).addScaledVector(side, i ? 0.09 : -0.09);
    e.scale.setScalar(0.035 + d * 0.0022);
  });
}

// the red wash that closes in during an attack
const red = document.createElement('div');
red.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9;opacity:0';
document.body.appendChild(red);
function startScare(a) {
  G.state = 'scare'; G.scope = false;
  G.scare = { a, t: 0, stage: 0, pitch: player.pitch, eye: player.eye, gun: G.gun.position.clone() };
  stopAmbient(); sfx.scream(a.kind);
  $('hud').classList.add('hidden');
  G.gun.visible = true;
  camera.fov = 70; camera.updateProjectionMatrix();
  a.obj.rotation.order = 'YXZ';
  a.obj.traverse((o) => { o.frustumCulled = false; });
  const s = G.scare;
  // you whip round to face it
  s.yaw = player.yaw;
  player.yaw = Math.atan2(player.pos.x - a.pos.x, player.pos.z - a.pos.z);
  s.turn = Math.atan2(Math.sin(player.yaw - s.yaw), Math.cos(player.yaw - s.yaw));
  s.head = findBone(a.obj, /head(?!.*end)/i);
  // the tiger's mouth is modelled and its roar clip opens it; only the bear needs help
  s.jaw = a.kind === 'bear' ? findBone(a.obj, /jaw(?!.*end)/i) : null;
  if (s.head && s.jaw) dressMouth(a, s.head, s.jaw);
  // hard side light on the face
  s.fill = new THREE.PointLight(0xffd2b0, 0, 5); s.fill.position.set(-0.55, 0.12, -0.2); camera.add(s.fill);
  $('fade').style.transition = 'none';
}
// The tiger's roar clip just holds its mouth open, so the jaw is worked by hand:
// [seconds, how far open] - snarl, gape, snap shut, bite, and one last roar.
const BITES = [[0, 0.1], [0.28, 0.2], [0.55, 1], [0.74, 1], [0.86, 0.1], [1.0, 0.95], [1.22, 0.25], [1.45, 1], [1.68, 0.2], [1.95, 0.6], [2.2, 1.1], [3.5, 0.85]];
function biteRig(a) {
  const jaw = findBone(a.obj, /jaw(?!.*end)/i), clip = a.obj.userData.actions?.attack?.getClip();
  const track = jaw && clip?.tracks.find((k) => k.name === `${jaw.name}.quaternion`);
  if (!track) return null;
  const at = (time) => new THREE.Quaternion().fromArray(Array.from(track.createInterpolant().evaluate(time)));
  return { jaw, shut: at(0), open: at(1.2) };
}
function bite(rig, t) {
  let i = 1;
  while (i < BITES.length - 1 && BITES[i][0] < t) i++;
  const [t0, v0] = BITES[i - 1], [t1, v1] = BITES[i];
  const k = THREE.MathUtils.smoothstep(t, t0, t1);
  rig.jaw.quaternion.slerpQuaternions(rig.shut, rig.open, v0 + (v1 - v0) * k);
}
// adds fangs and darkens the inside of the mouth, which the downloaded model leaves bare
function dressMouth(a, head, jaw) {
  a.obj.position.set(0, 0, 0); a.obj.rotation.set(0, 0, 0);
  a.play('idle'); a.obj.userData.mixer?.update(0.3); a.obj.updateMatrixWorld(true);
  const n = new THREE.Vector3();
  a.obj.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const { skinIndex, skinWeight, normal, position } = m.geometry.attributes;
    const colour = new Float32Array(position.count * 3).fill(1);
    let found = false;
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (/jaw|tongue/i.test(m.skeleton.bones[skinIndex.getComponent(i, c)].name)) w += skinWeight.getComponent(i, c);
      n.fromBufferAttribute(normal, i); m.applyBoneTransform(i, n.add(new THREE.Vector3().fromBufferAttribute(position, i)));
      n.sub(m.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(position, i))).transformDirection(m.matrixWorld);
      if (w > 0.15 && n.y > 0.1) { colour.set([0.16, 0.025, 0.02], i * 3); found = true; }
    }
    if (!found) return;
    m.geometry = m.geometry.clone(); m.geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    m.material = m.material.clone(); m.material.vertexColors = true;
  });
  const enamel = new THREE.MeshStandardMaterial({ color: 0xd9ceb0, roughness: 0.35 });
  const at = head.getWorldPosition(new THREE.Vector3());
  const tooth = (bone, x, y, z, length, down) => {
    const t = new THREE.Mesh(new THREE.ConeGeometry(length * 0.19, length * 0.8, 8), enamel);
    t.position.set(at.x + x, at.y + y, at.z + z - 0.012); t.rotation.x = down ? Math.PI : 0;
    a.obj.parent.add(t); t.updateMatrixWorld(true); bone.attach(t);
  };
  for (const side of [-1, 1]) {
    tooth(head, side * 0.048, -0.3, 0.35, 0.07, true);
    tooth(jaw, side * 0.04, -0.272, 0.32, 0.055, false);
  }
  for (const x of [-0.024, -0.008, 0.008, 0.024]) { tooth(head, x, -0.29, 0.375, 0.022, true); tooth(jaw, x, -0.285, 0.35, 0.018, false); }
}
function findBone(root, re) {
  let found = null;
  root.traverse((o) => { if (!found && o.isBone && re.test(o.name)) found = o; });
  return found;
}
// move a downloaded model so that its head sits exactly at the target point
const headAt = new THREE.Vector3();
function placeHead(a, head, target) {
  a.obj.position.copy(a.pos);
  a.obj.updateMatrixWorld(true);
  head.getWorldPosition(headAt);
  a.pos.add(target).sub(headAt);
  a.obj.position.copy(a.pos);
}
// its face, then you are on your back
function updateScare(dt) {
  const s = G.scare, a = s.a, t = (s.t += dt);
  const smooth = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const RUSH = 0.18, HIT = 0.95, LUNGE = 2.15, END = 2.45;
  if (s.stage === 0) {
    s.stage = 2; a.play('idle');
    if (a.kind === 'tiger' && s.head) { a.play('run'); s.bite = biteRig(a); } // it gallops in first
    // where its head is right now, so it charges from there
    a.obj.updateMatrixWorld(true);
    s.from = s.head ? s.head.getWorldPosition(new THREE.Vector3()) : a.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
  }
  if (s.stage === 2 && t >= HIT) { s.stage = 3; sfx.slam(); a.openMouth(); }
  
  const fall = smooth((t - HIT) / 0.5), lunge = smooth((t - LUNGE) / (END - LUNGE));
  const inFace = t < HIT;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const ground = player.pos.y;
  G.muzzle.intensity = 0;

  // once it hits you: red creeps in from the edges with your pulse, floods the screen, then sinks to black
  if (t >= HIT) {
    const flash = 0.45 * Math.max(0, 1 - (t - HIT) / 0.35);
    const build = smooth((t - HIT) / (LUNGE - HIT)), flood = smooth((t - LUNGE) / (END - LUNGE)), dark = smooth((t - END) / 0.9);
    const pulse = 0.1 * Math.max(0, Math.sin((t - HIT) * 11));
    const centre = Math.min(1, flash + 0.2 * build + 0.8 * flood), edge = Math.min(1, 0.35 + 0.55 * build + pulse + flood);
    const shade = (r) => `rgb(${Math.round(r * (1 - dark))} 0 0 / `;
    red.style.background = `radial-gradient(ellipse at center, ${shade(135)}${Math.max(centre, dark)}) 15%, ${shade(70)}${Math.max(edge, dark)}) 90%)`;
    red.style.opacity = 1;
  }

  const tiger = a.kind === 'tiger' && !!s.head;
  const shake = inFace ? 0.05 : t >= HIT ? 0.08 * Math.max(0.15, 1 - (t - HIT) / 0.8) : 0;
  // the tiger's attack rolls smoothly; the bear's judders frame by frame
  let wave = 0;
  const jitter = () => (tiger ? (Math.sin(t * 23 + ++wave * 2.1) * 0.6 + Math.sin(t * 37 + wave * 4.3) * 0.4) * shake * (inFace ? 0.3 : 0.5) * smooth(t / 0.5) : (Math.random() - 0.5) * shake);
  camera.position.set(player.pos.x - fx * fall * 0.7, ground + s.eye + (0.32 - s.eye) * fall * fall, player.pos.z - fz * fall * 0.7);
  const whip = smooth(t / 0.12), level = s.pitch * (1 - whip);
  camera.rotation.set(level + (1.02 - level) * fall + jitter(), s.yaw + s.turn * whip + jitter(), -0.22 * fall + jitter());
  camera.updateMatrixWorld();

  // gun is out of sight for the face, then flung up at the sky
  const kick = Math.sin(Math.min(1, Math.max(0, (t - HIT) / 0.7)) * Math.PI);
  G.gun.visible = t < 0.1 || t >= HIT;
  G.gun.position.set(s.gun.x + 0.06 * fall, s.gun.y + 0.1 * kick - 0.02 * fall, s.gun.z - 0.06 * fall);
  G.gun.rotation.set(0.75 * kick + 0.28 * fall, 0.16 * fall, -0.5 * fall);

  if (s.stage >= 2) {
    // where its head is, measured from your eyes: distance ahead, height, sideways
    const near = smooth(t / RUSH), creep = smooth((t - RUSH) / 0.7);
    let ahead = 0.78 - 0.12 * creep, up = 0.02, side = 0;
    if (t >= HIT) {
      ahead = 0.75 + 0.15 * fall - 0.55 * lunge;
      up = 0.02 + 0.85 * fall - 0.08 * smooth((t - HIT - 0.6) / 0.6) - 0.2 * lunge;
      side = 0.18 * fall * (1 - lunge);
    }
    // the tiger's muzzle hangs well below its skull, so hold its head a bit higher and further off
    if (tiger) {
      up += 0.17 + 0.12 * fall; ahead += 0.14 * (1 - lunge);
      if (inFace) { // a bounding charge from a few metres out, slowing as it gets to your face
        const charge = 1 - (1 - Math.min(1, t / 0.6)) ** 2;
        ahead = 3.1 - 2.2 * charge - 0.1 * smooth((t - 0.6) / 0.35);
        up = -0.55 + 0.74 * charge + Math.sin(charge * Math.PI) * 0.16;
      }
      if (t >= 0.3 && !s.roaring) { s.roaring = true; a.play('attack'); const roar = a.obj.userData.actions.attack; if (roar) roar.time = 1; }
    }
    const eye = camera.position;
    const target = new THREE.Vector3(eye.x + fx * ahead + fz * side + jitter(), eye.y + up + jitter(), eye.z + fz * ahead - fx * side + jitter());
    if (t < RUSH && !tiger) target.lerpVectors(s.from, target.clone(), near);
    const open = inFace ? 0.35 + 0.2 * near + Math.sin(t * 46) * 0.06 : 0; // the attack clip moves its own jaw
    if (tiger) { // rears its head up as it arrives, then thrashes it side to side
      const wild = smooth((t - 0.5) / 0.4);
      a.obj.rotation.set(inFace ? -0.3 * smooth((t - 0.2) / 0.4) : 0, player.yaw + Math.sin(t * 8.5) * 0.09 * wild, Math.sin(t * 6.3 + 1) * 0.11 * wild);
    } else a.obj.rotation.set(inFace && s.head ? -0.3 : 0, player.yaw + Math.sin(t * 31) * 0.06, Math.sin(t * 37) * 0.05);
    if (s.head) {
      if (s.jaw && s.jawRest) s.jaw.quaternion.copy(s.jawRest);
      a.obj.userData.mixer?.update(dt);
      if (s.jaw) { (s.jawRest ||= new THREE.Quaternion()).copy(s.jaw.quaternion); s.jaw.rotateZ(open); }
      if (s.bite) bite(s.bite, t);
      placeHead(a, s.head, target);
    } else {
      // stand-in models: offsets of the head from the feet
      const h = a.kind === 'bear' ? [1.3, 1.25] : [1.05, 1.35];
      a.pos.set(target.x + fx * h[1], target.y - h[0], target.z + fz * h[1]);
      a.obj.userData.mixer?.update(dt);
    }
  }

  s.fill.intensity = inFace ? 2.2 + Math.random() * 2.5 : t >= HIT && t < END + 0.5 ? 1.2 + Math.random() : 0;
  if (G.flash) {
    G.flash.target.position.set(0, 7 * fall, -12);
    const strobe = Math.random() < 0.18 ? 0.01 : 0.05 + Math.random() * 0.03;
    G.flash.intensity = G.flash.userData.base * (inFace ? strobe : strobe * 0.6);
  }
  if (t > END + 1) finish(false, a.kind === 'bear' ? 'The bear got you.' : 'The tiger got you.', a.kind);
}
// the sun's flare and shadows travel with you
function sunlight() {
  const { sun, sunDir, flare } = G.scene.userData;
  flare.position.copy(sunDir).multiplyScalar(1000).add(camera.position);
  sun.target.position.copy(player.pos); sun.position.copy(player.pos).addScaledVector(sunDir, 80);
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
  if (mauledBy) { $('fade').style.transition = 'none'; red.style.opacity = 0; }
  G.state = 'over'; stopAmbient();
  if (mauledBy) { $('end').classList.add('mauled'); $('end').insertAdjacentHTML('afterbegin', marks(mauledBy)); }
  document.exitPointerLock?.();
  $('fade').style.opacity = mauledBy ? 1 : 0.7;
  setTimeout(() => {
    $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
    $('endTitle').textContent = won ? `Well done, ${playerName}` : `Hunt over, ${playerName}`;
    $('endText').textContent = text; $('end').classList.remove('hidden');
  }, mauledBy ? 150 : 900);
}

// Night only. It never stops, races when you can see a predator, and after a kill
// pounds even harder for a moment before you let out your breath and it settles.
function heartbeat(dt, look) {
  let target = 0;
  for (const a of G.animals) {
    if (a.dead) continue;
    const to = a.pos.clone().setY(a.pos.y + 0.8).sub(camera.position), d = to.length();
    to.divideScalar(d);
    const facing = to.dot(look);
    // close enough to make out in the dark, or caught in the flashlight
    const visible = facing > 0.65 && (d < 14 || (player.beam && facing > 0.88 && d < 36)) && blocked(camera.position, to, d) >= d - 1;
    if (visible) target = Math.max(target, 0.6 + 0.4 * THREE.MathUtils.clamp((30 - d) / 24, 0, 1));
  }
  // jumps quickly on a sighting, and takes a few seconds to calm down once it is out of sight
  G.fear = target > G.fear ? Math.min(target, G.fear + dt * 2.5) : Math.max(target, G.fear - dt / 4);
  let rush = 0;
  if (G.surge > 0) {
    const before = G.surge;
    G.surge -= dt;
    rush = THREE.MathUtils.clamp(G.surge / 3.5, 0, 1); // full for the first 2.5 s, then eases off
    // the sigh of relief only comes once both predators are down
    if (G.kills >= G.goal && before > 3.5 && G.surge <= 3.5) sfx.sigh();
  }
  if ((G.beatT -= dt) < 0) {
    sfx.heartbeat(0.5 + Math.max(G.fear, rush) * 0.8);
    G.beatT = THREE.MathUtils.lerp(1.1 - 0.65 * G.fear, 0.3, rush);
  }
}

function update(dt) {
  G.time += dt;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (!can('move')) f = s = 0;
  player.moving = !!(f || s);
  if (player.moving) {
    const v = (player.crawl ? 1.3 : G.scope ? 1.8 : player.sprint ? 7.2 : 4.6) * dt / Math.hypot(f, s);
    let x = player.pos.x + (fx * f - fz * s) * v, z = player.pos.z + (fz * f + fx * s) * v;
    for (const t of G.world.trunks) {
      const ex = wrapD(x - t.x), ez = wrapD(z - t.z), e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) { x += ex / e * (min - e); z += ez / e * (min - e); }
    }
    if (G.night) { x = THREE.MathUtils.clamp(x, -BOUND, BOUND); z = THREE.MathUtils.clamp(z, -BOUND, BOUND); }
    player.pos.set(x, height(x, z), z);
    if ((G.stepT -= dt) < 0) { sfx.step(player.crawl); G.stepT = player.crawl ? 0.7 : player.sprint ? 0.3 : 0.45; }
  }
  player.eye += ((player.crawl ? 0.72 : 1.68) - player.eye) * Math.min(1, dt * 7);
  const bob = player.moving ? Math.sin(G.time * (player.crawl ? 6 : player.sprint ? 15 : 11)) * (player.sprint ? 0.04 : 0.025) : 0;
  camera.position.set(player.pos.x, player.pos.y + player.eye + bob, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  camera.updateMatrixWorld();
  const look = camera.getWorldDirection(new THREE.Vector3());
  setListener(camera.position, look);
  G.world.follow(player.pos);
  G.world.mist(dt, camera, look, G.flash ? Math.min(1, G.flash.intensity / G.flash.userData.base) : 0);

  if (G.tutorial) {
    G.animals.forEach((a) => (a.dead ? a.updateDead(dt) : a.animate(dt, 0)));
    if (!G.night) sunlight();
    G.tutorial.tick(dt);
  } else if (G.night) {
    player.beam = !!G.flash && G.flash.intensity > G.flash.userData.base * 0.5;
    heartbeat(dt, look);
    player.knife = G.pick.attach === 'bayonet';
    for (const a of G.animals) {
      if (a.updateHunter(dt, player, G, G.world.trunks) && G.state === 'play') {
        return startScare(a);
      }
    }
    G.animals.forEach((a) => eyeshine(a));
    flicker(dt);
  } else {
    G.animals.forEach((a) => a.updatePrey(dt, player, G.world.trunks, G.animals));
    sunlight();
  }

  // gun animation
  bullets.update(dt, camera);
  G.recoil = Math.max(0, G.recoil - dt * 4); G.work = Math.max(0, G.work - dt); G.stabT = Math.max(0, G.stabT - dt);
  G.muzzle.intensity = Math.max(0, G.muzzle.intensity - dt * (G.night ? 3200 : 900));
  if (G.flare) {
    G.flare.visible = G.flareT > 0;
    G.flare.scale.setScalar(0.5 * (0.6 + 0.4 * Math.max(0, G.flareT / 0.09)));
    G.flareT -= dt;
  }
  const gun = G.gun, w = G.weapon;
  gun.position.copy(G.rest);
  gun.position.z += G.recoil * 0.12 - Math.sin(G.stabT / 0.5 * Math.PI) * 0.45;
  gun.rotation.set(G.recoil * (w.kind === 'colt' ? 0.5 : 0.16) - Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.12, 0, G.work > 0 ? Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.25 : 0);
  const bolt = gun.getObjectByName('bolt'), ham = gun.getObjectByName('hammer'), cyl = gun.getObjectByName('cylinder');
  if (bolt) bolt.position.z = Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.09;
  if (ham) ham.rotation.x = w.ready ? 0.7 : 0;
  if (cyl) cyl.rotation.z = -(6 - w.mag + (w.ready ? 0 : -1)) * Math.PI / 3;

  if (G.act) {
    // lower the scope so you can watch the bolt work
    const p = playRifle(gun.userData.rifle, G.act, dt, sfx.bolt);
    gun.position.x += p.x; gun.position.y += p.y; gun.position.z += p.z;
    gun.rotation.x += p.pitch; gun.rotation.y += p.yaw; gun.rotation.z += p.roll;
    if (G.act.t >= G.act.dur) G.act = null;
  }
  const rifle = w.kind === 'remington';
  const scoped = G.scope && rifle && !G.act;
  const fov = scoped ? 16 : G.scope && !rifle ? 45 : 70;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix();
  if (G.scope && !rifle) gun.position.set(0, w.kind === 'colt' ? -0.075 : -0.08, G.rest.z + G.recoil * 0.1);
  // the barrel rattles for a moment after each shot
  G.shake = Math.max(0, G.shake - dt * 2.8);
  if (G.shake > 0) {
    const k = G.shake * G.shake * (w.kind === 'shotgun' ? 1.5 : 1) * (G.scope ? 0.35 : 1), t = G.time;
    gun.position.x += Math.sin(t * 97) * 0.006 * k; gun.position.y += Math.sin(t * 131 + 1) * 0.005 * k;
    gun.rotation.x += Math.sin(t * 113 + 2) * 0.03 * k; gun.rotation.y += Math.sin(t * 89) * 0.022 * k; gun.rotation.z += Math.sin(t * 71) * 0.035 * k;
  }
  gun.visible = !scoped;
  $('scope').classList.toggle('hidden', !scoped);
  $('crosshair').classList.toggle('hidden', scoped);

  $('ammo').textContent = w.label();
  if (G.msgT > 0 && (G.msgT -= dt) <= 0) $('msg').textContent = '';
  if (G.tutorial) { $('objective').textContent = G.tutorial.progress; return; }
  const target = G.night ? `Survive. Predators down: ${G.kills}/2` : `${G.pick.animal}: ${G.kills}/${G.goal}`;
  $('objective').textContent = `${playerName} · ${target}`;
  if (G.winT && (G.winT -= dt) <= 0) finish(true, G.night ? 'You survived the night.' : `You got your ${G.goal === 1 ? G.pick.animal : G.goal + ' ' + G.pick.animal + 's'}.`);
  else if (!G.winT && G.outT && (G.outT -= dt) <= 0) finish(false, 'You ran out of ammunition.');
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!G || window.__hold) return;
  if (G.state === 'play') { update(dt); G.world.wind.value += dt; }
  else if (G.state === 'camp') G.camp.update(dt);
  else if (G.state === 'scare') updateScare(dt);
  draw();
});
window.__game = { get G() { return G; }, player, camera, update, updateScare, startScare, render: draw, bullets: () => bullets };
