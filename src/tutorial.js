// A guided sandbox: open dunes, one animal at a time, and only the controls each step is teaching.
// main.js owns the game; this file only says what each step allows, shows and waits for.

export function createTutorial(api) {
  const { G, player, mover } = api;
  const box = document.createElement('div');
  box.id = 'tut';
  document.body.appendChild(box);
  const shown = ['', ''];
  const put = (text, foot) => {
    if (shown[0] === text && shown[1] === foot) return;
    shown[0] = text; shown[1] = foot;
    box.innerHTML = `<p>${text}</p>${foot ? `<small>${foot}</small>` : ''}`;
  };
  const busy = () => G.act || G.work > 0 || G.loading;
  const b = (k) => `<b>${k}</b>`;
  let target, at = -1, mem = {}, wait = 0;

  // a fresh animal standing side on (or facing you), with you back at the start looking at it,
  // the low sun behind you so the glare stays off it
  const stand = (kind, dist, turn) => {
    mover.reset(); player.pos.set(0, player.pos.y, 0); player.yaw = Math.PI; player.pitch = -0.04;
    target = api.stand(kind, dist, turn);
  };

  // info steps wait for Enter; the rest wait until done() is true. text can change as you go.
  const steps = [
    { allow: 'look', enter: () => { stand('deer', 14, Math.PI / 2); mem = { yaw: player.yaw, pitch: player.pitch, turned: 0 }; },
      text: () => `Welcome. You have a rifle, and there is a deer in front of you.<br>Move the ${b('mouse')} to look around.`,
      done: () => { mem.turned += Math.abs(player.yaw - mem.yaw) + Math.abs(player.pitch - mem.pitch); mem.yaw = player.yaw; mem.pitch = player.pitch; return mem.turned > 2; } },
    { allow: 'look move jump', enter: () => { mem = { doubled: false }; },
      text: () => `Run with ${b('W A S D')}. Press ${b('Space')} to jump, and again in the air to ${b('double jump')}.`,
      done: () => { if (mover.jumps === 2) mem.doubled = true; return mem.doubled && mover.grounded; } },
    { allow: 'look move jump dash', enter: () => { mem = { n: 0, was: false }; },
      text: () => `Press ${b('E')} or ${b('Shift')} to dash. Nothing can touch you mid dash. Do it twice.`,
      done: () => { if (mover.dashing && !mem.was) mem.n++; mem.was = mover.dashing; return mem.n >= 2; } },
    { allow: 'look move jump dash slide', enter: () => { mem = { slid: 0 }; },
      text: () => `While running, hold ${b('C')} to slide. Slide downhill for speed, and jump out of it to keep the speed.`,
      done: (dt) => { if (mover.sliding) mem.slid += dt; return mem.slid > 0.6 && !mover.sliding; } },

    { allow: 'look move jump scope fire reload', enter: () => { stand('deer', 16, Math.PI / 2); api.ammo(5); },
      text: () => (target.dead ? 'Deer down.' : `Aim and ${b('click')} to fire. The gun works its own bolt, and you never run out of ammo.`),
      done: () => target.dead && !busy() },
    { allow: 'look move jump scope fire reload', enter: () => { stand('deer', 30, Math.PI / 2); mem = {}; },
      text: () => (target.dead ? 'Clean shot.' : `Hold ${b('right click')} (or tap ${b('V')}) to aim down the scope. Head shots do double damage.`),
      done: () => target.dead && !busy() },
    { allow: 'look move jump scope fire reload', enter: () => { mem = { drift: 0 }; },
      text: () => `Now the good part: ${b('aim while you are in the air')} and time slows down.`,
      done: (dt) => { if (G.scope && !mover.grounded) mem.drift += dt; return mem.drift > 0.12 && mover.grounded; } },
    { allow: 'look move jump scope fire reload', enter: () => { api.ammo(2); mem = {}; },
      text: () => `Empty guns reload themselves, but ${b('R')} does it early. Try it.`,
      done: () => { if (G.loading) mem.did = true; return mem.did && !busy(); } },

    { info: true, text: () => `In ${b('Sunset')} you race the clock. Every kill buys time, and quick kills in a row build a ${b('combo')} worth up to eight times the points.` },
    { info: true, enter: () => { api.night(); api.equip('shotgun', 'bayonet'); stand('tiger', 9, Math.PI); },
      text: () => `In ${b('Midnight')} they hunt you, in waves. A ${b('tiger')} crouches before it leaps and a ${b('bear')} rears up before it charges. That is your cue to jump or dash. You have three hearts.` },
    { allow: 'look move jump dash slide stab', enter: () => { stand('bear', 8, Math.PI); target.hp = 100; G.stabUsed = false; },
      text: () => `Up close, press ${b('F')} to strike. If you bring the knife it lunges and hits far harder. Go and get that bear.`,
      done: () => G.stabUsed && G.stabT <= 0 },
    { info: true, last: true, text: () => `Run through glowing pickups, and look for ${b('launch pads')}. Good hunting.` },
  ];

  const foot = (s) => (s.info ? `Press <b>Enter</b> ${s.last ? 'to return to the menu' : 'to continue'}` : '');
  const go = () => {
    at++; wait = 0;
    const s = steps[at];
    G.allow = new Set((s.allow || 'look').split(' '));
    G.scope = false;
    s.enter?.();
    put(s.text(), foot(s));
  };

  return {
    start: go,
    get progress() { return `Tutorial · ${at + 1}/${steps.length}`; },
    key(code) {
      if (code !== 'Enter' && code !== 'NumpadEnter') return;
      if (!steps[at].info) return;
      if (steps[at].last) location.reload(); else go();
    },
    tick(dt) {
      const s = steps[at];
      if (wait > 0) { if ((wait -= dt) <= 0) go(); return; }
      put(s.text(), foot(s));
      if (s.done?.(dt)) { wait = 1.1; put(s.text(), 'Nicely done'); }
    },
  };
}
