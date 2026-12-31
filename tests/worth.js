// For tuning: how much is each character worth? Bots play with no crates, and one player on one team is given
// the character again a few seconds after running out, half the time on each side. Prints the share of goals
// that team scores. 50% is no help at all. Usage: node tests/worth.js [character, fan, or none] [minutes]
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { ITEMS } from '../sim/items.js';
await RAPIER.init();

const [id = 'none', minutes = 60] = process.argv.slice(2);
const AGAIN = 6;
const s = createSim(RAPIER);
const goals = [0, 0];
const count = {};
const on = [0, 0, 0];
let worn = 0;
let ticks = 0;
for (const team of [0, 1]) {
  s.newMatch();
  let wait = 0;
  for (let i = 0; i < minutes * 1800; i++) {
    const p = s.players[team * 2 + ((i / 3600) & 1)];
    s.itemT = s.prankT = 999;
    s.items = [];
    if (ITEMS[id] && !p.item && p.state === 'up' && (wait += 1 / 60) > AGAIN) {
      p.item = id;
      p.ammo = ITEMS[id].ammo;
      wait = 0;
    }
    // not a character: always one fan on, called by nobody
    if (id === 'fan' && !s.fans.some((f) => f.team === team) && s.phase === 'play' && (wait += 1 / 60) > 1) {
      wait = 0;
      s.fans.push({ team, k: 0, by: p.id, now: 0, x: 13, z: 0, vx: 0, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 });
    }
    ticks++;
    on[s.fans.filter((f) => f.team === team && f.now === 1).length]++;
    worn += !!p.item;
    s.step();
    for (const e of s.events.splice(0)) {
      const k = e.type === 'hit' ? 'hit ' + e.kind : e.kind === 'fan' ? 'fan kick' : e.type;
      count[k] = (count[k] || 0) + 1;
      if (e.type === 'goal') {
        goals[e.team === team ? 0 : 1]++;
      }
    }
    if (s.phase === 'pick' || s.phase === 'over') {
      s.newMatch();
    }
  }
}
const n = goals[0] + goals[1];
const share = goals[0] / n;
const per = (k) => +((count[k] || 0) / minutes).toFixed(2);
console.log(
  `${id.padEnd(9)} their team scores ${(share * 100).toFixed(0)}% (give or take ${(100 * Math.sqrt((share * (1 - share)) / n)).toFixed(0)}), ${(n / minutes).toFixed(1)} goals a minute, worn ${((100 * worn) / ticks).toFixed(0)}% of the time`,
);
if (['coach', 'fan'].includes(id)) {
  console.log(
    '  a minute:',
    Object.fromEntries(
      ['fan kick', 'sub', 'smack', 'punt', 'hit lap', 'hit bonk', 'sorry', 'fanout'].map((k) => [k, per(k)]),
    ),
    `one fan on ${((100 * on[1]) / ticks).toFixed(0)}% of the time, two ${((100 * on[2]) / ticks).toFixed(0)}%`,
  );
}
