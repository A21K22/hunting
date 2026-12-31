// How you move: quick on the ground, floaty in the air, and speed you earn is speed you keep.
// Run, double jump, dash, slide, launch pads. No rendering in here, only numbers.
import * as THREE from 'three';
import { height, wrapD } from './world.js';

const RUN = 10, BACK = 7.5, AIM = 5.5, GRAVITY = 25, JUMP = 9.2, DOUBLE = 8.8, PAD = 19;
const DASH_SPEED = 30, DASH_TIME = 0.16, DASH_EXIT = 14, DASHES = 2, DASH_REFILL = 1.5;
const SLIDE_MIN = 6, SLIDE_KICK = 15, COYOTE = 0.12, BUFFER = 0.14;

export class Mover {
  constructor(player) {
    this.p = player; this.vel = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.vel.set(0, 0, 0);
    Object.assign(this, { grounded: true, air: 0, jumps: 0, wantJump: 0, wantSlide: false, sliding: false,
      dashes: DASHES, dashT: 0, padT: 0, bounced: false });
    this.dashDir = new THREE.Vector3();
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get dashing() { return this.dashT > 0; }
  jump() { this.wantJump = BUFFER; }
  dash() { this.wantDash = true; }
  shove(x, z, power, up = 4) { this.vel.set(x * power, up, z * power); this.grounded = false; this.sliding = false; }

  // f, s = forward and sideways input, -1 to 1. Returns what just happened, for sound and camera.
  tick(dt, { f, s, slide, aiming }, trunks, pads) {
    const p = this.p, v = this.vel, events = [];
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), n = Math.hypot(f, s) || 1;
    const wx = (fx * f - fz * s) / n, wz = (fz * f + fx * s) / n, pushing = !!(f || s);
    this.dashes = Math.min(DASHES, this.dashes + dt / DASH_REFILL);
    this.wantJump -= dt; this.padT -= dt;

    if (this.wantDash) {
      this.wantDash = false;
      if (this.dashes >= 1 && !this.dashing) {
        this.dashes -= 1; this.dashT = DASH_TIME; this.sliding = false;
        this.dashDir.set(pushing ? wx : fx, 0, pushing ? wz : fz);
        events.push('dash');
      }
    }
    if (this.dashing) {
      this.dashT -= dt;
      const sp = this.dashing ? DASH_SPEED : DASH_EXIT;
      v.set(this.dashDir.x * sp, Math.max(0, v.y * 0.5), this.dashDir.z * sp);
    } else if (this.grounded) {
      // start a slide the moment you are down and quick enough, so landing into one works
      if (slide && !this.sliding && !this.slideUsed && this.speed > SLIDE_MIN) {
        this.sliding = this.slideUsed = true;
        const k = Math.max(SLIDE_KICK, this.speed) / this.speed;
        v.x *= k; v.z *= k; events.push('slide');
      }
      if (this.sliding) {
        const slopeX = height(p.pos.x + 0.5, p.pos.z) - height(p.pos.x - 0.5, p.pos.z), slopeZ = height(p.pos.x, p.pos.z + 0.5) - height(p.pos.x, p.pos.z - 0.5);
        v.x -= slopeX * 22 * dt; v.z -= slopeZ * 22 * dt; // downhill is free speed
        const drag = Math.exp(-0.75 * dt), sp = this.speed;
        v.x *= drag; v.z *= drag;
        if (pushing) { v.x += wx * 9 * dt; v.z += wz * 9 * dt; const k = Math.min(1, sp / (this.speed || 1)); v.x *= k; v.z *= k; } // steer without speeding up
        if (!slide || this.speed < 4) this.sliding = false;
      } else {
        const want = pushing ? (aiming || slide ? AIM : f < 0 ? BACK : RUN) : 0;
        const rate = 1 - Math.exp(-(this.speed > want + 1 && pushing ? 3.5 : 13) * dt); // extra speed bleeds off slowly
        v.x += (wx * want - v.x) * rate; v.z += (wz * want - v.z) * rate;
      }
    } else if (pushing) { // steering in the air never costs you speed
      const want = Math.max(this.speed, RUN * 0.9), rate = 1 - Math.exp(-3.2 * dt);
      v.x += (wx * want - v.x) * rate; v.z += (wz * want - v.z) * rate;
    }
    if (!slide) this.slideUsed = false;

    this.air = this.grounded ? 0 : this.air + dt;
    if (this.wantJump > 0) {
      if (this.jumps === 0 && this.air < COYOTE) { v.y = JUMP; this.jumps = 1; events.push('jump'); this.leave(); }
      else if (this.jumps < 2) { v.y = DOUBLE; this.jumps = 2; events.push('double'); this.leave(); }
    }
    if (!this.dashing) v.y -= GRAVITY * dt;

    let x = p.pos.x + v.x * dt, z = p.pos.z + v.z * dt;
    for (const t of trunks) {
      const ex = wrapD(x - t.x), ez = wrapD(z - t.z), e = Math.hypot(ex, ez), min = t.r + 0.35;
      if (e < min && e > 0) {
        const nx = ex / e, nz = ez / e, into = v.x * nx + v.z * nz;
        x += nx * (min - e); z += nz * (min - e);
        if (into < 0) { v.x -= nx * into; v.z -= nz * into; } // glance off instead of sticking
      }
    }
    let y = p.pos.y + v.y * dt;
    const g = height(x, z);
    if (y <= g || (this.grounded && v.y <= 0 && y - g < 0.3 + this.speed * 0.02)) {
      if (!this.grounded) { this.fell = -v.y; events.push('land'); }
      this.grounded = true; this.jumps = 0; this.bounced = false; y = g; v.y = 0;
    } else if (this.grounded) this.leave(true);
    p.pos.set(x, y, z);

    if (this.padT < 0 && y - g < 0.6) for (const pad of pads) {
      if (Math.hypot(wrapD(x - pad.x), wrapD(z - pad.z)) > 1.7) continue;
      v.y = PAD; v.x *= 1.25; v.z *= 1.25; this.jumps = 1; this.padT = 0.5; this.bounced = true; this.leave(); events.push('pad');
      break;
    }
    p.moving = pushing || this.speed > 2;
    return events;
  }
  leave(rolled) { this.grounded = false; this.wantJump = 0; this.sliding = false; if (!rolled) this.air = COYOTE; }
}
