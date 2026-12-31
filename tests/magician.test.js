// The magician: floating the ball, swapping places, and the ball under his hat.
import assert from 'node:assert/strict';
import {
  DOWN,
  LEFT,
  RIGHT,
  UP,
  dodgeFrom,
  duel,
  fireFrom,
  place,
  positionOf,
  speedOf,
  tapFire,
} from './duel.js';
import { describe, test } from './test.js';

const DODGES = ['hop', 'step', 'roll'];

describe('floating the ball', () => {
  // Standing still, with the ball off to the side
  function withBallAway() {
    const duelists = duel({ gap: 9, as: 'magician' });
    duelists.placeBall(5, 2);
    return duelists;
  }
  function withBallAtTheirFeet() {
    const duelists = duel({ gap: 9, as: 'magician' });
    duelists.foe.face = DOWN;
    duelists.placeBall(0, -4);
    duelists.sim.owner = duelists.foe;
    return duelists;
  }

  test('lifts it from a distance, and holds it there', () => {
    const { sim, me, play, has } = withBallAway();
    play(50, tapFire);
    assert(has('levitate'));
    assert.equal(sim.owner, me);
    const { x, y } = sim.ball.translation();
    assert(y > 1.5);
    assert(Math.abs(x - 5) < 0.6, 'it should float where it was');
    assert.equal(sim.label(me, 'fire'), 'Flick it!');
    assert(sim.wantsFlick(me));
  });

  test('a flick sends it that way, and is not a dodge', () => {
    const { sim, me, play, has } = withBallAway();
    play(50, tapFire);
    play(2, dodgeFrom(0, 1, LEFT));
    assert(has('fling'));
    assert(!DODGES.some(has));
    assert(sim.ball.linvel().x < -20);
    assert.equal(me.ammo, 4);
  });

  test('once it has gone, a flick is a dodge again', () => {
    const { play, has } = withBallAway();
    play(50, tapFire);
    play(60, dodgeFrom(0, 1, LEFT));
    assert(!DODGES.some(has));
    play(2, dodgeFrom(0, 1, DOWN));
    assert(has('hop'));
  });

  test('a flick a little early waits for the ball', () => {
    const { play, has } = withBallAway();
    play(24, (tick) => ({ ...tapFire(tick), ...dodgeFrom(6, 8, UP)(tick) }));
    assert(has('fling'));
    assert(!DODGES.some(has));
  });

  test('Fire again sends it too, and it can score', () => {
    const { foe, play, has, placeBall } = withBallAway();
    placeBall(0, -4);
    place(foe, -8, 0);
    play(120, (tick) => ({ fire: tick < 3 || (tick > 60 && tick < 63) }));
    assert(has('goal'));
  });

  test('takes it off their feet, and flattens whoever it meets', () => {
    const { sim, me, play, firstHit } = withBallAtTheirFeet();
    play(40, tapFire);
    assert.equal(sim.owner, me);
    play(41, dodgeFrom(0, 1, UP));
    assert.equal(firstHit()?.kind, 'dodgeball');
  });

  test('a dodge beats it', () => {
    const { play, has } = withBallAtTheirFeet();
    play(40, tapFire, dodgeFrom(13, 40, RIGHT));
    assert(has('ole'));
    assert(has('fizzle'));
    assert(!has('levitate'));
  });

  test('wait too long and it drops', () => {
    const { sim, me, play, has } = withBallAway();
    play(190, tapFire);
    assert(!has('fling'));
    assert(!sim.owner);
    assert.equal(me.state, 'up');
    assert.equal(me.ammo, 4, 'and it still cost a use');
  });
});

describe('swapping places', () => {
  const jogBriefly = (tick) => ({ z: tick < 3 ? -0.5 : 0, fire: tick < 3 });
  function withTheirBall() {
    const duelists = duel({ gap: 9, as: 'magician' });
    duelists.foe.face = DOWN;
    duelists.giveBall(duelists.foe);
    return duelists;
  }

  test('trades places and takes the ball', () => {
    const { sim, me, foe, play, has } = withTheirBall();
    const mine = { ...positionOf(me) };
    const theirs = { ...positionOf(foe) };
    play(28, jogBriefly);
    assert(has('swap'));
    assert(Math.abs(positionOf(me).z - theirs.z) < 0.6);
    assert(Math.abs(positionOf(foe).z - mine.z) < 1.2);
    assert.equal(sim.owner, me);
    assert.equal(foe.state, 'stun');
  });

  test('a dodge at the right moment beats it', () => {
    const { play, has } = withTheirBall();
    play(28, jogBriefly, dodgeFrom(22, 28, RIGHT));
    assert(has('fizzle'));
    assert(has('ole'));
    assert(!has('swap'));
  });
});

describe('the ball under his hat', () => {
  function withBall(gap) {
    const duelists = duel({ gap, as: 'magician' });
    duelists.giveBall(duelists.me);
    return duelists;
  }

  test('nobody can nick it, and it comes back to his feet', () => {
    const { sim, me, play } = withBall(3);
    play(60, tapFire);
    assert.equal(sim.owner, me);
    assert(sim.ball.translation().y > 1.8, 'under the hat');
    play(140);
    assert(!me.act);
    assert(sim.ball.translation().y < 0.9, 'back on the ground');
    assert.equal(sim.owner, me);
  });

  test('punch him and it falls out', () => {
    const { sim, me, foe, play } = withBall(2);
    foe.face = DOWN;
    play(60, tapFire, fireFrom(26, 28));
    assert.notEqual(sim.owner, me);
  });

  test('a flick sends it', () => {
    const { sim, play, has } = withBall(9);
    play(60, (tick) => ({ ...tapFire(tick), ...dodgeFrom(40, 41, RIGHT)(tick) }));
    assert(has('fling'));
    assert(sim.ball.linvel().x > 15, `it went at ${speedOf(sim.ball)}`);
  });
});
