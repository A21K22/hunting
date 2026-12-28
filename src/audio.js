// All sounds are synthesised, so no audio files are needed.
let ctx, noiseBuf;
export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
}
export function setListener(pos, fwd) {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
    l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
  } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
}
function out(pos) {
  if (!pos) return ctx.destination;
  const p = new PannerNode(ctx, { panningModel: 'HRTF', refDistance: 4, rolloffFactor: 1.1, positionX: pos.x, positionY: pos.y, positionZ: pos.z });
  p.connect(ctx.destination);
  return p;
}
function burst({ dur, freq, type = 'lowpass', gain, pos, delay = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = new AudioBufferSourceNode(ctx, { buffer: noiseBuf });
  const f = new BiquadFilterNode(ctx, { type, frequency: freq });
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out(pos));
  src.start(t, Math.random()); src.stop(t + dur);
}
function growl(pos, f0, dur, gain) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f0 });
  o.frequency.linearRampToValueAtTime(f0 * 0.6, t + dur);
  const lfo = new OscillatorNode(ctx, { frequency: 23 });
  const lg = new GainNode(ctx, { gain: f0 * 0.3 });
  lfo.connect(lg).connect(o.frequency);
  const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500 });
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(f).connect(g).connect(out(pos));
  o.start(t); lfo.start(t); o.stop(t + dur); lfo.stop(t + dur);
  burst({ dur, freq: 700, gain: gain * 0.5, pos });
}
export const sfx = {
  shot: (big) => { burst({ dur: big ? 0.9 : 0.6, freq: big ? 1400 : 2600, gain: 0.9 }); burst({ dur: 1.6, freq: 300, gain: 0.5, delay: 0.05 }); },
  click: () => burst({ dur: 0.04, freq: 2500, type: 'highpass', gain: 0.35 }),
  bolt: () => { sfx.click(); burst({ dur: 0.12, freq: 1800, type: 'bandpass', gain: 0.5, delay: 0.12 }); burst({ dur: 0.06, freq: 2500, type: 'highpass', gain: 0.4, delay: 0.35 }); },
  step: () => burst({ dur: 0.12, freq: 600, gain: 0.12 }),
  rustle: (pos) => { for (let i = 0; i < 3; i++) burst({ dur: 0.18, freq: 3500, type: 'bandpass', gain: 0.45, pos, delay: i * 0.09 }); },
  stomp: (pos) => { burst({ dur: 0.3, freq: 160, gain: 1.4, pos }); burst({ dur: 0.15, freq: 2200, type: 'bandpass', gain: 0.3, pos }); },
  roar: (pos) => growl(pos, 85, 1.6, 0.9),
  snarl: (pos) => growl(pos, 150, 0.8, 0.6),
  cricket: (pos) => { for (let i = 0; i < 4; i++) burst({ dur: 0.04, freq: 4800, type: 'bandpass', gain: 0.05, pos, delay: i * 0.07 }); },
};
