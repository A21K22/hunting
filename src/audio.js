// Everything you hear is made here: thuds, clangs, a murmuring crowd, mumbled voices and a small band.
let ctx, master, room, noiseBuf, volume, band, bandBus, voiceBus, crowdBus, murmur, crowd = {};
let muted = false; try { muted = localStorage.getItem('kings-pit-muted') === '1'; } catch { /* storage is off */ }
const LOUD = 0.8, rand = (a, b) => a + Math.random() * (b - a);
export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext(); const sr = ctx.sampleRate;
    noiseBuf = hiss(ctx);
    volume = new GainNode(ctx, { gain: muted ? 0 : LOUD }); volume.connect(ctx.destination);
    master = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 4 }); master.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 9000 })).connect(volume);
    const ir = ctx.createBuffer(2, sr * 1.6, sr); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let s = 0; for (let i = 0; i < x.length; i++) { s += 0.3 * (Math.random() * 2 - 1 - s); x[i] = s * (1 - i / x.length) ** 3; } }
    room = new ConvolverNode(ctx, { buffer: ir }); room.connect(new GainNode(ctx, { gain: 0.7 })).connect(master);
    const bus = (gain) => { const g = new GainNode(ctx, { gain }); g.connect(master); return g; };
    bandBus = bus(BAND); voiceBus = new GainNode(ctx, { gain: 1 }); voiceBus.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1900, Q: 0.5 })).connect(master); /* takes the buzz off */ crowdBus = bus(1);
    voiceBus.connect(new GainNode(ctx, { gain: 0.25 })).connect(room); crowdBus.connect(new GainNode(ctx, { gain: 0.2 })).connect(room);
    band = setInterval(playBand, 60);
    seatCrowd();
  }
  ctx.resume();
}
const BAND = 1.45;
function hiss(c) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
// one switch for everything: music, crowd, voices, clangs
export const sound = {
  get muted() { return muted; },
  toggle() { muted = !muted; try { localStorage.setItem('kings-pit-muted', muted ? '1' : '0'); } catch { /* fine */ } if (ctx) { volume.gain.cancelScheduledValues(ctx.currentTime); volume.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.03); } return muted; },
};

/* ---------- throats ---------- */
// One syllable: a buzz (and some breath) pushed through three resonances, the way a mouth does it. Nothing here is a word.
const VOWELS = { a: [760, 1250, 2600], e: [520, 1800, 2550], i: [330, 2200, 2950], o: [500, 900, 2450], u: [340, 760, 2300] };
function syllable(c, to, hissing, { t, dur, from, end, vowel = 'a', size = 1, gain = 0.3, rough = 0, breath = 0, nasal, metal }) {
  const env = new GainNode(c, { gain: 0 }), src = new GainNode(c, { gain: 1 }), stop = t + dur + 0.05;
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + Math.min(0.025, dur * 0.3)); env.gain.setValueAtTime(gain, t + dur * 0.55); env.gain.exponentialRampToValueAtTime(0.0006, t + dur); env.connect(to);
  if (breath < 1) {
    const o = new OscillatorNode(c, { type: metal ? 'square' : 'sawtooth', frequency: from }), g = new GainNode(c, { gain: 1 - breath * 0.6 }); o.frequency.exponentialRampToValueAtTime(end, t + dur); o.connect(g).connect(src); o.start(t); o.stop(stop);
    if (rough) { const r = new OscillatorNode(c, { type: 'triangle', frequency: from * 0.5 }), k = new GainNode(c, { gain: rough * 0.6 }); r.connect(k).connect(g.gain); r.start(t); r.stop(stop); } // gravel: every other buzz is weaker
  }
  if (breath || rough) { const n = new AudioBufferSourceNode(c, { buffer: hissing, loop: true }); n.connect(new GainNode(c, { gain: breath * 0.7 + rough * 0.25 })).connect(src); n.start(t, Math.random()); n.stop(stop); }
  VOWELS[vowel].forEach((f, i) => src.connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: f / size, Q: [5, 8, 9][i] })).connect(new GainNode(c, { gain: [1.5, 1.15, nasal ? 1.3 : 0.5][i] })).connect(env));
  src.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: 260 / size })).connect(new GainNode(c, { gain: 0.3 })).connect(env);
  if (metal) src.connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: 1480, Q: 22 })).connect(new GainNode(c, { gain: 2.2 })).connect(env);
}

/* ---------- the crowd ---------- */
// Sixty-odd people, recorded once at the start into a few takes that can be played over each other.
async function take(seconds, fill, loop) {
  const sr = 22050, c = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr), h = hiss(c), seat = (gain, pan = rand(-0.9, 0.9)) => { const g = new GainNode(c, { gain }); g.connect(new StereoPannerNode(c, { pan })).connect(c.destination); return g; };
  fill(c, h, seat); const b = await c.startRendering();
  let top = 0; for (let k = 0; k < 2; k++) { const d = b.getChannelData(k), n = sr * 0.4 | 0; if (loop) for (let i = 0; i < n; i++) { const w = i / n; d[i] = d[i] * w + d[d.length - n + i] * (1 - w); } for (const x of d) top = Math.max(top, Math.abs(x)); }
  for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; }
  if (!loop) return b;
  const n = b.length - (sr * 0.4 | 0), out = c.createBuffer(2, n, sr); for (let k = 0; k < 2; k++) out.copyToChannel(b.getChannelData(k).subarray(0, n), k); return out; // the end now runs into the start
}
const clap = (c, h, to, t, g) => { const s = new AudioBufferSourceNode(c, { buffer: h }), e = new GainNode(c, { gain: g }); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0008, t + 0.045); s.connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: rand(900, 2100), Q: 1.4 })).connect(e).connect(to); s.start(t, Math.random()); s.stop(t + 0.06); };
const throat = () => (Math.random() < 0.5 ? { p: rand(95, 150), size: rand(1.02, 1.18) } : { p: rand(180, 270), size: rand(0.82, 0.95) });
async function seatCrowd() {
  const all = await Promise.all([
    take(6.5, (c, h, seat) => { for (let i = 0; i < 20; i++) { const v = throat(), s = seat(rand(0.3, 1)); let t = rand(0, 0.8); while (t < 6.3) { const d = rand(0.09, 0.24), f = v.p * rand(0.85, 1.25); syllable(c, s, h, { t, dur: d, from: f, end: f * rand(0.8, 1.1), size: v.size, vowel: 'aeiou'[Math.random() * 5 | 0], gain: 0.1 }); t += d + (Math.random() < 0.14 ? rand(0.4, 1.8) : 0.03); } } }, true),
    take(3.6, (c, h, seat) => { for (let i = 0; i < 44; i++) { const v = throat(), t = rand(0, 0.35), d = rand(1.4, 3.1), f = v.p * rand(1.5, 2); syllable(c, seat(rand(0.3, 1)), h, { t, dur: d, from: f * 0.85, end: f * rand(0.85, 1.1), size: v.size, vowel: i % 3 ? 'a' : 'e', gain: 0.1, breath: 0.35, rough: 0.35 }); } }),
    take(3.4, (c, h, seat) => { for (let i = 0; i < 34; i++) { const s = seat(rand(0.3, 1)), beat = rand(0.13, 0.2); for (let t = rand(0, 0.5); t < rand(2.2, 3.3); t += beat * rand(0.9, 1.1)) clap(c, h, s, t, 0.7); } }),
    take(1.7, (c, h, seat) => { for (let i = 0; i < 36; i++) { const v = throat(), t = rand(0, 0.16), f = v.p * rand(1.15, 1.5); syllable(c, seat(rand(0.3, 1)), h, { t, dur: rand(0.8, 1.4), from: f * 1.15, end: f * 0.7, size: v.size, vowel: i % 2 ? 'o' : 'u', gain: 0.1, breath: 0.3 }); } }),
    take(2.6, (c, h, seat) => { for (let i = 0; i < 38; i++) { const v = throat(), t = rand(0, 0.5), f = v.p * rand(0.8, 1); syllable(c, seat(rand(0.3, 1)), h, { t, dur: rand(1.3, 2), from: f, end: f * 0.78, size: v.size * 1.05, vowel: 'u', gain: 0.1, rough: 0.2 }); } }),
  ]);
  ['babble', 'roar', 'claps', 'ooh', 'boo'].forEach((k, i) => { crowd[k] = all[i]; });
  murmur = new GainNode(ctx, { gain: 0.05 }); murmur.connect(crowdBus);
  for (const rate of [1, 0.87]) { const s = new AudioBufferSourceNode(ctx, { buffer: crowd.babble, loop: true, playbackRate: rate }); s.connect(murmur); s.start(0, rate * 3); }
}
function shout(kind, gain, { delay = 0, rate = rand(0.94, 1.07) } = {}) {
  if (!ctx || !crowd[kind]) return; const t = ctx.currentTime + delay, g = new GainNode(ctx, { gain }); const s = new AudioBufferSourceNode(ctx, { buffer: crowd[kind], playbackRate: rate }); s.connect(g).connect(crowdBus); s.start(t);
}
let lastOoh = -9;
// how worked up they are (0 to 1), and whether somebody is speaking
export function mood(excited, speech) { if (!ctx || !murmur) return; const t = ctx.currentTime; murmur.gain.setTargetAtTime((0.05 + 0.2 * excited) * (speech ? 0.45 : 1), t, 0.35); bandBus.gain.setTargetAtTime(BAND * (speech ? 0.7 : 1), t, 0.25); }
export const hush = (on) => { if (ctx) on ? ctx.suspend() : ctx.resume(); };
const ear = { x: 0, z: 0, rx: 1, rz: 0 };
export function listen(cam, yaw) { ear.x = cam.x; ear.z = cam.z; ear.rx = Math.cos(yaw); ear.rz = -Math.sin(yaw); }
function out(node, at, wet, bus = master) {
  let k = 1, pan = 0;
  if (at) { const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz) || 1; k = 1 / (1 + d * 0.07); pan = (dx * ear.rx + dz * ear.rz) / d * 0.5; }
  const g = node.connect(new GainNode(ctx, { gain: k })).connect(new StereoPannerNode(ctx, { pan })); g.connect(bus); if (wet) g.connect(new GainNode(ctx, { gain: wet })).connect(room);
}
function shape(t, gain, attack, dur) { const g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); return g; }
function tone(freq, dur, gain, { to, type = 'sine', attack = 0.004, delay = 0, at, wet = 0.2, cut, bus } = {}) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = new OscillatorNode(ctx, { type, frequency: freq }), g = shape(t, gain, attack, dur);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  (cut ? o.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut })) : o).connect(g); out(g, at, wet, bus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(freq, dur, gain, { to, type = 'lowpass', q = 0.7, attack = 0.004, delay = 0, at, wet = 0.15, bus } = {}) {
  if (!ctx) return; const t = ctx.currentTime + delay, s = new AudioBufferSourceNode(ctx, { buffer: noiseBuf, loop: true }), f = new BiquadFilterNode(ctx, { type, frequency: freq, Q: q }), g = shape(t, gain, attack, dur);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); s.connect(f).connect(g); out(g, at, wet, bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
export const sfx = {
  swing: (at, heavy) => noise(heavy ? 380 : 800, heavy ? 0.32 : 0.18, 0.28, { to: heavy ? 900 : 1900, type: 'bandpass', q: 1.2, attack: 0.05, at }),
  hit(at, hard) { tone(150, 0.16, 0.5 + hard * 0.3, { to: 55, at }); noise(900, 0.09, 0.4, { to: 250, at }); if (hard > 0.6) tone(80, 0.3, 0.5, { to: 35, at }); },
  clang(at) { for (const [f, g] of [[640, 0.13], [1010, 0.09], [1580, 0.05]]) tone(f, 0.3, g, { type: 'triangle', at, wet: 0.4 }); noise(2200, 0.05, 0.22, { type: 'bandpass', at }); },
  parry(at) { for (const [f, g] of [[880, 0.16], [1320, 0.12], [1980, 0.06]]) tone(f, 0.75, g, { type: 'triangle', at, wet: 0.7 }); tone(110, 0.2, 0.4, { to: 60, at }); },
  roll: (at) => noise(500, 0.3, 0.3, { to: 220, attack: 0.05, at }),
  flop: (at) => { tone(90, 0.2, 0.6, { to: 40, at }); noise(420, 0.22, 0.4, { at }); },
  slam: (at) => { tone(70, 0.6, 0.9, { to: 28, at, wet: 0.5 }); noise(300, 0.5, 0.7, { to: 90, at, wet: 0.5 }); },
  cast: (at) => tone(260, 0.4, 0.14, { to: 520, type: 'triangle', at, wet: 0.6 }),
  pop: (at) => tone(320, 0.12, 0.2, { to: 640, type: 'triangle', at }),
  pickup: () => [0, 5, 9].forEach((n, i) => tone(330 * 2 ** (n / 12), 0.16, 0.12, { type: 'triangle', delay: i * 0.06 })),
  gate: () => { for (let i = 0; i < 9; i++) noise(260, 0.09, 0.3, { delay: i * 0.13, wet: 0.5 }); tone(55, 1.2, 0.25, { type: 'triangle' }); },
  gong: () => { for (const [f, g] of [[98, 0.5], [147, 0.28], [233, 0.16], [311, 0.09]]) tone(f, 3.2, g, { wet: 0.8, attack: 0.012 }); },
  heart: () => { tone(220, 0.5, 0.3, { to: 98, type: 'triangle', wet: 0.5 }); },
  rise: () => [0, 4, 7, 12].forEach((n, i) => tone(220 * 2 ** (n / 12), 0.4, 0.12, { type: 'triangle', delay: i * 0.08, wet: 0.5 })),
  fanfare: () => [[0, 0], [0.18, 0], [0.36, 0], [0.54, 5], [0.95, 4], [1.2, 5], [1.45, 9]].forEach(([d, n]) => { for (const k of [0, 4, 7]) tone(262 * 2 ** ((n + k) / 12), 0.42, 0.075, { type: 'sawtooth', cut: 1500, delay: d, wet: 0.5, attack: 0.02 }); }),
  // the whistle and thud of brass when somebody goes down for good
  triumph: (big) => { const run = big ? [[0, 0, 0.16], [0.17, 0, 0.16], [0.34, 0, 0.16], [0.51, 4, 0.3], [0.84, 7, 0.3], [1.17, 12, 0.6], [1.8, 9, 0.28], [2.1, 12, 1.5]] : [[0, 0, 0.16], [0.17, 4, 0.16], [0.34, 7, 0.3], [0.68, 5, 0.16], [0.85, 7, 0.2], [1.06, 12, 1.4]];
    for (const [d, n, l] of run) { for (const k of [0, 4, 7]) tone(294 * 2 ** ((n + k) / 12), l, 0.075, { type: 'sawtooth', cut: 2100, delay: d, wet: 0.5, attack: 0.018 }); tone(147 * 2 ** (n / 12), l, 0.13, { type: 'sawtooth', cut: 700, delay: d, wet: 0.4, attack: 0.02 }); tone(110, 0.22, 0.32, { to: 52, delay: d }); }
    noise(5200, 1.6, 0.1, { type: 'highpass', delay: run.at(-1)[0], wet: 0.5 }); },
  // one mumbled syllable, shaped by whose mouth it is and how they are saying it
  mumble(voice, s) { if (!ctx) return; const f = voice.pitch * s.pitch * (1 + rand(-1, 1) * (0.03 + (voice.wobble || 0))); syllable(ctx, voiceBus, noiseBuf, { ...voice, t: ctx.currentTime + 0.005, dur: s.dur, from: f, end: f * s.bend, vowel: s.vowel, rough: Math.min(1, (voice.rough || 0) + (s.shout ? 0.12 : 0)), gain: 0.46 * (voice.loud || 1) * s.loud }); },
  // a bellow from a very large chest; deep: lower is larger
  beast(at, deep, { dur = 0.9, loud = 0.6, up = 1 } = {}) {
    if (!ctx) return; const t = ctx.currentTime, g = new GainNode(ctx, { gain: 1 }); out(g, at, 0.6);
    for (const [k, p] of [[1, 0.7], [1.49, 0.45], [0.5, 0.6]]) syllable(ctx, g, noiseBuf, { t, dur, from: 74 * deep * k * up, end: 48 * deep * k, vowel: up > 1.1 ? 'a' : 'o', size: 1.35 / Math.sqrt(deep), gain: loud * p, rough: 1, breath: 0.45 });
    noise(420 * deep, dur, loud * 0.5, { to: 150 * deep, attack: dur * 0.2, at, wet: 0.5 });
  },
  cackle(voice) { if (!ctx) return; for (let i = 0; i < 6; i++) { const f = voice.pitch * (1.5 - i * 0.09); syllable(ctx, voiceBus, noiseBuf, { ...voice, t: ctx.currentTime + 0.02 + i * 0.13, dur: 0.11, from: f * 1.1, end: f * 0.85, vowel: i % 2 ? 'a' : 'e', gain: 0.5 - i * 0.05 }); } },
  smash(at) { for (const f of [1900, 2600, 3300]) tone(f * rand(0.9, 1.1), 0.16, 0.05, { type: 'triangle', at }); noise(3000, 0.16, 0.22, { type: 'highpass', at }); noise(700, 0.5, 0.18, { to: 260, at, delay: 0.05 }); },
  poof: (at) => { noise(900, 0.4, 0.35, { to: 250, at, wet: 0.4 }); tone(420, 0.3, 0.1, { to: 140, type: 'triangle', at }); },
  cheer(k = 1) { shout('roar', 0.12 + 0.34 * k); if (k > 0.35) shout('claps', 0.1 + 0.16 * k, { delay: 0.15 }); },
  // everybody on their feet
  ovation() { for (const [d, k] of [[0, 0.55], [1.1, 0.4], [2.2, 0.34]]) { shout('roar', k, { delay: d }); shout('claps', 0.32, { delay: d + 0.2 }); } for (let i = 0; i < 5; i++) { const d = rand(0.5, 3), f = rand(1500, 2100); tone(f, 0.32, 0.035, { to: f * rand(1.25, 1.5), delay: d, wet: 0.8, attack: 0.05, bus: crowdBus }); } },
  gasp(k = 1) { if (!ctx || ctx.currentTime - lastOoh < 1.2) return; lastOoh = ctx.currentTime; shout('ooh', 0.42 * k); },
  guide: () => [0, 7, 12, 16].forEach((n, i) => tone(294 * 2 ** (n / 12), 2.4, 0.07, { delay: i * 0.22, wet: 0.9, attack: 0.12 })),
  boo() { shout('boo', 0.5); shout('ooh', 0.3); },
};
/* ---------- the band: frame drum, plucked strings, a low pipe. slightly louder than you would expect in a dungeon ---------- */
let step = 0, next = 0, tuneName = 'calm';
export const music = { set(m) { tuneName = m; } };
const TUNES = {
  calm: { bpm: 84, root: 50, bass: [0, 0, 5, 3], tune: [0, null, 7, null, 10, null, 7, 5, 3, null, 5, null, 2, null, null, null], drum: [1, 0, 0, 0, 0, 0, 0.4, 0, 0.6, 0, 0, 0, 0, 0, 0, 0] },
  fight: { bpm: 112, root: 50, bass: [0, 0, -4, -2], tune: [12, null, 10, 12, null, 7, null, 10, 12, null, 15, 14, null, 10, 7, null], drum: [1, 0, 0.35, 0.5, 0, 0.35, 0.8, 0, 1, 0, 0.35, 0.5, 0.7, 0, 0.5, 0.35] },
  monster: { bpm: 118, root: 45, bass: [0, 0, 1, -2], tune: [12, null, null, 13, null, null, 12, null, 7, null, 8, null, 6, null, 7, null], drum: [1, 0, 0, 0.9, 0, 0, 0.9, 0, 0.6, 0, 1, 0, 0.6, 0.6, 0.8, 0] },
  king: { bpm: 126, root: 48, bass: [0, 1, 0, -4], tune: [12, 12, null, 13, 12, null, 7, 8, 12, null, 15, null, 13, 12, 8, 7], drum: [1, 0.35, 0.5, 0.8, 0.35, 0.5, 1, 0.35, 0.5, 0.8, 1, 0, 0.9, 0.5, 0.9, 0.5] },
  glad: { bpm: 108, root: 53, bass: [0, 5, 7, 0], tune: [0, 4, 7, 4, 9, null, 7, null, 5, 4, 2, 4, 0, null, 7, 12], drum: [1, 0, 0.5, 0.4, 0.8, 0, 0.5, 0.4, 1, 0, 0.5, 0.4, 0.8, 0.4, 0.6, 0.4] },
};
function playBand() {
  if (ctx.state !== 'running') return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  if (tuneName === 'none') { next = 0; step = 0; return; }
  while (next < ctx.currentTime + 0.2) {
    const T = TUNES[tuneName], i = step % 16, bar = Math.floor(step / 16) % 4, delay = next - ctx.currentTime, hz = (n) => 440 * 2 ** ((n - 69) / 12);
    const d = T.drum[i]; if (d) { tone(i % 8 ? 135 : 88, 0.16, 0.17 * d, { to: 50, delay, bus: bandBus }); noise(1100, 0.04, 0.05 * d, { delay, bus: bandBus }); }
    const n = T.tune[(i + bar * 3) % 16]; if (n != null && (bar % 2 === 0 || i % 4 < 3)) tone(hz(T.root + 12 + n), 0.42, 0.05, { type: 'triangle', delay, wet: 0.45, cut: 2200, bus: bandBus });
    if (i % 8 === 0) tone(hz(T.root - 12 + T.bass[bar]), 0.9, 0.1, { type: 'triangle', delay, attack: 0.03, cut: 500, bus: bandBus });
    step++; next += 60 / T.bpm / 4;
  }
}
