// Plays 20 simulated minutes of bots against bots, then checks saving, loading and every move.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { MAX_LOOT } from '../sim/items.js';
await RAPIER.init();

const MINUTES = 20;
const live = createSim(RAPIER);
const copy = createSim(RAPIER);
copy.remote = true;
const goals = [0, 0];
const counts = {};
let mostLoot = 0;
let idle = 0;
let longestIdle = 0;
let biggestSave = 0;

for (let i = 0; i < 60 * 60 * MINUTES; i++) {
  // rare, so make sure there are some
  if (i % 2400 === 600) {
    const p = live.players.find((p) => p.item);
    if (p) {
      p.item = 'magician';
      p.ammo = 5;
    }
  }
  live.step();
  for (const e of live.events.splice(0)) {
    counts[e.type] = (counts[e.type] || 0) + 1;
    if (e.type === 'goal') {
      goals[e.team]++;
    }
  }
  if (live.phase === 'over') {
    live.newMatch();
  }

  for (const p of live.players) {
    const q = p.body.translation();
    assert(
      Math.abs(q.x) < (p.off ? 12.5 : 12) && Math.abs(q.z) < 21 && q.y > 0 && q.y < 14,
      `player ${p.id} left the arena: ${JSON.stringify(q)}`,
    );
  }
  if (!live.twists.some((t) => t.id === 'armed')) {
    mostLoot = Math.max(mostLoot, live.items.length + live.players.filter((p) => p.item || p.roll).length);
  }
  const v = live.ball.linvel();
  idle = live.phase === 'play' && Math.hypot(v.x, v.z) < 0.3 ? idle + 1 : 0;
  longestIdle = Math.max(longestIdle, idle);
  // load() this to see what happened
  if (idle === 60 * 8) {
    console.log('the ball is stuck:', JSON.stringify(live.save()));
  }

  if (i % 600 === 300) {
    const save = JSON.stringify(live.save());
    biggestSave = Math.max(biggestSave, save.length);
    copy.load(JSON.parse(save));
    live.players.forEach((p, k) => {
      const a = p.body.translation();
      const b = copy.players[k].body.translation();
      assert(
        Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01 && p.state === copy.players[k].state,
        'a loaded match should equal the saved one',
      );
    });
    copy.step();
    copy.events.length = 0;
  }
}
assert(goals[0] + goals[1] > MINUTES, 'bots should score more than once a minute');
assert(longestIdle < 60 * 10, 'the ball should not get stuck');
// Some moves only come up once or twice in that time, so play on until each has been seen
const EVERY = [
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
const missing = () => EVERY.filter((k) => !counts[k]);
for (let i = 0; i < 60 * 60 * 120 && missing().length; i++) {
  if (live.phase === 'over') {
    live.newMatch();
  }
  live.step();
  for (const e of live.events.splice(0)) {
    counts[e.type] = (counts[e.type] || 0) + 1;
  }
}
assert.deepEqual(missing(), [], 'bots never did these');
assert(mostLoot <= MAX_LOOT, `${mostLoot} crates and characters in play at once`);
assert(biggestSave < 2000, 'a save has to stay small, because it is sent about 28 times a second');
console.log(
  `sim ok: ${MINUTES} min, goals ${goals.join('-')}, longest still ball ${(longestIdle / 60).toFixed(1)}s, biggest save ${biggestSave} bytes`,
);

// Every button at every speed, from a set position
const EXPECT = {
  kick: { still: 'shot', jog: 'shot', sprint: 'shot' },
  fire: { still: 'aimshot', jog: 'shot', sprint: 'dive' },
};
for (const btn of ['kick', 'fire']) {
  for (const [gait, stick] of [
    ['still', 0],
    ['jog', 0.7],
    ['sprint', 1],
  ]) {
    const s = createSim(RAPIER);
    const p = s.players[0];
    p.human = true;
    s.practice = true;
    s.tune.cast = 1;
    s.newMatch();
    s.players[1].human = true;
    while (s.phase !== 'play') {
      s.step();
    }
    p.body.setTranslation({ x: 2, y: 0.9, z: 12 }, true);
    s.ball.setTranslation(btn === 'kick' ? { x: 2, y: 0.42, z: 11 } : { x: 9, y: 0.42, z: 14 }, true);
    s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 40; i++) {
      p.input = { x: 0, z: -stick };
      s.step();
    }
    s.events.length = 0;
    for (let i = 0; i < 90; i++) {
      p.input = { x: 0, z: i < 3 ? -stick : 0, [btn]: gait === 'still' && btn === 'fire' ? i < 50 : i < 2 };
      s.step();
    }
    const seen = s.events.filter((e) => e.by === 0).map((e) => (e.type === 'kick' ? e.kind : e.type));
    assert(
      seen.includes(EXPECT[btn][gait]),
      `${btn} while ${gait}: expected ${EXPECT[btn][gait]}, saw ${seen}`,
    );
  }
}
console.log('moves ok');
