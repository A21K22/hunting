// The King's Pit: input, camera, and the order things happen in.
import * as THREE from 'three';
import { buildArena, THRONE } from './arena.js';
import { Fighter, turnTo } from './fighter.js';
import { World } from './combat.js';
import { Director } from './director.js';
import { FOES, KING, YOU, TAUNTS, KING_TAUNTS, KING_WINS, LOSSES, CHATTER, PARRIED, WEAK, HALFWAY, ENDING, LEVELS, lesson } from './roster.js';
import { WEAPONS } from './weapons.js';
import { crownMesh } from './looks.js';
import { initAudio, hush, listen, sfx, music, sound, mood as crowdMood } from './audio.js';

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let sharp = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(sharp); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 90), kingCam = new THREE.PerspectiveCamera(32, 1.5, 0.1, 60);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const HEARTS = 3, arena = buildArena(scene), world = new World(scene, arena), keys = {};
const king = new Fighter(scene, { ...KING }, 0, 0); king.mood = 'sit'; king.place(THRONE.x, THRONE.z + 0.02, 0, THRONE.y);
const you = world.you = world.add(YOU, 0, 6);
let foe = null, state = 'menu', hearts = HEARTS, playerName = 'Gladiator', bout = 0, clock = 0, mouseT = 9, barkT = 0, told = {}, paused = false, stage = 0, result = null, crown = null;
let cardT = 0;
const cam = { yaw: Math.PI, pitch: 0.2, at: V(0, 1.4, 6) };
const director = new Director(camera, (who) => (who === 'king' ? king : who === 'you' ? you : foe));
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.38, 4).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0xd9902f, roughness: 0.8 })); arrow.visible = false; scene.add(arrow);
// the same arrow, a little larger, inside out and white: an outline
{ const o = new THREE.Mesh(new THREE.ConeGeometry(0.245, 0.55, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false, toneMapped: false })); o.position.y = 0.035; arrow.add(o); arrow.scale.setScalar(1.35); }

/* ---------- input ---------- */
// Grabbing the mouse. Browsers refuse for about a second after Esc, so keep asking for a while after a click.
const isLocked = () => document.pointerLockElement === renderer.domElement, isLive = () => ['scene', 'fight', 'cheer', 'rest'].includes(state);
let asking = 0;
async function lock() {
  if (asking || isLocked()) return; asking = performance.now(); $('resume').textContent = 'One moment...';
  while (!isLocked() && performance.now() - asking < 4000) {
    try { await renderer.domElement.requestPointerLock(); } catch { /* too soon after Esc: ask again */ }
    await new Promise((r) => setTimeout(r, 120));
  }
  asking = 0; $('resume').textContent = 'Carry on'; if (paused) unpause(); // even if this browser never allows it, let them play
}
function pause() { if (!isLive() || paused) return; paused = true; hush(true); $('pause').classList.remove('hidden'); for (const k in keys) keys[k] = false; you.blocking = false; }
function unpause() { paused = false; hush(false); $('pause').classList.add('hidden'); }
document.addEventListener('pointerlockchange', () => { if (isLocked()) { if (paused) unpause(); } else pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('quit').addEventListener('click', (e) => { e.stopPropagation(); location.reload(); }); $('pause').addEventListener('click', lock); // anywhere on the screen
// the sound button, always in the corner. Keys M and N do the same while the mouse is busy
const showSound = () => { $('sound').setAttribute('aria-pressed', sound.muted); $('sound').title = sound.muted ? 'Turn sound on (M)' : 'Turn sound off (M)'; };
const flipSound = () => { sound.toggle(); showSound(); };
$('sound').addEventListener('click', (e) => { e.stopPropagation(); flipSound(); $('sound').blur(); }); $('sound').addEventListener('mousedown', (e) => e.stopPropagation()); showSound();
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => initAudio(), { once: true }); // browsers stay silent until you touch something
addEventListener('mousemove', (e) => { if (!isLive() || paused || director.on) return; mouseT = 0; cam.yaw -= e.movementX * 0.0026; cam.pitch = clamp(cam.pitch + e.movementY * 0.002, -0.12, 0.75); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => { if (paused || !isLive()) return; if (!isLocked() && !asking) { lock(); return; } if (director.on) { director.press(); return; } if (e.button === 0) keys.hit = 0.25; if (e.button === 2) keys.block = true; });
addEventListener('mouseup', (e) => { if (e.button === 2) keys.block = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('keydown', (e) => {
  if ((e.code === 'KeyM' || e.code === 'KeyN') && !e.repeat && e.target.id !== 'name') { flipSound(); return; }
  if (state === 'menu') { if (e.code === 'Enter' && e.target.id === 'name') $('start').click(); return; }
  if (e.code === 'Escape' && !isLocked()) { pause(); return; }
  if (paused) return; if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyH') $('controls').classList.toggle('small');
  if (director.on) { if (e.code === 'KeyX') { director.skip = true; } else if (e.code === 'Space' || e.code === 'Enter') director.press(); return; }
  if (state !== 'fight' && state !== 'rest') return;
  if (e.code === 'Space') keys.roll = 0.2;
  if (e.code === 'KeyE') use();
  if (e.code === 'KeyQ') keys.toss = 0.45;
});
const gongGap = (p) => Math.hypot(arena.gong.position.x - p.x, arena.gong.position.z - p.z), toGong = () => Math.atan2(arena.gong.position.x - you.pos.x, arena.gong.position.z - you.pos.z);
const nearGong = () => gongGap(you.pos) < you.w.reach + 1.2;
// a swing, a thrown weapon or a spell: anything that lands on the gong rings it
function smackGong() {
  if (state !== 'rest' || result) return; const hit = (you.state === 'swing' && you.move.reach > 0 && gongGap(you.pos) < you.move.reach + 0.9 && Math.abs(turnTo(you.yaw, toGong())) < 1) || world.shots.some((s) => gongGap(s.obj.position) < 1);
  if (hit) { arena.swingGong = 0.9; sfx.gong(); sfx.clang(arena.gong.position); world.shake = Math.max(world.shake, 0.35); world.puffs.at(V(arena.gong.position.x, 1.3, arena.gong.position.z), 0xf0e4c4, 12, 3, 0.07); result = 'next'; }
}
function use() {
  if (you.limp > 0) return;
  const d = world.nearDrop(); if (d) return world.take(d);
}

/* ---------- you ---------- */
// whoever is closest, leaning toward where you are looking
function aimAt() {
  let best = null, score = 1e9;
  for (const f of world.foes) { if (f.asleep) continue; const x = f.pos.x - you.pos.x, z = f.pos.z - you.pos.z, s = Math.hypot(x, z) + Math.abs(turnTo(cam.yaw, Math.atan2(x, z))) * 1.6; if (s < score) { score = s; best = f; } }
  return best;
}
function control(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), n = Math.hypot(f, s) || 1, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  you.wish.set((sy * f - cy * s) / n, 0, (cy * f + sy * s) / n);
  const target = aimAt(), near = target && Math.hypot(target.pos.x - you.pos.x, target.pos.z - you.pos.z) < 6.5;
  if (near) you.face = Math.atan2(target.pos.x - you.pos.x, target.pos.z - you.pos.z); else if (you.wish.lengthSq() > 0) you.face = Math.atan2(you.wish.x, you.wish.z); else if (you.blocking) you.face = cam.yaw;
  if (state === 'rest' && !result && nearGong() && (keys.hit > 0 || you.state === 'wind')) you.face = toGong();
  keys.hit -= dt; keys.roll -= dt; keys.toss -= dt;
  if (you.limp > 0) return;
  you.blocking = !!keys.block && you.state === 'idle' && you.stamina > 0;
  // rolling gets you out of a wind-up or a recovery, never out of a stagger
  if (keys.roll > 0 && you.stamina >= 22 && ['idle', 'wind', 'rest'].includes(you.state)) { keys.roll = 0; you.stamina -= 22; const w = you.wish; w.lengthSq() ? you.dodge(w.x, w.z) : you.dodge(-Math.sin(you.yaw), -Math.cos(you.yaw)); return; }
  if (keys.toss > 0 && you.weapon !== 'fists' && (you.state === 'idle' || you.state === 'rest')) { keys.toss = 0; you.aim = target; you.attack({ style: 'throw', wind: 0.2, swing: 0.12, rest: 0.18, reach: 0, arc: 0, damage: 0, push: 0, throwIt: true }); return; }
  const chain = you.state === 'rest' && you.t > you.move.rest * 0.45;
  if (keys.hit > 0 && (you.state === 'idle' || chain)) {
    keys.hit = 0; you.combo = chain || you.comboT > 0 ? (you.combo + 1) % 3 : 0;
    const w = you.w, last = you.combo === 2, d = target ? Math.hypot(target.pos.x - you.pos.x, target.pos.z - you.pos.z) - target.radius : 9;
    you.aim = target; you.attack({ style: w.styles[you.combo], wind: w.wind * (last ? 0.85 : 0.6), swing: w.swing, rest: w.rest * (last ? 1.5 : 1), reach: w.reach, arc: Math.max(w.arc, 0.6), damage: w.damage * (last ? 1.4 : 1), push: w.push * (last ? 1.5 : 1), heavy: w.heavy && last, turn: 16,
      lunge: d > w.reach * 0.7 && d < w.reach + 1.6 ? 6 : 1.2, ...(w.casts && d > 1.6 && !(state === 'rest' && nearGong()) ? { shot: 'yours', extra: { damage: w.damage * (last ? 1.4 : 1) }, reach: 0, lunge: 0 } : {}) });
    if (you.w.styles[you.combo] === 'spin') { you.move.arc = 3.2; you.move.swing *= 1.6; }
  }
}
world.onEmpty = (f, dx, dz, push) => {
  if (f === you) {
    if (result) { you.hp = 1; return; } // the fight is already decided
    hearts--; world.stats.hearts++; sfx.heart(); you.hp = 0; world.fell(you, dx, dz, push); you.dropIn = 0; world.slow = 0.7; result = 'lost'; sfx.boo();
    return;
  }
  if (f.boss && stage < 2) { f.hp = 0; f.asleep = true; f.stagger(1.5, 1.3); f.knock(dx, dz, 9); world.slow = 0.6; result = 'stage'; return; }
  world.fell(f, dx, dz, push);
  if (!f.minion) { world.slow = 1.1; if (f.boss) f.dropIn = 0; for (const o of world.foes) if (o !== f) world.fell(o, Math.random() - 0.5, Math.random() - 0.5, 5); result = 'won'; }
};
world.onTwoHanded = () => { noteT = 5; $('note').textContent = `${you.w.name} takes both hands, so your shield is put away. Pick up a one-handed weapon and it comes back.`; $('note').classList.remove('hidden'); };
let hurtT = 0, noteT = 0; world.onHurt = () => { hurtT = 1; };
// a line he has not used yet; once all are used, the one he said longest ago. Remembered between visits.
let said = []; try { said = JSON.parse(localStorage.getItem('kings-pit-said')) || []; } catch { /* storage is off */ }
function fresh(...pools) {
  let line = null;
  for (const pool of pools) { const left = pool.filter((l) => !said.includes(l)); if (left.length) { line = left[(Math.random() * left.length) | 0]; break; } }
  line ??= pools.flat().reduce((a, b) => (said.indexOf(a) <= said.indexOf(b) ? a : b));
  said = said.filter((l) => l !== line); said.push(line); try { localStorage.setItem('kings-pit-said', JSON.stringify(said)); } catch { /* fine */ }
  return line;
}
// remarks on what just happened, never on top of another remark
const remark = (key, pool) => { if (told[key] || director.barking || result || foe?.boss) return; told[key] = true; bark(fresh(pool)); };
world.onParry = () => remark('parry', PARRIED);
function bark(text) { if (state === 'fight') { director.bark(text, !foe?.boss); barkT = 13 + Math.random() * 7; } }

/* ---------- the story ---------- */
const save = () => { try { localStorage.setItem('kings-pit', JSON.stringify({ bout, hearts, level, weapon: you.weapon, shield: !!you.shield, name: playerName })); } catch { /* storage is off */ } };
const load = () => { try { return JSON.parse(localStorage.getItem('kings-pit')); } catch { return null; } };
function card(top, name, title) { $('cardTop').textContent = top; $('cardName').textContent = name; $('cardTitle').textContent = title; const c = $('card'); c.classList.add('hidden'); void c.offsetWidth; c.classList.remove('hidden'); cardT = 2.4; }
function scene_() { state = 'scene'; you.wish.set(0, 0, 0); you.blocking = false; keys.hit = keys.roll = keys.toss = 0; director.hushBark(); director.begin(); seen.prompt = null; $('prompt').textContent = ''; $('card').classList.add('hidden'); }
function fight() { director.end(); state = 'fight'; result = null; barkT = 7; told = {}; cam.yaw = Math.atan2(foe.pos.x - you.pos.x, foe.pos.z - you.pos.z); cam.pitch = 0.2; bars(); }
function freshYou() { if (you.dead || you.limp > 0) { you.dead = false; you.limp = 0; } you.asleep = false; you.go('idle'); you.hp = you.max; you.stamina = 100; you.safe = 0; you.mood = null; you.weaponObj.visible = true; you.place(0, 5.5, Math.PI); }

// you won: a few seconds of glory before anybody says anything
async function celebrate(what, big) {
  director.hushBark(); sfx.ovation(); arena.cheer = 1.6; await director.wait(0.9);
  state = 'cheer'; you.wish.set(0, 0, 0); you.blocking = false; keys.hit = keys.roll = keys.toss = 0; keys.block = false; if (!you.busy || you.state === 'rest') { you.go('idle'); you.mood = 'cheer'; }
  sfx.triumph(big); card('Victory', what, 'The crowd goes wild'); let t = 0, next = 0; const span = big ? 4.2 : 3.1;
  await director.until((dt) => { t += dt; arena.cheer = Math.max(arena.cheer, 1.3); if (you.state === 'idle' && you.limp <= 0) you.mood = 'cheer';
    if ((next -= dt) < 0) { next = 0.08; for (let i = 0; i < 3; i++) world.puffs.at(V(you.pos.x + (Math.random() - 0.5) * 9, 4.5 + Math.random() * 2, you.pos.z + (Math.random() - 0.5) * 9), [0xa5574d, 0x5b8c93, 0xc9a95f, 0xefe6d2][Math.random() * 4 | 0], 1, 0.6, 0.06, -3); }
    return t > span; });
  you.mood = null; you.hp = you.max;
}
director.onLine = (f, text) => { // beasts do not mumble
  const v = f.def.voice; if (!v?.beast) return; const loud = text === text.toUpperCase(); sfx.beast(f.pos, v.beast, { dur: loud ? 1.9 : 1, loud: loud ? 1.2 : 0.4, up: loud ? 1.45 : 1 });
  if (loud) { world.shake = 0.8; f.attack({ style: f.lion ? 'roar' : 'breath', wind: 0.35, swing: 1.4, rest: 0.4, reach: 0, arc: 0, damage: 0, push: 0, still: true, breath: !f.lion, show: true }); }
};

async function play(from) {
  $('hud').classList.remove('hidden'); $('menu').classList.add('hidden'); const met = {}; bout = from;
  for (;;) {
    save(); const first = !met[bout], gear = you.weapon, shield = !!you.shield; met[bout] = true; // nobody repeats their introduction
    if (await (bout < FOES.length ? meet(FOES[bout], first) : finale(first))) { if (bout === FOES.length) break; await rest(); bout++; continue; }
    // a heart gone: same opponent from the start, with what you walked in with. No hearts left: the run is over, back to the menu
    if (hearts > 0) { you.arm(gear); you.shieldUp(shield); } else { bout = 0; hearts = HEARTS; you.arm('wooden'); you.shieldUp(false); save(); location.reload(); return; }
  }
  await ending();
}
// one of the nine. Resolves true when you win.
async function meet(def, first) {
  world.clear(); freshYou(); scene_(); music.set('calm'); arena.openGate(true); if (first && bout) sfx.fanfare(); else sfx.gate();
  foe = world.add(def, 0, -15.4); foe.moves = def.moves; foe.free = true; foe.yaw = foe.face = 0; foe.snap();
  if (first) for (const line of def.before) {
    if (line[0] === 'foe' && foe.free && !foe.walkTo) { director.shot('gate'); foe.walkTo = V(0, 0, -6); await director.wait(1.9); }
    await director.say(...line);
  }
  if (!foe.walkTo && foe.free) { if (!first) director.shot('gate'); foe.walkTo = V(0, 0, -6); }
  if (!director.skip) { director.shot('gate'); await director.until(() => director.skip || !foe.walkTo); }
  foe.walkTo = null; foe.free = false; foe.go('idle'); foe.place(0, -6, 0); arena.openGate(false); foe.cool = 1.2;
  for (const [i, k] of (def.minions || []).entries()) world.call(k, (i - (def.minions.length - 1) / 2) * 2.6, -7.6 + (i % 2) * 0.6);
  card(`Fight ${bout + 1} of 9`, def.name, def.title); music.set(def.tune || 'fight'); fight();
  await director.until(() => result === 'won' || result === 'lost');
  if (result === 'lost') { await loss(); return false; }
  await celebrate(`${def.name} is beaten`); scene_(); music.set('calm'); hearts = Math.min(HEARTS, hearts + 1); you.hp = you.max; you.asleep = false;
  await director.wait(0.1); await director.script(def.after); director.end(); return true;
}
// after a fall: the pit goes dark and a small light says what happened and what to try. Click to get on with it
async function guide() {
  const l = lesson(foe, you.lastHit), tip = fresh(...l.tips.filter((p) => p.length)); $('guideWhat').textContent = `You died. ${l.what}`; $('guideTip').textContent = tip; $('guide').classList.remove('hidden'); sfx.guide(); music.set('none');
  let t = 0, go = false; director.press = () => { if (t > 0.5) go = true; }; await director.until((dt) => (t += dt) > 3.5 + tip.length * 0.05 || go || director.skip); delete director.press; $('guide').classList.add('hidden'); return tip;
}
async function loss() {
  await director.wait(1.4); scene_(); const tip = await guide(); music.set('calm');
  if (hearts > 0) { await director.say('king', fresh(bout < FOES.length ? TAUNTS : KING_TAUNTS)); $('fade').style.opacity = 1; await director.wait(0.8); $('fade').style.opacity = 0; director.end(); return; }
  await director.say('king', fresh(foe === king ? KING_WINS : LOSSES)); director.end();
  state = 'lost'; { const at = bout; bout = 0; save(); bout = at; } $('lostText').textContent = `${foe.name} took your last heart. A new run starts from the first fighter.`; $('lostTip').textContent = tip; $('lost').classList.remove('hidden'); document.exitPointerLock?.();
  await new Promise((go) => { $('retry').onclick = go; }); $('lost').classList.add('hidden');
}
// a breather: swap weapons, then ring the gong
async function rest() { state = 'rest'; result = null; arrow.visible = true; await director.until(() => result === 'next'); arrow.visible = false; await director.wait(0.7); }

const leapTo = async (f, x, z, high, time) => { const a = f.pos.clone().setY(f.floor), b = V(x, 0, z); let t = 0; f.free = true; f.mood = 'cheer'; await director.until((dt) => { t = Math.min(1, t + dt / time); f.pos.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t); f.floor = a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * high; return t >= 1; }); f.floor = 0; f.mood = null; f.free = false; };
function mood(i) { const s = KING.stages[i]; stage = i; Object.assign(king, { moves: s.moves, speed: s.speed || KING.speed, restFor: s.rest || KING.rest, poise: s.poise || KING.poise, hp: s.hp, max: s.hp, asleep: false }); world.harden(king); if (s.size) king.resize(s.size); if (s.weapon !== king.weapon) king.arm(s.weapon); if (king.cape) king.cape.visible = !s.nocape && i < 1; king.cool = 1; }
async function finale(first) {
  world.clear(); freshYou(); scene_(); music.set('calm'); foe = king; king.boss = true; king.resize(KING.size); king.dead = false; king.limp = 0; king.go('idle'); if (king.head.crown) king.head.crown.visible = true; king.weaponObj.visible = true;
  mood(0); king.mood = 'sit'; king.place(THRONE.x, THRONE.z + 0.02, 0, THRONE.y);
  if (first) await director.script(KING.before);
  world.fighters.push(king); king.asleep = true; music.set('king');
  director.frame(V(6.5, 2.2, 3.5), V(0, 3.2, -9)); await director.wait(0.5); sfx.gasp(); await leapTo(king, 0, -4.5, 2.6, 1.15); director.look.set(0, 1.4, -4.5); world.ring(king, 5, 0); arena.cheer = 1; sfx.cheer(1); await director.wait(0.9);
  if (first) await director.script(KING.landed);
  king.asleep = false; king.cool = 1.2; card('The tenth fighter', 'King Aldous', KING.stages[0].title); fight();
  for (;;) {
    await director.until(() => result);
    if (result === 'lost') { await loss(); world.fighters.splice(world.fighters.indexOf(king), 1); return false; }
    if (result === 'won') return true;
    // on to the next health bar
    const s = KING.stages[stage + 1]; await director.wait(1.3);
    for (const o of world.foes) if (o !== king) world.fell(o, 0.3, 0.3, 3);
    scene_(); you.limp = 0; you.asleep = false; you.hp = you.max; // a breather between his health bars
    king.limp = 0; king.go('idle'); king.mood = 'kneel'; king.face = Math.atan2(you.pos.x - king.pos.x, you.pos.z - king.pos.z); king.yaw = king.face; sfx.gasp(); director.shot('king'); await director.wait(0.8);
    king.mood = null; await director.script(s.script); mood(stage + 1); king.asleep = true; king.attack({ style: 'roar', wind: 0.5, swing: 0.5, rest: 0.3, reach: 0, arc: 0, damage: 0, push: 0 }); director.shot('king', { wide: 1.6 }); world.puffs.at(king.pos.clone().setY(0.4), 0xc4ae86, 30, 5, 0.25); sfx.slam(king.pos); arena.cheer = 1; sfx.cheer(1); await director.wait(1.1);
    const x = you.pos.x - king.pos.x, z = you.pos.z - king.pos.z, d = Math.hypot(x, z) || 1; if (d < 5) you.knock(x / d, z / d, 10);
    for (const [i, k] of (s.call || []).entries()) world.call(k, i ? 3 : -3, -9);
    king.asleep = false; king.cool = 1; card(`Health bar ${stage + 1} of 3`, 'King Aldous', s.title); fight();
  }
}
async function ending() {
  try { localStorage.removeItem('kings-pit'); } catch { /* fine */ }
  await celebrate('The king has fallen', true); scene_(); music.set('calm'); world.stats.time = clock;
  // he sits up for a last word
  king.dead = false; king.limp = 0; king.go('idle'); king.asleep = true; king.mood = 'kneel'; if (you.limp > 0) you.limp = 0; you.hp = you.max;
  const a = Math.atan2(you.pos.x - king.pos.x, you.pos.z - king.pos.z); you.asleep = false; if (Math.hypot(you.pos.x - king.pos.x, you.pos.z - king.pos.z) < 2.4) you.walkTo = V(king.pos.x + Math.sin(a) * 2.8, 0, king.pos.z + Math.cos(a) * 2.8).clampLength(0, 11); king.yaw = king.face = a;
  await director.wait(1.4); you.walkTo = null; you.face = Math.atan2(king.pos.x - you.pos.x, king.pos.z - you.pos.z); await director.script(KING.after);
  // the crown rolls to your feet
  crown = crownMesh(); scene.add(crown); king.head.crown.visible = false; const from = king.p.head.clone(), to = you.pos.clone().addScaledVector(V(Math.sin(you.face), 0, Math.cos(you.face)), 0.75); let t = 0;
  const side = V(to.z - from.z, 0, from.x - to.x).normalize(); director.frame(to.clone().addScaledVector(side, 2.6).setY(0.9), from.clone(), V(), true); king.mood = null; king.die(-Math.sin(king.yaw), -Math.cos(king.yaw), 3); sfx.flop(king.pos);
  await director.until((dt) => { t = Math.min(1, t + dt / 2.1); crown.position.lerpVectors(from, to, t); crown.position.y = Math.max(0.24, from.y * (1 - t * 3.2) + Math.abs(Math.sin(t * 11)) * 0.35 * (1 - t)); crown.rotation.set(0, Math.atan2(to.x - from.x, to.z - from.z), 0); crown.rotateX(t * 16); crown.rotateZ(Math.PI / 2 * Math.min(1, t * 4)); director.look.copy(crown.position); return t >= 1 || director.skip; });
  await director.wait(0.9); director.shot('you', { wide: 0.5 }); if (you.shield) you.shield.visible = false; you.mood = 'crown'; crown.rotation.set(0, 0, 0); let put = 0; await director.until((dt) => { put = Math.min(1, put + dt / 1.1); crown.position.copy(you.p.head); crown.position.y += 0.34 + (1 - put) * 0.5; return put >= 1; });
  scene.remove(crown); you.head.children.forEach((c) => { c.visible = c.position.y < 0.12 && c.position.z > 0.15 || c === you.head.children[0]; }); you.eyes.forEach((e) => { e.visible = true; }); you.mouth.visible = true; crown.position.set(0, 0.2, 0); you.head.add(crown); you.mood = 'cheer'; music.set('glad'); sfx.fanfare(); sfx.cheer(1); arena.cheer = 1; await director.wait(2.6);
  $('fade').style.opacity = 1; await director.wait(0.9); if (director.skip) await new Promise((r) => setTimeout(r, 800)); director.skip = false;
  // a new reign: you on the throne, everybody you beat dancing in the pit
  world.clear(); world.fighters = [you]; king.remove(); foe = null; you.mood = 'sit'; you.free = true; you.go('idle'); you.arm('royal'); you.place(THRONE.x, THRONE.z + 0.02, 0, THRONE.y);
  const party = FOES.map((d, i) => { const a = i / 9 * Math.PI * 2, f = world.add({ ...d }, Math.sin(a) * 4.6, Math.cos(a) * 4.6 + 1); f.asleep = true; f.mood = 'cheer'; f.face = f.yaw = 0; f.phase = i; f.face = Math.PI; f.yaw = Math.PI; f.snap(); return f; });
  king.obj.visible = true; scene.add(king.obj); king.dead = false; king.limp = 0; king.go('idle'); king.resize(1.12); king.arm('ladle'); king.mood = 'cheer'; king.place(0, 1, Math.PI); king.asleep = true; world.fighters.push(king);
  for (const f of party) f.dance = true; king.dance = true; const confetti = setInterval(() => { if (!paused) for (let i = 0; i < 4; i++) { const q = V((Math.random() - 0.5) * 16, 6 + Math.random() * 2, (Math.random() - 0.5) * 16 - 2); world.puffs.at(q, [0xa5574d, 0x5b8c93, 0xc9a95f, 0xefe6d2][i], 1, 0.6, 0.07, -3); } }, 90);
  director.frame(V(8, 3, 9), V(0, 1.6, -2), V(-1.0, 0.28, -0.2)); $('fade').style.opacity = 0; await director.wait(4.2);
  for (const [who, text] of ENDING) { sfx.cheer(0.5); await director.say(who, text); }
  arena.cheer = 1; sfx.cheer(1); director.frame(V(0, 6.6, -8.2), V(0, 4.9, -15), V(0, 0.35, 1.5)); await director.wait(4.5);
  $('skip').classList.add('hidden'); state = 'end'; const m = Math.floor(clock / 60), s = Math.floor(clock % 60); $('endTitle').textContent = `Long live ${playerName}`; $('endText').textContent = `${world.level.name}  ·  ${m}m ${s}s of fighting  ·  ${world.stats.parries} parries  ·  ${world.stats.hearts} hearts lost`; $('end').classList.remove('hidden'); document.exitPointerLock?.();
  setTimeout(() => clearInterval(confetti), 60000);
}

const saved = load(); let level = LEVELS[saved?.level] ? saved.level : 'medium';
const LEVEL_TEXT = { easy: 'For learning the ropes.', medium: 'They hit harder and give you less room.', hard: 'Fast, relentless and slow to forgive.' };
function setLevel(k) { level = k; $('levelText').textContent = LEVEL_TEXT[k]; world.level = LEVELS[k]; for (const b of $('levels').children) b.setAttribute('aria-pressed', b.dataset.level === k); }
for (const b of $('levels').children) b.addEventListener('click', () => setLevel(b.dataset.level)); setLevel(level);
if (saved?.name) $('name').value = saved.name;
if (saved?.bout > 0) { $('continue').textContent = `Continue ${saved.bout < 9 ? `fight ${saved.bout + 1}` : 'to the king'}`; $('continue').classList.remove('hidden'); }
function enter(from) { playerName = $('name').value.trim() || 'Gladiator'; director.playerName = playerName; initAudio(); camera.clearViewOffset(); camera.fov = 58; camera.updateProjectionMatrix(); lock(); if (from) { hearts = clamp(saved.hearts || HEARTS, 1, HEARTS); if (WEAPONS[saved.weapon]) you.arm(saved.weapon); if (saved.shield) you.shieldUp(true); } play(from).catch((e) => { console.error(e); }); }
$('start').addEventListener('click', () => enter(0)); $('continue').addEventListener('click', () => enter(saved.bout)); $('again').addEventListener('click', () => location.reload());

/* ---------- the landing page: everybody lined up, you in front ---------- */
const sway = { x: 0, y: 0, tx: 0, ty: 0 }; addEventListener('pointermove', (e) => { sway.tx = e.clientX / innerWidth - 0.5; sway.ty = e.clientY / innerHeight - 0.5; });
[0, 4, 3, 2, 1, 5, 8, 6, 7].forEach((n, i) => { const d = FOES[n], a = (i - 4) * 0.2, f = world.add(d, Math.sin(a) * 9.2, 5.6 - Math.cos(a) * 9.2 + (i % 2) * 1.1); f.asleep = true; f.yaw = f.face = -a * 0.5; f.snap(); });
you.place(0.15, 5.9, -0.18);
let cheerT = 1;
function portrait(dt) {
  const wide = innerWidth > 900; camera.fov = wide ? 36 : 50; camera.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * 0.21 : 0, 0, innerWidth, innerHeight);
  sway.x += (sway.tx - sway.x) * Math.min(1, dt * 3); sway.y += (sway.ty - sway.y) * Math.min(1, dt * 3); const t = performance.now() / 1000;
  camera.position.set(Math.sin(t * 0.18) * 0.5 + sway.x * 1.1, 2.0 - sway.y * 0.5, 11.9); camera.lookAt(0, 1.95, 0);
  if ((cheerT -= dt) < 0) { cheerT = 1.6 + Math.random() * 1.6; const f = world.foes[(Math.random() * world.foes.length) | 0]; if (f && !f.mood) { f.mood = 'cheer'; director.wait(1.5).then(() => { if (state === 'menu') f.mood = null; }); } }
}

/* ---------- on screen ---------- */
const seen = {}; const put = (id, html) => { if (seen[id] !== html) { seen[id] = html; $(id).innerHTML = html; } };
function bars() { const n = foe?.boss ? 3 : 1; put('foeBars', '<div class="bar"><i></i></div>'.repeat(n)); }
function hud() {
  const on = state === 'fight' && foe; $('foe').style.opacity = on && result !== 'won' ? 1 : 0;
  if (on) { put('foeName', `${foe.name} <small>${foe.boss ? KING.stages[stage].title : foe.def.title}</small>`); [...$('foeBars').children].forEach((b, i) => { const k = foe.boss ? (i < 2 - stage ? 1 : i === 2 - stage ? foe.hp / foe.max : 0) : foe.hp / foe.max; b.firstChild.style.transform = `scaleX(${clamp(k, 0, 1)})`; }); }
  put('hearts', '♥'.repeat(Math.max(0, hearts)) + `<s>${'♥'.repeat(HEARTS - Math.max(0, hearts))}</s>`); $('hp').firstChild.style.transform = `scaleX(${clamp(you.hp / you.max, 0, 1)})`; $('stamina').firstChild.style.transform = `scaleX(${clamp(you.stamina / 100, 0, 1)})`;
  put('gear', `${you.w.name}${you.guarded ? '<small>and a shield</small>' : you.w.two ? `<small>two-handed${you.shield ? ', shield put away' : ', no shield'}</small>` : ''}`);
  const d = you.limp <= 0 && (state === 'fight' || state === 'rest') && world.nearDrop();
  put('prompt', d ? `<b>E</b> ${d.kind === 'shield' ? 'Take the shield' : `Swap for ${WEAPONS[d.kind].name}${WEAPONS[d.kind].two ? ' (two-handed, no shield)' : ''}`}` : state === 'rest' ? (nearGong() ? '<b>Left click</b> Smack the gong' : 'Pick a weapon, then smack the gong with it when you are ready') : state === 'fight' && bout === 0 && clock < 14 && you.limp <= 0 ? 'Left click to swing, right click to block, Space to roll' : '');
  $('vignette').style.opacity = Math.max(hurtT * 0.7, state === 'fight' && you.hp < 30 ? 0.35 : 0);
}

/* ---------- the loop ---------- */
function follow(dt) {
  mouseT += dt; const t = state === 'fight' && foe && !foe.dead ? aimAt() || foe : null;
  if (t && mouseT > 0.9) { const x = t.pos.x - you.pos.x, z = t.pos.z - you.pos.z; if (Math.hypot(x, z) > 1.2) cam.yaw += turnTo(cam.yaw, Math.atan2(x, z)) * Math.min(1, dt * 2.4); }
  cam.at.lerp(V(you.pos.x, 1.45, you.pos.z), 1 - Math.exp(-12 * dt));
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), c = Math.cos(cam.pitch), big = foe?.size > 1.3 ? 1.1 : 0; let back = 4.7 + big; const top = 0.95 + Math.sin(cam.pitch) * back;
  const spot = (b) => V(cam.at.x - sy * c * b - cy * 1.05, cam.at.y + top, cam.at.z - cy * c * b + sy * 1.05); let p = spot(back); while (Math.hypot(p.x, p.z) > 12.5 && back > 1.2) p = spot(back -= 0.2);
  if (back < 3) p.y += (3 - back) * 0.5;
  camera.position.copy(p); camera.lookAt(cam.at.x + sy * 2.5 - cy * 0.75, cam.at.y - 0.25, cam.at.z + cy * 2.5 + sy * 0.75);
}
function update(real) {
  world.slow -= real; const dt = real * (world.slow > 0 ? 0.3 : 1), live = state === 'fight' || state === 'rest';
  if (live) control(dt); else if (state !== 'menu' && !you.walkTo) you.wish.set(0, 0, 0);
  if (state === 'fight') { clock += real; if ((barkT -= real) < 0 && result === null) bark(foe.boss ? fresh(KING.stages[stage].barks) : fresh(foe.def.barks, CHATTER)); if (you.hp < 28 && you.hp > 0) remark('weak', WEAK); if (foe.hp < foe.max / 2) remark('half', HALFWAY); }
  if (state === 'cheer') you.hp = Math.min(you.max, you.hp + real * 45); // wounds only close while they are cheering for you
  world.update(dt, state === 'fight' && result !== 'won'); if (!world.fighters.includes(king)) king.tick(dt, false);
  if (state === 'scene' || state === 'end') for (const f of world.fighters) if (f.dance) { f.face += dt * 1.6; }
  arena.update(dt); hurtT = Math.max(0, hurtT - real * 2);
  director.tick(real); director.tickBark(real); if (noteT > 0 && ((noteT -= real) <= 0 || director.on || !you.w.two)) { noteT = 0; $('note').classList.add('hidden'); } if (cardT > 0 && (cardT -= real) <= 0) $('card').classList.add('hidden');
  crowdMood(clamp(arena.cheer, 0, 1), !!director.line || !!director.barking);
  if (state === 'cheer') { cam.yaw += real * 0.85; cam.pitch += (0.12 - cam.pitch) * Math.min(1, real * 2); mouseT = 0; }
  smackGong();
  if (state === 'menu') portrait(real);
  else if (!director.on && state !== 'end') follow(real);
  world.shake = Math.max(0, world.shake - real * 1.8); if (world.shake > 0) { const k = world.shake * world.shake * 0.22, t = performance.now() / 1000; camera.position.x += Math.sin(t * 61) * k; camera.position.y += Math.sin(t * 47) * k; }
  if (arrow.visible) { arrow.position.set(arena.gong.position.x, 3 + Math.sin(performance.now() * 0.004) * 0.12, arena.gong.position.z); arrow.rotation.y += real * 1.5; }
  listen(camera.position, Math.atan2(camera.getWorldDirection(V()).x, camera.getWorldDirection(V()).z) + Math.PI); hud();
}
function draw() {
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.render(scene, camera);
  const b = director.barking; if (!b?.inset || director.on) return;
  const h = king.p.head; kingCam.position.set(h.x + 0.7, h.y + 0.05, h.z + 3.3); kingCam.lookAt(h.x, h.y - 0.12, h.z);
  const box = $('frame').getBoundingClientRect(), y = innerHeight - box.bottom + 4; renderer.setScissorTest(true); renderer.setScissor(box.left + 4, y, 244, 160); renderer.setViewport(box.left + 4, y, 244, 160); renderer.shadowMap.autoUpdate = false; renderer.render(scene, kingCam); renderer.shadowMap.autoUpdate = true; renderer.setScissorTest(false);
}
const timer = new THREE.Clock(); let slowT = 0;
renderer.setAnimationLoop(() => {
  const real = Math.min(timer.getDelta(), 0.05); if (window.__hold) return; if (paused) return;
  update(real); draw();
  slowT = real > 0.026 ? slowT + real : Math.max(0, slowT - real * 2); if (slowT > 1.5 && sharp > 0.7) { slowT = 0; sharp = Math.max(0.7, sharp * 0.8); renderer.setPixelRatio(sharp); } // slow machine: trade sharpness for speed
});
window.__game = { world, you, king, cam, keys, director, update, draw, get foe() { return foe; }, get state() { return state; }, get hearts() { return hearts; }, get stage() { return stage; }, get bout() { return bout; }, get result() { return result; } };
