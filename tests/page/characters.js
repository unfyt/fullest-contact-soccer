// How every character looks and works on the real page: the dev menu's switch, the round buttons, the icon in
// the corner, the crates, and the moves you hold or flick.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { startMatch, startPractice } from './start.js';

const CAST = { gun: 'Cowboy', luchador: 'Luchador', magician: 'Magician', coach: 'Coach' };
// Everything a round button can say
const LABELS = [
  'Punch',
  'Again!',
  'Haymaker!',
  'Flying tackle',
  'Wriggle!',
  'Throw!',
  'Flick it!',
  'Let go!',
  'Hold to aim',
  'Hip shot',
  'Lasso',
  'Parry',
  'Lariat',
  'Elbow drop',
  'Levitate',
  "You're in!",
  'Smack',
  'Take a lap!',
  'Punt',
  'Celebrate',
  'Get up!',
  'Cannon!',
  'Call for it',
  'Cannon',
  'Strike',
];

export default function addSteps(page, step) {
  const { click, run, shot, text, until } = page;

  step("the dev menu's switch makes you each of them", async () => {
    await startPractice(page);
    for (const [item, name] of Object.entries(CAST)) {
      await click('#cast');
      assert.equal(await text('#cast'), name);
      await until((wanted) => __game.sim.players[0].item === wanted, name, item);
      await wait(150);
      await shot('as-' + name.toLowerCase());
    }
    await click('#cast');
    assert.equal(await text('#cast'), 'From bubbles');
  });

  step('everything a round button can say fits inside the circle', async () => {
    assert.deepEqual(await run(findLabelsTooBig, LABELS), []);
    await page.clickAll('#pauseBtn', '#quit');
  });

  // ---------- In a match, with everyone standing where we put them ----------
  step('the icon in the corner says how many uses are left', async () => {
    await startMatch(page);
    await run(standStill);
    await run(() => {
      Object.assign(__game.sim.players[0], { item: 'luchador', ammo: 5 });
    });
    await until(() => {
      const isEmpty = document.querySelector('#drop').classList.contains('empty');
      return !isEmpty && document.querySelector('#ammo').textContent === '5';
    }, 'the icon');
    await shot('perk');
  });

  step('holding it tosses them away', async () => {
    await page.touch('#drop', [['down', 700, 300]]);
    await until(`__game.sim.players[0].hold > 0.3`, 'the hold');
    await shot('toss');
    await until(`!__game.sim.players[0].item`, 'the toss');
    await page.touch('#drop', [['up', 700, 300]]);
    await until(() => document.querySelector('#drop').classList.contains('empty'), 'the empty ring');
  });

  step('the coach and his fans', async () => {
    await run(standStill);
    await run(() => {
      const { sim } = __game;
      sim.items = [];
      Object.assign(sim.players[0], {
        item: 'coach',
        ammo: 2,
        state: 'act',
        act: { kind: 'sub', n: 0, t: 0.7, dur: 0.7, hits: new Set() },
      });
      const running = { vx: 0, vz: 1, sx: 1, t: 2, kick: 9, bump: 9 };
      sim.fans = [0, 1].map((team) => ({
        team,
        k: team,
        by: team * 2,
        now: 1,
        x: team * 6 - 3,
        z: 2,
        ...running,
      }));
    });
    await wait(300);
    await shot('coach');
  });

  step('crates, and the reels over your heads', async () => {
    await run(standStill);
    await run(() => {
      const { sim } = __game;
      sim.fans = [];
      Object.assign(sim.players[0], { act: null, state: 'up', item: 'luchador' });
      const lying = { z: 2.5, ammo: 5, t: 1, sx: 0, sy: 1, sz: 0 };
      sim.items = ['box', 'gold', 'luchador'].map((kind, i) => ({
        id: 90 + i,
        kind,
        x: i * 2.5 - 2.5,
        ...lying,
      }));
    });
    await wait(200);
    await shot('crates');
    await run(() => {
      const { sim } = __game;
      sim.items = [];
      sim.players.forEach((player, i) => {
        Object.assign(player, { item: null, gold: 1, prize: i % 3, roll: 1.5 - i * 0.35 });
      });
    });
    await wait(250);
    await shot('reel');
    await until(`__game.sim.players.every((player) => player.item)`, 'the reels to land');
  });

  step('the luchador, holding someone overhead, and then the ball', async () => {
    await run(standStill);
    await run(() => {
      const [me, , foe] = __game.sim.players;
      const act = { kind: 'carry', n: 0, t: 2.8, dur: 2.8, hits: new Set([foe]) };
      Object.assign(me, { item: 'luchador', ammo: 5, state: 'act', act });
      Object.assign(foe, { state: 'held', item: null });
    });
    await wait(1000);
    await shot('carry');
    await run(standStill);
    await run(() => {
      const { sim } = __game;
      const [me, , foe] = sim.players;
      const lifting = { kind: 'carry', n: 0, t: 2.8, dur: 3, hits: new Set() };
      const parrying = { kind: 'parry', n: 0, t: 0.6, dur: 0.6, hits: new Set() };
      Object.assign(me, { item: 'luchador', state: 'act', act: lifting });
      Object.assign(foe, { item: 'luchador', state: 'act', act: parrying });
      sim.owner = me;
    });
    await wait(300);
    await shot('heft');
  });

  step('the magician: tap Fire, slide the same thumb, and the ball goes without a dodge', async () => {
    await run(standStill);
    await run(() => {
      const { sim } = __game;
      const [me, , foe] = sim.players;
      Object.assign(foe, { act: null, state: 'up' });
      Object.assign(me, { item: 'magician', ammo: 5, act: null, state: 'up', cdFire: 0 });
      sim.owner = null;
      sim.ball.setTranslation({ x: 3, y: 0.5, z: 0 }, true);
      // Everything that happens from now on
      window.__seen = [];
      const { step: usualStep } = sim;
      sim.step = () => {
        usualStep();
        window.__seen.push(...sim.events.map((event) => event.type));
      };
    });
    await page.touch('#fire', [['down', 700, 400]]);
    await until(() => document.querySelector('#fire span').textContent === 'Flick it!', 'the ball to rise');
    await wait(500);
    await shot('levitate');
    await page.touch('#fire', [
      ['move', 702, 400],
      ['move', 660, 400],
      ['up', 660, 400],
    ]);
    await until(() => window.__seen.includes('fling'), 'the flick');
    const dodges = await run(() => window.__seen.filter((type) => ['hop', 'step', 'roll'].includes(type)));
    assert.deepEqual(dodges, []);
  });

  step('the cowboy, dragging someone', async () => {
    await run(standStill);
    await run(() => {
      const [me, , foe] = __game.sim.players;
      const act = { kind: 'drag', n: 0, t: 2, dur: 3, hits: new Set([foe]) };
      Object.assign(me, { item: 'gun', face: 1.2, state: 'act', act });
      Object.assign(foe, { act: null, state: 'held' });
    });
    await wait(300);
    await shot('drag');
    await run(() => {
      __game.sim.tune.freeze = 0;
    });
    await page.clickAll('#pauseBtn', '#quit');
  });
}

// ---------- These run in the page ----------
// Bots frozen, the ball in the middle, you nearest the camera and an opponent in front of you
function standStill() {
  const { sim } = __game;
  sim.tune.freeze = 1;
  sim.itemT = 99;
  sim.owner = null;
  sim.ball.setTranslation({ x: 0, y: 0.5, z: 0 }, true);
  const spots = [
    { x: 0, z: 5 },
    { x: 5, z: 3 },
    { x: 0, z: 1 },
    { x: -5, z: 3 },
  ];
  sim.players.forEach((player, i) => {
    player.body.setTranslation({ y: 0.9, ...spots[i] }, true);
    player.face = player.team === 0 ? Math.PI : 0;
  });
}

async function findLabelsTooBig(labels) {
  const { sim } = __game;
  const usualLabel = sim.label;
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const tooBig = new Set();
  await document.fonts.ready;
  for (const label of labels) {
    sim.label = () => label;
    await nextFrame();
    await nextFrame();
    for (const button of document.querySelectorAll('#fire, #kick')) {
      const circle = button.getBoundingClientRect();
      const middle = { x: circle.x + circle.width / 2, y: circle.y + circle.height / 2 };
      const words = document.createRange();
      words.selectNodeContents(button.querySelector('span'));
      // The bottom corners of each line are what stick out first
      for (const line of words.getClientRects()) {
        const across = Math.max(line.right - middle.x, middle.x - line.left);
        const down = Math.max(0, line.bottom - 4 - middle.y);
        if (Math.hypot(across, down) > circle.width * 0.45) {
          tooBig.add(`${button.id} ${label}`);
        }
      }
    }
  }
  sim.label = usualLabel;
  return [...tooBig];
}
