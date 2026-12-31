// Takes the readme's pictures from the real game, into docs/. Run it when the look changes:
// node tools/pictures.js
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openPage, wait } from '../tests/page.js';

const FOLDER = fileURLToPath(new URL('../docs', import.meta.url));
const PLACES = ['street', 'park', 'cars', 'big']; // in the order of PLACES in view/court/places.js
const PHONE = { width: 390, height: 780, deviceScaleFactor: 1.5, mobile: true };

mkdirSync(FOLDER, { recursive: true });
const page = await openPage(FOLDER);
const { cdp, click, key, run, shot, until } = page;

// ---------- Getting into a match ----------
async function startMatch(place) {
  await click('#go');
  await click('#solo');
  await run(async (index) => {
    const arena = await import('/view/court/arena.js');
    const { banner } = await import('/view/screens/hud.js');
    arena.goTo(index);
    banner(arena.placeName(), '#ffce1f', 1500, 'place');
  }, PLACES.indexOf(place));
}
const untilKickoff = () => until(() => __game.sim.phase === 'play', 'kickoff');
const leave = () => click('#quit');

// ---------- The pictures ----------
async function takeFrontPage() {
  await cdp('Emulation.setDeviceMetricsOverride', PHONE);
  await cdp('Page.navigate', { url: page.url });
  await page.ready();
  await run(async () => {
    document.body.classList.add('touch');
    const arena = await import('/view/court/arena.js');
    arena.goTo(0);
  });
  await wait(900);
  await shot('home');
}

// How a match opens in each place
async function takePlaces() {
  for (const place of PLACES) {
    await startMatch(place);
    await until(() => __game.sim.timer < 1.3, 'the opening');
    await shot('place-' + place);
    await untilKickoff();
    await leave();
  }
}

// A flying tackle, for real: sprint at somebody and press Fire
async function takeTackle() {
  await startMatch('street');
  await untilKickoff();
  await run(() => {
    const { sim } = __game;
    const standAt = [
      [0, 6],
      [5, 7],
      [0, -3.4],
      [-5, -8],
    ];
    standAt.forEach(([x, z], i) => sim.players[i].body.setTranslation({ x, y: 0.9, z }, true));
    sim.ball.setTranslation({ x: -5, y: 0.5, z: -3 }, true);
    sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    sim.tune.freeze = 1;
    // No crates
    sim.items = [];
    sim.itemT = 1e6;
  });
  await key('keydown', 'ShiftLeft');
  await key('keydown', 'KeyW');
  await until(() => __game.sim.players[0].body.translation().z < 1.6, 'the run-up');
  await key('keydown', 'KeyK');
  await until(() => __game.sim.players[2].state === 'down', 'the tackle');
  await wait(90);
  await shot('tackle');
  for (const code of ['KeyK', 'KeyW', 'ShiftLeft']) {
    await key('keyup', code);
  }
  await leave();
}

// The losers get to pick, and then the night ends
async function takePickAndLineUp() {
  await startMatch('park');
  await untilKickoff();
  await run(() => {
    const { sim } = __game;
    sim.score = [0, 3];
    sim.first = 0;
    sim.phase = 'goal';
    sim.timer = 0;
  });
  await until(() => !document.querySelector('#pick').hidden, 'the house rules');
  await wait(2300);
  await shot('pick');

  await run(() => {
    const { sim } = __game;
    const nothing = { hits: 0, kos: 0, floored: 0, missed: 0, tripped: 0, goals: 0 };
    const nights = [
      { kos: 4, goals: 3, hits: 21 },
      { goals: 5, hits: 30 },
      { floored: 14, hits: 9 },
      { missed: 11, tripped: 3, hits: 12 },
    ];
    nights.forEach((night, i) => Object.assign(sim.players[i].stats, nothing, night));
    sim.rounds = [3, 1];
    sim.events.push({ type: 'over', x: 0, y: 0, z: 0 });
  });
  await until(() => !document.querySelector('#result').hidden, 'the line-up');
  await wait(900);
  await shot('lineup');
}

try {
  await takeFrontPage();
  await takePlaces();
  await takeTackle();
  await takePickAndLineUp();
  assert.deepEqual(page.problems, []);
  console.log('pictures ok');
} finally {
  await page.close();
}
