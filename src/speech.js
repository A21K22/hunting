// How a line is said. Nobody speaks real words, but the mumbling follows the text: one syllable per vowel sound, louder
// and higher for shouting, rising at a question mark, sinking and fading at a trailing "...".
const VOWEL = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', y: 'i' };

// f = who, text = the line. Returns syllables: { at: letter index, pitch, bend, dur, loud, vowel, shout }
export function prosody(f, text) {
  const out = []; let start = 0;
  // tired when kneeling, booming when big and angry
  const state = f.mood === 'kneel' ? { pitch: 0.9, loud: 0.7 } : f.boss && f.size > 1.3 ? { pitch: 0.95, loud: 1.25 } : { pitch: 1, loud: 1 };
  for (const part of text.match(/[^.!?]+[.!?]*|[.!?]+/g) || []) {
    const mark = /\?/.test(part) ? 'ask' : /!/.test(part) ? 'shout' : /\.\.\./.test(part) ? 'trail' : 'say', found = [...part.matchAll(/[aeiouy]+/gi)];
    if (!found.length && mark === 'trail') out.push({ at: start, pitch: 0.8, bend: 0.75, dur: 0.6, loud: 0.45, vowel: 'u' }); // a silence, with feeling
    found.forEach((m, i) => {
      const k = found.length > 1 ? i / (found.length - 1) : 1, a = m.index, word = part.slice(0, a).match(/[a-z’']*$/i)[0] + part.slice(a).match(/^[a-z’']*/i)[0], caps = word.length > 1 && word === word.toUpperCase(), last = i === found.length - 1;
      let pitch = 1.08 - 0.16 * k, loud = 0.8, bend = 0.94, dur = 0.12; // a plain sentence drifts down
      if (mark === 'shout') { pitch = 1.24 - 0.1 * k; loud = 1.12; bend = 0.9; }
      if (mark === 'ask') { pitch = 0.98 + 0.34 * k * k; loud = 0.85; bend = last ? 1.35 : 1.03; }
      if (mark === 'trail') { pitch = 0.98 - 0.2 * k; loud = 0.72 - 0.35 * k; bend = 0.88; dur = 0.17; }
      if (caps) { pitch *= 1.22; loud = Math.max(loud * 1.2, 1.25); dur += 0.05; }
      if (last) dur += 0.09;
      out.push({ at: start + a, pitch: pitch * state.pitch * (i % 2 ? 0.95 : 1.05), bend, dur, loud: loud * state.loud, vowel: VOWEL[m[0][0].toLowerCase()], shout: caps || (mark === 'shout' && loud > 1.1) });
    });
    start += part.length;
  }
  // nobody can say two syllables at once
  return out.filter((s, i) => i === 0 || !(s.at - out[i - 1].at < 2 && !s.shout));
}
