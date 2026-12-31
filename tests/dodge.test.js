// Dodging: a hop from standing, a step from a jog, a roll from a sprint.
import assert from 'node:assert/strict';
import { BALL_DODGE, DODGE, HP } from '../sim/rules.js';
import { DOWN, JOG, LEFT, RIGHT, SPRINT, dodgeFrom, duel, place, positionOf } from './duel.js';
import { describe, test } from './test.js';

describe('which way you go', () => {
  test('standing, a hop goes the way you face', () => {
    const { me, foe, play, has } = duel();
    place(foe, 9, 0);
    const start = positionOf(me);
    play(25, (tick) => ({ dodge: tick < 3 }));
    assert(has('hop'));
    assert(positionOf(me).z < start.z - 1);
  });

  test('standing, a flick picks the direction', () => {
    const { me, play } = duel();
    const start = positionOf(me);
    play(20, dodgeFrom(0, 3, RIGHT));
    assert(positionOf(me).x > start.x + 1);
  });

  // Flick any way while running up the court: you go that way, and you're still running up it after
  const WAYS = { left: LEFT, right: RIGHT, back: DOWN };
  for (const { kind, speed } of [
    { kind: 'step', speed: JOG },
    { kind: 'roll', speed: SPRINT },
  ]) {
    for (const [name, way] of Object.entries(WAYS)) {
      test(`running, a ${kind} ${name} goes ${name} and keeps the run`, () => {
        const { me, foe, play, playUntil, has } = duel();
        place(foe, 9, -14);
        const run = { z: -speed };
        play(35, run);
        const start = positionOf(me);
        play(3, { ...run, dodge: true, way });
        playUntil(() => me.state !== 'act', 120, run);
        play(1, run);

        assert(has(kind));
        const end = positionOf(me);
        const moved = { x: end.x - start.x, z: end.z - start.z };
        const alongFlick = moved.x * Math.sin(way) + moved.z * Math.cos(way);
        assert(alongFlick > 1.5, `it went ${alongFlick} m that way`);
        if (name !== 'back') {
          assert(moved.z < -0.5, 'it should keep some of the run');
        }
        const { x, z } = me.body.linvel();
        assert(z < -5 && Math.abs(x) < 2, `after it you were going ${x}, ${z}`);
      });
    }
  }

  test('a real double tap out of a sprint rolls', () => {
    const { foe, play, has } = duel();
    place(foe, 9, 0);
    play(40, { z: -SPRINT });
    play(12); // letting go for a fifth of a second
    play(1, { x: -1, dodge: true });
    assert(has('roll'));
  });
});

describe('getting past a hit', () => {
  for (const kind of ['step', 'roll']) {
    test(`a ${kind} to the side makes a punch miss`, () => {
      const { me, foe, play, has } = duel({ gap: 2.2 });
      if (kind === 'roll') {
        me.ran = 0.3; // was sprinting a moment ago
      }
      foe.face = DOWN;
      const start = positionOf(me);
      play(
        26,
        (tick) => (tick < 1 ? { x: 1, dodge: true } : {}),
        (tick) => ({ fire: tick < 1 }),
      );
      assert(has(kind));
      assert(positionOf(me).x > start.x + 1.5, 'it should cover some ground');
      assert(me.wind < 1, 'it costs breath');
      assert.equal(me.hp, HP);
      assert(!has('stun'));
    });
  }

  test('straight through a punch works, and gets noticed', () => {
    const { me, foe, play, all } = duel();
    foe.face = DOWN;
    play(10, { z: -SPRINT, dodge: true }, { fire: true });
    assert(all('ole').some((event) => event.by === me.id));
    assert.equal(me.hp, HP);
  });
});

describe('breath', () => {
  function stepWith({ breath, withBall }) {
    const duelists = duel({ gap: 9 });
    duelists.me.wind = breath;
    if (withBall) {
      duelists.giveBall(duelists.me);
    }
    duelists.play(6, (tick) => ({ z: -JOG, dodge: tick > 1 && tick < 4, way: DOWN }));
    return duelists;
  }
  const NOT_ENOUGH = BALL_DODGE - 0.1; // with the ball, that is

  test('with the ball, a dodge takes most of it and you keep the ball', () => {
    const { sim, me, has } = stepWith({ breath: 1, withBall: true });
    assert(has('step'));
    assert(Math.abs(me.wind - (1 - BALL_DODGE)) < 0.01);
    assert.equal(sim.owner, me);
  });

  test('without enough you get no dodge, and it says so quietly', () => {
    const { has } = stepWith({ breath: NOT_ENOUGH, withBall: true });
    assert(!has('step'));
    assert(has('nope'));
    assert(!has('puffed'));
  });

  test('the same breath is plenty without the ball', () => {
    const { me, has } = stepWith({ breath: NOT_ENOUGH, withBall: false });
    assert(has('step'));
    assert(Math.abs(me.wind - (NOT_ENOUGH - DODGE.step.cost)) < 0.02);
  });

  test('without the ball you can run short too', () => {
    const { has } = stepWith({ breath: DODGE.step.cost - 0.1, withBall: false });
    assert(!has('step'));
  });
});
