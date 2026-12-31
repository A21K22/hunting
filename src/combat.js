// The rules: who hits whom, what blocks what, things that fly, things on the floor, and how the foes think.
import * as THREE from 'three';
import { Beast } from './beasts.js';
import { Fighter, RING, turnTo } from './fighter.js';
import { WEAPONS, weaponMesh, shieldMesh, matte } from './weapons.js';
import { MINIONS, LEVELS } from './roster.js';
import { sfx } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), pick = (a) => a[(Math.random() * a.length) | 0], between = ([a, b]) => a + Math.random() * (b - a);

/* ---------- dust and little stars ---------- */
class Puffs {
  constructor(scene, n = 140) {
    this.m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), n); this.m.frustumCulled = false; scene.add(this.m);
    this.list = Array.from({ length: n }, () => ({ p: V(0, -9, 0), v: V(), age: 1, life: 1, r: 0 })); this.i = 0; this.o = new THREE.Object3D(); const c = new THREE.Color(0xffffff); for (let k = 0; k < n; k++) this.m.setColorAt(k, c);
  }
  at(p, colour, n = 6, speed = 2, r = 0.12, up = 1) {
    const c = new THREE.Color(colour);
    for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % this.list.length, q = this.list[i]; q.p.copy(p); q.v.set(Math.random() - 0.5, Math.random() * up, Math.random() - 0.5).multiplyScalar(speed * 1.6); q.age = 0; q.life = 0.35 + Math.random() * 0.4; q.r = r * (0.6 + Math.random() * 0.8); this.m.setColorAt(i, c); }
    this.m.instanceColor.needsUpdate = true;
  }
  update(dt) { this.list.forEach((q, i) => { q.age += dt; const k = Math.max(0, 1 - q.age / q.life); q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.exp(-3 * dt)); this.o.position.copy(q.p); this.o.scale.setScalar(Math.max(0.0001, q.r * Math.sin(Math.min(1, k * 1.4) * Math.PI / 2))); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); this.m.instanceMatrix.needsUpdate = true; }
}

const SHOTS = {
  orb: { r: 0.2, damage: 20, colour: 0x8fb3a0, speed: 6.5, home: 1.1 },
  fan: { r: 0.17, damage: 16, colour: 0x8fb3a0, speed: 7.5, spread: [-0.35, 0, 0.35] },
  stars: { r: 0.13, damage: 13, colour: 0xaab0b5, speed: 13, spread: [-0.16, 0, 0.16], spin: true },
  fire: { r: 0.34, damage: 26, colour: 0xd98a4a, speed: 9.5, home: 0.5, hot: true },
  flame: { r: 0.24, damage: 12, colour: 0xd98a4a, speed: 10.5, life: 0.72, hot: true, push: 2 },
  yours: { r: 0.2, damage: 1, colour: 0x8fb3a0, speed: 12, home: 1.6 },
};

const HOT = [0xe0954f, 0xd97b42, 0xf0c078, 0xc4623a].map((c) => new THREE.MeshBasicMaterial({ color: c })), FLAME = new THREE.IcosahedronGeometry(0.24, 1);

export class World {
  constructor(scene, arena) { Object.assign(this, { scene, arena, level: LEVELS.medium, fighters: [], shots: [], rings: [], drops: [], you: null, slow: 0, shake: 0, stats: { parries: 0, hearts: 0, time: 0 } }); this.puffs = new Puffs(scene); }
  get foes() { return this.fighters.filter((f) => f.team === 'foe' && !f.dead); }
  add(def, x, z) { const f = new (def.beast ? Beast : Fighter)(this.scene, def, x, z); if (f.team === 'foe') this.harden(f); this.fighters.push(f); return f; }
  harden(f) { const l = this.level; f.hp = f.max = Math.round(f.max * l.hp); f.speed *= l.speed; f.poise *= l.poise; }
  clear(keepYou = true) {
    for (const f of this.fighters) if (!(keepYou && f === this.you)) f.remove();
    this.fighters = keepYou && this.you ? [this.you] : [];
    this.shots.forEach((s) => this.scene.remove(s.obj)); this.rings.forEach((r) => this.scene.remove(r.obj)); this.drops.forEach((d) => this.scene.remove(d.obj)); this.shots = []; this.rings = []; this.drops = [];
  }

  /* ----- hitting ----- */
  // returns true if it landed on something, even a shield
  strike(by, on, { damage, push, dx, dz, melee, heavy, how }) {
    if (on.dead || on.safe > 0 || on.asleep) return false;
    if (on.team === 'you') on.lastHit = { by, how }; // so the light can explain it afterwards
    const mid = on.p.chest.clone(), facing = Math.abs(turnTo(on.yaw, Math.atan2(-dx, -dz))) < 1.2;
    if (on.blocking && facing && on.limp <= 0) {
      if (on.blockT < this.level.parry && on.team === 'you') {
        this.stats.parries++; on.stamina = Math.min(100, on.stamina + 25); sfx.parry(on.pos); this.arena.cheer = Math.max(this.arena.cheer, 0.7); sfx.cheer(0.4); this.puffs.at(mid, 0xe9d9a6, 12, 3, 0.07); this.slow = 0.18; this.onParry?.();
        if (melee) { by.stagger(by.boss ? 0.9 : 1.3); by.knock(-dx, -dz, 4); }
        return 'parry';
      }
      const shield = on.guarded, cost = damage * (shield ? 0.7 : 1.25);
      sfx.clang(on.pos); this.puffs.at(mid, 0xcfc6b4, 5, 2, 0.06); on.shove.x += dx * push * 0.45; on.shove.z += dz * push * 0.45; on.stamina -= cost;
      if (on.stamina <= 0) { on.stamina = 0; on.stagger(0.9); on.knock(dx, dz, push * 0.6); }
      if (on.team === 'you') this.hurt(on, damage * (shield ? 0.08 : 0.25), dx, dz, 0, true); else if (melee && by.state === 'swing') by.shove.addScaledVector(V(-dx, 0, -dz), 2.5);
      return true;
    }
    this.hurt(on, damage, dx, dz, push, false, heavy); return true;
  }
  hurt(on, damage, dx, dz, push, blocked, heavy) {
    on.hp -= damage;
    if (!blocked) {
      const hard = Math.min(1, damage / 40); sfx.hit(on.pos, hard); this.puffs.at(on.p.chest, 0xd8c8a4, 5 + hard * 7, 2.4, 0.09); on.knock(dx, dz, push + damage * 0.08);
      this.shake = Math.max(this.shake, on.team === 'you' ? 0.25 + hard * 0.3 : hard * 0.25); if (hard > 0.5) this.slow = Math.max(this.slow, 0.06);
      on.hurtPoise += damage;
      if (on.hp > 0 && on.hurtPoise >= on.poise && !(on.firm > 0)) { on.hurtPoise = 0; if (on.team === 'foe' && !on.minion) { on.firm = 3; on.cool = Math.min(on.cool, 0.15); } on.stagger(on.team === 'you' ? 0.32 : 0.5, heavy || push > 11 ? 0.55 : 0); if (on.limp > 0.3) sfx.flop(on.pos); }
      if (on.team === 'you') { if (hard > 0.55) sfx.gasp(0.7); this.onHurt?.(); on.safe = 0.35; }
    }
    if (on.hp <= 0 && !on.dead) this.onEmpty(on, dx, dz, push);
  }
  fell(f, dx, dz, push) {
    f.die(dx, dz, 3 + push * 0.45); sfx.flop(f.pos); this.arena.cheer = 1; sfx.cheer(f.minion ? 0.4 : 1);
    f.dropIn = 0.9;
  }
  swing(f) {
    const m = f.move, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw); const late = m.late ?? (m.leap ? 0.7 : 0); if (f.t < m.swing * late) return; // still in the air: nothing to hit you with yet
    for (const o of this.fighters) {
      if (o.team === f.team || o.dead || m.struck.has(o)) continue;
      const x = o.pos.x - f.pos.x, z = o.pos.z - f.pos.z, d = Math.hypot(x, z) || 0.01;
      if (d - o.radius > m.reach || (d > 0.8 * f.size && Math.abs(turnTo(f.yaw, Math.atan2(x, z))) > m.arc)) continue;
      if (o.state === 'dodge' || o.safe > 0) continue;
      m.struck.add(o);
      const bump = m.leap && f.team === 'foe' && d < f.radius + o.radius + 0.5; // he landed on you, the weapon did not
      if (this.strike(f, o, { damage: m.damage * (bump ? 0.3 : 1), push: m.push, dx: x / d, dz: z / d, melee: true, heavy: m.heavy, how: m.style }) === 'parry') return;
    }
  }

  /* ----- things that fly, spread or lie about ----- */
  shoot(f, kind, target, extra = {}) {
    const s = SHOTS[kind], from = f.muzzle?.() || f.p.handR.clone().setY(Math.max(1.1, f.p.handR.y)), aim = target ? Math.atan2(target.pos.x - from.x, target.pos.z - from.z) : f.yaw;
    for (const off of s.spread || [0]) {
      const a = aim + off, d = target ? Math.min(14, Math.hypot(target.pos.x - from.x, target.pos.z - from.z)) : 8, obj = new THREE.Mesh(kind === 'stars' ? new THREE.OctahedronGeometry(s.r * 1.3).scale(1, 0.2, 1) : new THREE.SphereGeometry(s.r, 14, 10), matte(s.colour, 0.5));
      obj.castShadow = true; obj.position.copy(from); if (s.hot) obj.material = HOT[Math.random() * HOT.length | 0]; this.scene.add(obj);
      const v = V(Math.sin(a) * s.speed, 0, Math.cos(a) * s.speed); if (s.arc) { const t = d / s.speed; v.y = (1 - from.y) / t + 5 * t; } else v.y = from.y > 1.4 ? (0.9 - from.y) / Math.max(0.2, d / s.speed) : -0.2;
      this.shots.push({ ...s, kind, obj, v, by: f, team: f.team, life: s.life || 3.2, damage: s.damage * (f.def.power || 1) * (f.team === 'foe' ? this.level.damage : 1), ...extra });
    }
    if (kind === 'fire') sfx.flame(f.pos); else kind === 'orb' || kind === 'fan' || kind === 'yours' ? sfx.cast(f.pos) : sfx.swing(f.pos);
  }
  // a stretch of dragon breath: a stream of short-lived flames from the mouth
  breathe(f, dt) {
    f.puffT = (f.puffT || 0) - dt; if (f.puffT > 0) return; f.puffT = 0.045;
    const m = f.move, s = SHOTS.flame, from = f.muzzle(), side = Math.atan2(from.x - f.pos.x, from.z - f.pos.z), a = f.yaw + turnTo(f.yaw, side) * 0.8 + (Math.random() - 0.5) * 0.3, obj = new THREE.Mesh(FLAME, HOT[Math.random() * HOT.length | 0]); obj.position.copy(from); this.scene.add(obj);
    this.shots.push({ ...s, kind: 'flame', obj, v: V(Math.sin(a) * s.speed, m.show ? 2.5 + Math.random() * 2 : (0.7 - from.y) / 0.5 + Math.random() * 1.2, Math.cos(a) * s.speed), by: f, team: f.team, show: m.show, floor: 0.25, damage: s.damage * f.def.power * this.level.damage });
  }
  throwWeapon(f, target) {
    const kind = f.weapon, obj = weaponMesh(kind), from = f.p.handR.clone().setY(1.25); obj.position.copy(from); this.scene.add(obj);
    const a = target ? Math.atan2(target.pos.x - from.x, target.pos.z - from.z) : f.yaw;
    this.shots.push({ r: 0.4, obj, v: V(Math.sin(a) * 15, 1.2, Math.cos(a) * 15), g: 3, by: f, team: f.team, life: 1.4, damage: WEAPONS[kind].damage * 1.7, push: 10, weapon: kind, tumble: true });
    f.arm('fists'); sfx.swing(f.pos, true);
  }
  land(s) { this.scene.remove(s.obj); if (s.weapon) this.drop(s.weapon, s.obj.position); else if (s.kind !== 'flame') this.puffs.at(s.obj.position, s.colour, s.hot ? 22 : 7, s.hot ? 4 : 2, s.hot ? 0.16 : 0.08); }
  // spared = whoever the blow itself already hit: nobody pays twice for one slam
  ring(f, max, damage, spared) {
    const obj = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 48).rotateX(Math.PI / 2), matte(0xd9c8a0)), x = f.pos.x + Math.sin(f.yaw) * f.w.len * f.size * 0.8, z = f.pos.z + Math.cos(f.yaw) * f.w.len * f.size * 0.8;
    obj.position.set(x, 0.08, z); this.scene.add(obj); this.rings.push({ obj, by: f, team: f.team, r: 0.6, max, damage, struck: new Set(spared) }); sfx.slam(f.pos); this.shake = Math.max(this.shake, 0.45); this.puffs.at(V(x, 0.2, z), 0xc4ae86, 18, 4, 0.2, 0.7);
  }
  drop(kind, at) {
    if (kind === 'fists') return;
    const obj = new THREE.Group(), thing = kind === 'shield' ? shieldMesh() : weaponMesh(kind), r = Math.hypot(at.x, at.z), k = r > RING - 0.8 ? (RING - 0.8) / r : 1;
    if (kind === 'shield') { thing.rotation.x = -Math.PI / 2; thing.position.y = 0.06; } else { thing.rotation.set(Math.PI / 2, 0, 0); thing.position.set(0, 0.1, -WEAPONS[kind].len / 2); }
    obj.add(thing); const halo = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.8, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0e4c4, transparent: true, opacity: 0.75 })); halo.position.y = 0.03; obj.add(halo);
    obj.position.set(at.x * k, 0, at.z * k); obj.rotation.y = Math.random() * 6; this.scene.add(obj); this.drops.push({ kind, obj, halo });
  }
  nearDrop() { let best = null, near = 1.9; for (const d of this.drops) { const l = Math.hypot(d.obj.position.x - this.you.pos.x, d.obj.position.z - this.you.pos.z); if (l < near) { near = l; best = d; } } return best; }
  take(d) {
    const you = this.you; this.scene.remove(d.obj); this.drops.splice(this.drops.indexOf(d), 1); sfx.pickup();
    if (d.kind === 'shield') you.shieldUp(true); else { const old = you.weapon; you.arm(d.kind); this.drop(old, you.pos); }
    if (you.shield && you.w.two) this.onTwoHanded?.();
  }

  /* ----- one tick of everything. thinking = are the foes allowed to act? ----- */
  update(dt, thinking) {
    for (const f of [...this.fighters]) {
      if (f.firm > 0) f.firm -= dt; // just been staggered: he will not be pushed around again for a moment
      if (f.team === 'foe') { if (thinking && !f.dead && !f.asleep) this.think(f, dt); else if (!f.walkTo) f.wish.set(0, 0, 0); }
      if (f.walkTo) { const x = f.walkTo.x - f.pos.x, z = f.walkTo.z - f.pos.z, d = Math.hypot(x, z); if (d < 0.15) { f.walkTo = null; f.wish.set(0, 0, 0); } else { f.wish.set(x / d, 0, z / d).multiplyScalar(Math.min(1, d * 2)); f.face = Math.atan2(x, z); } }
      f.tick(dt, !f.free);
      const m = f.move;
      if (m && f.state === 'swing') { this.swing(f); if (m.breath) this.breathe(f, dt); }
      if (m?.started) { m.started = false; if (m.breath) sfx.flame(f.pos); if (m.style === 'roar' && f.def.beast) this.shake = Math.max(this.shake, 0.7); if (m.shot) this.shoot(f, m.shot, f.team === 'you' ? f.aim : this.you, m.extra); if (m.summon) this.summon(f, m); if (m.throwIt) this.throwWeapon(f, f.aim); }
      if (m?.ended) { m.ended = false; if (m.ring) this.ring(f, m.ring, m.damage * 0.75, m.struck); }
      if (f.dropIn > 0 && (f.dropIn -= dt) <= 0) { f.weaponObj.visible = false; this.drop(f.weapon, f.def.beast ? f.p.head : f.p.tip.clone().add(f.p.handR).multiplyScalar(0.5)); if (f.def.extra) this.drop(f.def.extra, f.p.hip); if (f.off) f.off.visible = false; if (f.shield) { f.shield.visible = false; if (!this.you.shield) this.drop('shield', f.p.handL); } }
      if (f.minion && f.dead && f.t > 2.2) { f.obj.position.y -= dt * 0.7; if (f.t > 3.4) { f.remove(); this.fighters.splice(this.fighters.indexOf(f), 1); } }
    }
    // nobody stands inside anybody
    for (let i = 0; i < this.fighters.length; i++) for (let j = i + 1; j < this.fighters.length; j++) {
      const a = this.fighters[i], b = this.fighters[j]; if (a.dead || b.dead || a.limp > 0 || b.limp > 0 || a.free || b.free) continue;
      const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = Math.hypot(x, z) || 0.01, min = a.radius + b.radius + 0.12 + (a.snout?.(x, z) || 0) + (b.snout?.(-x, -z) || 0); if (d >= min) continue;
      const k = b.size / (a.size + b.size), e = min - d; a.pos.x -= x / d * e * k; a.pos.z -= z / d * e * k; b.pos.x += x / d * e * (1 - k); b.pos.z += z / d * e * (1 - k);
    }
    this.shots = this.shots.filter((s) => {
      const p = s.obj.position; s.life -= dt; if (s.arc) s.v.y -= 10 * dt; if (s.g) s.v.y -= s.g * dt;
      if (s.home) { const t = s.team === 'foe' ? this.you : this.nearest(p, 'foe'); if (t && !t.dead) { const want = V(t.pos.x - p.x, 0, t.pos.z - p.z).normalize().multiplyScalar(s.speed); const y = s.v.y; s.v.lerp(want, Math.min(1, s.home * dt)); s.v.y = y; if (p.y < 1) s.v.y = 0; } }
      p.addScaledVector(s.v, dt); if (s.kind === 'flame') { s.obj.scale.setScalar(Math.sin(Math.min(1, (0.8 - s.life) * 1.6) * Math.PI * 0.75) * 2.2 + 0.25); if (p.y < s.floor) { p.y = s.floor; s.v.y = 0; } if (s.show) { if (s.life > 0) return true; this.scene.remove(s.obj); return false; } }
      if (s.tumble) s.obj.rotation.set(1.2, Math.atan2(s.v.x, s.v.z), 0), s.obj.rotateX(-s.life * 16); else if (s.spin) s.obj.rotation.y += dt * 18;
      for (const o of this.fighters) {
        if (o.team === s.team || o.dead || o.asleep) continue;
        const x = o.pos.x - p.x, z = o.pos.z - p.z; if (Math.hypot(x, z) > o.radius + s.r + 0.08 || p.y > 2.2 * o.size) continue;
        if (o.state === 'dodge' || o.safe > 0) continue;
        const l = Math.hypot(s.v.x, s.v.z) || 1, got = this.strike(s.by, o, { damage: s.damage, push: s.push || 4, dx: s.v.x / l, dz: s.v.z / l, how: s.kind });
        if (got === 'parry' && !s.weapon) { s.team = 'you'; s.v.multiplyScalar(-1.5); s.v.y = 0; s.arc = false; s.home = 2.5; s.speed *= 1.5; s.damage *= 1.6; s.life = 2.5; return true; } // sent back
        this.land(s); return false;
      }
      if (s.life < 0 || p.y < 0.08 || Math.hypot(p.x, p.z) > RING + 0.3) { this.land(s); return false; }
      return true;
    });
    this.rings = this.rings.filter((r) => {
      r.r += dt * 7.5; r.obj.scale.set(r.r, 1 + 1.4 * (1 - r.r / r.max), r.r);
      for (const o of this.fighters) { if (o.team === r.team || o.dead || r.struck.has(o)) continue; const x = o.pos.x - r.obj.position.x, z = o.pos.z - r.obj.position.z, d = Math.hypot(x, z) || 0.01; if (Math.abs(d - r.r) > 0.42) continue; r.struck.add(o); if (o.state !== 'dodge') this.strike(r.by, o, { damage: r.damage, push: 9, dx: x / d, dz: z / d, how: 'ring' }); }
      if (r.r < r.max) return true; this.scene.remove(r.obj); r.obj.geometry.dispose(); return false;
    });
    const t = performance.now() / 1000; for (const d of this.drops) d.halo.scale.setScalar(1 + Math.sin(t * 2.5) * 0.06);
    this.puffs.update(dt);
  }
  nearest(p, team) { let best = null, near = 1e9; for (const f of this.fighters) { if (f.team !== team || f.dead || f.asleep) continue; const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z); if (d < near) { near = d; best = f; } } return best; }

  /* ----- helpers ----- */
  call(kind, x, z, rise = true) { const f = this.add({ ...MINIONS[kind], kind }, x, z); f.minion = true; f.moves = f.def.moves; f.cool = 0.8 + Math.random(); f.face = f.yaw = Math.atan2(this.you.pos.x - x, this.you.pos.z - z); if (rise) { sfx.pop(f.pos); this.puffs.at(V(x, 0.4, z), 0xc4ae86, 12, 2.5, 0.18); } return f; }
  summon(f, m) {
    const have = this.foes.filter((o) => o.minion).length;
    for (let i = 0; i < Math.min(2, m.most - have); i++) { const a = Math.random() * 6.3, x = f.pos.x + Math.sin(a) * 1.8, z = f.pos.z + Math.cos(a) * 1.8, k = Math.min(1, (RING - 1) / Math.hypot(x, z)); this.call(m.summon, x * k, z * k); }
  }

  /* ----- what goes through a foe's head ----- */
  plan(f, m) {
    const w = f.w, l = this.level, power = (f.def.power || 1) * l.damage, z = f.size;
    return { swing: w.swing, rest: w.rest * 1.5, arc: w.arc, push: w.push, heavy: w.heavy, ...m, wind: (m.wind ?? w.wind) * l.wind, reach: (m.reach ?? w.reach) * z, damage: (m.damage ?? w.damage) * power };
  }
  think(f, dt) {
    const you = this.you, x = you.pos.x - f.pos.x, z = you.pos.z - f.pos.z, d = Math.hypot(x, z) || 0.01, def = f.def;
    f.face = Math.atan2(x, z);
    f.blockFor = (f.blockFor || 0) - dt; if (f.blocking && f.blockFor <= 0) f.blocking = false;
    if (f.state === 'rest' && f.move.combo?.length && f.t > 0.05 && d < f.move.reach * 1.5) { const [style, ...more] = f.move.combo; f.attack({ ...f.move, style, combo: more, wind: f.move.wind * 0.62, leap: 0, ring: 0, lunge: style === 'thrust' ? 6 : 2.5 }); return; }
    if (f.busy || f.limp > 0) { f.wish.set(0, 0, 0); if (f.state === 'wind') f.wish.set(x / d, 0, z / d); return; }
    f.cool -= dt;
    // sees yours coming
    const threat = you.state === 'wind' && d < you.w.reach + 1;
    if (threat && !f.saw) { f.saw = true; if (Math.random() < (def.evade || 0) && f.cool > 0.1) { const s = Math.random() < 0.5 ? 1 : -1; f.dodge(-z * s - x * 0.7, x * s - z * 0.7); return; } if (Math.random() < (def.block || 0)) { f.blocking = true; f.blockFor = 0.75; } }
    if (!threat) f.saw = false;
    const others = this.foes.filter((o) => o !== f && (o.state === 'wind' || o.state === 'swing')).length, down = you.dead || you.limp > 0 || you.asleep;
    if (f.cool <= 0 && !f.blocking && !down && others < (f.minion ? this.level.crowd - 1 : this.level.crowd)) {
      const can = f.moves.filter((m) => { const reach = (m.reach ?? f.w.reach) * f.size, far = m.far ?? reach * 0.92 + (m.lunge || 0) * (m.swing ?? f.w.swing) * 0.7; return d >= (m.near || 0) && d <= far && !(m.summon && this.foes.filter((o) => o.minion).length >= m.most - 1); });
      let r = Math.random() * can.reduce((s, m) => s + (m.rate || 1), 0);
      for (const m of can) if ((r -= m.rate || 1) <= 0) { f.attack(this.plan(f, m)); f.cool = between(f.restFor || def.rest) * this.level.rest; if (Math.random() < 0.4) f.side = -(f.side || 1); return; }
    }
    // otherwise circle at arm's length, closing in when it is time to swing
    f.side ||= Math.random() < 0.5 ? 1 : -1; if (f.hitWall) f.side = -f.side;
    const keep = f.cool <= 0 && !down && def.keep < 4 ? f.w.reach * f.size * 0.75 : def.keep + (down ? 1.5 : 0), toward = THREE.MathUtils.clamp((d - keep) * 1.2, -0.75, 1), round = Math.abs(toward) < 0.85 ? 0.42 * f.side : 0.15 * f.side;
    f.wish.set(x / d * toward - z / d * round, 0, z / d * toward + x / d * round); if (f.wish.lengthSq() > 1) f.wish.normalize();
  }
}
