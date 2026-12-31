// Saves a live match, loads it into another, and compares every field. A new field that nobody saved fails
// here, instead of showing up later as guests drifting or a broken takeover.
import assert from 'node:assert/strict';
import { ITEM_IDS } from '../sim/items.js';
import { newSim } from './duel.js';
import { test } from './test.js';

// ---------- What isn't saved, on purpose ----------
// Think before adding to these: is it really safe for a guest to have the wrong value?
const FIXED = ['id', 'team', 'body', 'col']; // the same for the whole match
const BOT_MEMORY = ['think', 'plan', 'recv', 'side', 'aimFor', 'home']; // only the host thinks for bots
const NOT_SAVED = {
  player: new Set([...FIXED, ...BOT_MEMORY]),
  sim: new Set(['world', 'ball', 'players', 'tune', 'remote', 'practice', 'events', 'moves']),
};

// ---------- Fields that have to come up, or they weren't really checked ----------
const MUST_COME_UP = [
  'fans',
  'lob',
  'hot',
  'prank',
  'shots',
  'items',
  'owner',
  'player.off',
  'player.wet',
  'player.roll',
  'player.gold',
  'player.flung',
  'player.thrower',
  'player.item',
  'player.act',
  'player.aim',
  'player.launch',
  'player.limp',
];

test('every field survives a save and load', () => {
  const live = newSim();
  const copy = newSim();
  const cameUp = new Set();
  for (let tick = 0; tick < 5 * 60 * 60; tick++) {
    makeRareThingsHappen(live, tick);
    live.step();
    live.events.length = 0;
    if (live.phase === 'over') {
      live.newMatch();
    }
    if (tick % 7 === 0) {
      copy.load(JSON.parse(JSON.stringify(live.save())));
      compare(live, copy, '', NOT_SAVED.sim, cameUp);
      live.players.forEach((player, i) => {
        compare(player, copy.players[i], 'player.', NOT_SAVED.player, cameUp);
      });
    }
  }
  const neverCameUp = MUST_COME_UP.filter((field) => !cameUp.has(field));
  assert.deepEqual(neverCameUp, [], "the matches never used these, so they weren't checked");
});

// Bots do most of this by themselves, but not in every match
function makeRareThingsHappen(sim, tick) {
  const [, thrown, foe, foesMate] = sim.players;
  if (tick % 1200 === 600) {
    const player = sim.players[Math.floor(tick / 600) % 4];
    player.item = ITEM_IDS[Math.floor(tick / 1200) % ITEM_IDS.length];
    player.ammo = 6;
    foesMate.limp = 3;
  }
  if (tick % 1200 > 620 && tick % 1200 < 640) {
    for (const player of sim.players) {
      player.hold = 0.3;
      player.gold = 1;
      player.wet = 0.5;
    }
  }
  if (tick % 700 === 0) {
    sim.shots.push({ x: 0, y: 1.05, z: 0, dx: 1, dz: 0, life: 0.55, by: sim.players[0] });
  }
  if (tick % 900 === 300) {
    sim.send(Math.floor(tick / 900) % 3);
  }
  if (tick % 1500 === 200) {
    const standing = { vx: 0, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 };
    sim.fans.push({ team: 0, k: 0, by: 0, now: 0, x: 13, z: 1, ...standing });
  }
  if (tick % 1500 === 400) {
    puntTheBall(sim);
    sendIntoStands(foe);
  }
  if (tick % 1500 === 700) {
    thrown.flung = 1;
    thrown.thrower = 2;
    aimAtSomeone(sim);
  }
}
function puntTheBall(sim) {
  sim.owner = null;
  sim.lob = { x: 3, z: 3, vx: 1, vz: 1, t: 0, by: 1 };
}
function sendIntoStands(player) {
  if (player.state === 'up') {
    player.state = 'down';
    player.off = 1.5;
    player.offX = 4;
    player.offZ = 2;
    player.col.setSensor(true);
  }
}
function aimAtSomeone(sim) {
  const shooter = sim.players.find((player) => player.state === 'up');
  if (shooter) {
    shooter.item = 'gun';
    shooter.ammo = 3;
    shooter.state = 'aim';
    const target = sim.players[(shooter.id + 2) % 4];
    shooter.aim = { v: target, t: 0, a: 1, b: 2, u: 0, h: 1, zone: 'miss' };
  }
}

// ---------- Comparing ----------
function compare(original, loaded, prefix, notSaved, cameUp) {
  for (const field of new Set([...Object.keys(original), ...Object.keys(loaded)])) {
    if (notSaved.has(field) || typeof original[field] === 'function') {
      continue;
    }
    const before = simplify(original[field]);
    const after = simplify(loaded[field]);
    if (!isEmpty(before)) {
      cameUp.add(prefix + field);
    }
    assert(
      isSame(before, after, field),
      `${prefix}${field} is not saved and loaded: ${JSON.stringify(before)} became ${JSON.stringify(after)}. Add it to sim/snapshot.js`,
    );
  }
}
const isEmpty = (value) => (value && typeof value === 'object' ? !Object.keys(value).length : !value);

// Players become ids, and empty values match each other, so only real differences are left
function simplify(value) {
  if (typeof value === 'number') {
    return value + 0; // -0 is 0
  }
  if (!value || typeof value === 'function') {
    return null;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value.body) {
    return 'player ' + value.id;
  }
  if (value instanceof Set) {
    return value.size ? [...value].map(simplify).sort() : null;
  }
  if (Array.isArray(value)) {
    return value.map(simplify);
  }
  const fields = Object.entries(value)
    .filter(([name]) => name !== 'zone') // worked out again on load
    .map(([name, inside]) => [name, inside === false ? null : simplify(inside)])
    .filter(([, inside]) => inside !== null);
  return Object.fromEntries(fields);
}

// Saves are rounded, so numbers only have to be close
const CLOSE = 0.011;
function isSame(a, b, field) {
  if (typeof a === 'number' && typeof b === 'number') {
    const apart = field === 'face' ? Math.atan2(Math.sin(a - b), Math.cos(a - b)) : a - b;
    return Math.abs(apart) < CLOSE;
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return a === b;
  }
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...names].every((name) => isSame(a[name], b[name], name));
}
