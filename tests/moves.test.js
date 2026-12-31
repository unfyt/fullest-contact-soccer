// Every move in MOVES (sim/player.js) is filled in properly, gets played, ends, and survives being saved
// halfway through. A new character or move is covered as soon as it's in the lists.
import assert from 'node:assert/strict';
import { ITEMS } from '../sim/items.js';
import { DUO, SOLO } from '../sim/rules.js';
import { DIVES, PARTIES, POSES, PROPS } from '../view/players/poses.js';
import { newSim } from './duel.js';
import { playMoves } from './script.js';
import { describe, test } from './test.js';

const { moves } = newSim();

describe('the lists', () => {
  // Everything a move can say about itself, and what type it has to be
  const FIELDS = {
    tick: 'function',
    ball: 'function',
    flick: 'function',
    mash: 'function',
    waits: 'number',
    scares: 'number',
    fells: 'number',
    grips: 'boolean',
    says: 'string',
    bot: 'function',
  };

  test('every move has a tick, and only fields that exist', () => {
    for (const [name, move] of Object.entries(moves)) {
      assert(move.tick, `${name} needs a tick`);
      for (const [field, value] of Object.entries(move)) {
        assert(field in FIELDS, `${name}.${field}: there is no such field`);
        assert.equal(typeof value, FIELDS[field], `${name}.${field}`);
      }
    }
  });

  test('every character has a name for each of their moves', () => {
    for (const [name, character] of Object.entries(ITEMS)) {
      assert.deepEqual(Object.keys(character.moves), ['still', 'jog', 'sprint', 'ball'], name);
    }
  });

  // Without one they'd do it standing there, and nothing else would notice
  test('every move has a pose in view/players/poses.js, and every pose a move', () => {
    assert.deepEqual(Object.keys(POSES).sort(), Object.keys(moves).sort());
  });
  test('every celebration has a pose in PARTIES', () => {
    assert.deepEqual(Object.keys(PARTIES).sort(), [...SOLO, ...DUO].sort());
  });
  test('view/players/poses.js only mentions characters that exist', () => {
    for (const name of [...Object.keys(DIVES), ...Object.keys(PROPS)]) {
      assert(ITEMS[name], `there is no character called ${name}`);
    }
  });
});

describe('playing all of them', () => {
  const LONGEST = 3.5 * 60; // ticks
  const played = new Set();
  const effects = {}; // what happens in the first second, by character and speed

  test('they all end, and survive a save halfway through', () => {
    const copy = newSim();
    let busyFor = 0;
    playMoves(newSim, (sim, { item, way, reply }, tick) => {
      const where = `${item || 'nobody'}, ${way}, someone who ${reply}`;
      const [me] = sim.players;
      busyFor = tick && me.state === 'act' ? busyFor + 1 : 0;
      assert(busyFor < LONGEST, `${where}: ${me.act?.kind} never ends`);

      const acts = sim.players.map((player) => player.act?.kind);
      for (const act of acts.filter(Boolean)) {
        assert(moves[act], `${where}: ${act} isn't in MOVES`);
        played.add(act);
      }
      if (tick < 60) {
        const mine = sim.events.filter((event) => event.by === me.id);
        const seen = (effects[`${item} ${way}`] ??= new Set());
        mine.forEach((event) => seen.add(event.type));
      }
      if (tick % 5 === 0) {
        copy.load(JSON.parse(JSON.stringify(sim.save())));
        const loaded = copy.players.map((player) => player.act?.kind);
        assert.deepEqual(loaded, acts, `${where}: the move should survive a save`);
      }
    });
  });

  test('every move gets played', () => {
    const unused = Object.keys(moves).filter((name) => !played.has(name));
    assert.deepEqual(unused, [], 'add a case for these to tests/script.js');
  });

  test("each character's moves do something that bare hands don't", () => {
    for (const item of Object.keys(ITEMS)) {
      for (const way of ['still', 'jog', 'sprint', 'ball']) {
        const usual = effects[`null ${way}`];
        const isDifferent = [...effects[`${item} ${way}`]].some((type) => !usual.has(type));
        assert(isDifferent, `${item}'s ${way} move does nothing of its own`);
      }
    }
  });
});
