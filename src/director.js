// The camera and the talking. Scenes are plain async functions: await a line, a pause or a walk.
import * as THREE from 'three';
import { THRONE } from './arena.js';
import { sfx } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = (id) => document.getElementById(id);
const PITCH = { king: 120, foe: 165, you: 205 };

export class Director {
  constructor(camera, cast) { Object.assign(this, { camera, cast, waits: [], on: false, pos: V(), look: V(), atPos: V(), atLook: V(), drift: V(), skip: false, line: null }); }
  // wait until fn() is true
  until(fn) { return new Promise((done) => this.waits.push({ fn, done })); }
  wait(s) { let t = s; return this.until((dt) => this.skip || (t -= dt) <= 0); }
  press() { if (this.line) { if (this.line.n < this.line.text.length) this.line.n = this.line.text.length; else this.line.go = true; } }
  begin() { this.on = true; this.skip = false; document.body.classList.add('scene'); $('skip').classList.remove('hidden'); }
  end() { this.on = false; this.skip = false; document.body.classList.remove('scene'); $('talk').classList.add('hidden'); $('skip').classList.add('hidden'); }

  // cut to somebody
  shot(who, { cut = true, wide = 0 } = {}) {
    const f = typeof who === 'string' ? this.cast(who) : who; this.drift.set(0, 0, 0);
    if (who === 'arena') { this.pos.set(7.5, 6.2, 10.5); this.look.set(0, 1.4, -4); this.drift.set(-0.35, -0.05, -0.2); }
    else if (who === 'gate') { this.pos.set(2.6, 1.7, -4.6); this.look.set(0, 1.5, -12.5); this.drift.set(-0.1, 0, 0.35); }
    else if (f) {
      const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), s = f.size, back = (f.floor > 1 ? 2.15 : 2.7 + wide) * (0.55 + s * 0.45), side = (f === this.last ? 1 : -1) * 0.8; this.last = f === this.last ? null : f;
      const h = f.floor + (f.mood === 'kneel' ? 1.25 : 1.55) * s;
      this.pos.set(f.pos.x + fx * back + fz * side, h + 0.12, f.pos.z + fz * back - fx * side); this.look.set(f.pos.x, h - 0.38, f.pos.z);
      if (f.floor < 1) { const r = Math.hypot(this.pos.x, this.pos.z); if (r > 12.4) { this.pos.x *= 12.4 / r; this.pos.z *= 12.4 / r; } }
      this.drift.set(-fx, 0, -fz).multiplyScalar(0.12);
    }
    if (cut) { this.atPos.copy(this.pos); this.atLook.copy(this.look); }
  }
  frame(pos, look, drift = V(), cut = true) { this.pos.copy(pos); this.look.copy(look); this.drift.copy(drift); if (cut) { this.atPos.copy(pos); this.atLook.copy(look); } }

  async say(who, text, { shot = true } = {}) {
    if (this.skip) return;
    const f = this.cast(who); if (shot) this.shot(who);
    $('who').textContent = who === 'you' ? this.playerName : f.name; $('talk').className = who; $('line').textContent = '';
    const line = this.line = { f, text, n: 0, hold: 1.3 + text.length * 0.032, go: false, pitch: PITCH[who] / Math.sqrt(f.size) };
    await this.until(() => this.skip || line.go);
    f.talking = 0; if (this.line === line) this.line = null; $('talk').classList.add('hidden');
  }
  async script(lines) { for (const [who, text] of lines) await this.say(who, text); }

  tick(dt) {
    const l = this.line;
    if (l) {
      const before = Math.floor(l.n);
      if (l.n < l.text.length) { l.n = Math.min(l.text.length, l.n + dt * 38); l.f.talking = 0.12; if (Math.floor(l.n / 3) > Math.floor(before / 3) && /[a-z]/i.test(l.text[Math.floor(l.n)] || '')) sfx.mumble(l.pitch); }
      else if ((l.hold -= dt) <= 0) l.go = true;
      const s = l.text.slice(0, Math.floor(l.n)); if ($('line').textContent !== s) $('line').textContent = s;
    }
    this.waits = this.waits.filter((w) => { if (!w.fn(dt)) return true; w.done(); return false; });
    if (!this.on) return;
    this.pos.addScaledVector(this.drift, dt);
    this.atPos.lerp(this.pos, 1 - Math.exp(-5 * dt)); this.atLook.lerp(this.look, 1 - Math.exp(-6 * dt));
    this.camera.position.copy(this.atPos); this.camera.lookAt(this.atLook);
  }

  /* ----- a remark from the balcony while you fight, with his face in the corner ----- */
  bark(text, inset) {
    const king = this.cast('king'); this.barking = { text, t: 2.2 + text.length * 0.045, n: 0, inset, king };
    $('bark').textContent = `“${text}”`; $('barkBox').classList.remove('hidden'); $('barkBox').classList.toggle('inset', inset);
  }
  hushBark() { this.barking = null; $('barkBox').classList.add('hidden'); }
  tickBark(dt) {
    const b = this.barking; if (!b) return; const n = b.n; b.n += dt * 11; b.t -= dt;
    if (b.n < b.text.length * 0.42) { b.king.talking = 0.12; if (Math.floor(b.n) > Math.floor(n)) sfx.mumble(PITCH.king); }
    if (b.t < 0) this.hushBark();
  }
}
export { THRONE };
