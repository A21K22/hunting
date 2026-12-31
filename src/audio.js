// Sounds are synthesised, so no audio files are needed.
let ctx, noiseBuf, brownBuf, master, reverb, echo, ambient = null;
const recorded = {}; // real recordings from the sounds folder, used instead of the synthesised versions
export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    const sr = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, sr * 3, sr);
    brownBuf = ctx.createBuffer(1, sr * 3, sr);
    const d = noiseBuf.getChannelData(0), b = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; last = (last + 0.02 * d[i]) / 1.02; b[i] = last * 3.5; }
    master = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5 });
    const warm = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 4500, gain: -5 });
    master.connect(warm).connect(ctx.destination);
    // outdoor reverb tail
    const ir = ctx.createBuffer(2, sr * 2.8, sr);
    for (let c = 0; c < 2; c++) {
      const x = ir.getChannelData(c); let s = 0;
      for (let i = 0; i < x.length; i++) { s += 0.18 * ((Math.random() * 2 - 1) - s); x[i] = s * Math.pow(1 - i / x.length, 2.6); }
    }
    reverb = new ConvolverNode(ctx, { buffer: ir });
    reverb.connect(new GainNode(ctx, { gain: 0.9 })).connect(master);
    // gunshot bouncing back off the hills: each repeat is duller and quieter
    echo = new GainNode(ctx);
    for (const [t, g, f] of [[0.38, 0.4, 1400], [0.82, 0.24, 900], [1.4, 0.13, 600], [2.1, 0.07, 420]]) {
      const delay = new DelayNode(ctx, { delayTime: t, maxDelayTime: 3 });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: f });
      const gain = new GainNode(ctx, { gain: g });
      echo.connect(delay).connect(lp).connect(gain);
      gain.connect(master); gain.connect(reverb);
    }
    for (const name of ['sigh', 'tiger', 'bear', 'growl', 'pump', 'spin', 'boltopen', 'boltclose', 'rifle', 'colt', 'rustle']) {
      fetch(`sounds/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((b) => ctx.decodeAudioData(b)).then((b) => { recorded[name] = b; }).catch(() => {});
    }
  }
  ctx.resume();
}
// for the music
export const audioOut = () => ctx && { ctx, master, noiseBuf };
export const pauseAudio = () => ctx?.suspend();
export const resumeAudio = () => ctx?.resume();
export function setListener(pos, fwd) {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
    l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
  } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
}
function route(node, { pos, wet = 0.12, far = false }) {
  let out = node;
  if (pos) out = node.connect(new PannerNode(ctx, { panningModel: 'HRTF', refDistance: 4, rolloffFactor: 1.1, positionX: pos.x, positionY: pos.y, positionZ: pos.z }));
  out.connect(master);
  if (wet) out.connect(new GainNode(ctx, { gain: wet })).connect(reverb);
  if (far) out.connect(echo);
}
function env(t, gain, attack, dur) {
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  return g;
}
function noise({ dur, gain, freq, to, type = 'lowpass', q = 0.7, attack = 0.003, delay = 0, brown, ...out }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = new AudioBufferSourceNode(ctx, { buffer: brown ? brownBuf : noiseBuf, loop: true });
  const f = new BiquadFilterNode(ctx, { type, frequency: freq, Q: q });
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = env(t, gain, attack, dur);
  src.connect(f).connect(g); route(g, out);
  src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}
function tone({ dur, gain, freq, to, type = 'sine', attack = 0.003, delay = 0, ...out }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = new OscillatorNode(ctx, { type, frequency: freq });
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = env(t, gain, attack, dur);
  o.connect(g); route(g, out);
  o.start(t); o.stop(t + dur + 0.05);
}
// Gun sounds are built sample by sample into short buffers, which gives a much sharper,
// fuller sound than stacking oscillators.
const made = {};
function buffer(name, seconds, fn) {
  if (!made[name]) {
    const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.ceil(sr * seconds), sr), d = buf.getChannelData(0);
    fn(d, sr);
    let peak = 0;
    for (const v of d) peak = Math.max(peak, Math.abs(v));
    for (let i = 0; i < d.length; i++) d[i] /= peak || 1;
    made[name] = buf;
  }
  return made[name];
}
function play(buf, { gain = 1, delay = 0, rate = 1, ...out } = {}) {
  if (!ctx) return;
  const src = new AudioBufferSourceNode(ctx, { buffer: buf, playbackRate: rate * (0.97 + Math.random() * 0.06) });
  const g = new GainNode(ctx, { gain });
  src.connect(g); route(g, out);
  src.start(ctx.currentTime + delay);
  return src;
}
// A sigh made the way a voice makes one: air (and a little vocal cord) pushed through
// three resonances of an open mouth and throat.
function breathe(d, sr) {
  const resonator = () => {
    let low = 0, band = 0;
    return (x, freq, q) => {
      const f = 2 * Math.sin(Math.PI * freq / sr);
      low += f * band; band += f * (x - low - band / q);
      return band / q;
    };
  };
  const mouth = [resonator(), resonator(), resonator()], inward = [resonator(), resonator()];
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  let phase = 0, soft = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, white = Math.random() * 2 - 1;
    soft += 0.45 * (white - soft);
    let v = 0;
    if (t < 0.65) { // in: thinner and quieter
      const e = Math.sin(Math.PI * t / 0.65) ** 2;
      v = (inward[0](soft, 1100 + t * 700, 2.2) + inward[1](soft, 2600, 3) * 0.5) * e * 0.3;
    } else {
      const u = t - 0.72;
      if (u > 0) {
        const e = smooth(u / 0.16) * Math.exp(-Math.max(0, u - 0.16) * 2.3) * smooth((1.85 - u) / 0.4);
        phase = (phase + (185 - 80 * smooth(u / 1.3)) / sr) % 1;
        const cords = (phase < 0.6 ? Math.sin(Math.PI * phase / 0.6) ** 2 : 0) - 0.3;
        const source = soft * 0.9 + cords * 0.55 * Math.exp(-u * 2.2);
        const open = smooth(u / 1.5);
        v = (mouth[0](source, 720 - 260 * open, 4) * 1.3 + mouth[1](source, 1180 - 230 * open, 5) * 0.8 + mouth[2](source, 2550, 4) * 0.3) * e;
      }
    }
    d[i] = v;
  }
}
// muzzle blast: a hard spike, a saturated roar that darkens as it dies, and a sinking boom
const blast = (name, { boom, body, bright, drive }) => buffer(name, 1.3, (d, sr) => {
  let low = 0, deep = 0, phase = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, white = Math.random() * 2 - 1;
    const cut = bright * Math.exp(-t * 14) + 0.03;
    low += Math.min(1, cut) * (white - low);
    deep += 0.012 * (white - deep);
    phase += 2 * Math.PI * (boom * (0.4 + 1.6 * Math.exp(-t * 22))) / sr;
    const spike = t < 0.004 ? white * (1 - t / 0.004) * 2 : 0;
    d[i] = Math.tanh(drive * (spike + low * Math.exp(-t * body) * 1.8 + Math.sin(phase) * Math.exp(-t * 9) * 0.9)) + deep * 3 * Math.exp(-t * 3.2) * Math.min(1, t * 40);
  }
});
// a struck piece of metal: a tick of noise plus a few rings that don't line up
const metal = (name, freqs, decay, grit = 0.8) => buffer(name, 0.3, (d, sr) => {
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, white = Math.random() * 2 - 1;
    let v = (white - last) * grit * Math.exp(-t * 420); last = white;
    freqs.forEach((f, k) => { v += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t * decay * (1 + k * 0.4)) / (k + 1.5); });
    d[i] = v;
  }
});
// metal sliding on metal
const scrape = (name, seconds, from, to) => buffer(name, seconds, (d, sr) => {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / d.length, f = (from + (to - from) * t) * 2 * Math.PI / sr;
    a += f * b; b += f * (Math.random() * 2 - 1 - a - 0.35 * b);
    d[i] = b * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(i / sr * 2 * Math.PI * 90));
  }
});

const knock = () => metal('knock', [180, 420, 1150], 55, 0.6);
const latch = () => metal('latch', [1240, 2080, 3310], 75);
const tick = () => metal('tick', [2400, 3900], 130, 1);
const casing = () => metal('casing', [3150, 4730, 6890], 22, 0.3);
const drop = (delay) => [[0, 0.2], [0.11, 0.1], [0.18, 0.05]].forEach(([d, g]) => play(casing(), { delay: delay + d, gain: g, wet: 0.25 }));

function animalVoice({ f0, f1, dur, gain, formant, rasp, pos, wet = 0.35 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const drive = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 4)) });
  const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: formant, Q: 2 });
  const g = env(t, gain, 0.08, dur);
  const lfo = new OscillatorNode(ctx, { frequency: rasp });
  const depth = new GainNode(ctx, { gain: f0 * 0.22 });
  lfo.connect(depth);
  for (const mult of [1, 1.01, 1.5]) {
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f0 * mult });
    o.frequency.linearRampToValueAtTime(f0 * mult * 1.25, t + dur * 0.25);
    o.frequency.exponentialRampToValueAtTime(f1 * mult, t + dur);
    depth.connect(o.frequency);
    o.connect(new GainNode(ctx, { gain: 0.3 })).connect(drive);
    o.start(t); o.stop(t + dur);
  }
  drive.connect(f).connect(g); route(g, { pos, wet });
  lfo.start(t); lfo.stop(t + dur);
  noise({ freq: formant * 1.6, to: formant * 0.6, type: 'bandpass', q: 0.8, attack: 0.08, dur, gain: gain * 0.6, pos, wet });
}

// one animal call at a time from each, so repeats don't pile into a mush
const calling = {};
function call(name, opts) {
  if (!ctx) return;
  calling[name]?.stop();
  calling[name] = play(recorded[name], opts);
}
export const sfx = {
  shot(kind) {
    if (!ctx) return;
    // the rifle and revolver have recordings; the shotgun keeps its own blast
    const take = recorded[{ remington: 'rifle', colt: 'colt' }[kind]];
    if (take) { play(take, { gain: 1.2, wet: 0.35 }); return; }
    const shape = {
      remington: { boom: 78, body: 11, bright: 0.95, drive: 3.2 },
      colt: { boom: 125, body: 19, bright: 0.8, drive: 2.6 },
      shotgun: { boom: 52, body: 7.5, bright: 0.6, drive: 3.6 },
    }[kind];
    const buf = blast(kind, shape);
    play(buf, { gain: 1.5, far: true, wet: 0.45 });
    play(buf, { gain: 0.5, rate: 0.5, delay: 0.012, wet: 0.8 });
    play(latch(), { gain: 0.12, delay: 0.03 });
  },
  click: () => { if (ctx) play(tick(), { gain: 0.35 }); },
  // working the action, which is different on every gun
  prime(kind) {
    if (!ctx) return;
    const take = recorded[{ colt: 'spin', shotgun: 'pump', remington: 'boltopen' }[kind]];
    if (take) {
      play(take, { gain: 0.9 });
      if (kind === 'remington' && recorded.boltclose) play(recorded.boltclose, { gain: 0.9, delay: 0.35 });
      return;
    }
    if (kind === 'colt') { // hammer back: the cylinder turns, then locks
      play(tick(), { gain: 0.35 }); play(scrape('turn', 0.09, 1500, 2200), { gain: 0.14, delay: 0.04 });
      play(tick(), { gain: 0.45, delay: 0.14, rate: 0.85 }); play(latch(), { gain: 0.55, delay: 0.24 });
    } else if (kind === 'shotgun') { // shuck, shuck
      play(knock(), { gain: 0.55 }); play(scrape('pumpBack', 0.13, 900, 500), { gain: 0.6, delay: 0.02 }); play(latch(), { gain: 0.5, delay: 0.15, rate: 0.75 });
      drop(0.55);
      play(scrape('pumpOn', 0.11, 600, 1200), { gain: 0.55, delay: 0.27 }); play(knock(), { gain: 0.8, delay: 0.38 }); play(latch(), { gain: 0.45, delay: 0.385 });
    } else { // bolt up, back, forward, down
      play(latch(), { gain: 0.4 }); play(scrape('boltBack', 0.14, 1900, 1100), { gain: 0.4, delay: 0.07 });
      play(knock(), { gain: 0.45, delay: 0.21 }); drop(0.5);
      play(scrape('boltOn', 0.13, 1200, 2100), { gain: 0.4, delay: 0.3 }); play(latch(), { gain: 0.5, delay: 0.43 }); play(knock(), { gain: 0.6, delay: 0.5 });
    }
  },
  // one stage of the rifle bolt, timed to the animation
  bolt(stage) {
    if (!ctx) return;
    // recordings: one for pulling the bolt back, one for driving it home
    if (recorded.boltopen && recorded.boltclose && stage !== 'round') {
      if (stage === 'back') play(recorded.boltopen, { gain: 0.9 });
      else if (stage === 'forward') play(recorded.boltclose, { gain: 0.9 });
      return;
    }
    if (stage === 'up') { play(tick(), { gain: 0.3 }); play(latch(), { gain: 0.4, delay: 0.1 }); }
    else if (stage === 'back') play(scrape('boltBack', 0.14, 1900, 1100), { gain: 0.45, delay: 0.02 });
    else if (stage === 'stop') { play(knock(), { gain: 0.5 }); play(latch(), { gain: 0.2 }); drop(0.38); }
    else if (stage === 'forward') { play(scrape('boltOn', 0.14, 1200, 2100), { gain: 0.45 }); play(latch(), { gain: 0.4, delay: 0.14 }); }
    else if (stage === 'down') { play(latch(), { gain: 0.35, delay: 0.06 }); play(knock(), { gain: 0.6, delay: 0.11 }); }
    else if (stage === 'round') { play(scrape('load', 0.12, 700, 1000), { gain: 0.3 }); play(latch(), { gain: 0.45, delay: 0.04, rate: 0.8 }); play(knock(), { gain: 0.25, delay: 0.05 }); }
  },
  // magazine out, fresh one in, smacked home
  reload() {
    if (!ctx) return;
    play(tick(), { gain: 0.4 }); play(scrape('magOut', 0.18, 1000, 600), { gain: 0.35, delay: 0.08 }); play(knock(), { gain: 0.3, delay: 0.24 });
    play(scrape('magIn', 0.14, 700, 1300), { gain: 0.35, delay: 0.55 }); play(knock(), { gain: 0.75, delay: 0.72 }); play(latch(), { gain: 0.6, delay: 0.74 });
  },
  shell: () => { if (!ctx) return; play(scrape('load', 0.12, 700, 1000), { gain: 0.35 }); play(latch(), { gain: 0.45, delay: 0.11, rate: 0.8 }); },
  impact(pos, soft) {
    noise({ freq: soft ? 500 : 1700, to: 200, dur: soft ? 0.16 : 0.25, gain: 1.4, pos });
    tone({ freq: soft ? 140 : 110, to: 50, dur: 0.12, gain: 0.9, pos });
  },
  step: () => noise({ freq: 420, dur: 0.12, gain: 0.32, brown: true, attack: 0.01 }),
  // something running over sand: two footfalls, each a swish of grit
  // dragging past with splinters snapping inside it and a soft paw landing under it
  rustle: (pos) => {
    // far off it is faint and dull; it only gets loud and crisp once the thing is close
    const l = ctx?.listener, d = l ? Math.hypot(pos.x - (l.positionX?.value ?? 0), pos.z - (l.positionZ?.value ?? 0)) : 0;
    const near = Math.min(1, Math.max(0, (34 - d) / 29)), loud = 0.08 + 0.92 * near * near, crisp = 0.45 + 0.55 * near;
    if (recorded.rustle) return call('rustle', { gain: 0.6 * loud, pos });
    for (const at of [0, 0.34 + Math.random() * 0.08]) {
      noise({ freq: 5200 * crisp, to: 1900 * crisp, type: 'bandpass', q: 0.8, dur: 0.3, attack: 0.1, gain: 0.3 * loud, pos, delay: at });
      noise({ freq: 160, dur: 0.12, attack: 0.01, gain: 0.3 * loud, brown: true, pos, delay: at + 0.14 });
      for (let i = 0; i < 16; i++) noise({ freq: (2600 + Math.random() * 3800) * crisp, type: 'bandpass', q: 2.5, dur: 0.008 + Math.random() * 0.018, attack: 0.001, gain: (0.16 + Math.random() * 0.34) * loud, pos, delay: at + 0.03 + Math.random() * 0.24 });
    }
  },
  stomp: (pos) => { tone({ freq: 75, to: 35, dur: 0.3, gain: 1.6, pos }); noise({ freq: 220, dur: 0.35, gain: 1.2, brown: true, pos }); noise({ freq: 1800, type: 'bandpass', dur: 0.14, gain: 0.25, pos }); },
  // the bear muttering to itself before it has made up its mind
  growl: (pos) => (recorded.growl ? call('growl', { gain: 0.9, pos }) : sfx.roar(pos)),
  roar: (pos) => (calling.growl?.stop(), recorded.bear ? call('bear', { gain: 1.3, pos }) : animalVoice({ f0: 85, f1: 52, dur: 1.7, gain: 0.8, formant: 600, rasp: 24, pos })),
  snarl: (pos) => (recorded.tiger ? call('tiger', { gain: 0.8, pos, rate: 0.92 }) : animalVoice({ f0: 150, f1: 95, dur: 0.9, gain: 0.55, formant: 900, rasp: 31, pos })),
  // being knocked onto your back
  slam() {
    tone({ freq: 110, to: 28, dur: 0.5, gain: 1.6 });
    noise({ freq: 380, dur: 0.6, gain: 1.4, brown: true });
    noise({ freq: 1400, type: 'bandpass', dur: 0.12, gain: 0.5 });
    play(knock(), { gain: 0.6, delay: 0.22 }); play(latch(), { gain: 0.25, delay: 0.4 }); // the gun hits the dirt
    noise({ freq: 700, type: 'bandpass', q: 1.5, dur: 0.7, gain: 0.35, delay: 0.55, attack: 0.25 }); // winded breath
  },
  jump: (second) => { tone({ freq: second ? 420 : 260, to: second ? 900 : 520, dur: 0.14, gain: 0.16, type: 'triangle' }); noise({ freq: 900, to: 2400, type: 'bandpass', dur: 0.14, gain: 0.14 }); },
  land: (hard) => { tone({ freq: 95, to: 40, dur: 0.14, gain: 0.35 + hard * 0.5 }); noise({ freq: 500, dur: 0.16, gain: 0.3 + hard * 0.4, brown: true }); },
  dash: () => { noise({ freq: 700, to: 4200, type: 'bandpass', q: 1.2, dur: 0.26, attack: 0.02, gain: 0.6 }); tone({ freq: 180, to: 620, dur: 0.18, gain: 0.14, type: 'sawtooth' }); },
  slide: () => noise({ freq: 2600, to: 500, type: 'bandpass', q: 0.7, dur: 0.75, attack: 0.04, gain: 0.38 }),
  pad: () => { tone({ freq: 140, to: 1100, dur: 0.4, gain: 0.32, type: 'triangle' }); tone({ freq: 60, to: 180, dur: 0.3, gain: 0.7 }); },
  tag: (head) => tone({ freq: head ? 2100 : 1400, dur: 0.05, gain: 0.2, type: 'square', wet: 0 }),
  // each kill in a combo rings one note higher
  kill(combo) {
    const f = 440 * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24][Math.min(10, combo - 1)] / 12);
    tone({ freq: f, dur: 0.35, gain: 0.24, type: 'triangle', wet: 0.4 }); tone({ freq: f * 1.5, dur: 0.4, gain: 0.14, type: 'triangle', delay: 0.06, wet: 0.4 });
    noise({ freq: 5200, to: 1400, type: 'bandpass', q: 2, dur: 0.3, gain: 0.35 });
  },
  pickup: () => [0, 4, 7, 12].forEach((n, i) => tone({ freq: 660 * 2 ** (n / 12), dur: 0.14, gain: 0.15, type: 'square', delay: i * 0.05, wet: 0.3 })),
  lost: () => tone({ freq: 330, to: 150, dur: 0.3, gain: 0.12, type: 'triangle' }),
  wave: () => [0, 0.16, 0.32].forEach((d, i) => tone({ freq: [110, 110, 165][i], dur: i === 2 ? 0.9 : 0.14, gain: 0.35, type: 'sawtooth', delay: d, wet: 0.5 })),
  hurt: () => { tone({ freq: 130, to: 35, dur: 0.4, gain: 1.3 }); noise({ freq: 900, to: 200, dur: 0.3, gain: 0.9 }); },
  countdown: () => tone({ freq: 880, dur: 0.08, gain: 0.16, type: 'square' }),
  // two soft thumps
  heartbeat(level) {
    for (const [d, g] of [[0, 1], [0.17, 0.7]]) {
      tone({ freq: 62, to: 34, dur: 0.16, attack: 0.012, gain: level * g, delay: d, wet: 0 });
      noise({ freq: 130, dur: 0.1, gain: level * g * 0.8, brown: true, delay: d, wet: 0 });
    }
  },
  // an old bulb catching: crackles and buzz in the same rhythm as the light
  bulb(times) {
    if (!ctx) return;
    for (const [at, len] of times) {
      noise({ freq: 3200, type: 'bandpass', q: 1.2, dur: 0.05, gain: 0.5, delay: at, wet: 0.2 });
      for (const f of [120, 240, 360]) tone({ freq: f, type: 'sawtooth', dur: len, attack: 0.008, gain: 0.05, delay: at, wet: 0.15 });
    }
  },
  // a breath in, then a long "haaah" out. A recording in sounds/sigh.mp3 takes over if there is one.
  sigh() {
    if (!ctx) return;
    play(recorded.sigh || buffer('sigh', 2.6, breathe), { gain: recorded.sigh ? 0.45 : 0.4, wet: 0.06 });
  },
  paper: () => noise({ freq: 3000, to: 1200, type: 'bandpass', q: 0.6, dur: 0.18, attack: 0.02, gain: 0.3 }),
  whoosh: () => noise({ freq: 300, to: 700, type: 'bandpass', q: 0.8, dur: 0.7, attack: 0.3, gain: 0.2 }),
  // cylinder ratchet
  spin: () => { if (ctx) play(tick(), { gain: 0.22, rate: 1.1 }); },
  // shell dropping into a pocket: cloth, then a dull clink against the others
  pocket() {
    noise({ freq: 1500, to: 500, type: 'bandpass', q: 0.5, dur: 0.22, attack: 0.04, gain: 0.45, delay: 0.3 });
    if (ctx) play(knock(), { gain: 0.2, rate: 1.6, delay: 0.46 });
  },
  scream(kind) {
    const bear = kind === 'bear';
    if (recorded[kind]) { // right in your face: the recording, with a thump underneath
      call(kind, { gain: 2, wet: 0.35 });
      tone({ freq: 90, to: 30, dur: 0.6, gain: 1.2 });
      return;
    }
    animalVoice(bear ? { f0: 170, f1: 70, dur: 1.9, gain: 1.5, formant: 1500, rasp: 29 } : { f0: 420, f1: 190, dur: 1.6, gain: 1.4, formant: 3200, rasp: 43 });
    animalVoice({ f0: bear ? 80 : 130, f1: 55, dur: 1.8, gain: 1.1, formant: 700, rasp: 21 });
    noise({ freq: bear ? 1400 : 2800, to: 500, type: 'bandpass', dur: 1.3, gain: 1, wet: 0.6 });
    tone({ freq: 90, to: 30, dur: 0.6, gain: 1.4 });
  },
};

/* ---------- ambience ---------- */
export function startAmbient(night) {
  stopAmbient();
  if (!ctx) return;
  const nodes = [], timers = [];
  const run = (n) => { n.start(); nodes.push(n); return n; };
  // wind
  const wind = new AudioBufferSourceNode(ctx, { buffer: brownBuf, loop: true });
  const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: night ? 300 : 500 });
  const wg = new GainNode(ctx, { gain: night ? 0.07 : 0.11 });
  wind.connect(lp).connect(wg).connect(master); run(wind);
  run(new OscillatorNode(ctx, { frequency: 0.09 })).connect(new GainNode(ctx, { gain: 0.045 })).connect(wg.gain);
  if (night) {
    // cricket chorus: each voice is a high tone chopped into chirps
    for (const [freq, pulse, gate, pan] of [[4200, 31, 1.3, -0.8], [3700, 27, 0.9, 0.7], [4650, 38, 0.6, 0.1]]) {
      const amp = new GainNode(ctx, { gain: 0.006 }), chop = new GainNode(ctx, { gain: 0.006 });
      const p = new StereoPannerNode(ctx, { pan });
      run(new OscillatorNode(ctx, { frequency: freq })).connect(amp).connect(p).connect(master);
      run(new OscillatorNode(ctx, { frequency: pulse })).connect(chop).connect(amp.gain);
      const slow = new GainNode(ctx, { gain: 0.005 });
      run(new OscillatorNode(ctx, { type: 'square', frequency: gate })).connect(slow).connect(amp.gain);
    }
    // the odd owl
    timers.push(setInterval(() => { if (ctx.state === 'running' && Math.random() < 0.3) for (const d of [0, 0.55, 0.85]) tone({ freq: 390, to: 340, dur: 0.35, attack: 0.08, gain: 0.07, delay: d, wet: 0.9 }); }, 5000));
  }
  ambient = () => { nodes.forEach((n) => n.stop()); timers.forEach(clearInterval); wg.disconnect(); };
}
export function stopAmbient() { ambient?.(); ambient = null; }
