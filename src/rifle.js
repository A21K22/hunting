import * as THREE from 'three';

// Animates the separate bolt parts of the Kar98k model (models/remington.glb).
// All distances are in metres, in the gun's own space: -Z is the muzzle, +X is the right side.
const TRAVEL = 0.108, LIFT = 1.2;

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const seg = (t, a, b) => ease((t - a) / (b - a));
const bump = (t, at) => Math.exp(-(((t - at) / 0.035) ** 2)); // a little jolt when metal hits metal

const brass = new THREE.MeshStandardMaterial({ color: 0xc9a04c, metalness: 0.85, roughness: 0.32 });
const copper = new THREE.MeshStandardMaterial({ color: 0xb8693a, metalness: 0.85, roughness: 0.35 });
const lathe = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 20).rotateX(-Math.PI / 2), mat);
const CASE = [[0, -0.032], [0.0062, -0.032], [0.0062, -0.0295], [0.0052, -0.0285], [0.006, -0.027], [0.0057, 0.012], [0.0044, 0.018], [0.0044, 0.025], [0, 0.025]];
const TIP = [[0, 0.025], [0.0041, 0.025], [0.0039, 0.033], [0.0028, 0.042], [0, 0.049]];
function cartridge(live) {
  const g = new THREE.Group();
  g.add(lathe(CASE, brass));
  if (live) g.add(lathe(TIP, copper));
  g.visible = false;
  return g;
}

export function rigRifle(gun, model) {
  const body = model.getObjectByName('Kar98k_Bolt_2'), shroud = model.getObjectByName('Kar98k_Bolt_1');
  if (!body || !shroud) return null;
  const box = (o) => new THREE.Box3().setFromObject(o);

  // find the bore line from the bolt itself, then seat the rifle so it sits where the stand-in did
  gun.updateMatrixWorld(true);
  let b = box(body);
  const x = box(shroud).getCenter(new THREE.Vector3()).x;
  const y = b.max.y - (x - b.min.x);
  model.position.add(new THREE.Vector3(-x, 0.03 - y, -b.getCenter(new THREE.Vector3()).z));
  gun.updateMatrixWorld(true);

  const slide = new THREE.Group(), turn = new THREE.Group();
  turn.position.set(0, 0.03, 0);
  gun.add(slide); slide.add(turn);
  gun.updateMatrixWorld(true);
  turn.attach(body); slide.attach(shroud);

  const spent = cartridge(false), round = cartridge(true);
  gun.add(spent, round);
  const all = box(gun);
  gun.userData.muzzle = new THREE.Vector3(0, 0.03, all.min.z);
  gun.userData.mid = (all.min.z + all.max.z) / 2;
  return { slide, turn, spent, round, open: false };
}

// One action = how long it lasts, where the bolt is at time t, and what happens when.
const ACTIONS = {
  // work the bolt after a shot: up, back, forward, down
  cycle: {
    dur: 1.0,
    lift: (t) => seg(t, 0.12, 0.26) - seg(t, 0.72, 0.84),
    back: (t) => seg(t, 0.28, 0.45) - seg(t, 0.54, 0.7),
    events: [[0.12, 'up'], [0.28, 'back'], [0.41, 'eject'], [0.45, 'stop'], [0.54, 'forward'], [0.72, 'down']],
    jolts: [0.45, 0.7, 0.84],
  },
  // open, thumb in three rounds, leave the bolt open for B to close
  reload: {
    dur: 2.15,
    lift: (t) => seg(t, 0.12, 0.26),
    back: (t) => seg(t, 0.28, 0.45),
    events: [[0.12, 'up'], [0.28, 'back'], [0.41, 'eject'], [0.45, 'stop'], [0.98, 'round'], [1.44, 'round'], [1.9, 'round']],
    jolts: [0.45, 0.98, 1.44, 1.9],
    rounds: [0.6, 1.06, 1.52],
  },
  // shown off on the gun rack: just the bolt, no cartridges
  show: {
    dur: 1.0,
    lift: (t) => seg(t, 0.08, 0.22) - seg(t, 0.74, 0.86),
    back: (t) => seg(t, 0.24, 0.42) - seg(t, 0.56, 0.72),
    events: [[0.08, 'up'], [0.24, 'back'], [0.42, 'stop'], [0.56, 'forward'], [0.74, 'down']],
    jolts: [],
  },
  close: {
    dur: 0.62,
    lift: (t) => 1 - seg(t, 0.28, 0.4),
    back: (t) => 1 - seg(t, 0.07, 0.25),
    events: [[0.07, 'forward'], [0.28, 'down']],
    jolts: [0.25, 0.4],
  },
};

export function startRifle(rig, name) {
  const act = { ...ACTIONS[name], name, t: 0, next: 0, ejected: -1 };
  rig.open = name === 'reload';
  rig.spent.visible = rig.round.visible = false;
  return act;
}

// Poses the bolt and cartridges, and returns how the whole rifle should move.
export function playRifle(rig, act, dt, sound) {
  act.t = Math.min(act.dur, act.t + dt);
  const t = act.t;
  while (act.next < act.events.length && act.events[act.next][0] <= t) {
    const what = act.events[act.next++][1];
    if (what === 'eject') act.ejected = t;
    else sound(what, act.name);
  }
  const lift = act.lift(t), back = act.back(t);
  rig.turn.rotation.z = lift * LIFT;
  rig.slide.position.z = back * TRAVEL;

  // the empty case tumbles out to the right
  const s = act.ejected < 0 ? 1 : t - act.ejected;
  rig.spent.visible = s < 0.45;
  rig.spent.position.set(0.02 + 0.55 * s, 0.045 + 0.7 * s - 2.6 * s * s, 0.01 + 0.12 * s);
  rig.spent.rotation.set(s * 9, -s * 16, s * 5);

  // fresh rounds swing in from the right, then press down into the magazine
  rig.round.visible = false;
  for (const at of act.rounds || []) {
    const u = (t - at) / 0.4;
    if (u < 0 || u > 1) continue;
    const come = ease(u / 0.72), push = ease((u - 0.72) / 0.28);
    rig.round.visible = true;
    rig.round.position.set((1 - come) * 0.17 + 0.03 * (1 - push), 0.058 - (1 - come) * 0.045 - push * 0.035, (1 - come) * 0.07);
    rig.round.rotation.set(0, -(1 - come) * 0.7, (1 - come) * 0.5);
  }

  const hold = seg(t, 0, 0.2) * (1 - seg(t, act.dur - 0.24, act.dur));
  const jolt = act.jolts.reduce((sum, at) => sum + bump(t, at), 0);
  return {
    x: -0.085 * hold, y: 0.062 * hold - 0.004 * jolt, z: -0.075 * hold + 0.007 * jolt,
    pitch: 0.04 * hold - 0.012 * jolt, yaw: 0.1 * hold, roll: 0.62 * hold + 0.02 * jolt,
  };
}
