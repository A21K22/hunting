import * as THREE from 'three';
import { loadModels } from './assets.js';
import { buildWorld, height, wrapD } from './world.js';
import { createTutorial } from './tutorial.js';
import { makeCamp } from './camp.js';
import { skyLight, makeRays } from './effects.js';
import { Bullets, groundHit } from './ballistics.js';
import { Animal } from './animals.js';
import { makeGun, muzzleFlare, Weapon } from './weapons.js';
import { startRifle, playRifle } from './rifle.js';
import { Mover } from './movement.js';
import { Score, Sparks, Pickups, popup, retrigger, COLOUR } from './arcade.js';
import { createMusic } from './music.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initAudio, setListener, sfx, startAmbient, stopAmbient, pauseAudio, resumeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
let sharpness = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(sharpness);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 5000);
camera.rotation.order = 'YXZ';
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

// reflections so gun metal doesn't render flat black
const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const rays = makeRays(renderer);
// the glow comes from here: anything brighter than white spills light around it
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
const scenePass = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.6, 0.9);
composer.addPass(scenePass); composer.addPass(bloom); composer.addPass(new OutputPass());
composer.setPixelRatio(sharpness);
function draw() {
  const wild = G.world && G.scene === G.world.scene;
  scenePass.scene = G.scene;
  bloom.strength = wild ? (G.night ? 0.7 : 0.42) : 0.25;
  composer.render();
  if (wild && !G.night) rays(G.scene, camera);
}
// on a slow machine, trade sharpness for frame rate
let slowT = 0;
function keepPace(real) {
  slowT = real > 0.024 ? slowT + real : Math.max(0, slowT - real * 2);
  if (slowT < 1.5 || sharpness <= 0.6) return;
  slowT = 0; sharpness = Math.max(0.6, sharpness * 0.8);
  renderer.setPixelRatio(sharpness); composer.setPixelRatio(sharpness);
}
function shine(root, amount, map = envMap) {
  root.traverse((o) => { if (o.material?.metalness > 0.3) { o.material.envMap = map; o.material.envMapIntensity = amount; o.material.needsUpdate = true; } });
}
const loaded = loadModels();
// version tag, so you can tell which build is live
const VERSION = 'Version 33 · Neon';
document.getElementById('menu').insertAdjacentHTML('beforeend', `<p class="small">${VERSION}<br>Bear model by WildMesh 3D, CC BY 4.0<br>Siberian tiger by Animal Animator (animalanimator.com), CC BY 4.0, simplified<br>Kar98k model by ARIA, CC BY 4.0<br>Colt revolver model by Dan (solidmodelsproject), CC BY 4.0, textures resized</p>`);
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
const player = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, moving: false, eye: 1.68 };
const mover = new Mover(player), music = createMusic();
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
$('home').addEventListener('click', () => location.reload());
$('again').addEventListener('click', () => { if (G?.state === 'over') startHunt(); });

/* ---------- Camp: choose gear by clicking real objects (see camp.js) ---------- */
function startCamp(mode) {
  const camp = makeCamp(mode, { camera, shine, hint, name: playerName, onDone: (pick) => { G.pick = pick; startHunt(); } });
  G = { state: 'camp', mode, scene: camp.scene, camp };
}
function hint(t) { $('hint').textContent = t; $('hint').classList.toggle('hidden', !t); }

/* ---------- Tutorial: an open stretch of dunes and one step at a time (see tutorial.js) ---------- */
const can = (what) => !G.allow || G.allow.has(what);
function startTutorial() {
  G = { mode: 'day', pick: { gun: 'remington' } };
  const enterField = (night) => {
    const world = buildWorld(night, true);
    Object.assign(G, { world, scene: world.scene, night, animals: [] });
    bullets.clear();
    G.sparks = new Sparks(world.scene); G.pickups = new Pickups(world.scene, () => {});
    stopAmbient(); startAmbient(night);
  };
  const hold = (gun, attach) => {
    G.pick = { gun, attach };
    Object.assign(G, equip(G.world, G.night, G.pick), freshHands(gun, Array(6).fill('buck')));
  };
  Object.assign(G, freshRun('day'));
  placePlayer();
  enterField(false);
  hold('remington');
  G.tutorial = createTutorial({
    G, player, equip: hold, mover, night: () => enterField(true), score: G.score,
    ammo: (mag) => { Object.assign(G.weapon, { mag, ready: true }); },
    stand: (kind, dist, turn) => {
      G.animals.forEach((a) => G.scene.remove(a.obj));
      player.pos.y = height(0, 0);
      const a = new Animal(kind, G.scene, 0, dist, { colour: COLOUR[kind] });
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
function placePlayer() {
  player.pos.set(0, height(0, 0), 0); player.yaw = 0; player.pitch = 0; player.eye = 1.68;
  mover.reset();
  camera.fov = FOV; camera.updateProjectionMatrix();
}
const FOV = 80, HEARTS = 3, CLOCK = 60;
const freshHands = (gun, shells) => ({ weapon: new Weapon(gun, shells), act: null, work: 0, workRate: 1, cool: 0, loading: false, click: 0, recoil: 0, kick: 0, shake: 0, flareT: 0, stabT: 0 });
const freshRun = (mode, bounty) => ({
  score: new Score(mode, bounty), time: 0, clock: CLOCK, lastTick: 11, hp: HEARTS, safeT: 0, hurtT: 0, overdrive: 0, focus: 1, hold: 0, slow: 1,
  wave: 0, queue: [], spawnT: 0, restT: 2.5, goldT: 14, scope: false, aimKey: false, msgT: 0, stepT: 0, beatT: 1, stabUsed: false,
  dip: 0, roll: 0, sway: new THREE.Vector2(), scare: null, slidT: 0,
});

// put a gun (and at night its knife or flashlight) in your hands
function equip(world, night, pick) {
  camera.clear();
  const gun = makeGun(pick.gun, pick.attach);
  const rest = pick.gun === 'colt' ? new THREE.Vector3(0.14, -0.115, -0.43) : new THREE.Vector3(0.19, -0.19, -0.46);
  gun.position.copy(rest);
  const flare = muzzleFlare();
  flare.position.copy(gun.userData.muzzle || new THREE.Vector3(0, 0.03, -0.7)); flare.position.z -= 0.04; gun.add(flare);
  shine(gun, night ? 0.7 : 1.1, skyLight(renderer, world.scene));
  camera.add(gun); world.scene.add(camera);
  gun.traverse((o) => { o.frustumCulled = false; });

  let flash = null;
  if (pick.attach === 'flashlight') {
    flash = new THREE.SpotLight(0xe8f4ff, 42, 80, 0.46, 0.6, 0.65);
    flash.position.set(0.1, -0.1, -1.6); flash.target.position.set(0, 0, -12);
    flash.userData.base = flash.intensity;
    flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024);
    camera.add(flash, flash.target);
  }
  // faint fill so the gun stays visible
  if (night) { const f = new THREE.PointLight(0x8899bb, 0.6, 2); f.position.set(0, 0.2, 0); camera.add(f); }
  const muzzle = new THREE.PointLight(0xffb45a, 0, 25); muzzle.position.set(0.15, -0.1, -1.6); camera.add(muzzle);

  return { gun, rest, flash, muzzle, flare };
}

const worlds = {}; // built once each, so running it back is instant
function startHunt() {
  const { mode, pick } = G, night = mode === 'night';
  if (G.camp) { G.camp.dispose(); G.camp = null; document.body.style.cursor = 'default'; hint(''); }
  else { // straight from the end screen
    G.animals.forEach(remove); G.pickups.clear(); bullets.clear();
    document.getElementById('marks')?.remove();
    $('end').classList.remove('mauled'); $('end').classList.add('hidden');
    red.style.opacity = 0;
  }
  $('fade').style.transition = ''; $('fade').style.opacity = 0;
  const world = (worlds[mode] ||= buildWorld(night));
  world.sparks ||= new Sparks(world.scene);
  Object.assign(G, freshRun(mode, pick.animal), freshHands(pick.gun, pick.shells), equip(world, night, pick), {
    state: 'play', world, scene: world.scene, night, animals: [], sparks: world.sparks, pickups: new Pickups(world.scene, take),
  });
  placePlayer();
  startAmbient(night); music.start();
  if (!night) {
    for (let i = 0; i < PREY; i++) spawnPrey(false);
    const first = G.animals[0]; first.pos.set(3, height(3, -22), -22);
  }
  $('hud').classList.remove('hidden');
  say(night ? 'They hunt in packs. Keep moving.' : `Chain kills before the clock runs out. ${pick.animal[0].toUpperCase() + pick.animal.slice(1)} pays double.`, 4);
  lock();
}

/* ---------- who turns up ---------- */
const PREY = 20;
function remove(a) { a.obj.removeFromParent(); a.eyes?.forEach((e) => e.removeFromParent()); }
// mostly ahead of you, always far enough off to have to go and get it
function spot(min, max, spread) {
  const a = player.yaw + Math.PI + (Math.random() - 0.5) * spread, r = min + Math.random() * (max - min);
  return [player.pos.x + Math.sin(a) * r, player.pos.z + Math.cos(a) * r];
}
function spawnPrey(ahead, gold) {
  const kinds = ['deer', 'rabbit', 'turkey'];
  const kind = gold ? 'rabbit' : Math.random() < 0.4 ? G.pick.animal : kinds[(Math.random() * 3) | 0];
  const at = gold ? spot(22, 30, 1.2) : ahead ? spot(34, 62, 4) : spot(20, 70, 6.28);
  const a = new Animal(kind, G.scene, ...at, { colour: gold ? COLOUR.gold : COLOUR[kind], gold });
  G.animals.push(a);
  return a;
}
function direct(dt) {
  const gone = G.animals.filter((a) => a.gone);
  gone.forEach(remove);
  if (gone.length) G.animals = G.animals.filter((a) => !a.gone);
  if (!G.night) {
    if ((G.goldT -= dt) < 0) { G.goldT = 18 + Math.random() * 8; spawnPrey(true, true); say('Golden rabbit! Catch it!', 2.5); sfx.pickup(); }
    if ((G.spawnT -= dt) < 0 && G.animals.length < PREY) { G.spawnT = 0.35; spawnPrey(true); }
    G.clock -= dt;
    if (G.clock < 10 && Math.ceil(G.clock) < G.lastTick) { G.lastTick = Math.ceil(G.clock); sfx.countdown(); }
    if (G.clock >= 10) G.lastTick = 11;
    if (G.clock <= 0) { G.clock = 0; finish("Time's up"); }
    return;
  }
  // night: clear the wave, catch your breath, get a bigger one
  const alive = G.animals.filter((a) => !a.dead).length;
  if (G.queue.length) {
    if (alive < 7 && (G.spawnT -= dt) < 0) {
      const kind = G.queue.pop(), a = new Animal(kind, G.scene, ...spot(26, 38, 5), { colour: COLOUR[kind] });
      a.s.run *= Math.min(1.3, 1 + (G.wave - 1) * 0.04);
      G.animals.push(a); G.spawnT = 0.7;
    }
  } else if (!alive) {
    if (G.wave && !G.cleared) {
      G.cleared = true; G.restT = 4; sfx.sigh();
      G.score.points += 250 * G.wave; say(`Wave ${G.wave} clear  +${250 * G.wave}`, 2.5);
      G.pickups.drop(G.hp < HEARTS ? 'heart' : 'overdrive', new THREE.Vector3(player.pos.x - Math.sin(player.yaw) * 8, 0, player.pos.z - Math.cos(player.yaw) * 8));
    }
    if ((G.restT -= dt) < 0) {
      G.wave++; G.cleared = false; G.spawnT = 0;
      G.queue = [...Array(Math.min(9, G.wave)).fill('tiger'), ...Array(1 + Math.floor((G.wave - 1) / 3)).fill('bear')].sort(() => Math.random() - 0.5);
      say(`WAVE ${G.wave}`, 2); sfx.wave();
    }
  }
}
function take(kind, at) {
  sfx.pickup(); G.sparks.burst(at, { overdrive: 0xffd23c, time: 0x35e0ff, heart: 0xff3a6e }[kind], 40, 6);
  if (kind === 'overdrive') { G.overdrive = 6; G.weapon.fill(); G.act = null; G.cool = 0; G.loading = false; say('OVERDRIVE', 1.5); }
  else if (kind === 'time') { G.clock = Math.min(99, G.clock + 6); popup(camera, at, '+6s', [], 'time'); }
  else { G.hp = Math.min(HEARTS, G.hp + 1); popup(camera, at, '+1 heart', [], 'time'); }
}

const lock = () => renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
function say(t, secs = 2) { $('msg').textContent = t; G.msgT = secs; }

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (G?.state === 'play' && !locked) { G.state = 'paused'; letGo(); pauseAudio(); $('pause').classList.remove('hidden'); }
  else if (G?.state === 'paused' && locked) { G.state = 'play'; resumeAudio(); $('pause').classList.add('hidden'); }
});
$('pause').addEventListener('click', lock);

function letGo() { for (const k in keys) keys[k] = false; if (G) { G.trigger = false; G.aimKey = G.aimMouse = false; } }
addEventListener('blur', letGo);
addEventListener('mousemove', (e) => {
  if (G?.state === 'camp') document.body.style.cursor = G.camp.move(e) ? 'pointer' : 'default';
  else if (G?.state === 'play' && document.pointerLockElement && can('look')) {
    const k = 0.0022 * Math.min(1, camera.fov / FOV);
    G.sway.x += e.movementX * 0.00012; G.sway.y += e.movementY * 0.00012;
    player.yaw -= e.movementX * k;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * k, -1.45, 1.45);
  }
});
addEventListener('mousedown', (e) => {
  if (!G) return;
  if (G.state === 'camp') { if (e.button === 0) { document.body.style.cursor = 'default'; G.camp.click(e); } return; }
  if (G.state !== 'play') return;
  if (!document.pointerLockElement) lock();
  if (e.button === 0) { G.trigger = true; G.click = 0.2; }
  if (e.button === 2 && can('scope')) G.aimMouse = true;
});
addEventListener('mouseup', (e) => { if (!G) return; if (e.button === 0) G.trigger = false; if (e.button === 2) G.aimMouse = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('keydown', (e) => {
  if (G?.state === 'over' && e.code === 'KeyR' && !$('end').classList.contains('hidden')) return startHunt();
  if (G?.state !== 'play') return;
  if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  G.tutorial?.key(e.code);
  if (e.code === 'Space' && can('jump')) mover.jump();
  if ((e.code === 'KeyE' || e.code.startsWith('Shift')) && can('dash')) mover.dash();
  if (e.code === 'KeyV' && can('scope')) G.aimKey = !G.aimKey;
  if ((e.code === 'KeyF' || e.code === 'KeyQ') && can('stab')) stab();
  if (e.code === 'KeyR' && can('reload')) reload();
  if (e.code === 'KeyM') say(music.toggle() ? 'Music off' : 'Music on', 1);
});

// distance along the ray to the nearest crystal or dune, so they block shots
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
  let best = null, head = false, dist = blocked(origin, dir, 220);
  dist = Math.min(dist, (groundHit(origin, dir) ?? 999) + 0.8);
  for (const a of G.animals) {
    if (a.dead) continue;
    const parts = a.spheres();
    parts.forEach((s, i) => { if (r.intersectSphere(s, tmp) && tmp.distanceTo(origin) < dist) { dist = tmp.distanceTo(origin); best = a; head = i === parts.length - 1; } });
  }
  return best && { animal: best, dist, head };
}

const bullets = new Bullets();
function reload() {
  const w = G.weapon;
  if (G.act || G.loading || w.mag === w.spec.mag) return;
  const rig = G.gun.userData.rifle;
  G.loading = true;
  if (rig) G.act = Object.assign(startRifle(rig, 'reload'), { speed: 2.15 / (w.spec.reload - 0.25) });
  else { G.cool = w.spec.reload; G.work = 1; G.workRate = 1 / w.spec.reload; sfx.reload(); }
}
// the gun looks after itself: it works its own action after a shot, and reloads when it runs dry
function workGun(dt) {
  const w = G.weapon, rig = G.gun.userData.rifle, rate = G.overdrive > 0 ? 2.2 : 1;
  G.click -= dt;
  if (!G.act && G.cool > 0) G.cool -= dt * rate;
  if (!G.act && G.cool <= 0) {
    if (G.loading) { if (!rig) { G.loading = false; w.fill(); } }
    else if (!w.mag) { if (can('fire')) reload(); }
    else w.ready = true;
  }
  if ((G.trigger || G.click > 0) && w.ready && !G.act && !G.loading && G.cool <= 0 && can('fire')) shoot();
}
function shoot() {
  const w = G.weapon, shell = w.fire(G.overdrive > 0);
  if (!shell) return;
  G.click = 0; G.score.shots++;
  const rig = G.gun.userData.rifle;
  G.cool = w.spec.cycle;
  if (rig && w.mag) { G.act = Object.assign(startRifle(rig, 'cycle'), { speed: 1 / w.spec.cycle }); G.cool = 0; }
  else if (w.kind === 'shotgun') { G.work = 0.5; G.workRate = 0.5 / w.spec.cycle; sfx.prime('shotgun'); }
  sfx.shot(w.kind);
  G.recoil = 1; G.shake = 1; G.muzzle.intensity = G.night ? 420 : 160;
  G.kick += w.kind === 'colt' ? 0.022 : 0.045;
  G.flareT = 0.07; G.flare.material.rotation = Math.random() * 6.28;
  camera.updateMatrixWorld();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const fwd = camera.getWorldDirection(new THREE.Vector3());

  const hits = new Map(); // animal -> {n, dist}
  const tip = G.gun.userData.muzzle;
  const muzzle = camera.localToWorld(G.scope ? new THREE.Vector3(0, -0.06, -1) : tip ? tip.clone().add(G.rest) : new THREE.Vector3(0.14, -0.11, -1.1));
  const dirs = [];
  const add = (h, dir) => {
    dirs.push({ dir, animal: h?.animal, dist: h ? h.dist : groundHit(origin, dir) });
    if (h) { const e = hits.get(h.animal) || { n: 0, dist: h.dist, head: false }; e.n++; e.head ||= h.head && shell !== 'buck'; hits.set(h.animal, e); }
  };
  if (shell === 'buck') {
    // 9 pellets: tight up close, wide far away
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.785, s = i === 8 ? 0 : 0.042 * (0.5 + Math.random() * 0.5);
      const dir = fwd.clone().addScaledVector(right, Math.cos(a) * s).addScaledVector(up, Math.sin(a) * s).normalize();
      add(rayAnimal(origin, dir), dir);
    }
  } else add(rayAnimal(origin, fwd), fwd);

  if (hits.size) G.score.landed++;
  const scene = G.scene, run = G.score, landed = new Set(), how = { air: !mover.grounded, slide: mover.sliding, dir: fwd };
  bullets.muzzle(scene, muzzle, fwd);
  const round = shell === 'bullet' ? G.weapon.kind : shell;
  for (const { dir, animal, dist } of dirs) {
    const to = origin.clone().addScaledVector(dir, dist ?? 200);
    bullets.fire(scene, muzzle.clone(), to, (at) => {
      if (dist == null) return; // off into the sky
      bullets.puff(scene, at, animal ? animal.colour : 0xb06a90, animal ? 4 : 7, animal ? 0.12 : 0.16, 0.6, animal ? 0.8 : 1.6);
      if (landed.has(animal || 'ground')) return; // pellets land together: one sound, one result
      landed.add(animal || 'ground');
      sfx.impact(at, !!animal);
      if (animal && !animal.dead && G.score === run) { const h = hits.get(animal); hurt(animal, w.damage(shell, h.n, h.dist, h.head), { ...how, ...h }); }
      else if (!animal) G.sparks.burst(at, 0xff8ad0, 8, 4, 0.05);
    }, round);
  }
  if (!G.night) G.animals.forEach((a) => { if (a.pos.distanceTo(player.pos) < 45) a.scared = Math.max(a.scared, 2.5); });
}

// how = { dir, dist, head, air, slide, melee }
function hurt(a, amount, how) {
  a.hp -= amount;
  const mid = a.pos.clone(); mid.y += { rabbit: 0.4, turkey: 0.7 }[a.kind] ?? 1.2;
  sfx.tag(how.head);
  retrigger('hit', a.hp <= 0 ? 'kill' : how.head ? 'head' : 'on');
  if (a.hp > 0) {
    a.flinch(how.dir.x, how.dir.z, how.melee ? 16 : 7); a.scared = 4;
    G.sparks.burst(mid, a.colour, 14, 5);
    popup(camera, mid, String(Math.round(amount)), [], 'dmg');
    return;
  }
  a.kill();
  const { pts, extras } = G.score.kill(a, how);
  G.sparks.burst(mid, a.colour, a.kind === 'bear' ? 150 : 90, a.kind === 'rabbit' ? 7 : 10, a.kind === 'bear' ? 1 : 0.5);
  G.world.pulse(a.pos.x, a.pos.z, Math.min(2, 0.8 + G.score.combo * 0.15));
  popup(camera, mid, `+${pts}`, extras, a.gold ? 'gold' : '');
  retrigger('combo', 'bump');
  sfx.kill(G.score.combo);
  G.hold = how.head || G.score.combo > 3 ? 0.07 : 0.045; // the world catches for a moment
  G.focus = Math.min(1, G.focus + 0.35);
  if (G.tutorial) return;
  if (G.night) { if (Math.random() < 0.16) G.pickups.drop(G.hp < HEARTS && Math.random() < 0.5 ? 'heart' : 'overdrive', a.pos); }
  else {
    // each kill buys less time than the last, so every run ends
    const gain = (a.gold ? 10 : { deer: 3, turkey: 2.5, rabbit: 2.5 }[a.kind]) * Math.max(0.1, 1 - G.time / 150);
    G.clock = Math.min(99, G.clock + gain);
    if (Math.random() < 0.13) G.pickups.drop(Math.random() < 0.5 ? 'overdrive' : 'time', a.pos);
  }
}

// something reached you
function bitten(a) {
  if (G.safeT > 0 || mover.dashing) return;
  const dx = player.pos.x - a.pos.x, dz = player.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
  if (--G.hp <= 0) return startScare(a);
  G.safeT = 1.4; G.hurtT = 1; G.score.drop(); G.shake = 1; G.roll += (Math.random() < 0.5 ? -1 : 1) * 0.12;
  mover.shove(dx / d, dz / d, 13, 5);
  a.back(1.1);
  sfx.hurt(); sfx.snarl(a.pos);
  retrigger('hearts', 'bump');
}

// a swing for whatever is right in front of you. With the knife it is a finisher, and it lunges.
function stab() {
  if (G.stabT > 0) return;
  G.stabT = 0.4; sfx.whoosh();
  const knife = G.pick.attach === 'bayonet';
  const fwd = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
  let best = null, near = knife ? 5.5 : 3.6;
  for (const a of G.animals) {
    const to = a.pos.clone().sub(camera.position).setY(0), d = to.length();
    if (!a.dead && d < near && to.normalize().dot(fwd) > 0.6) { best = a; near = d; }
  }
  if (knife && !mover.dashing) { mover.vel.x += fwd.x * 7; mover.vel.z += fwd.z * 7; }
  if (!best) return;
  G.stabUsed = true;
  hurt(best, knife ? 130 : 45, { dir: fwd, dist: near, melee: true, air: !mover.grounded });
}

// two points of light for the tiger's eyes, so you can see it looking at you
const eyeMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(0.3, 'rgba(255,120,40,0.8)'); r.addColorStop(1, 'rgba(255,40,0,0)');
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
  const on = !a.dead && d > 4 && d < 60 && face.dot(toCam) > 0.4 && -look.dot(toCam) > 0.3
    && blocked(camera.position, toCam.clone().negate(), d) >= d - 1;
  const side = new THREE.Vector3(face.z, 0, -face.x);
  a.eyes.forEach((e, i) => {
    e.visible = on;
    // sit on the model's own eyeballs; the stand-in tiger has none, so guess from its head
    if (a.sockets.length === 2) a.sockets[i].getWorldPosition(e.position).addScaledVector(toCam, 0.07);
    else e.position.copy(at).addScaledVector(toCam, 0.45).addScaledVector(side, i ? 0.09 : -0.09);
    e.scale.setScalar((0.05 + d * 0.005) * (a.mode === 'windup' ? 2.4 : 1));
  });
}

// the red wash that closes in during an attack
const red = document.createElement('div');
red.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9;opacity:0';
document.body.appendChild(red);
function startScare(a) {
  G.state = 'scare'; G.scope = false; music.stop(); speedLines(0);
  player.pos.y = height(player.pos.x, player.pos.z); a.obj.scale.setScalar(a.size); a.pos.y = height(a.pos.x, a.pos.z);
  G.scare = { a, t: 0, stage: 0, pitch: player.pitch, eye: player.eye, gun: G.gun.position.clone() };
  for (const o of G.animals) { // nobody else crowds the shot
    o.eyes?.forEach((e) => { e.visible = false; });
    if (o !== a && o.pos.distanceTo(player.pos) < 12) o.obj.visible = false;
  }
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
  $('scope').classList.add('hidden');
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
  if (t > END + 1) finish(a.kind === 'bear' ? 'The bear got you' : 'The tiger got you', a.kind);
}
// the sun's shadows travel with you
function sunlight() {
  const { sun, sunDir } = G.scene.userData;
  sun.target.position.copy(player.pos); sun.position.copy(player.pos).addScaledVector(sunDir, 80);
}

function finish(title, mauledBy) {
  if (mauledBy) { $('fade').style.transition = 'none'; red.style.opacity = 0; }
  G.state = 'over'; stopAmbient(); music.stop(); speedLines(0); letGo();
  $('end').querySelector('#marks')?.remove();
  if (mauledBy) { $('end').classList.add('mauled'); $('end').insertAdjacentHTML('afterbegin', marks(mauledBy)); }
  document.exitPointerLock?.();
  $('fade').style.opacity = mauledBy ? 1 : 0.7;
  const s = G.score, best = s.save(), record = s.points > best && s.points > 0;
  setTimeout(() => {
    $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
    $('endTitle').textContent = `${title}, ${playerName}`;
    $('rank').textContent = s.rank();
    $('endScore').textContent = s.points.toLocaleString();
    $('endBest').textContent = record ? 'New best!' : `Best ${best.toLocaleString()}`;
    $('endText').textContent = [G.night ? `Wave ${G.wave}` : null, `${s.kills} kill${s.kills === 1 ? '' : 's'}`, `best combo ${s.bestCombo}`, `${s.shots ? Math.round(s.landed / s.shots * 100) : 0}% accuracy`].filter(Boolean).join('  ·  ');
    $('end').classList.remove('hidden');
  }, mauledBy ? 150 : 700);
}

const speedLines = (k) => { $('speed').style.opacity = k; };

// dt is game time, which slows down with you; real is time on the wall
function update(dt, real = dt) {
  G.time += dt;
  /* ----- moving ----- */
  const go = can('move');
  const f = go ? (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) : 0, s = go ? (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) : 0;
  const crouch = !!keys.KeyC && can('slide');
  G.scope = !!(G.aimKey || G.aimMouse) && can('scope');
  for (const e of mover.tick(dt, { f, s, slide: crouch, aiming: G.scope }, G.world.trunks, G.world.pads)) {
    if (e === 'jump') sfx.jump();
    else if (e === 'double') { sfx.jump(true); G.sparks.burst(player.pos, 0x35e0ff, 14, 3); }
    else if (e === 'dash') { sfx.dash(); G.roll -= s * 0.09; }
    else if (e === 'slide') sfx.slide();
    else if (e === 'pad') { sfx.pad(); G.sparks.burst(player.pos, 0x3dffb0, 50, 7, 1); G.world.pulse(player.pos.x, player.pos.z, 1); }
    else if (e === 'land') { const hard = Math.min(1, mover.fell / 20); G.dip = -0.12 - hard * 0.4; sfx.land(hard); if (hard > 0.7) G.world.pulse(player.pos.x, player.pos.z, 0.6); }
  }
  const speed = mover.speed, running = mover.grounded && !mover.sliding && speed > 2;
  if (running && (G.stepT -= dt * speed / 10) < 0) { sfx.step(); G.stepT = 0.29; }
  if (mover.sliding && Math.random() < dt * 40) G.sparks.burst(player.pos, 0xff8ad0, 2, 3, 0.2);

  /* ----- the camera leans, dips and stretches with you ----- */
  const sideways = mover.vel.x * Math.cos(player.yaw) - mover.vel.z * Math.sin(player.yaw);
  G.roll += (-sideways * 0.0032 + (mover.sliding ? 0.05 : 0) - G.roll) * Math.min(1, dt * 9);
  G.dip *= Math.exp(-dt * 9); G.kick *= Math.exp(-dt * 11);
  player.eye += ((mover.sliding ? 0.8 : crouch && mover.grounded ? 1.05 : 1.68) - player.eye) * Math.min(1, dt * 12);
  const bob = running ? Math.sin(G.time * 16) * 0.035 * Math.min(1, speed / 10) : 0;
  camera.position.set(player.pos.x, player.pos.y + player.eye + bob + G.dip, player.pos.z);
  camera.rotation.set(player.pitch + G.kick, player.yaw, G.roll);
  camera.updateMatrixWorld();
  const look = camera.getWorldDirection(new THREE.Vector3());
  setListener(camera.position, look);
  G.world.follow(player.pos);
  G.world.mist(dt, camera, look, G.flash ? 1 : 0);
  G.world.update(dt, camera);
  music.heat = G.tutorial ? 0 : 0.2 + (G.night ? G.wave * 0.06 : 0) + G.score.times * 0.1;
  if (music.beat()) G.world.fx.uBeat.value = 1;
  if (!G.night) sunlight();

  /* ----- everyone else ----- */
  if (G.tutorial) {
    G.animals.forEach((a) => (a.dead ? a.updateDead(dt) : a.animate(dt, 0)));
    G.tutorial.tick(dt);
  } else {
    G.safeT -= dt;
    direct(dt);
    if (G.state !== 'play') return;
    for (const a of G.animals) {
      if (!G.night) a.updatePrey(dt, player, G.world.trunks, G.animals);
      else {
        if (a.updateHunter(dt, player, G.world.trunks)) { bitten(a); if (G.state !== 'play') return; }
        eyeshine(a);
      }
    }
    // down to your last heart, you can hear it
    if (G.night && G.hp === 1 && (G.beatT -= dt) < 0) { sfx.heartbeat(1.1); G.beatT = 0.55; }
  }
  G.pickups.update(dt, player); G.sparks.update(dt); G.score.tick(dt);
  G.overdrive -= dt; G.hurtT = Math.max(0, G.hurtT - dt * 1.6);
  if (G.hurtT > 0) red.style.background = 'radial-gradient(ellipse at center, transparent 30%, rgb(255 20 80 / .75))';
  red.style.opacity = G.hurtT;

  /* ----- the gun ----- */
  workGun(dt);
  bullets.update(dt, camera);
  G.recoil = Math.max(0, G.recoil - dt * (G.weapon.kind === 'colt' ? 7 : 5)); G.work = Math.max(0, G.work - dt * G.workRate); G.stabT = Math.max(0, G.stabT - dt);
  G.muzzle.intensity = Math.max(0, G.muzzle.intensity - dt * (G.night ? 4200 : 1800));
  G.flare.visible = G.flareT > 0;
  G.flare.scale.setScalar(0.5 * (0.6 + 0.4 * Math.max(0, G.flareT / 0.07)));
  G.flareT -= dt;
  const gun = G.gun, w = G.weapon;
  gun.position.copy(G.rest);
  gun.position.z += G.recoil * 0.12 - Math.sin(G.stabT / 0.4 * Math.PI) * 0.5;
  gun.rotation.set(G.recoil * (w.kind === 'colt' ? 0.4 : 0.16) - Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.12, 0, G.work > 0 ? Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.25 : 0);
  if (G.loading && !gun.userData.rifle) { const k = Math.sin(G.work * Math.PI); gun.position.y -= k * 0.12; gun.rotation.x -= k * 0.7; }
  const bolt = gun.getObjectByName('bolt'), ham = gun.getObjectByName('hammer'), cyl = gun.getObjectByName('cylinder');
  if (bolt) bolt.position.z = Math.sin(Math.min(G.work, 0.5) * 2 * Math.PI) * 0.09;
  if (ham) ham.rotation.x = w.ready ? 0.7 : 0;
  if (cyl) cyl.rotation.z = -(6 - w.mag + (w.ready ? 0 : -1)) * Math.PI / 3;

  if (G.act) {
    const rig = gun.userData.rifle, p = playRifle(rig, G.act, dt * G.act.speed * (G.overdrive > 0 ? 2.2 : 1), sfx.bolt);
    // a quick bolt barely leaves your shoulder; a reload tips the rifle right over
    const k = G.act.name === 'cycle' ? (G.scope ? 0.25 : 0.55) : 1;
    gun.position.x += p.x * k; gun.position.y += p.y * k; gun.position.z += p.z * k;
    gun.rotation.x += p.pitch * k; gun.rotation.y += p.yaw * k; gun.rotation.z += p.roll * k;
    if (G.act.t >= G.act.dur) {
      const done = G.act.name;
      G.act = done === 'reload' ? Object.assign(startRifle(rig, 'close'), { speed: 2.5 }) : null;
      if (done === 'close') { G.loading = false; w.fill(); }
    }
  }
  const rifle = w.kind === 'remington';
  const scoped = G.scope && rifle && !G.loading;
  const stretch = Math.min(1, Math.max(0, speed - 9) / 20);
  const fov = scoped ? 24 : G.scope ? 52 : FOV + stretch * 24;
  camera.fov += (fov - camera.fov) * Math.min(1, real * 14); camera.updateProjectionMatrix();
  speedLines(G.scope ? 0 : Math.max(0, stretch * 1.3 - 0.15));
  if (G.scope && !rifle) gun.position.set(0, w.kind === 'colt' ? -0.075 : -0.08, G.rest.z + G.recoil * 0.1);
  // it drags a little behind the way you look and run
  G.sway.multiplyScalar(Math.exp(-dt * 10)); G.sway.clampLength(0, 0.05);
  const loose = G.scope ? 0.2 : 1;
  gun.position.x += (-G.sway.x + (running ? Math.sin(G.time * 8) * 0.012 : 0) - sideways * 0.0008) * loose;
  gun.position.y += (G.sway.y + (running ? Math.abs(Math.cos(G.time * 8)) * 0.012 : 0) - mover.vel.y * 0.0016 + G.dip * 0.06) * loose;
  gun.rotation.z += (mover.sliding ? 0.35 : 0) * loose; gun.rotation.y += -G.sway.x * 1.5 * loose;
  // the barrel rattles for a moment after each shot
  G.shake = Math.max(0, G.shake - dt * 4);
  if (G.shake > 0) {
    const k = G.shake * G.shake * (w.kind === 'shotgun' ? 1.5 : 1) * (G.scope ? 0.35 : 1), t = G.time;
    gun.position.x += Math.sin(t * 97) * 0.006 * k; gun.position.y += Math.sin(t * 131 + 1) * 0.005 * k;
    gun.rotation.x += Math.sin(t * 113 + 2) * 0.03 * k; gun.rotation.y += Math.sin(t * 89) * 0.022 * k; gun.rotation.z += Math.sin(t * 71) * 0.035 * k;
  }
  gun.visible = !scoped;
  // aim in mid air and time stretches, for as long as your focus lasts
  const drift = G.scope && !mover.grounded && G.focus > 0;
  if (drift) G.focus = Math.max(0, G.focus - real / 1.6); else if (mover.grounded) G.focus = Math.min(1, G.focus + real * 0.5);
  G.slow += ((drift ? 0.32 : 1) - G.slow) * Math.min(1, real * 14);

  hud(scoped, drift, real);
}

const shown = {}; // only touch the page when something changed
function put(id, text) { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } }
function hud(scoped, drift, real) {
  const w = G.weapon, s = G.score;
  $('scope').classList.toggle('hidden', !scoped);
  $('crosshair').classList.toggle('hidden', scoped);
  document.body.classList.toggle('drift', drift);
  put('gunName', G.overdrive > 0 ? 'OVERDRIVE' : w.spec.name);
  put('ammo', G.loading ? 'RELOADING' : G.overdrive > 0 ? '∞' : w.label());
  $('ammoBox').classList.toggle('hot', G.overdrive > 0);
  put('dash', '◆'.repeat(Math.floor(mover.dashes + 0.001)) + '◇'.repeat(2 - Math.floor(mover.dashes + 0.001)));
  $('focus').style.transform = `scaleX(${G.focus})`;
  if (G.msgT > 0 && (G.msgT -= real) <= 0) $('msg').textContent = '';
  put('objective', G.tutorial ? G.tutorial.progress : G.night ? (G.wave ? `WAVE ${G.wave}  ·  ${G.queue.length + G.animals.filter((a) => !a.dead).length} left` : 'GET READY') : `BOUNTY  ${G.pick.animal.toUpperCase()} ×2`);
  put('hearts', G.night && !G.tutorial ? '♥'.repeat(Math.max(0, G.hp)) + '♡'.repeat(HEARTS - Math.max(0, G.hp)) : '');
  put('timer', G.tutorial || G.night ? '' : G.clock.toFixed(1));
  $('timer').classList.toggle('low', G.clock < 10);
  put('score', G.tutorial ? '' : s.shown.toLocaleString());
  put('comboX', s.combo > 1 ? `×${s.times}` : '');
  $('comboBar').style.transform = `scaleX(${s.combo > 1 ? Math.max(0, s.comboT / 4.5) : 0})`;
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const real = Math.min(clock.getDelta(), 0.05);
  if (!G || window.__hold) return;
  if (G.state === 'play') {
    let k = G.slow;
    if (G.hold > 0) { G.hold -= real; k = 0.05; }
    update(real * k, real); keepPace(real);
  } else if (G.state === 'camp') G.camp.update(real);
  else if (G.state === 'scare') { updateScare(real); G.world.update(real, camera); G.sparks.update(real); }
  draw();
});
window.__game = { get G() { return G; }, player, camera, mover, keys, update, updateScare, startScare, render: draw, bullets: () => bullets };
