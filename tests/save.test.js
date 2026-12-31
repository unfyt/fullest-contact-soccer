// Saves a live match, loads it into another, and compares every field. A new field that nobody saved fails
// here, instead of showing up later as guests drifting or a broken takeover.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
await RAPIER.init();

// Left out of saves on purpose. Think before adding to these: is it really safe for a guest to have the wrong
// value? bot memory: only the host thinks for bots
const PLAYER_SKIP = new Set([
  'id',
  'team',
  'body',
  'col', // fixed for the whole match
  'think',
  'plan',
  'recv',
  'side',
  'aimFor',
  'home',
]);
const SIM_SKIP = new Set(['world', 'ball', 'players', 'tune', 'remote', 'practice', 'events', 'moves']);

const live = createSim(RAPIER);
const copy = createSim(RAPIER);
const used = new Set();
// Players become ids, and empty values match each other, so only real differences are left
const plain = (v) => {
  if (typeof v === 'number') {
    return Object.is(v, -0) ? 0 : v;
  }
  if (!v || typeof v === 'function') {
    return null;
  }
  if (typeof v !== 'object') {
    return v;
  }
  if (v.body) {
    return 'player ' + v.id;
  }
  if (v instanceof Set) {
    return v.size ? [...v].map(plain).sort() : null;
  }
  if (Array.isArray(v)) {
    return v.map(plain);
  }
  // zone is worked out again on load
  return Object.fromEntries(
    Object.entries(v)
      .map(([k, x]) => [k, x === false || k === 'zone' ? null : plain(x)])
      .filter(([, x]) => x !== null),
  );
};
const same = (a, b, key) => {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(key === 'face' ? Math.atan2(Math.sin(a - b), Math.cos(a - b)) : a - b) < 0.011;
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return a === b;
  }
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k], k));
};
const compare = (a, b, skip, where) => {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (skip.has(k) || typeof a[k] === 'function') {
      continue;
    }
    const x = plain(a[k]);
    const y = plain(b[k]);
    if (x && typeof x === 'object' ? Object.keys(x).length : x) {
      used.add(where + k);
    }
    assert(
      same(x, y, k),
      `${where}${k} is not saved and loaded: ${JSON.stringify(x)} became ${JSON.stringify(y)}. Add it to sim/snapshot.js`,
    );
  }
};

for (let i = 0; i < 60 * 60 * 5; i++) {
  // make sure the rarer things happen
  if (i % 1200 === 600) {
    const p = live.players[((i / 600) % 4) | 0];
    p.item = ['gun', 'luchador', 'magician', 'coach'][((i / 1200) % 4) | 0];
    p.ammo = 6;
    live.players[3].limp = 3;
  }
  if (i % 700 === 0) {
    live.shots.push({ x: 0, y: 1.05, z: 0, dx: 1, dz: 0, life: 0.55, by: live.players[0] });
  }
  if (i % 1200 > 620 && i % 1200 < 640) {
    for (const p of live.players) {
      p.hold = 0.3;
      p.gold = 1;
      p.wet = 0.5;
    }
  }
  if (i % 1500 === 200) {
    live.fans.push({
      team: 0,
      k: 0,
      by: 0,
      now: 0,
      x: 13,
      z: 1,
      vx: 0,
      vz: 0,
      sx: 1,
      t: 0,
      kick: 0,
      bump: 0,
    });
  }
  if (i % 1500 === 400) {
    live.owner = null;
    live.lob = { x: 3, z: 3, vx: 1, vz: 1, t: 0, by: 1 };
    const p = live.players[2];
    if (p.state === 'up') {
      p.state = 'down';
      p.off = 1.5;
      p.offX = 4;
      p.offZ = 2;
      p.col.setSensor(true);
    }
  }
  // Bots usually throw someone and line up a shot by themselves, but not in every match
  if (i % 1500 === 700) {
    const thrown = live.players[1];
    thrown.flung = 1;
    thrown.thrower = 2;
    const shooter = live.players.find((player) => player.state === 'up');
    if (shooter) {
      shooter.item = 'gun';
      shooter.ammo = 3;
      shooter.state = 'aim';
      shooter.aim = { v: live.players[(shooter.id + 2) % 4], t: 0, a: 1, b: 2, u: 0, h: 1, zone: 'miss' };
    }
  }
  if (i % 900 === 300) {
    live.send(((i / 900) % 3) | 0);
  }
  live.step();
  live.events.length = 0;
  if (live.phase === 'over') {
    live.newMatch();
  }
  if (i % 7) {
    continue;
  }
  copy.load(JSON.parse(JSON.stringify(live.save())));
  compare(live, copy, SIM_SKIP, '');
  live.players.forEach((p, k) => compare(p, copy.players[k], PLAYER_SKIP, 'player.'));
}
for (const k of [
  'fans',
  'lob',
  'player.off',
  'hot',
  'prank',
  'player.wet',
  'shots',
  'items',
  'owner',
  'player.roll',
  'player.gold',
  'player.flung',
  'player.thrower',
  'player.item',
  'player.act',
  'player.aim',
  'player.launch',
  'player.limp',
]) {
  assert(used.has(k), `the matches never used ${k}, so it wasn't really checked`);
}
console.log(`save ok: ${used.size} fields survive a save and load`);
