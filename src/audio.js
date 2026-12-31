// Everything you hear is made here: thuds, clangs, a murmuring crowd, mumbled voices and a small band.
let ctx, master, room, noiseBuf, crowdGain, band;
export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext(); const sr = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, sr * 2, sr); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    master = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 4 }); master.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 9000 })).connect(new GainNode(ctx, { gain: 0.8 })).connect(ctx.destination);
    const ir = ctx.createBuffer(2, sr * 1.6, sr); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let s = 0; for (let i = 0; i < x.length; i++) { s += 0.3 * (Math.random() * 2 - 1 - s); x[i] = s * (1 - i / x.length) ** 3; } }
    room = new ConvolverNode(ctx, { buffer: ir }); room.connect(new GainNode(ctx, { gain: 0.7 })).connect(master);
    // the crowd never quite shuts up
    const src = new AudioBufferSourceNode(ctx, { buffer: noiseBuf, loop: true }); crowdGain = new GainNode(ctx, { gain: 0.012 });
    src.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 620, Q: 0.6 })).connect(crowdGain).connect(master); src.start();
    band = setInterval(playBand, 60);
  }
  ctx.resume();
}
export const hush = (on) => { if (ctx) on ? ctx.suspend() : ctx.resume(); };
const ear = { x: 0, z: 0, rx: 1, rz: 0 };
export function listen(cam, yaw) { ear.x = cam.x; ear.z = cam.z; ear.rx = Math.cos(yaw); ear.rz = -Math.sin(yaw); }
function out(node, at, wet) {
  let k = 1, pan = 0;
  if (at) { const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz) || 1; k = 1 / (1 + d * 0.07); pan = (dx * ear.rx + dz * ear.rz) / d * 0.5; }
  const g = node.connect(new GainNode(ctx, { gain: k })).connect(new StereoPannerNode(ctx, { pan })); g.connect(master); if (wet) g.connect(new GainNode(ctx, { gain: wet })).connect(room);
}
function shape(t, gain, attack, dur) { const g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); return g; }
function tone(freq, dur, gain, { to, type = 'sine', attack = 0.004, delay = 0, at, wet = 0.2, cut } = {}) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = new OscillatorNode(ctx, { type, frequency: freq }), g = shape(t, gain, attack, dur);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  (cut ? o.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut })) : o).connect(g); out(g, at, wet); o.start(t); o.stop(t + dur + 0.02);
}
function noise(freq, dur, gain, { to, type = 'lowpass', q = 0.7, attack = 0.004, delay = 0, at, wet = 0.15 } = {}) {
  if (!ctx) return; const t = ctx.currentTime + delay, s = new AudioBufferSourceNode(ctx, { buffer: noiseBuf, loop: true }), f = new BiquadFilterNode(ctx, { type, frequency: freq, Q: q }), g = shape(t, gain, attack, dur);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(f).connect(g); out(g, at, wet); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
export const sfx = {
  swing: (at, heavy) => noise(heavy ? 380 : 800, heavy ? 0.32 : 0.18, 0.28, { to: heavy ? 900 : 1900, type: 'bandpass', q: 1.2, attack: 0.05, at }),
  hit(at, hard) { tone(150, 0.16, 0.5 + hard * 0.3, { to: 55, at }); noise(900, 0.09, 0.4, { to: 250, at }); if (hard > 0.6) tone(80, 0.3, 0.5, { to: 35, at }); },
  clang(at) { for (const [f, g] of [[640, 0.13], [1010, 0.09], [1580, 0.05]]) tone(f, 0.3, g, { type: 'triangle', at, wet: 0.4 }); noise(2200, 0.05, 0.22, { type: 'bandpass', at }); },
  parry(at) { for (const [f, g] of [[880, 0.16], [1320, 0.12], [1980, 0.06]]) tone(f, 0.75, g, { type: 'triangle', at, wet: 0.7 }); tone(110, 0.2, 0.4, { to: 60, at }); },
  roll: (at) => noise(500, 0.3, 0.3, { to: 220, attack: 0.05, at }),
  flop: (at) => { tone(90, 0.2, 0.6, { to: 40, at }); noise(420, 0.22, 0.4, { at }); },
  slam: (at) => { tone(70, 0.6, 0.9, { to: 28, at, wet: 0.5 }); noise(300, 0.5, 0.7, { to: 90, at, wet: 0.5 }); },
  egg: (at) => { noise(1400, 0.12, 0.3, { to: 400, at }); tone(300, 0.08, 0.15, { to: 120, at }); },
  cast: (at) => tone(260, 0.4, 0.14, { to: 520, type: 'triangle', at, wet: 0.6 }),
  pop: (at) => tone(320, 0.12, 0.2, { to: 640, type: 'triangle', at }),
  pickup: () => [0, 5, 9].forEach((n, i) => tone(330 * 2 ** (n / 12), 0.16, 0.12, { type: 'triangle', delay: i * 0.06 })),
  gate: () => { for (let i = 0; i < 9; i++) noise(260, 0.09, 0.3, { delay: i * 0.13, wet: 0.5 }); tone(55, 1.2, 0.25, { type: 'triangle' }); },
  gong: () => { for (const [f, g] of [[98, 0.5], [147, 0.28], [233, 0.16], [311, 0.09]]) tone(f, 3.2, g, { wet: 0.8, attack: 0.012 }); },
  heart: () => { tone(220, 0.5, 0.3, { to: 98, type: 'triangle', wet: 0.5 }); },
  rise: () => [0, 4, 7, 12].forEach((n, i) => tone(220 * 2 ** (n / 12), 0.4, 0.12, { type: 'triangle', delay: i * 0.08, wet: 0.5 })),
  fanfare: () => [[0, 0], [0.18, 0], [0.36, 0], [0.54, 5], [0.95, 4], [1.2, 5], [1.45, 9]].forEach(([d, n]) => { for (const k of [0, 4, 7]) tone(262 * 2 ** ((n + k) / 12), 0.42, 0.075, { type: 'sawtooth', cut: 1500, delay: d, wet: 0.5, attack: 0.02 }); }),
  // one mumbled syllable
  mumble(pitch) { const f = pitch * (0.85 + Math.random() * 0.35); tone(f, 0.085, 0.09, { to: f * (0.85 + Math.random() * 0.3), type: 'sawtooth', cut: 900 + Math.random() * 700, attack: 0.012, wet: 0.35 }); },
  cheer(k = 1) { if (!ctx) return; const t = ctx.currentTime, g = crowdGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.03 + 0.13 * k, t, 0.12); g.setTargetAtTime(0.012, t + 0.7 + k * 1.2, 1.1); },
  gasp() { noise(700, 0.7, 0.14, { to: 1500, type: 'bandpass', attack: 0.25, wet: 0.6 }); },
};
/* ---------- the band: frame drum, plucked strings, a low pipe. N turns it off ---------- */
let step = 0, next = 0, mood = 'calm', quiet = false;
export const music = { set(m) { mood = m; }, toggle() { quiet = !quiet; return quiet; } };
const TUNES = {
  calm: { bpm: 84, root: 50, bass: [0, 0, 5, 3], tune: [0, null, 7, null, 10, null, 7, 5, 3, null, 5, null, 2, null, null, null], drum: [1, 0, 0, 0, 0, 0, 0.4, 0, 0.6, 0, 0, 0, 0, 0, 0, 0] },
  fight: { bpm: 112, root: 50, bass: [0, 0, -4, -2], tune: [12, null, 10, 12, null, 7, null, 10, 12, null, 15, 14, null, 10, 7, null], drum: [1, 0, 0.35, 0.5, 0, 0.35, 0.8, 0, 1, 0, 0.35, 0.5, 0.7, 0, 0.5, 0.35] },
  king: { bpm: 126, root: 48, bass: [0, 1, 0, -4], tune: [12, 12, null, 13, 12, null, 7, 8, 12, null, 15, null, 13, 12, 8, 7], drum: [1, 0.35, 0.5, 0.8, 0.35, 0.5, 1, 0.35, 0.5, 0.8, 1, 0, 0.9, 0.5, 0.9, 0.5] },
  glad: { bpm: 108, root: 53, bass: [0, 5, 7, 0], tune: [0, 4, 7, 4, 9, null, 7, null, 5, 4, 2, 4, 0, null, 7, 12], drum: [1, 0, 0.5, 0.4, 0.8, 0, 0.5, 0.4, 1, 0, 0.5, 0.4, 0.8, 0.4, 0.6, 0.4] },
};
function playBand() {
  if (ctx.state !== 'running') return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.2) {
    const T = TUNES[mood], i = step % 16, bar = Math.floor(step / 16) % 4, delay = next - ctx.currentTime, hz = (n) => 440 * 2 ** ((n - 69) / 12);
    if (!quiet) {
      const d = T.drum[i]; if (d) { tone(i % 8 ? 135 : 88, 0.16, 0.17 * d, { to: 50, delay }); noise(1100, 0.04, 0.05 * d, { delay }); }
      const n = T.tune[(i + bar * 3) % 16]; if (n != null && (bar % 2 === 0 || i % 4 < 3)) tone(hz(T.root + 12 + n), 0.42, 0.05, { type: 'triangle', delay, wet: 0.45, cut: 2200 });
      if (i % 8 === 0) tone(hz(T.root - 12 + T.bass[bar]), 0.9, 0.1, { type: 'triangle', delay, attack: 0.03, cut: 500 });
    }
    step++; next += 60 / T.bpm / 4;
  }
}
