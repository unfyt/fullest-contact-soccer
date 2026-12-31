// For tuning: how much does each curse or perk swing a match? Bots play with one rule on one team the whole
// time, half the time on each side, and this prints the share of goals the helped team scores. 50% is no help
// at all. Usage: node tests/curses.js [rule, or none] [minutes]
import { TWISTS } from '../sim/twists.js';
import { newSim } from './duel.js';
import { shareOf } from './share.js';

const [rule = 'none', minutes = 30] = process.argv.slice(2);
const HALF = (minutes / 2) * 60 * 60; // ticks

const sim = newSim();
let helpedGoals = 0;
let goals = 0;
for (const helped of [0, 1]) {
  const isPerk = TWISTS[rule]?.for === 'us';
  const team = isPerk ? helped : 1 - helped;
  const start = () => {
    sim.newMatch();
    sim.twists = rule === 'none' ? [] : [{ id: rule, team }];
    sim.load(sim.save());
  };
  start();
  for (let tick = 0; tick < HALF; tick++) {
    sim.step();
    for (const event of sim.events.splice(0)) {
      if (event.type === 'goal') {
        goals++;
        helpedGoals += event.team === helped;
      }
    }
    if (sim.phase === 'pick' || sim.phase === 'over') {
      start();
    }
  }
}
const perMinute = (goals / minutes).toFixed(1);
console.log(
  `${rule.padEnd(6)} helped team scores ${shareOf(helpedGoals, goals)}, ${goals} goals, ${perMinute} a minute`,
);
