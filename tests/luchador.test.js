// The luchador: his parry standing, his lariat jogging, and what he picks up and throws.
import assert from 'node:assert/strict';
import { HP } from '../sim/rules.js';
import {
  DOWN,
  JOG,
  SPRINT,
  become,
  duel,
  fireFrom,
  jogAndFire,
  mashKick,
  place,
  positionOf,
  tapFire,
} from './duel.js';
import { describe, test } from './test.js';

// Run at them and lift them overhead
function liftThem(options) {
  const duelists = duel({ as: 'luchador', ...options });
  duelists.playUntil(() => duelists.has('lift'), 25, jogAndFire);
  assert(duelists.has('lift'), 'he should pick them up');
  return duelists;
}
// Already holding something overhead. what: a player, or nothing for the ball
function carrying(duelists, what, seconds) {
  const { sim, me } = duelists;
  me.state = 'act';
  me.act = { kind: 'carry', n: 0, t: seconds, dur: seconds, hits: new Set(what ? [what] : []) };
  if (what) {
    what.state = 'held';
  } else {
    sim.owner = me;
  }
}

describe('the lariat', () => {
  test('lifts someone, and throws them into the goal', () => {
    const { sim, me, foe, play, playUntil, has, firstHit } = duel({ as: 'luchador' });
    place(me, 0, -11);
    place(foe, 0, -12.6);
    sim.owner = foe;
    playUntil(() => has('lift'), 25, jogAndFire);
    assert(has('lift'));
    assert.equal(foe.state, 'held');
    assert.notEqual(sim.owner, foe, 'they should lose the ball');

    play(15);
    assert(positionOf(foe).y > 2, 'overhead');

    play(90, tapFire);
    assert.equal(firstHit()?.kind, 'throw');
    assert(has('delivered'), 'they should go in');
    assert.equal(me.ammo, 4);
    assert(foe.hp < HP);
  });

  test('mashing gets you out of it, unhurt, and leaves him dizzy', () => {
    const { me, foe, playUntil, has } = liftThem();
    const ticks = playUntil(() => has('escape'), 200, {}, mashKick);
    assert(ticks < 70, `it took ${ticks} ticks`);
    assert.equal(me.state, 'stun');
    assert.equal(foe.state, 'up');
    assert.equal(foe.hp, HP);
  });

  test('at nobody, it costs breath and slows him, but not a use', () => {
    const { me, play } = duel({ gap: 9, as: 'luchador' });
    play(30, jogAndFire);
    assert(me.slow > 0.2);
    assert(me.wind < 1);
    assert.equal(me.ammo, 5);
  });
});

describe('the parry', () => {
  const ATTACKS = [
    { name: 'a punch', gap: 1.6, buttons: fireFrom(4, 7) },
    { name: 'a tackle', gap: 3.5, sprint: 1, buttons: (tick) => ({ z: SPRINT, ...fireFrom(2, 5)(tick) }) },
    { name: 'a lariat', gap: 3, as: 'luchador', buttons: (tick) => ({ z: JOG, ...fireFrom(2, 5)(tick) }) },
  ];
  for (const { name, gap, sprint = 0, as = null, buttons } of ATTACKS) {
    test(`turns ${name} round`, () => {
      const { me, foe, play, has, firstHit } = duel({ gap, as: 'luchador' });
      foe.face = DOWN;
      foe.sprint = sprint;
      become(foe, as);
      play(70, tapFire, buttons);
      assert(has('reverse'));
      assert.equal(firstHit()?.kind, 'reversal');
      assert.equal(firstHit().victim, foe.id);
      assert.equal(foe.state, 'down');
      assert(foe.hp < HP);
      assert(positionOf(foe).z > positionOf(me).z, 'they should land behind him');
      assert.equal(me.state, 'up');
      assert.equal(me.hp, HP);
    });
  }

  test('too early, and he still gets hit', () => {
    const { foe, play, has } = duel({ as: 'luchador' });
    foe.face = DOWN;
    play(60, tapFire, fireFrom(33, 36));
    assert(!has('reverse'));
    assert(has('stun'));
  });

  test('that nobody swings at counts as a miss', () => {
    const { me, play } = duel({ gap: 9, as: 'luchador' });
    play(45, tapFire);
    assert(me.wind < 1);
    assert(me.slow > 0);
    assert.equal(me.ammo, 5);
  });

  test('bounces a bullet off, even at the head', () => {
    const { me, foe, play, has } = duel({ gap: 6, as: 'luchador' });
    become(foe, 'gun');
    foe.face = DOWN;
    play(40, fireFrom(5, 8), (tick) => ({ z: 0.4, fire: tick < 3 }));
    assert(has('shot'));
    assert(has('block'));
    assert(!has('stun'));
    assert.equal(me.hp, HP);
  });

  test('catches a cannonball', () => {
    const { sim, me, foe, play, has, placeBall } = duel({ gap: 9, as: 'luchador' });
    placeBall(0, 0, 1);
    sim.ball.setLinvel({ x: 0, y: 2, z: 30 }, true);
    sim.hot = { by: foe, t: 1.6, age: 1, hit: new Set(), toss: false };
    play(20, tapFire);
    assert(has('heft'));
    assert.equal(sim.owner, me);
    assert(sim.ball.translation().y > 2);
    assert.equal(me.hp, HP);
  });
});

describe('the ball overhead', () => {
  for (const { name, isMine } of [
    { name: 'his own', isMine: true },
    { name: 'a loose one', isMine: false },
  ]) {
    test(`he lifts ${name} and throws it in the goal`, () => {
      const { sim, me, foe, play, playUntil, has, placeBall, giveBall } = duel({ as: 'luchador' });
      place(foe, 9, 10);
      place(me, 0, -8);
      if (isMine) {
        giveBall(me);
      } else {
        placeBall(0, -11);
      }
      playUntil(() => has('heft'), 25, jogAndFire);
      assert(has('heft'));
      play(12);
      assert(sim.ball.translation().y > 2, 'overhead');
      assert.equal(sim.owner, me);
      playUntil(() => has('goal'), 60, tapFire);
      assert(has('goal'));
    });
  }

  // It used to go over anyone close
  for (const gap of [2, 3, 5, 7]) {
    test(`thrown at someone ${gap} metres away, it floors them`, () => {
      const { me, foe, play, has, firstHit, giveBall } = duel({ gap, as: 'luchador' });
      giveBall(me);
      play(60, (tick) => ({ fire: tick < 3 || (tick > 25 && tick < 28) }));
      assert(has('heft'));
      assert.equal(firstHit()?.kind, 'dodgeball');
      assert.equal(foe.state, 'down');
    });
  }

  test('comes loose if he is knocked over', () => {
    const duelists = duel({ gap: 3, as: 'luchador' });
    const { sim, me, foe, play, has } = duelists;
    carrying(duelists, null, 3);
    foe.face = DOWN;
    foe.sprint = 1;
    play(25, {}, (tick) => ({ z: SPRINT, fire: tick < 3 }));
    assert.equal(me.state, 'down');
    assert.notEqual(sim.owner, me);
    assert(!has('goal'));
  });
});

test('throw someone at their teammate and both go down', () => {
  const duelists = duel({ as: 'luchador' });
  const { me, foe, foesMate, play, all, has } = duelists;
  place(foesMate, 0.8, -2);
  carrying(duelists, foe, 1.5);
  play(50, fireFrom(3, 6));
  const hits = all('hit').map(({ kind, victim, by }) => ({ kind, victim, by }));
  assert.deepEqual(hits, [
    { kind: 'throw', victim: foe.id, by: me.id },
    { kind: 'bowled', victim: foesMate.id, by: me.id },
  ]);
  assert.equal(foesMate.state, 'down');
  assert(foesMate.hp < HP);
  assert(!has('escape'));
});
