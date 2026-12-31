// A small synthwave loop, played live so it can build with your combo. M turns it off.
import { audioOut } from './audio.js';

const BPM = 138, STEP = 60 / BPM / 4;
const ROOTS = [45, 41, 43, 40]; // A, F, G, E: one bar each
const ARP = [0, 7, 12, 15, 19, 15, 12, 7];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function createMusic() {
  let timer = null, out, step = 0, next = 0, heat = 0, muted = false;
  const beats = [];
  function voice(type, freq, t, dur, gain, cut, sweep) {
    const { ctx } = audioOut();
    const o = new OscillatorNode(ctx, { type, frequency: freq }), f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut, Q: 5 }), g = new GainNode(ctx, { gain });
    if (sweep) o.frequency.exponentialRampToValueAtTime(sweep, t + dur * 0.7);
    f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, cut * 0.25), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(t, dur, gain, freq, type = 'highpass') {
    const { ctx, noiseBuf } = audioOut();
    const s = new AudioBufferSourceNode(ctx, { buffer: noiseBuf }), f = new BiquadFilterNode(ctx, { type, frequency: freq }), g = new GainNode(ctx, { gain });
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }
  function play(i, t) {
    const s = i % 16, root = ROOTS[Math.floor(i / 16) % 4];
    if (s % 4 === 0) { voice('sine', 150, t, 0.22, 0.9, 900, 42); beats.push(t); }
    if (s % 4 !== 0) voice('sawtooth', hz(root + (s % 8 === 6 ? 12 : 0) - 12), t, 0.16, 0.34, 420 + heat * 1300);
    if (s % 4 === 2) hiss(t, 0.05, 0.13, 8000);
    if (heat > 0.15 && s % 8 === 4) { hiss(t, 0.16, 0.32, 1500, 'bandpass'); voice('triangle', 210, t, 0.1, 0.3, 1500, 120); }
    if (heat > 0.35 && s % 2 === 0) voice('square', hz(root + 24 + ARP[(i / 2) % 8]), t, 0.14, 0.055 + heat * 0.05, 2600);
    if (heat > 0.7 && s % 2 === 1) hiss(t, 0.025, 0.08, 9500);
  }
  return {
    start() {
      const a = audioOut();
      if (!a || timer) return;
      out = new GainNode(a.ctx, { gain: muted ? 0 : 0.42 }); out.connect(a.master);
      step = 0; next = a.ctx.currentTime + 0.1; beats.length = 0;
      timer = setInterval(() => {
        const now = a.ctx.currentTime;
        if (next < now - 0.3) next = now + 0.05; // the tab was asleep
        while (next < now + 0.15) { play(step++, next); next += STEP; }
      }, 40);
    },
    stop() { clearInterval(timer); timer = null; out?.disconnect(); },
    set heat(v) { heat = Math.min(1, Math.max(0, v)); },
    toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.42; return muted; },
    // true once for every kick drum, as it is heard
    beat() { const a = audioOut(); let hit = false; while (a && beats.length && beats[0] <= a.ctx.currentTime) { beats.shift(); hit = true; } return hit; },
  };
}
