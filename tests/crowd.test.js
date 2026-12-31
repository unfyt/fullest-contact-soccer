// What the crowd throws in: a banana peel, a spilled drink, and a dog.
import assert from 'node:assert/strict';
import { JOG, SPRINT, UP, duel, place, positionOf, tapFire } from './duel.js';
import { describe, test } from './test.js';

const PEEL = 0;
const DRINK = 1;
const DOG = 2;

// The other side are out of the way. age: how long ago it was thrown, in seconds
function withPrank({ kind, x = 0, z, age = 2 }) {
  const duelists = duel({ gap: 9 });
  duelists.sim.prank = { kind, x, z, vx: 0, vz: 0, sx: 14, sz: 0, t: age, by: -1, has: 0 };
  const fell = (how) => duelists.all('hit').some(({ kind: hit, victim }) => hit === how && victim === 0);
  return { ...duelists, fell };
}
const jog = { z: -JOG };

describe('a banana peel', () => {
  test('floors whoever runs over it, once, and counts as their own fault', () => {
    const { sim, me, play, fell } = withPrank({ kind: PEEL, z: 2 });
    play(40, jog);
    assert(fell('slip'));
    assert.equal(sim.prank, null);
    assert.equal(me.stats.floored, 0);
    assert.equal(me.stats.tripped, 1);
  });

  test('does nothing while it is still in the air', () => {
    const { play, fell } = withPrank({ kind: PEEL, z: 2, age: 0 });
    play(40, jog);
    assert(!fell('slip'));
  });
  test('or if you stand on it', () => {
    const { play, fell } = withPrank({ kind: PEEL, z: 4 });
    play(40);
    assert(!fell('slip'));
  });
  test('or if you dodge over it', () => {
    const { sim, play, fell } = withPrank({ kind: PEEL, z: 2 });
    play(40, (tick) => ({ ...jog, dodge: tick > 6 && tick < 9, way: UP }));
    assert(!fell('slip'));
    assert(sim.prank);
  });

  test('punched, it goes and trips someone else, and that is not a miss', () => {
    const { me, foe, play, has, all } = withPrank({ kind: PEEL, z: 2.6 });
    place(foe, 0, -3);
    play(60, tapFire);
    assert(has('swat'));
    const slip = all('hit').find((event) => event.kind === 'slip');
    assert.equal(slip?.victim, foe.id);
    assert.equal(slip.by, me.id);
    assert.equal(me.missT, 0);
  });

  test('goes away in the end', () => {
    const { sim, play } = withPrank({ kind: PEEL, x: 5, z: 0, age: 16 });
    play(5);
    assert.equal(sim.prank, null);
  });
});

describe('a spilled drink', () => {
  test('jog through it and you skid', () => {
    const { sim, play, has, fell } = withPrank({ kind: DRINK, z: 1.5 });
    play(40, jog);
    assert(has('skid'));
    assert(!fell('wet'));
    assert(sim.prank, 'it stays');
  });
  test('sprint through it and you fall', () => {
    const { sim, play, fell } = withPrank({ kind: DRINK, z: -3 });
    play(70, { z: -SPRINT });
    assert(fell('wet'));
    assert(sim.prank, 'it stays');
  });
});

describe('a dog', () => {
  test('takes the ball, you can take it back, and then it goes home', () => {
    const { sim, me, play, all, giveBall } = withPrank({ kind: DOG, x: 6, z: 4 });
    giveBall(me);
    play(90);
    assert(all('fetch').some((event) => event.victim === me.id));
    assert.equal(sim.owner, null);
    assert.equal(sim.prank.has, 1);
    const ball = sim.ball.translation();
    assert(Math.hypot(ball.x - sim.prank.x, ball.z - sim.prank.z) < 2, 'the ball goes with it');

    place(me, ball.x, ball.z);
    play(10);
    assert.equal(sim.owner, me);
    play(200);
    assert.equal(sim.prank, null);
  });

  test('left alone it goes home too, and never scores', () => {
    const { sim, play, placeBall } = withPrank({ kind: DOG, x: 6, z: 4 });
    placeBall(0, 3);
    play(900);
    assert.equal(sim.prank, null);
    assert.deepEqual(sim.score, [0, 0]);
  });
});

test('they join in as often as the slider in the dev menu says', () => {
  // How many in a minute and a half
  function countSent(slider) {
    const { sim, play, all } = duel({ gap: 9 });
    sim.tune.crowd = slider;
    sim.prankT = 14;
    for (let tick = 0; tick < 60 * 90; tick++) {
      sim.phase = 'play'; // even if it goes in the goal
      play(1);
    }
    return all('prank').length;
  }
  assert.equal(countSent(0), 0);
  const usual = countSent(1);
  assert(usual >= 1 && usual <= 4, `usually ${usual}`);
  const lots = countSent(10);
  assert(lots >= 7, `turned right up: ${lots}`);
});

test('peels and drinks land on the court, and clear of people', () => {
  for (let i = 0; i < 40; i++) {
    const { sim } = duel();
    sim.send(i % 2 ? DRINK : PEEL);
    const { x, z } = sim.prank;
    assert(Math.abs(x) <= 9 && Math.abs(z) <= 13, `it landed at ${x}, ${z}`);
    for (const player of sim.players) {
      const at = positionOf(player);
      assert(Math.hypot(at.x - x, at.z - z) > 2.5, `it landed on player ${player.id}`);
    }
  }
});
