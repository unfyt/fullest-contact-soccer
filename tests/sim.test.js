// Whole matches of bots against bots, and the buttons at every speed.
import assert from 'node:assert/strict';
import { ITEM_IDS, MAX_LOOT } from '../sim/items.js';
import { assertInsideArena, createStillnessWatch } from './arena.js';
import { JOG, SPRINT, duel, newSim, place, positionOf, tapFire } from './duel.js';
import { describe, test } from './test.js';

const MINUTE = 60 * 60; // ticks

// Everything bots should get round to by themselves, if they play for long enough
const BOTS_SHOULD = [
  'crate',
  'pickup',
  'lift',
  'lariat',
  'heft',
  'parry',
  'reverse',
  'swap',
  'levitate',
  'fling',
  'escape',
  'quake',
  'blink',
  'barge',
  'rodeo',
  'hat',
  'sub',
  'smack',
  'punt',
  'fanout',
  'sorry',
];

describe('bots against bots', () => {
  test('20 minutes: goals, nobody outside, no stuck ball, and small saves that load', () => {
    const MINUTES = 20;
    const sim = newSim();
    const copy = newSim();
    copy.remote = true;
    const stillness = createStillnessWatch(sim);
    let goals = 0;
    let mostLoot = 0;
    let biggestSave = 0;

    for (let tick = 0; tick < MINUTES * MINUTE; tick++) {
      if (tick % 2400 === 600) {
        addMagician(sim);
      }
      sim.step();
      goals += sim.events.splice(0).filter((event) => event.type === 'goal').length;
      if (sim.phase === 'over') {
        sim.newMatch();
      }
      assertInsideArena(sim);
      stillness.tick();
      mostLoot = Math.max(mostLoot, countLoot(sim));
      if (tick % 600 === 300) {
        const save = JSON.stringify(sim.save());
        biggestSave = Math.max(biggestSave, save.length);
        copy.load(JSON.parse(save));
        assertSamePlaces(sim, copy);
        copy.step(); // it should carry on from there
      }
    }
    assert(goals > MINUTES, `${goals} goals: there should be more than one a minute`);
    assert(stillness.longest < 10, `the ball got stuck for ${stillness.longest} s`);
    assert(mostLoot <= MAX_LOOT, `${mostLoot} crates and characters in play at once`);
    assert(biggestSave < 2000, `a save was ${biggestSave} bytes, and it's sent about 28 times a second`);
  });

  test('they get round to every move', () => {
    const sim = newSim();
    const missing = new Set(BOTS_SHOULD);
    for (let tick = 0; tick < 140 * MINUTE && missing.size; tick++) {
      // Characters more often than crates bring them, or this takes hours of play
      if (tick % 300 === 0) {
        giveCharacter(sim, ITEM_IDS[(tick / 300) % ITEM_IDS.length]);
      }
      if (sim.phase === 'over') {
        sim.newMatch();
      }
      sim.step();
      for (const event of sim.events.splice(0)) {
        missing.delete(event.type);
      }
    }
    assert.deepEqual([...missing], [], 'bots never did these');
  });

  test('frozen, they stay put, and carry on when let go', () => {
    const sim = newSim();
    sim.newMatch();
    sim.tune.freeze = 1;
    while (sim.phase !== 'play') {
      sim.step();
    }
    const starts = sim.players.map((player) => ({ ...positionOf(player) }));
    const movedAfter = (ticks) => {
      for (let tick = 0; tick < ticks; tick++) {
        sim.step();
      }
      return sim.players.map((player, i) => {
        const { x, z } = positionOf(player);
        return Math.hypot(x - starts[i].x, z - starts[i].z);
      });
    };
    const frozen = movedAfter(300);
    assert(Math.max(...frozen) < 0.1, `they moved ${frozen}`);
    sim.tune.freeze = 0;
    assert(Math.max(...movedAfter(120)) > 1);
  });
});

// He's rare, so make sure there are some: whoever has a character becomes him
function addMagician(sim) {
  const player = sim.players.find(({ item }) => item);
  if (player) {
    player.item = 'magician';
    player.ammo = 5;
  }
}

function giveCharacter(sim, item) {
  const player = sim.players.find((candidate) => !candidate.item && candidate.state === 'up');
  if (player) {
    player.item = item;
    player.ammo = 3;
  }
}

// Crates, characters lying around, reels and worn ones. A round where everyone starts with a gun doesn't count
function countLoot(sim) {
  if (sim.twists.some((twist) => twist.id === 'armed')) {
    return 0;
  }
  const taken = sim.players.filter((player) => player.item || player.roll);
  return sim.items.length + taken.length;
}

function assertSamePlaces(sim, copy) {
  sim.players.forEach((player, i) => {
    const mine = positionOf(player);
    const theirs = positionOf(copy.players[i]);
    const apart = Math.hypot(mine.x - theirs.x, mine.y - theirs.y, mine.z - theirs.z);
    assert(apart < 0.01, `player ${i} loaded ${apart} m away`);
    assert.equal(copy.players[i].state, player.state);
  });
}

describe('each button at each speed, as the cowboy', () => {
  const COWBOY = ITEM_IDS.indexOf('gun') + 1;
  const holdToAim = (tick) => ({ fire: tick < 50 });
  const tapKick = (tick) => ({ kick: tick < 2 });
  for (const { button, speed, buttons, does } of [
    { button: 'Kick', speed: 0, buttons: tapKick, does: 'shot' },
    { button: 'Kick', speed: JOG, buttons: tapKick, does: 'shot' },
    { button: 'Kick', speed: SPRINT, buttons: tapKick, does: 'shot' },
    { button: 'Fire', speed: 0, buttons: holdToAim, does: 'aimshot' },
    { button: 'Fire', speed: JOG, buttons: tapFire, does: 'shot' },
    { button: 'Fire', speed: SPRINT, buttons: tapFire, does: 'dive' },
  ]) {
    test(`${button} at ${speed}: ${does}`, () => {
      const { sim, me, play, events, placeBall } = duel({ gap: 9 });
      sim.tune.cast = COWBOY;
      place(me, 2, 12);
      if (button === 'Kick') {
        placeBall(2, 11);
      }
      play(40, { z: -speed });
      const before = events.length;
      play(90, (tick) => ({ z: tick < 3 ? -speed : 0, ...buttons(tick) }));
      const mine = events.slice(before).filter((event) => event.by === me.id);
      const did = mine.map((event) => (event.type === 'kick' ? event.kind : event.type));
      assert(did.includes(does), `it did ${did}`);
    });
  }
});
