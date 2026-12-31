// Every effect the rules can ask for, how a match opens, and every place you can play.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { PHONE, startPractice } from './start.js';

// ---------- One of every event ----------
const YOU = 0;
const FOE = 2;
const UP_COURT = { dx: 0, dz: -1 };
const DOWN_COURT = { dx: 0, dz: 1 };

const HITS = [
  'haymaker',
  'ko',
  'trip',
  'tackle',
  'cannon',
  'head',
  'body',
  'leg',
  'throw',
  'reversal',
  'dodgeball',
  'bowled',
  'dragged',
  'lap',
  'bonk',
  'goal',
];
const KICKS = ['pass', 'shot', 'strike', 'cannon', 'header', 'throw'];
const CHARACTERS = ['gun', 'luchador', 'magician', 'coach'];
const JUST_YOU = [
  'call',
  'item',
  'empty',
  'windup',
  'loaded',
  'lunge',
  'crouch',
  'mash',
  'slap',
  'dive',
  'flop',
  'sprint',
  'skid',
  'step',
  'roll',
  'ole',
  'puffed',
  'nope',
  'swat',
  'fetch',
  'dropball',
  'aim',
  'ping',
  'spark',
  'whistle',
  'up',
  'tell',
  'touch',
  'drop',
];
const TO_SOMEONE = [
  'parry',
  'reverse',
  'block',
  'heft',
  'lift',
  'escape',
  'lariat',
  'delivered',
  'cast',
  'quake',
  'lasso',
  'fizzle',
  'levitate',
  'barge',
  'fumble',
  'rodeo',
  'dizzy',
  'hat',
  'signal',
  'sub',
  'backswing',
  'swipe',
  'smack',
  'thud',
  'sorry',
];
const EVENTS = [
  ...HITS.map((kind) => ({ type: 'hit', kind, victim: FOE, by: YOU, power: 9, ...UP_COURT })),
  ...KICKS.map((kind) => ({ type: 'kick', kind, by: YOU, c: 0.6, ...UP_COURT })),
  ...JUST_YOU.map((type) => ({ type, by: YOU })),
  ...CHARACTERS.map((item) => ({ type: 'pickup', by: YOU, item })),
  ...TO_SOMEONE.map((type) => ({ type, by: YOU, victim: FOE })),
  ...['fling', 'punt', 'fanout'].map((type) => ({ type, by: YOU, ...DOWN_COURT })),
  ...['swap', 'blink'].map((type) => ({ type, by: YOU, victim: FOE, tx: 3, tz: 3 })),
  ...[true, false].map((gold) => ({ type: 'crate', by: YOU, gold })),
  { type: 'shot', by: YOU, ...UP_COURT },
  ...['miss', 'head'].map((zone) => ({ type: 'aimshot', by: YOU, zone, tx: 1, ty: 1, tz: 2, ...UP_COURT })),
  ...[-1, 0, 1].map((n) => ({ type: 'stun', victim: YOU, by: FOE, n, ...DOWN_COURT })),
  { type: 'round', team: 1 },
  { type: 'twist', id: 'ice' },
  ...['fish', 'row'].map((name) => ({ type: 'party', by: YOU, victim: 1, name })),
  { type: 'goal', team: 0, by: YOU },
  { type: 'goal', team: 1, by: YOU, own: true },
];

export default function addSteps(page, step) {
  const { click, run, shot, until } = page;

  for (const camera of ['top', 'side']) {
    step(`every effect, from the ${camera} camera`, async () => {
      if (camera === 'top') {
        await startPractice(page);
        await click('#as');
      }
      for (const event of EVENTS) {
        await run(
          async (sent) => {
            const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
            __game.sim.events.push(sent);
            await nextFrame();
            await nextFrame();
          },
          { x: 1, y: 1, z: 2, ...event },
        );
      }
      await wait(250);
      await shot(camera);
      await click('#view');
    });
  }

  step('a match opens with a look at the stadium, then comes down to you', async () => {
    await click('#quit');
    await page.resize(...PHONE);
    await page.clickAll('#go', '#solo');
    await until(`__game.sim.timer < 1.5`, 'the opening');
    const opening = await run(lookThroughCamera);
    await shot('opening');
    assert(opening.seesStands);
    assert(opening.tilt > -0.4);

    await until(`__game.sim.phase === 'play'`, 'kickoff');
    const playing = await run(lookThroughCamera);
    assert(playing.seesYou);
    assert(playing.tilt < -0.5);
    await page.resetSize();
  });

  for (const place of [1, 2, 3, 0]) {
    step(`place ${place}: people came, and they are watching the ball`, async () => {
      await run(async (wanted) => (await import('/view/court/arena.js')).goTo(wanted), place);
      await wait(900);
      assert.deepEqual(await run(findBadCrowd), []);
      await shot('place-' + place);
    });
  }
}

// Runs in the page. tilt: 0 is level and -1 is straight down
async function lookThroughCamera() {
  const { T } = await import('/view/base/setup.js');
  const { cam } = await import('/view/base/scene.js');
  const { chars } = await import('/view/players/characters.js');
  const you = chars[0].root.position.clone().project(cam);
  const stands = new T.Vector3(0, 3, -22).project(cam);
  return {
    seesYou: Math.abs(you.x) < 1 && Math.abs(you.y) < 1,
    seesStands: Math.abs(stands.y) < 1 && stands.z < 1,
    tilt: cam.getWorldDirection(new T.Vector3()).y,
  };
}

// Runs in the page. The crowd is drawn as many copies of one body and one head
async function findBadCrowd() {
  const { T } = await import('/view/base/setup.js');
  const { scene } = await import('/view/base/scene.js');
  const { placeName } = await import('/view/court/arena.js');
  const copies = scene.children.filter((thing) => thing.isInstancedMesh && thing.visible && thing.count);
  const [bodies, heads] = copies;
  const problems = new Set();
  if (bodies.count < 5) {
    problems.add('nobody came');
  }

  const matrix = new T.Matrix4();
  for (const mesh of copies) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      if (!matrix.elements.every(Number.isFinite)) {
        problems.add('someone is nowhere');
      }
    }
  }

  const ball = __game.sim.ball.translation();
  const head = new T.Vector3();
  const facing = new T.Vector3();
  for (let i = 0; i < heads.count; i++) {
    heads.getMatrixAt(i, matrix);
    head.setFromMatrixPosition(matrix);
    facing.setFromMatrixColumn(matrix, 2);
    const towardsBall = facing.x * (ball.x - head.x) + facing.z * (ball.z - head.z);
    if (towardsBall <= 0) {
      problems.add('someone is looking away');
    }
  }
  return [...problems].map((problem) => `${placeName()}: ${problem}`);
}
