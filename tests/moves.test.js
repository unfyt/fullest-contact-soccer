// Every move in MOVES (sim/player.js) is filled in properly, gets played, ends, and survives being saved
// halfway through. A new character or move is covered as soon as it's in the lists.
import assert from 'node:assert/strict';
import { ITEMS } from '../sim/items.js';
import { DUO, SOLO } from '../sim/rules.js';
import { DIVES, PARTIES, POSES, PROPS } from '../view/players/poses.js';
import { newSim } from './duel.js';
import { playMoves, seeded } from './script.js';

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
const { moves } = newSim();
const copy = newSim();
const used = new Set();
const did = {};
for (const [kind, M] of Object.entries(moves)) {
  assert(M.tick, `${kind} needs a tick`);
  for (const [k, v] of Object.entries(M)) {
    assert.equal(typeof v, FIELDS[k] || 'nothing: there is no such field', `${kind}.${k}`);
  }
}
for (const [id, it] of Object.entries(ITEMS)) {
  assert.deepEqual(
    Object.keys(it.moves),
    ['still', 'jog', 'sprint', 'ball'],
    `${id} needs a name for each move`,
  );
}

// Without a pose they'd do the move standing there, and nothing else would notice
assert.deepEqual(
  Object.keys(POSES).sort(),
  Object.keys(moves).sort(),
  'every move needs a pose in view/players/poses.js, and every pose a move',
);
assert.deepEqual(
  Object.keys(PARTIES).sort(),
  [...SOLO, ...DUO].sort(),
  'every celebration needs a pose in PARTIES',
);
for (const id of [...Object.keys(DIVES), ...Object.keys(PROPS)]) {
  assert(ITEMS[id], `view/players/poses.js mentions ${id}, who isn't a character`);
}

Math.random = seeded(5);
let busy = 0;
playMoves(newSim, (s, c, i) => {
  const me = s.players[0];
  const where = `${c.item || 'nobody'}, ${c.way}, someone who ${c.them}`;
  busy = i && me.state === 'act' ? busy + 1 : 0;
  assert(busy < 60 * 3.5, `${where}: ${me.act?.kind} never ends`);
  for (const p of s.players) {
    if (p.act) {
      assert(moves[p.act.kind], `${where}: ${p.act.kind} isn't in MOVES`);
      used.add(p.act.kind);
    }
  }
  if (i < 60) {
    for (const e of s.events) {
      if (e.by === 0) {
        (did[`${c.item} ${c.way}`] ??= new Set()).add(e.type);
      }
    }
  }
  if (i % 5) {
    return;
  }
  copy.load(JSON.parse(JSON.stringify(s.save())));
  assert.deepEqual(
    copy.players.map((p) => p.act?.kind),
    s.players.map((p) => p.act?.kind),
    `${where}: the move should survive a save`,
  );
});
const unused = Object.keys(moves).filter((k) => !used.has(k));
assert.deepEqual(unused, [], 'these moves were never played: add a case to tests/script.js');
// A character has to change something: each of their moves should do what bare hands don't
for (const id of Object.keys(ITEMS)) {
  for (const way of ['still', 'jog', 'sprint', 'ball']) {
    assert(
      [...(did[`${id} ${way}`] || [])].some((e) => !did[`null ${way}`].has(e)),
      `${id}'s ${way} move does nothing of its own`,
    );
  }
}
console.log(`moves ok: ${used.size} kinds, ${Object.keys(ITEMS).length} characters`);
