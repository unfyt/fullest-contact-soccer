// Punches, health, breath, getting up, and chasing whoever has the ball. Dodging is in dodge.test.js.
import assert from 'node:assert/strict';
import { DAMAGE, HP } from '../sim/rules.js';
import { DOWN, JOG, SPRINT, average, duel, mashFire, place, tapFire } from './duel.js';
import { describe, test } from './test.js';

describe('punching', () => {
  test('punch, punch, haymaker: two stagger, the third floors them', () => {
    const { me, foe, play, all, firstHit } = duel();
    play(60, mashFire);
    const staggers = all('stun').map((event) => event.n);
    assert.deepEqual(staggers, [0, 1]);
    assert.equal(firstHit()?.kind, 'haymaker');
    assert.equal(foe.state, 'down');
    assert.equal(me.stats.hits, 3);
  });

  test('a full combo takes the health it should', () => {
    const { foe, play } = duel();
    play(60, mashFire);
    const combo = DAMAGE.punch.reduce((sum, damage) => sum + damage);
    assert(Math.abs(foe.hp - (HP - combo)) < 0.01, `it left ${foe.hp}`);
  });

  test('one punch alone only staggers', () => {
    const { foe, play, has } = duel();
    play(30, tapFire);
    assert(!has('hit'));
    assert(foe.hp < HP);
  });

  test('holding the stick at full in a combo never turns it into a tackle', () => {
    const { foe, playUntil, has, firstHit } = duel({ gap: 3.2 });
    const jogThenPush = (tick) => ({ ...mashFire(tick), z: has('stun') ? -SPRINT : -JOG });
    playUntil(() => has('hit'), 90, jogThenPush);
    assert(!has('dive'));
    assert.equal(firstHit()?.kind, 'haymaker');
    assert.equal(foe.state, 'down');
  });

  test('missing slows you down', () => {
    const { me, foe, play } = duel();
    place(foe, -9, 10);
    play(20, tapFire);
    assert(me.slow > 0.2);
    assert(me.missT > 0);
  });

  test('three misses in a row trip you', () => {
    const { me, foe, play, all } = duel();
    place(foe, -9, 10);
    play(220, mashFire);
    assert(all('hit').some((event) => event.kind === 'trip' && event.victim === me.id));
    assert(me.stats.tripped > 0);
  });

  test('a miss costs breath, and a punch that lands is free', () => {
    const lands = duel();
    lands.play(12, tapFire);
    assert.equal(lands.me.wind, 1);

    const misses = duel({ gap: 6 });
    misses.play(20, tapFire);
    assert(misses.me.wind < 0.85);
  });
});

describe('health', () => {
  test('comes back after a while without a hit', () => {
    const { foe, play } = duel();
    play(30, tapFire);
    const hurt = foe.hp;
    play(120);
    assert.equal(foe.hp, hurt, 'not straight away');
    play(240);
    assert.equal(foe.hp, HP);
  });

  test('running out is a long knockout, then back at full', () => {
    const { foe, play, firstHit } = duel();
    foe.hp = 5;
    play(20, tapFire);
    assert.equal(firstHit()?.kind, 'ko');
    assert(foe.t > 2, 'it should last');
    play(400);
    assert.equal(foe.state, 'up');
    assert.equal(foe.hp, HP);
  });
});

describe('breath', () => {
  // Back and forth across the court, so nobody runs into a wall
  function runner() {
    const { me, foe, play } = duel();
    place(foe, 0, -14);
    let side = 1;
    const toStart = () => {
      place(me, -8, 4);
      side = 1;
    };
    toStart();
    const run = (ticks, speed) =>
      play(ticks, () => {
        const { x } = me.body.translation();
        if (Math.abs(x) > 6) {
          side = -Math.sign(x);
        }
        return { x: side * speed };
      });
    return { me, run, toStart };
  }

  test('sprinting uses it', () => {
    const { me, run } = runner();
    run(45, SPRINT);
    assert(me.sprint > 0.5);
    assert(me.wind < 0.8);
  });

  test('once it runs out, you have to ease off before sprinting again', () => {
    const { me, run, toStart } = runner();
    run(445, SPRINT);
    assert(me.spent, 'you should run out');
    assert.equal(me.sprint, 0, 'and stay out while you hold on');
    run(200, JOG);
    assert(!me.spent, 'easing off should bring it back');
    toStart();
    run(45, SPRINT);
    assert(me.sprint > 0.5);
  });
});

describe('getting up', () => {
  // Seconds on the floor, pressing Fire once every so many ticks. 0 is never
  function secondsDown(every) {
    const { me, play, playUntil } = duel({ gap: 9 });
    me.state = 'down';
    me.body.lockRotations(false, true);
    me.t = 1.6;
    const press = (tick) => ({ fire: every > 0 && tick % every < every / 2 });
    const ticks = playUntil(() => me.state !== 'down', 200, press);
    // Presses left over from the mashing
    play(30, (tick) => press(ticks + tick));
    assert(!me.miss, 'they should not count as misses');
    assert.notEqual(me.state, 'down', 'or trip you');
    return ticks / 60;
  }

  test('mashing helps, faster helps more, but only so much', () => {
    const still = secondsDown(0);
    const slow = secondsDown(12);
    const fast = secondsDown(6);
    assert(slow < still - 0.15, `${slow} mashing slowly, ${still} not at all`);
    assert(fast < slow, `${fast} fast, ${slow} slowly`);
    assert(fast > still * 0.5, `${fast} fast, ${still} not at all`);
  });

  // After a real tackle you're sliding as well, and faster mashing used to be slower
  function secondsAfterTackle(health, every, seed) {
    const { sim, me, foe, playUntil } = duel({ gap: 4 });
    sim.rng = seed * 7919 + 1;
    me.hp = health;
    foe.face = DOWN;
    foe.sprint = 1;
    const tackle = (tick) => ({ z: tick < 5 ? SPRINT : 0, fire: tick < 3 });
    const before = playUntil(() => me.state === 'down', 400, {}, tackle);
    const mash = (tick) => ({ fire: every > 0 && (before + tick) % every < 3 });
    return playUntil(() => me.state === 'up', 400 - before, mash) / 60;
  }

  for (const health of [HP, 20]) {
    test(`the same after a real tackle, with ${health} health`, () => {
      const seeds = Array.from({ length: 20 }, (_, i) => i);
      const typical = (every) => average(seeds.map((seed) => secondsAfterTackle(health, every, seed)));
      const still = typical(0);
      const slow = typical(15);
      const fast = typical(7);
      assert(slow < still * 0.95, `${slow} mashing slowly, ${still} not at all`);
      assert(fast < slow, `${fast} fast, ${slow} slowly`);
      assert(fast > still * 0.45, `${fast} fast, ${still} not at all`);
    });
  }
});

describe('chasing whoever has the ball', () => {
  // Both running the same way, them this far ahead of you. How fast each of you gets
  function chase(ahead, { withBall = true } = {}) {
    const { me, foe, play, giveBall } = duel();
    place(me, 0, -8);
    place(foe, 0, -8 + ahead);
    if (withBall) {
      foe.face = DOWN;
      giveBall(foe);
    }
    play(25, { z: JOG }, { z: JOG });
    return { mine: me.body.linvel().z, theirs: foe.body.linvel().z };
  }
  const normal = () => chase(6, { withBall: false });

  test('from behind you run faster', () => {
    assert(chase(6).mine > normal().mine * 1.2);
  });
  test('but not once you are close', () => {
    assert(chase(1.6).mine < normal().mine * 1.02);
  });
  test('nor from in front', () => {
    assert(chase(-4).mine < normal().mine * 1.02);
  });
  test('and the ball slows them a little', () => {
    const share = chase(6).theirs / normal().theirs;
    assert(share > 0.92 && share < 0.98, `they ran at ${share} of the usual`);
  });
});
