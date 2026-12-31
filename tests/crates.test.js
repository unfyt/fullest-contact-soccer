// The crates characters come in, and the reel over your head.
import assert from 'node:assert/strict';
import { ITEMS, draw } from '../sim/items.js';
import { DOWN, duel, tapFire } from './duel.js';
import { seeded } from './random.js';
import { describe, test } from './test.js';

describe("what's inside", () => {
  const isRare = (character) => !!ITEMS[character].rare;
  function drawMany({ isGold }) {
    const random = seeded(1);
    return Array.from({ length: 150 }, () => draw(isGold, random));
  }

  test('a blue one never holds anyone rare', () => {
    assert(!drawMany({ isGold: false }).some(isRare));
  });
  test('a gold one might, but nothing is promised', () => {
    const drawn = drawMany({ isGold: true });
    assert(drawn.some(isRare));
    assert(!drawn.every(isRare));
  });
});

describe('running into one', () => {
  function touchCrate() {
    const duelists = duel();
    const { sim, me, play } = duelists;
    sim.items = [{ id: 1, kind: 'gold', x: 0, z: 4, ammo: 0, t: 1, sx: 0, sy: 1, sz: 4 }];
    play(3);
    assert(me.roll > 0, 'the reel should spin');
    assert(!me.item);
    return duelists;
  }

  test('the reel lands on someone', () => {
    const { me, play } = touchCrate();
    play(120);
    assert(ITEMS[me.item]);
    assert.equal(me.ammo, ITEMS[me.item].ammo);
  });

  test('floored while it spins, you lose it and it goes back on the court', () => {
    const { sim, me, foe, play } = touchCrate();
    me.hp = 1;
    foe.face = DOWN;
    play(25, {}, tapFire);
    assert.equal(me.state, 'down');
    assert(!me.roll);
    assert(!me.item);
    assert.equal(sim.items[0]?.kind, 'gold');
  });
});
