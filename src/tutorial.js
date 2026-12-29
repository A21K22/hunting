// A guided sandbox: an open field, one animal at a time, and only the controls each step is teaching.
// main.js owns the game; this file only says what each step allows, shows and waits for.

export function createTutorial(api) {
  const { G, player } = api;
  const box = document.createElement('div');
  box.id = 'tut';
  document.body.appendChild(box);
  const shown = ['', ''];
  const put = (text, foot) => {
    if (shown[0] === text && shown[1] === foot) return;
    shown[0] = text; shown[1] = foot;
    box.innerHTML = `<p>${text}</p>${foot ? `<small>${foot}</small>` : ''}`;
  };
  const busy = () => G.act || G.work > 0;
  const b = (k) => `<b>${k}</b>`;
  let target, at = -1, mem = {}, wait = 0;

  // a fresh animal standing side on (or facing you), with you back at the start looking at it,
  // the low sun behind you so the glare stays off it
  const stand = (kind, dist, turn) => {
    player.pos.set(0, player.pos.y, 0); player.yaw = Math.PI; player.pitch = -0.04;
    target = api.stand(kind, dist, turn);
  };

  // info steps wait for Enter; the rest wait until done() is true. text can change as you go.
  const steps = [
    { allow: 'look', enter: () => { stand('deer', 14, Math.PI / 2); mem = { yaw: player.yaw, pitch: player.pitch, turned: 0 }; },
      text: () => `Welcome. You are holding a Kar98k rifle, and there is a deer in front of you.<br>Move the ${b('mouse')} to look around.`,
      done: () => { mem.turned += Math.abs(player.yaw - mem.yaw) + Math.abs(player.pitch - mem.pitch); mem.yaw = player.yaw; mem.pitch = player.pitch; return mem.turned > 2.5; } },
    { allow: 'look move', enter: () => { mem = { from: player.pos.clone(), walked: 0 }; },
      text: () => `Use ${b('W A S D')} to move around.`,
      done: () => { mem.walked += Math.hypot(player.pos.x - mem.from.x, player.pos.z - mem.from.z); mem.from.copy(player.pos); return mem.walked > 5; } },
    { allow: 'look move sprint', enter: () => { mem = { from: player.pos.clone(), ran: 0 }; },
      text: () => (player.sprint ? `Now run with ${b('W A S D')}. Press ${b('E')} again any time to walk.` : `Press ${b('E')} to sprint.`),
      done: () => { if (player.sprint) mem.ran += Math.hypot(player.pos.x - mem.from.x, player.pos.z - mem.from.z); mem.from.copy(player.pos); return mem.ran > 7; } },
    { allow: 'look move scope', enter: () => { player.sprint = false; mem = { held: 0 }; },
      text: () => (mem.held > 0.8 ? `Press ${b('V')} again to lower the scope.` : `Press ${b('V')} to look through your scope.`),
      done: (dt) => { if (G.scope) mem.held += dt; return mem.held > 0.8 && !G.scope; } },

    { info: true, text: () => `There are two ways to hunt: ${b('daylight mode')} (easy) or ${b('nighttime mode')} (hard).` },
    { info: true, text: () => `In daylight you take either a ${b('Kar98k')} rifle or a ${b('Colt Single Action Army')} pistol, and you choose to hunt ${b('deer')}, ${b('bunnies')} or ${b('turkey')}.` },

    { allow: 'look move scope fire prime reload', enter: () => { stand('deer', 14, Math.PI / 2); api.ammo(3, 2); mem = {}; },
      text: () => {
        if (target.dead) return G.weapon.mag && !G.weapon.ready ? `Deer down. Press ${b('B')} to work the bolt.` : 'Deer down.';
        if (!G.weapon.mag) return `Press ${b('R')} to reload.`;
        if (!G.weapon.ready) return `Press ${b('B')} to work the bolt.`;
        return target.hp < target.s.hp ? `Good hit. ${b('Click')} to fire once more.` : `A deer takes two rifle shots. Aim at it and ${b('click')} to fire.`;
      },
      done: () => { if (G.weapon.empty) api.ammo(3, 2); return target.dead && !busy() && (G.weapon.ready || !G.weapon.mag); } },
    { allow: 'look move scope fire prime reload', enter: () => { api.ammo(1, 2); },
      text: () => {
        if (!G.weapon.mag) return `The magazine is empty. Press ${b('R')} to reload.`;
        if (!G.weapon.ready) return `Press ${b('B')} to close the bolt.`;
        return G.weapon.mag === 1 ? `Each magazine holds 3 rounds. You have one left. ${b('Click')} to fire it.` : 'Reloaded and ready.';
      },
      done: () => G.weapon.mag === 3 && G.weapon.ready && !busy() },

    { allow: 'look move scope fire prime', enter: () => { api.equip('colt'); stand('deer', 12, Math.PI / 2); mem = {}; },
      text: () => {
        if (!G.weapon.ready) return `Press ${b('B')} to cock the hammer. Do this after every shot.`;
        if (target.dead) return 'Ready for the next shot.';
        return `This is the Colt revolver. It has one cylinder of 6 and no reload, and one hit drops any daytime animal. ${b('Click')} to fire.`;
      },
      done: () => { if (!G.weapon.mag) api.ammo(6, 0); return target.dead && G.weapon.ready && !busy(); } },
    { allow: 'look move crawl', enter: () => { mem = {}; },
      text: () => (player.crawl ? `Animals are slower to notice you down here. Press ${b('C')} to stand up.` : `One last thing. In daytime you can also crawl. Press ${b('C')}.`),
      done: () => { if (player.crawl) mem.crawled = true; return mem.crawled && !player.crawl; } },

    { info: true, enter: () => { api.night(); api.equip('shotgun', 'flashlight'); stand('bear', 9, Math.PI); },
      text: () => `Now it's night. At nighttime you're hunting a ${b('bear')} and a ${b('tiger')}, but they're also hunting you.` },
    { allow: 'look move sprint scope fire prime', enter: () => { api.ammo(6); mem = {}; },
      text: () => {
        if (!G.weapon.ready) return `Each time you fire, press ${b('B')} to pump the next shell in.`;
        return mem.fired ? 'Ready again.' : `You are given a pump shotgun. ${b('Click')} to fire.`;
      },
      done: () => { if (!G.weapon.ready) mem.fired = true; return mem.fired && G.weapon.ready && !busy(); } },
    { info: true, allow: 'look move scope', text: () => `Before you start, you choose what each of your 6 shells is. ${b('Buckshot')} is a spread of pellets, deadliest up close. A ${b('slug')} is one big bullet, accurate at any range.` },
    { info: true, allow: 'look move scope', text: () => `You also choose between a ${b('flashlight')} and a ${b('bayonet')}. The flashlight, which you have now, helps you see better.` },
    { allow: 'look move sprint stab', enter: () => { api.equip('shotgun', 'bayonet'); api.ammo(6); stand('bear', 7, Math.PI); G.stabUsed = false; },
      text: () => `The bayonet lets you stab your prey. Walk up close to the bear and ${b('right-click')} (two-finger click on a trackpad).`,
      done: () => G.stabUsed && G.stabT <= 0 },
    { info: true, last: true, text: () => 'That is everything. Good hunting.' },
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
