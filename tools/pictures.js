// Takes the readme's pictures from the real game, into docs/. Run it when the look changes: node
// tools/pictures.js
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openPage, wait } from '../tests/page.js';

const out = fileURLToPath(new URL('../docs', import.meta.url));
mkdirSync(out, { recursive: true });
const { url, cdp, run, until, click, shot, key, ready, problems, close } = await openPage(out);
const size = async (width, height, scale) => {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: true });
  await wait(300);
};
const match = async (place) => {
  await click('#go');
  await click('#solo');
  await run(
    `const a = await import('/view/court/arena.js'); a.goTo(${place}); (await import('/view/screens/hud.js')).banner(a.placeName(), '#ffce1f', 1500, 'place')`,
  );
};
try {
  await size(390, 780, 1.5);
  await cdp('Page.navigate', { url });
  await ready();
  await run(`document.body.classList.add('touch'); (await import('/view/court/arena.js')).goTo(0)`);
  await wait(900);
  await shot('home');

  // How a match opens in each place
  for (const [n, name] of ['street', 'park', 'cars', 'big'].entries()) {
    await match(n);
    await until(`__game.sim.timer < 1.3`, 'the opening');
    await shot('place-' + name);
    await until(`__game.sim.phase === 'play'`, 'kickoff');
    await click('#quit');
  }

  // A flying tackle, for real: sprint at somebody and press Fire
  await match(0);
  await until(`__game.sim.phase === 'play'`, 'kickoff');
  await run(
    `const s = __game.sim, at = (i, x, z) => s.players[i].body.setTranslation({ x, y: 0.9, z }, true); s.tune.freeze = 1; s.items = []; s.itemT = 1e6; at(0, 0, 6); at(1, 5, 7); at(2, 0, -3.4); at(3, -5, -8); s.ball.setTranslation({ x: -5, y: 0.5, z: -3 }, true); s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true)`,
  );
  await key('keydown', 'ShiftLeft');
  await key('keydown', 'KeyW');
  await until(`__game.sim.players[0].body.translation().z < 1.6`, 'the run-up');
  await key('keydown', 'KeyK');
  await until(`__game.sim.players[2].state === 'down'`, 'the tackle');
  await wait(90);
  await shot('tackle');
  for (const k of ['KeyK', 'KeyW', 'ShiftLeft']) {
    await key('keyup', k);
  }
  await click('#quit');

  // The losers get to pick
  await match(1);
  await until(`__game.sim.phase === 'play'`, 'kickoff');
  await run(`const s = __game.sim; s.score = [0, 3]; s.first = 0; s.phase = 'goal'; s.timer = 0`);
  await until(`!document.querySelector('#pick').hidden`, 'the twists');
  await wait(2300);
  await shot('pick');

  // The end of the night
  await run(
    `const s = __game.sim; s.rounds = [3, 1]; [{ kos: 4, goals: 3, hits: 21 }, { goals: 5, hits: 30 }, { floored: 14, hits: 9 }, { missed: 11, tripped: 3, hits: 12 }].forEach((st, i) => Object.assign(s.players[i].stats, { hits: 0, kos: 0, floored: 0, missed: 0, tripped: 0, goals: 0 }, st)); s.events.push({ type: 'over', x: 0, y: 0, z: 0 })`,
  );
  await until(`!document.querySelector('#result').hidden`, 'the line-up');
  await wait(900);
  await shot('lineup');
  assert.deepEqual(problems, []);
  console.log('pictures ok');
} finally {
  await close();
}
