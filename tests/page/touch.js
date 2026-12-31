// The touch controls: the stick, running out of breath, flicking to dodge, and flicking the ball. Then the same
// on a keyboard, and the arrow to what's off screen.
import assert from 'node:assert/strict';
import { angleBetween } from '../duel.js';
import { wait } from '../page.js';
import { startMatch } from './start.js';

const STICK_THUMB = 7;
// Where the other thumb starts
const X = 700;
const Y = 300;

export default function addSteps(page, step) {
  const { click, hasClass, run, shot, touch, until } = page;

  // ---------- The stick ----------
  const moveStick = (does, x) => touch('#game', [[does, x, 400]], STICK_THUMB);
  const isStickBig = () => hasClass('#stick', 'on');
  const isSprintLocked = () => hasClass('#stick', 'run');
  const giveBreath = () =>
    run(() => Object.assign(__game.sim.players[0], { wind: 1, spent: 0 }) && undefined);

  step('Fire gets the easy spot, above Kick and bigger', async () => {
    await startMatch(page);
    const isEasier = await run(() => {
      const fire = document.querySelector('#fire').getBoundingClientRect();
      const kick = document.querySelector('#kick').getBoundingClientRect();
      return fire.right > kick.right && fire.top < kick.top && fire.width > kick.width;
    });
    assert(isEasier);
  });

  step('the stick is small until you touch it, and a full push jogs', async () => {
    assert(!(await isStickBig()));
    await moveStick('down', 200);
    assert(await isStickBig());
    await moveStick('move', 270);
    await wait(150);
    const speed = await run(() => {
      const { x, z } = __game.sim.players[0].input;
      return Math.hypot(x, z);
    });
    assert(speed > 0.6 && speed < 0.75, `it was ${speed}`);
  });

  step('pushing past the rim locks a sprint, and easing off lets go', async () => {
    await giveBreath();
    await moveStick('move', 292);
    assert(await isSprintLocked());
    await shot('sprint');
    const left = await run(() => document.querySelector('#stick').style.left);
    assert.equal(left, '200px', 'the circle should stay where you touched');
    await moveStick('move', 225);
    await wait(50);
    assert(!(await isSprintLocked()));
    await moveStick('up', 225);
    assert(!(await isStickBig()));
  });

  // ---------- Out of breath ----------
  async function isGapRed({ breath, isSpent }) {
    await run(
      (wind, spent) => {
        Object.assign(__game.sim.players[0], { wind, spent, rest: 1, state: 'up', act: null });
      },
      breath,
      isSpent ? 1 : 0,
    );
    await wait(120);
    return run(async () => {
      const { scene } = await import('/view/base/scene.js');
      return scene.getObjectByName('lack').visible;
    });
  }

  step("out of breath, a sprint you can't have shows what you're missing in red", async () => {
    await giveBreath();
    await moveStick('down', 200);
    await moveStick('move', 240);
    await wait(600);
    assert(!(await isGapRed({ breath: 0.1, isSpent: true })), 'jogging is fine');
    await moveStick('move', 295);
    assert(await isGapRed({ breath: 0.1, isSpent: true }));
    await shot('no-sprint');
    await moveStick('up', 295);
    await wait(700);
    assert(!(await isGapRed({ breath: 0.1, isSpent: true })), 'and it goes away');
  });

  step('so does a dodge', async () => {
    await run(() => {
      __game.sim.events.push({ type: 'nope', by: 0, x: 0, y: 0, z: 0 });
    });
    assert(await isGapRed({ breath: 0.1, isSpent: false }));
    await shot('no-dodge');
  });

  step('there is room to sprint left from near the edge', async () => {
    await giveBreath();
    await moveStick('down', 50);
    await moveStick('move', 4);
    assert(await isSprintLocked());
    await moveStick('up', 4);
  });

  // ---------- Flicking to dodge ----------
  // With the stick held to the right all the while
  const flickTo = (x, y = Y) => [
    ['down', X, Y],
    ['move', x, y],
    ['up', x, y],
  ];
  const untilDodge = () =>
    until(() => {
      const { act, cdDodge } = __game.sim.players[0];
      return ['step', 'roll'].includes(act?.kind) || cdDodge > 0;
    }, 'a dodge');
  const countPresses = () => run(() => window.__pressed);
  const resetPresses = () => run(() => void (window.__pressed = 0));

  step('flick with the other thumb and you dodge, without pressing anything', async () => {
    await moveStick('down', 200);
    await moveStick('move', 250);
    await run(countButtonPresses);
    for (const selector of ['#game', '#fire']) {
      await run(waitUntilFresh);
      await resetPresses();
      await touch(selector, [
        ['down', X, Y],
        ['move', 712, Y],
        ['move', 735, Y],
        ['up', 740, Y],
      ]);
      await untilDodge();
      assert.equal(await countPresses(), 0, `flicking on ${selector} should not press it`);
      const left = await run(() => document.querySelector('#stick').style.left);
      assert.notEqual(left, '', 'the stick should stay held');
    }
  });

  for (const { name, x, y, way } of [
    { name: 'up', x: 700, y: 265, way: Math.PI },
    { name: 'down', x: 700, y: 335, way: 0 },
    { name: 'left', x: 665, y: 300, way: -Math.PI / 2 },
  ]) {
    step(`flick ${name} and you go ${name}, not the way you run`, async () => {
      for (const selector of ['#game', '#fire']) {
        await run(waitUntilFresh);
        await touch(selector, flickTo(x, y));
        await untilDodge();
        const player = await run(() => {
          const { way: went, input } = __game.sim.players[0];
          return { went, stick: input.x };
        });
        assert(angleBetween(player.went, way) < 0.05, `on ${selector} it went ${player.went}`);
        assert(player.stick > 0.5, 'the stick should still say right');
      }
    });
  }

  step('a quick tap or a hold on Fire is a press, not a dodge', async () => {
    const presses = {
      tap: [
        ['down', X, Y],
        ['up', 701, Y],
      ],
      hold: [
        ['down', X, Y],
        ['wait', 150],
        ['up', 702, Y],
      ],
    };
    for (const [name, steps] of Object.entries(presses)) {
      await run(waitUntilFresh);
      await resetPresses();
      await touch('#fire', steps);
      await wait(150);
      assert((await countPresses()) > 0, `a ${name} should press Fire`);
      assert(await run(() => !__game.sim.players[0].cdDodge), `a ${name} should not dodge`);
    }
    await moveStick('up', 250);
    await run(() => {
      __game.sim.step = window.__usualStep;
    });
  });

  // ---------- Flicking the ball ----------
  // Where the ball went, how fast, and whether you dodged. null if it never left
  async function kickWith(steps) {
    await run(waitUntilFresh);
    await run(standWithBall);
    await touch('#kick', [['down', X, Y], ...steps]);
    return run(waitForKick);
  }
  const swipe = (x, y, ms) => [
    ['slide', X + x, Y + y, ms],
    ['up', X + x, Y + y],
  ];
  const GENTLE = swipe(-34, 0, 160);
  const HARD = swipe(-150, 0, 50);

  for (const { name, x, y, way } of [
    { name: 'left', x: -90, y: 0, way: -Math.PI / 2 },
    { name: 'back', x: 0, y: 90, way: 0 },
    { name: 'up', x: 0, y: -90, way: Math.PI },
  ]) {
    step(`flick the ball button ${name} and the ball goes ${name}, with no dodge`, async () => {
      const kick = await kickWith(swipe(x, y, 50));
      assert(kick, 'it should kick');
      assert(angleBetween(kick.way, way) < 0.3, `it went ${kick.way}`);
      assert(!kick.dodged);
    });
  }

  step('a harder flick is a harder kick, unless the dev menu says no', async () => {
    const gentle = await kickWith(GENTLE);
    const hard = await kickWith(HARD);
    assert(hard.speed > gentle.speed + 6, `gently ${gentle.speed}, hard ${hard.speed}`);
    await click('#power');
    const { speed } = await kickWith(GENTLE);
    assert(
      Math.abs(speed - 20.6) < 2,
      `with the switch off every flick is a normal shot, but it was ${speed}`,
    );
    await click('#power');
  });

  step('a tap kicks the way you face', async () => {
    const kick = await kickWith([['up', 701, Y]]);
    assert(kick);
    assert(angleBetween(kick.way, Math.PI) < 0.2, `it went ${kick.way}`);
  });

  step('holding shows an arrow, and then a cannon', async () => {
    await run(waitUntilFresh);
    await run(standWithBall);
    await touch('#kick', [
      ['down', X, Y],
      ['wait', 120],
      ['move', 650, 270],
      ['wait', 250],
    ]);
    await shot('charge');
    await wait(700);
    await shot('loaded');
    await touch('#kick', [['up', 650, 270]]);
    await until(() => !__game.sim.players[0].charge, 'the cannon to go');
    await run(() => {
      const { sim } = __game;
      sim.step = window.__usualStep;
      sim.tune.freeze = 0;
    });
  });

  // ---------- The keyboard ----------
  step('on a keyboard, tap a direction twice to dodge', async () => {
    await run(waitUntilFresh);
    await run(tapTwice, 'KeyA');
    await untilDodge();
  });

  step('and out of a sprint it is a roll', async () => {
    await run(waitUntilFresh);
    await run(() => {
      __game.sim.players[0].ran = 0.4; // was sprinting a moment ago
    });
    await run(tapTwice, 'KeyD');
    assert(await run(waitForRoll), 'it should roll');
    await shot('roll');
  });

  // ---------- The arrow ----------
  // Not to the ball: the camera zooms out until that's in view
  step('with the ball and your teammate off screen, an arrow points to them', async () => {
    await until(putTeammateBehindCamera, 'the arrow');
    // Put back each time, so nobody wanders off while the camera settles
    for (let i = 0; i < 12; i++) {
      await run(putTeammateBehindCamera);
      await wait(100);
    }
    assert(await run(putTeammateBehindCamera), 'it should stay on');
    await shot('arrow');
  });
}

// ---------- These run in the page ----------
function countButtonPresses() {
  const { sim } = __game;
  window.__pressed = 0;
  window.__usualStep = sim.step;
  sim.step = () => {
    const { fire, kick } = sim.players[0].input;
    if (fire || kick) {
      window.__pressed++;
    }
    window.__usualStep();
  };
}

// On your feet, in play and able to dodge, then full of breath
async function waitUntilFresh() {
  const { sim } = __game;
  const [me] = sim.players;
  const isFresh = () => sim.phase === 'play' && me.state === 'up' && !me.cdDodge && !me.slow;
  while (!isFresh()) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  Object.assign(me, { wind: 1, spent: 0, limp: 0 });
}

// The ball at your feet and everyone else out of the way. Writes down how the ball leaves
function standWithBall() {
  const { sim } = __game;
  const [me, ...others] = sim.players;
  sim.tune.freeze = 1;
  others.forEach((player, i) => player.body.setTranslation({ x: 9, y: 0.9, z: 10 + i * 2 }, true));
  me.body.setTranslation({ x: 0, y: 0.9, z: 6 }, true);
  me.face = Math.PI;
  me.charge = 0;
  sim.ball.setTranslation({ x: 0, y: 0.42, z: 5 }, true);
  sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
  sim.owner = me;

  window.__kick = null;
  sim.step = () => {
    const hadBall = sim.owner === me;
    window.__usualStep();
    if (hadBall && sim.owner !== me && !window.__kick) {
      const { x, z } = sim.ball.linvel();
      window.__kick = { way: Math.atan2(x, z), speed: Math.hypot(x, z), dodged: !!me.cdDodge };
    }
  };
}
async function waitForKick() {
  for (let i = 0; i < 60 && !window.__kick; i++) {
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  __game.sim.step = window.__usualStep;
  return window.__kick;
}

function tapTwice(code) {
  for (const type of ['keydown', 'keyup', 'keydown', 'keyup']) {
    document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  }
}

// Until halfway through one, for the picture. false if there never was one
async function waitForRoll() {
  const { sim } = __game;
  const isRolling = () => {
    const { act } = sim.players[0];
    return act?.kind === 'roll' && act.t < 0.27;
  };
  const giveUp = performance.now() + 1500;
  while (!isRolling() && performance.now() < giveUp) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
  return isRolling();
}

// Whether the arrow is showing
function putTeammateBehindCamera() {
  const { sim } = __game;
  const [me, mate, ...foes] = sim.players;
  const put = (player, x, z) => {
    Object.assign(player, { state: 'up', act: null });
    player.body.setTranslation({ x, y: 0.9, z }, true);
  };
  sim.phase = 'play';
  put(me, 0, -11);
  put(mate, 0, 15);
  put(foes[0], 6, -13);
  put(foes[1], -6, -13);
  Object.assign(me, { wind: 0.4, face: Math.PI, sprint: 0 });
  // Someone about to hit you would get the arrow instead
  for (const foe of foes) {
    Object.assign(foe, { sprint: 0, tell: 0 });
  }
  sim.ball.setTranslation({ x: 0, y: 0.42, z: -12 }, true);
  sim.owner = me;
  return !document.querySelector('#ballArrow').hidden;
}
