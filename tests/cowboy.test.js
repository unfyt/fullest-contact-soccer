// The cowboy: his aimed shot, and the rodeo, which is the ball swung round him on a rope. His lasso is with the
// other dives in characters.test.js. In code he's 'gun'.
import assert from 'node:assert/strict';
import { DAMAGE, HP, zoneAt } from '../sim/rules.js';
import { DOWN, LEFT, RIGHT, SPRINT, dodgeFrom, duel, tapFire } from './duel.js';
import { describe, test } from './test.js';

describe('the aimed shot', () => {
  test('what the crosshair is on, from over their head to under their feet', () => {
    const heights = [2.1, 1.6, 1, 0.3, -0.1];
    const onThem = heights.map((height) => zoneAt(0, height));
    assert.deepEqual(onThem, ['miss', 'head', 'body', 'leg', 'miss']);
    for (const side of [-0.6, 0.6]) {
      const besideThem = heights.map((height) => zoneAt(side, height));
      assert.deepEqual(new Set(besideThem), new Set(['miss']));
    }
  });

  // Hold Fire until the crosshair is on that part of them, then let go
  function shootAt(zone) {
    const duelists = duel({ gap: 6, as: 'gun' });
    const { sim, me, foe, play, playUntil, has, giveBall } = duelists;
    me.ammo = 3;
    foe.face = DOWN;
    giveBall(foe);
    playUntil(() => me.aim?.zone === zone && me.aim.t > 0.5, 230, { fire: true });
    assert.equal(me.aim?.zone, zone, 'the crosshair should get there');
    play(1);
    assert(has('aimshot'));
    assert.equal(me.ammo, 2);
    return { ...duelists, hasBall: sim.owner === foe };
  }

  test('in the head: knocked out, however healthy', () => {
    const { foe, firstHit, hasBall } = shootAt('head');
    assert.equal(firstHit()?.kind, 'head');
    assert.equal(foe.state, 'down');
    assert(foe.t > 2, `it should last, and it was ${foe.t} s`);
    assert(!hasBall);
  });

  test('in the body: sent flying, and the ball pops loose', () => {
    const { foe, firstHit, hasBall } = shootAt('body');
    assert.equal(firstHit()?.kind, 'body');
    assert.equal(foe.state, 'down');
    assert.equal(foe.hp, HP - DAMAGE.body);
    assert(!hasBall);
  });

  test('in the leg: down, then limping, and no sprinting until it wears off', () => {
    const { foe, play, playUntil, firstHit } = shootAt('leg');
    assert.equal(firstHit()?.kind, 'leg');
    assert.equal(foe.hp, HP - DAMAGE.leg);
    playUntil(() => foe.state === 'up', 300);
    assert(foe.limp > 1, 'they should get up limping');
    play(40, {}, { x: SPRINT });
    assert.equal(foe.sprint, 0);
    playUntil(() => foe.limp <= 0, 400);
    play(40, {}, { x: -SPRINT });
    assert(foe.sprint > 0.5, 'and it should wear off');
  });

  test('a miss does nothing to them', () => {
    const { foe, has, hasBall } = shootAt('miss');
    assert(!has('hit'));
    assert.equal(foe.hp, HP);
    assert(hasBall);
  });

  test('hold on too long and it goes off by itself', () => {
    const { play, has } = duel({ gap: 6, as: 'gun' });
    play(230, { fire: true });
    assert(!has('aimshot'));
    play(20, { fire: true });
    assert(has('aimshot'));
  });
});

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
