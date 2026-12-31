// What all the characters share: how each ends the dive, one move with the ball, running out of uses, and
// getting rid of one. Their own moves are in a file each.
import assert from 'node:assert/strict';
import { ITEMS } from '../sim/items.js';
import { HP } from '../sim/rules.js';
import {
  DOWN,
  JOG,
  LEFT,
  RIGHT,
  SPRINT,
  UP,
  become,
  diver,
  dodgeFrom,
  duel,
  fireFrom,
  jogAndFire,
  mashKick,
  place,
  positionOf,
  tapFire,
} from './duel.js';
import { describe, test } from './test.js';

describe('the dive', () => {
  test('with no character, it is a tackle', () => {
    const { dive, has, firstHit } = diver();
    dive(40);
    assert(has('dive'));
    assert.equal(firstHit()?.kind, 'tackle');
  });

  test('the luchador shakes everyone nearby, for free', () => {
    const { me, foe, foesMate, dive, has, all } = diver({ gap: 5.6, as: 'luchador' });
    place(foesMate, 2, -4.5);
    place(foe, -2, -4.7);
    dive(44);
    assert(has('quake'));
    assert.equal(all('stun').length, 2);
    assert.equal(me.ammo, 5);
    assert(!me.missT, 'and it is not a miss');
  });

  test('the magician comes out behind them with the ball', () => {
    const { sim, me, foe, dive, has, giveBall } = diver({ as: 'magician' });
    foe.face = DOWN;
    giveBall(foe);
    const { z } = positionOf(foe);
    dive(40);
    assert(has('blink'));
    assert(positionOf(me).z < z - 0.8);
    assert.equal(sim.owner, me);
    assert(!has('hit'));
  });

  test('the cowboy ropes them and drags them behind him, for free', () => {
    const { me, foe, dive, has, firstHit } = diver({ as: 'gun' });
    dive(20);
    assert(has('lasso'));
    assert.equal(foe.state, 'held');
    dive(20);
    assert(positionOf(foe).z > positionOf(me).z + 1);
    dive(45);
    assert.equal(firstHit()?.kind, 'dragged');
    assert.equal(me.ammo, 5);
  });

  test('mashing breaks the rope', () => {
    const { foe, dive, has } = diver({ as: 'gun' });
    dive(20);
    dive(50, mashKick);
    assert(has('escape'));
    assert(!has('hit'));
    assert.equal(foe.hp, HP);
  });

  test('at nothing, it ends on your face and only hurts your pride', () => {
    const { me, dive } = diver({ gap: 12 });
    dive(45);
    assert.equal(me.state, 'down');
    assert.equal(me.hp, HP);
    assert.equal(me.stats.tripped, 1);
  });

  for (const { name, way } of [
    { name: 'straight at it', way: DOWN },
    { name: 'to the side', way: RIGHT },
    { name: 'away from it', way: UP },
  ]) {
    test(`a dodge ${name} beats it`, () => {
      const { me, foe, dive, has } = diver({ gap: 5 });
      dive(45, dodgeFrom(15, 18, way));
      assert.equal(foe.hp, HP);
      assert.equal(me.state, 'down', 'and leaves the diver on the floor');
      if (way !== RIGHT) {
        assert(has('ole'), 'it goes right through them');
      }
    });
  }

  for (const as of ['gun', 'magician']) {
    test(`a dodge beats the ${as}'s`, () => {
      const { dive, has } = diver({ as });
      dive(25, dodgeFrom(5, 8, RIGHT));
      assert(!has('lasso'));
      assert(!has('blink'));
    });
    test(`a parry beats the ${as}'s`, () => {
      const { foe, dive, has } = diver({ as });
      become(foe, 'luchador');
      foe.face = DOWN;
      dive(60, tapFire);
      assert(!has('lasso'));
      assert(!has('blink'));
      assert(has('reverse') || has('block'));
    });
  }
});

function withBall({ gap = 3, as = null } = {}) {
  const duelists = duel({ gap, as });
  duelists.giveBall(duelists.me);
  return duelists;
}

describe('with the ball, Fire is one move', () => {
  const MOVES = { nobody: 'Barge', gun: 'Rodeo', luchador: 'Overhead', magician: 'Under the hat' };
  for (const [name, move] of Object.entries(MOVES)) {
    for (const speed of [0, JOG, SPRINT]) {
      test(`${name}: ${move} at speed ${speed}, and it keeps the ball`, () => {
        const { sim, me, play, has } = withBall({ gap: 9, as: name === 'nobody' ? null : name });
        me.input = { x: 0, z: -speed };
        me.sprint = speed === SPRINT ? 1 : 0;
        assert.equal(sim.label(me, 'fire'), move);
        play(20, (tick) => ({ z: -speed, ...tapFire(tick) }));
        assert(!has('dive'));
        assert.equal(sim.owner, me);
      });
    }
  }
});

describe('the barge', () => {
  test('goes through them with the ball, and takes breath', () => {
    const { sim, me, play, firstHit } = withBall();
    play(40, jogAndFire);
    assert.equal(firstHit()?.kind, 'barge');
    assert.equal(sim.owner, me);
    assert(me.wind < 0.55, 'one, then a wait');
  });

  for (const [name, way] of Object.entries({ 'straight on': DOWN, right: RIGHT, left: LEFT })) {
    test(`a dodge ${name} makes you fumble the ball`, () => {
      const { sim, me, play, has } = withBall();
      play(40, jogAndFire, dodgeFrom(10, 11, way));
      assert(has('fumble'));
      assert(!has('hit'));
      assert.notEqual(sim.owner, me);
      if (way === DOWN) {
        assert(has('ole'));
      }
    });
  }

  test('without the breath, nothing happens', () => {
    const { sim, me, play, has } = withBall();
    me.wind = 0.2;
    play(10, jogAndFire);
    assert(has('nope'));
    assert(!has('crouch'));
    assert.equal(sim.owner, me);
  });
});

describe('uses', () => {
  const FULL = ITEMS.luchador.ammo;
  function parryWith(uses) {
    const duelists = duel({ as: 'luchador' });
    duelists.me.ammo = uses;
    duelists.foe.face = DOWN;
    duelists.play(70, tapFire, fireFrom(4, 7));
    assert(duelists.has('reverse'));
    return duelists;
  }

  test('a parry that lands gives one back, and says so once', () => {
    const { me, all } = parryWith(1);
    assert.equal(me.ammo, 2);
    assert.equal(all('regain').length, 1);
  });
  test('but never more than you started with', () => {
    assert.equal(parryWith(FULL).me.ammo, FULL);
  });

  test('parrying a bullet counts too', () => {
    const { me, foe, play, has } = duel({ gap: 6, as: 'luchador' });
    me.ammo = 1;
    become(foe, 'gun');
    foe.face = DOWN;
    play(60, fireFrom(5, 8), (tick) => ({ z: 0.4, fire: tick < 3 }));
    assert(has('block'));
    assert.equal(me.ammo, 2);
  });

  test('a full drag gives one back', () => {
    const { me, dive, has } = diver({ as: 'gun' });
    me.ammo = 1;
    dive(85);
    assert(has('lasso'));
    assert.equal(me.ammo, 2);
  });
  test('but not if they break free', () => {
    const { me, dive, has } = diver({ as: 'gun' });
    me.ammo = 1;
    dive(20);
    dive(50, mashKick);
    assert(has('escape'));
    assert.equal(me.ammo, 1);
  });

  test('a blink that steals the ball gives one back', () => {
    const { me, foe, dive, has, giveBall } = diver({ as: 'magician' });
    me.ammo = 1;
    foe.face = DOWN;
    giveBall(foe);
    dive(40);
    assert(has('blink'));
    assert.equal(me.ammo, 2);
  });
  test('but not one that steals nothing', () => {
    const { me, dive, has } = diver({ as: 'magician' });
    me.ammo = 1;
    dive(40);
    assert(has('blink'));
    assert.equal(me.ammo, 1);
  });

  test('a grab costs one even if they get out', () => {
    const { me, playUntil, has } = duel({ as: 'luchador' });
    playUntil(() => has('lift'), 25, jogAndFire);
    assert.equal(me.ammo, 4);
    playUntil(() => has('escape'), 200, {}, mashKick);
    assert(has('escape'));
    assert.equal(me.ammo, 4);
  });
  test('so does carrying the ball about', () => {
    const { me, play, has } = withBall({ gap: 9, as: 'luchador' });
    play(200, (tick) => (tick < 3 ? jogAndFire(tick) : {}));
    assert(has('heft'));
    assert(!me.act, 'he should have put it down');
    assert.equal(me.ammo, 4);
  });

  test('the last one lets you finish the move first', () => {
    const { me, play, playUntil, has, firstHit } = duel({ as: 'luchador' });
    me.ammo = 1;
    playUntil(() => has('lift'), 25, jogAndFire);
    play(15);
    assert.equal(me.item, 'luchador', 'while they are overhead');
    assert(!has('empty'));
    play(12, tapFire);
    assert.equal(firstHit()?.kind, 'throw');
    assert(has('empty'));
    assert(!me.item, 'nobody after the throw');
  });

  test('floored on the last one, there is nothing left to drop', () => {
    const { sim, me, foe, play } = duel({ gap: 3, as: 'luchador' });
    me.ammo = 0;
    me.state = 'act';
    me.act = { kind: 'carry', n: 0, t: 3, dur: 3, hits: new Set() };
    sim.owner = me;
    foe.face = DOWN;
    foe.sprint = 1;
    play(25, {}, (tick) => ({ z: SPRINT, ...tapFire(tick) }));
    assert.equal(me.state, 'down');
    assert(!me.item);
    assert.equal(sim.items.length, 0);
  });

  test('every kickoff takes one', () => {
    const { sim, me } = duel({ as: 'magician' });
    me.ammo = 2;
    sim.kickoff();
    assert.equal(me.ammo, 1);
    sim.kickoff();
    assert(!me.item);
    assert(!me.ammo);
  });
});

test('up close they keep their own move, except that anyone can punch a banana peel', () => {
  for (const as of ['gun', 'luchador', 'magician']) {
    const { sim, me } = duel({ gap: 1.4, as });
    me.input = { x: 0, z: -0.6 };
    assert.equal(sim.label(me, 'fire'), ITEMS[as].moves.jog);
    sim.prank = { kind: 0, x: 0, z: 2.6, vx: 0, vz: 0, sx: 14, sz: 0, t: 3, by: -1, has: 0 };
    assert.equal(sim.label(me, 'fire'), 'Punch');
  }
});

describe('tossing your character away', () => {
  test('holding the icon throws them behind you, uses and all', () => {
    const { sim, me, play, has } = duel({ gap: 9, as: 'magician' });
    me.ammo = 3;
    const { z } = positionOf(me);
    play(50, { drop: true });
    assert(has('drop'));
    assert(!me.item);
    const [dropped] = sim.items;
    assert.equal(dropped.kind, 'magician');
    assert.equal(dropped.ammo, 3);
    assert(dropped.z > z + 2, 'behind you');
    play(90, { z: -0.3 });
    assert(!me.item, 'and not straight back on you');
  });

  test('tapping it does nothing', () => {
    const { me, play } = duel({ gap: 9, as: 'magician' });
    play(30, (tick) => ({ drop: tick % 10 < 5 }));
    assert.equal(me.item, 'magician');
  });
  test('nor does holding Kick', () => {
    const { me, play } = duel({ gap: 9, as: 'magician' });
    play(60, { kick: true });
    assert.equal(me.item, 'magician');
  });
});

describe('set in the dev menu', () => {
  const MAGICIAN = Object.keys(ITEMS).indexOf('magician') + 1;

  test('you are always that character, and never run out', () => {
    const { sim, me, play } = duel();
    sim.tune.cast = MAGICIAN;
    play(1);
    assert.equal(me.item, 'magician');
    play(200, (tick) => ({ fire: tick % 90 < 3 }));
    assert.equal(me.ammo, ITEMS.magician.ammo);
  });
  test("and can't toss them", () => {
    const { sim, me, play } = duel({ gap: 9, as: 'magician' });
    sim.tune.cast = MAGICIAN;
    play(60, { drop: true });
    assert.equal(me.item, 'magician');
  });
});
