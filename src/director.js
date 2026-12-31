// The camera and the talking. Scenes are plain async functions: await a line, a pause or a walk.
import * as THREE from 'three';
import { THRONE } from './arena.js';
import { sfx } from './audio.js';
import { prosody } from './speech.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = (id) => document.getElementById(id);
const SPEED = 32; // letters a second

export class Director {
  constructor(camera, cast) { Object.assign(this, { camera, cast, waits: [], on: false, pos: V(), look: V(), atPos: V(), atLook: V(), drift: V(), skip: false, line: null }); }
  // wait until fn() is true
  until(fn) { return new Promise((done) => this.waits.push({ fn, done })); }
  wait(s) { let t = s; return this.until((dt) => this.skip || (t -= dt) <= 0); }
  press() { if (this.line) { if (this.line.n < this.line.text.length) this.line.n = this.line.text.length; else this.line.go = true; } }
  begin() { this.on = true; this.skip = false; document.body.classList.add('scene'); $('skip').classList.remove('hidden'); }
  end() { this.on = false; this.skip = false; document.body.classList.remove('scene'); $('talk').classList.add('hidden'); $('skip').classList.add('hidden'); }

  // cut to somebody. The camera then goes where they go, so nobody walks out of their own close-up
  shot(who, { cut = true, wide = 0 } = {}) {
    const f = typeof who === 'string' && who !== 'gate' ? this.cast(who) : who === 'gate' ? this.cast('foe') : who; this.drift.set(0, 0, 0); this.subject = null; const long = f?.bones?.stand;
    if (who === 'arena') { this.pos.set(7.5, 6.2, 10.5); this.look.set(0, 1.4, -4); this.drift.set(-0.35, -0.05, -0.2); }
    else if (who === 'gate') { const away = (long ? 5.6 : 4.4) * (0.5 + f.size * 0.5); this.pos.set(2.3, 1.6, Math.max(f.pos.z + away, -11.6)); this.look.set(f.pos.x, (long ? 1.15 : 1.05) * f.size, f.pos.z); this.follow(f, away); }
    else if (f) {
      const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), s = f.size, fire = f.def?.beast === 'dragon', back = (f.floor > 1 ? 2.15 : (fire ? 3 : long ? 4.4 : 2.7) + wide) * (0.55 + s * 0.45), side = (f === this.last ? 1 : -1) * (fire ? 4.6 : long ? 1.9 : 0.8); this.last = f === this.last ? null : f;
      const h = f.floor + (long ? long.head[1] + 0.1 : f.mood === 'kneel' ? 1.25 : 1.55) * s;
      this.pos.set(f.pos.x + fx * back + fz * side, h + 0.12, f.pos.z + fz * back - fx * side); this.look.set(f.pos.x + (long ? fx * s * 0.6 : 0), h - 0.38, f.pos.z + (long ? fz * s * 0.6 : 0));
      if (f.floor < 1) { const r = Math.hypot(this.pos.x, this.pos.z); if (r > 12.4 && !f.free) { this.pos.x *= 12.4 / r; this.pos.z *= 12.4 / r; } if (f.free && f.pos.z < -11) this.pos.x = THREE.MathUtils.clamp(this.pos.x, -1.5, 1.5); }
      if (f.dead) { const q = f.p.head; this.look.set(q.x, 0.25, q.z); this.pos.set(q.x, 0, q.z).multiplyScalar(0.55).setY(1.7 * (0.5 + s * 0.5)); if (this.pos.distanceTo(this.look) < 2.4) this.pos.z += 2.4; } // a last word from the floor
      this.drift.set(-fx, 0, -fz).multiplyScalar(0.12); this.follow(f, 0);
    }
    if (cut) { this.atPos.copy(this.pos); this.atLook.copy(this.look); }
  }
  // away = 0 keeps exactly this framing, otherwise only back off when they come closer than that
  follow(f, away) { this.subject = { f, away, x: f.pos.x, z: f.pos.z }; }
  track() {
    const s = this.subject; if (!s) return; const x = s.f.pos.x - s.x, z = s.f.pos.z - s.z; s.x = s.f.pos.x; s.z = s.f.pos.z; if (!x && !z) return;
    this.look.x += x; this.look.z += z; this.atLook.x += x; this.atLook.z += z;
    if (!s.away) { this.pos.x += x; this.pos.z += z; this.atPos.x += x; this.atPos.z += z; } else { const want = s.f.pos.z + s.away; if (this.pos.z < want) { this.pos.z = want; } }
  }
  frame(pos, look, drift = V(), cut = true) { this.subject = null; this.pos.copy(pos); this.look.copy(look); this.drift.copy(drift); if (cut) { this.atPos.copy(pos); this.atLook.copy(look); } }

  async say(who, text, { shot = true } = {}) {
    if (this.skip) return;
    const f = this.cast(who); if (shot) this.shot(who);
    $('who').textContent = who === 'you' ? this.playerName : f.name; $('talk').className = who; $('line').textContent = '';
    const line = this.line = { f, text, n: 0, hold: 1.3 + text.length * 0.032, go: false, say: prosody(f, text), heard: 0 }; this.onLine?.(f, text);
    await this.until(() => this.skip || line.go);
    f.talking = 0; if (this.line === line) this.line = null; $('talk').classList.add('hidden');
  }
  async script(lines) { for (const [who, text] of lines) await this.say(who, text); }

  // every syllable the text has reached since last time
  speak(l) {
    const v = l.f.def.voice; if (!v || v.beast) return; let s = null; while (l.heard < l.say.length && l.say[l.heard].at <= l.n) s = l.say[l.heard++];
    const now = performance.now(); if (s && (s.shout || now - (l.last || 0) > 105)) { l.last = now; sfx.mumble(v, s); }
  }

  tick(dt) {
    const l = this.line;
    if (l) {
      if (l.n < l.text.length) { l.n = Math.min(l.text.length, l.n + dt * SPEED); l.f.talking = 0.12; this.speak(l); }
      else if ((l.hold -= dt) <= 0) l.go = true;
      const s = l.text.slice(0, Math.floor(l.n)); if ($('line').textContent !== s) $('line').textContent = s;
    }
    this.waits = this.waits.filter((w) => { if (!w.fn(dt)) return true; w.done(); return false; });
    if (!this.on) return;
    this.track(); this.pos.addScaledVector(this.drift, dt);
    this.atPos.lerp(this.pos, 1 - Math.exp(-5 * dt)); this.atLook.lerp(this.look, 1 - Math.exp(-6 * dt));
    this.camera.position.copy(this.atPos); this.camera.lookAt(this.atLook);
  }

  /* ----- a remark from the balcony while you fight, with his face in the corner ----- */
  bark(text, inset) {
    const king = this.cast('king'); this.barking = { f: king, say: prosody(king, text), heard: 0, text, t: 2.2 + text.length * 0.045, n: 0, inset, king };
    $('bark').textContent = `“${text}”`; $('barkBox').classList.remove('hidden'); $('barkBox').classList.toggle('inset', inset);
  }
  hushBark() { this.barking = null; $('barkBox').classList.add('hidden'); }
  tickBark(dt) {
    const b = this.barking; if (!b) return; b.n += dt * SPEED * 0.75; b.t -= dt;
    if (b.n < b.text.length) { b.king.talking = 0.12; this.speak(b); }
    if (b.t < 0) this.hushBark();
  }
}
export { THRONE };
