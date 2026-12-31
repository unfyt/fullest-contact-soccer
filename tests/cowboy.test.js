// The cowboy's rodeo: the ball swung round him on a rope. His shots are in sim.test.js, and his lasso with the
// other dives in characters.test.js. In code he's 'gun'.
import assert from 'node:assert/strict';
import { DOWN, LEFT, RIGHT, SPRINT, dodgeFrom, duel, tapFire } from './duel.js';
import { describe, test } from './test.js';

function withBall(gap) {
  const duelists = duel({ gap, as: 'gun' });
  duelists.me.ammo = 3;
  duelists.giveBall(duelists.me);
  return duelists;
}

describe('the rodeo', () => {
  test('floors anyone who comes close, and keeps the ball', () => {
    const { sim, me, play, firstHit } = withBall(2.2);
    play(70, tapFire);
    assert.equal(firstHit()?.kind, 'dodgeball');
    assert.equal(sim.owner, me);
    assert.equal(me.ammo, 2);
  });

  test('then goes where you flick, and that is not a dodge', () => {
    const { sim, me, play, has } = withBall(2.2);
    play(70, tapFire);
    assert.equal(sim.label(me, 'fire'), 'Flick it!');
    assert(sim.wantsFlick(me));
    play(3, dodgeFrom(0, 1, RIGHT));
    assert(has('fling'));
    assert(!has('hop'));
    assert(sim.ball.linvel().x > 20);
    assert(!sim.owner);
  });

  test('letting go of the ball button sends it too', () => {
    const { sim, play, has } = withBall(9);
    play(50, (tick) => ({ fire: tick < 3, kick: tick > 40 && tick < 45, to: LEFT }));
    assert(has('fling'));
    assert(sim.ball.linvel().x < -20);
  });

  test('a flick a little early waits', () => {
    const { play, has } = withBall(9);
    play(40, (tick) => ({ ...tapFire(tick), ...dodgeFrom(6, 7, RIGHT)(tick) }));
    assert(has('fling'));
  });

  test('hang on too long and he gets dizzy and drops it', () => {
    const { sim, me, play, has } = withBall(9);
    play(130, tapFire);
    assert(has('dizzy'));
    assert.notEqual(sim.owner, me);
    assert.equal(me.state, 'stun');
  });

  test('a dive goes under the ball', () => {
    const { sim, me, foe, play, firstHit } = withBall(4.2);
    foe.face = DOWN;
    play(28, tapFire);
    foe.sprint = 1;
    play(47, {}, (tick) => ({ z: SPRINT, fire: tick > 0 && tick < 3 }));
    assert.equal(firstHit()?.kind, 'tackle');
    assert.notEqual(sim.owner, me);
  });
});
