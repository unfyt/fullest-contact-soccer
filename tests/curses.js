// For tuning: how much does each curse or perk swing a match? Bots play with one rule on one team the whole
// time, half the time on each side, and this prints the share of goals the helped team scores. 50% is no help
// at all. Usage: node tests/curses.js [rule, or none] [minutes]
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { TWISTS } from '../sim/twists.js';
await RAPIER.init();

// helped, other
const [id = 'none', minutes = 30] = process.argv.slice(2);
const s = createSim(RAPIER);
const goals = [0, 0];
for (const helped of [0, 1]) {
  const team = TWISTS[id]?.for === 'us' ? helped : 1 - helped;
  const start = () => {
    s.newMatch();
    s.twists = id === 'none' ? [] : [{ id, team }];
    s.load(s.save());
  };
  start();
  for (let i = 0; i < minutes * 1800; i++) {
    s.step();
    for (const e of s.events.splice(0)) {
      if (e.type === 'goal') {
        goals[e.team === helped ? 0 : 1]++;
      }
    }
    if (s.phase === 'pick' || s.phase === 'over') {
      start();
    }
  }
}
const n = goals[0] + goals[1];
const share = goals[0] / n;
console.log(
  `${id.padEnd(6)} helped team scores ${(share * 100).toFixed(0)}% (give or take ${(100 * Math.sqrt((share * (1 - share)) / n)).toFixed(0)}), ${n} goals, ${(n / minutes).toFixed(1)} a minute`,
);
