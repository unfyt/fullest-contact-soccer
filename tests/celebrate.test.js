// Celebrating a goal, alone or with a teammate.
import assert from 'node:assert/strict';
import { DUO, HP, SOLO } from '../sim/rules.js';
import { duel, place } from './duel.js';
import { describe, test } from './test.js';

// You score, and nobody presses anything but the other team's Fire. seed: which celebration comes up
function score({ seed, mateIsClose }) {
  const duelists = duel();
  const { sim, me, mate, foe, foesMate, play, placeBall } = duelists;
  sim.rng = seed;
  place(me, 0, -8);
  if (mateIsClose) {
    place(mate, 2.5, -7);
  } else {
    place(mate, 0, 14);
  }
  place(foe, 9, 14);
  place(foesMate, -9, 14);
  sim.lastTouch = me;
  sim.owner = null;
  placeBall(0, -18, 0.6);
  play(1);
  return duelists;
}
const seeds = Array.from({ length: 30 }, (_, i) => i * 15838 + 3);
const concededFire = (tick) => ({ fire: tick < 3 });

function celebrate(options) {
  const duelists = score(options);
  const { sim, me, foe, mate, play, all } = duelists;
  assert.equal(sim.phase, 'goal');
  assert.equal(me.state, 'up', 'scorers stay on their feet');

  let mateJoined = false;
  for (let tick = 0; tick < 195; tick++) {
    play(1, {}, concededFire(tick));
    mateJoined ||= mate.act?.kind === 'party';
    assert.notEqual(foe.act?.kind, 'party', 'the team that conceded has nothing to celebrate');
  }
  const [party] = all('party');
  assert(party, 'the scorer should celebrate without being asked');
  assert.equal(party.by, me.id);
  assert.equal(all('slap').length > 0, party.name === 'five', 'only a high five slaps');
  assert(!me.act && !mate.act, `${party.name} should be over`);
  assert.equal(me.hp, HP);
  return { ...duelists, party, mateJoined };
}

describe('celebrating', () => {
  test('alone: every one comes up, and plays out', () => {
    const names = seeds.map((seed) => {
      const { party, mateJoined } = celebrate({ seed, mateIsClose: false });
      assert.equal(party.victim, -1);
      assert(!mateJoined);
      return party.name;
    });
    assert.deepEqual([...new Set(names)].sort(), [...SOLO].sort());
  });

  test('near a teammate: they are in it too', () => {
    const names = seeds.map((seed) => {
      const { party, mate, mateJoined } = celebrate({ seed, mateIsClose: true });
      assert.equal(party.victim, mate.id);
      assert(mateJoined);
      return party.name;
    });
    assert.deepEqual([...new Set(names)].sort(), [...DUO].sort());
  });
});
