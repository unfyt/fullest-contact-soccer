// Kicking: it goes where you aim, however you're running. And getting back a ball that's stuck.
import assert from 'node:assert/strict';
import { DOWN, JOG, SPRINT, UP, angleBetween, duel, headingOf, place, speedOf, tapFire } from './duel.js';
import { describe, test } from './test.js';

const NOWHERE_NEAR = { x: 9, z: 14 };

// You with the ball at your feet, your teammate where you want them, and nobody in the way.
// speed: how fast you're running up the court
function kicker({ z = 6, mate = NOWHERE_NEAR, speed = 0 } = {}) {
  const duelists = duel();
  const { sim, me, foe, play, all, giveBall } = duelists;
  place(me, 0, z);
  place(duelists.mate, mate.x, mate.z);
  place(foe, -9, -14);
  giveBall(me);
  sim.lastTouch = me;
  me.sprint = speed === SPRINT ? 1 : 0;
  return {
    ...duelists,
    play: (ticks, mine = {}, theirs) => {
      const buttons = typeof mine === 'function' ? mine : () => mine;
      play(ticks, (tick) => ({ z: -speed, ...buttons(tick) }), theirs);
    },
    // Let go of the ball button that way. power: 0 is the gentlest and 1 the hardest
    flick(to, power) {
      this.play(4, (tick) => (tick < 1 ? { kick: true, to, pow: power } : {}));
    },
    kick: () => all('kick')[0],
    ballHeading: () => headingOf(sim.ball),
    ballSpeed: () => speedOf(sim.ball),
  };
}

function assertHeading(actual, wanted) {
  assert(angleBetween(actual, wanted) < 0.05, `aimed at ${wanted}, went ${actual}`);
}

describe('a flick', () => {
  for (const speed of [0, JOG, SPRINT]) {
    for (const to of [0.5, 1.6, -1.2, 2.4]) {
      test(`running at ${speed}, aimed at ${to}, goes that way`, () => {
        const player = kicker({ speed, mate: { x: -9, z: 15 } });
        player.flick(to, 0.5);
        assert(player.kick());
        assertHeading(player.ballHeading(), to);
        if (speed) {
          assert(angleBetween(player.me.face, UP) < 0.7, "it shouldn't turn you round");
        }
      });
    }
  }

  test('harder goes faster', () => {
    const soft = kicker();
    const hard = kicker();
    soft.flick(1.5, 0);
    hard.flick(1.5, 1);
    assert(soft.ballSpeed() < 12, `gently: ${soft.ballSpeed()}`);
    assert(hard.ballSpeed() > 24, `hard: ${hard.ballSpeed()}`);
  });
});

describe('help with aiming', () => {
  const mate = { x: 5, z: 0 };
  const toMate = Math.atan2(5, -6);

  test('close to your teammate is close enough, at the same pace however hard', () => {
    const speeds = [0, 1].map((power) => {
      const player = kicker({ mate });
      player.flick(toMate + 0.2, power);
      assert.equal(player.kick().kind, 'pass');
      assertHeading(player.ballHeading(), toMate);
      return player.ballSpeed();
    });
    assert(Math.abs(speeds[0] - speeds[1]) < 0.1);
  });

  test("it isn't pulled to a teammate you weren't pointing at", () => {
    const player = kicker({ mate });
    player.flick(toMate - 0.5, 0.2);
    assert.equal(player.kick().kind, 'shot');
    assertHeading(player.ballHeading(), toMate - 0.5);
  });

  test('teammate and goal in line: gently passes, hard shoots', () => {
    for (const [power, kind] of [
      [0.2, 'pass'],
      [0.9, 'shot'],
    ]) {
      const player = kicker({ z: 0, mate: { x: 0, z: -8 } });
      player.flick(UP, power);
      assert.equal(player.kick().kind, kind);
    }
  });

  test('just off target is pulled inside the post', () => {
    const player = kicker({ z: -8 });
    player.flick(UP + 0.45, 0.9);
    const offCentre = angleBetween(player.ballHeading(), UP);
    assert(offCentre < 0.4 && offCentre > 0.2, `${offCentre} off the middle of the goal`);
  });
});

describe('holding', () => {
  const hold = { kick: true };
  const charging = () => kicker({ speed: JOG, z: 12, mate: { x: 0, z: -3 } });

  test('slows you down, and everyone sees it coming', () => {
    const player = charging();
    player.play(30, hold);
    assert(speedOf(player.me.body) < 4);
    assert(player.has('windup'));
    assert(!player.kick(), 'nothing leaves until you let go');
    assert.notEqual(player.sim.label(player.me, 'kick'), 'Cannon!');
  });

  test('long enough makes a cannon, which is never a pass', () => {
    const { sim, me, ...player } = charging();
    player.play(60, hold);
    assert(player.has('loaded'));
    assert.equal(sim.label(me, 'kick'), 'Cannon!');
    assert(sim.lineUp(me).full);
    assert(!sim.lineUp(me).mate);
    player.play(3);
    assert.equal(player.kick().kind, 'cannon');
    assert(sim.hot);
    assert(!me.charge);
  });

  test('getting hit loses the charge', () => {
    const player = kicker();
    player.play(50, hold);
    place(player.foe, 0, 7.5);
    player.foe.face = UP;
    player.play(30, hold, tapFire);
    assert(!player.me.charge);
    assert(!player.kick());
  });
});

describe('a tap', () => {
  const tapKick = (tick) => ({ kick: tick < 2 });

  test("goes the way you're running", () => {
    const player = kicker({ speed: JOG, mate: { x: 9, z: 15 } });
    player.play(6, tapKick);
    assert(angleBetween(player.ballHeading(), UP) < 0.1);
    assert(player.ballSpeed() > 17);
  });

  test('without the ball, calls for it', () => {
    const player = kicker();
    player.mate.face = DOWN;
    player.giveBall(player.mate);
    player.play(4, tapKick);
    assert(player.has('call'));
  });
});

describe('a ball nobody can get', () => {
  test('left alone, is dropped back in', () => {
    const { sim, play, has, placeBall } = duel();
    placeBall(9, 0);
    sim.players.forEach((player, i) => place(player, -9 + i, 14));
    play(400);
    assert(has('dropball'));
  });

  for (const { where, x, y, z } of [
    { where: 'in the hollow above the goal, where one got wedged for good', x: 0.645, y: 6.37, z: 18.8 },
    { where: 'behind the end boards', x: -9, y: 1, z: 18.6 },
    { where: 'over the side', x: 12.5, y: 2, z: 3 },
  ]) {
    test(`comes back from ${where}`, () => {
      const { sim, play, placeBall } = duel();
      placeBall(x, z, y);
      play(30);
      const ball = sim.ball.translation();
      assert(Math.abs(ball.x) < 11 && Math.abs(ball.z) < 17, `it's at ${JSON.stringify(ball)}`);
    });
  }
});
