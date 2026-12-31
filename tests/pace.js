// For tuning: plays bot nights and prints how they unfold. Bots aren't people, so use it to compare, not to
// judge. Usage: node tests/pace.js [how many nights]
import { newSim } from './duel.js';

const nights = +(process.argv[2] ?? 12);
const LONGEST = 30 * 60 * 60; // ticks

const sim = newSim();
const lengths = []; // of each night, in minutes
const gaps = []; // between goals, in seconds
const counts = {}; // how often each hit happened
let ticks = 0;
let lastRounds = 0; // nights that went to one

for (let night = 0; night < nights; night++) {
  sim.newMatch();
  let tick = 0;
  let lastGoal = 0;
  while (sim.phase !== 'over' && tick < LONGEST) {
    sim.step();
    tick++;
    for (const event of sim.events.splice(0)) {
      const name = nameOf(event);
      if (name) {
        counts[name] = (counts[name] || 0) + 1;
      }
      if (event.type === 'goal') {
        gaps.push((tick - lastGoal) / 60);
        lastGoal = tick;
      }
    }
  }
  ticks += tick;
  lengths.push(tick / 60 / 60);
  lastRounds += sim.rounds.includes(2);
}

// What to count it as, or nothing
function nameOf({ type, kind, n }) {
  if (type === 'hit') {
    return kind;
  }
  if (type === 'stun') {
    return n < 0 ? 'hip shot' : `punch ${n + 1}`;
  }
  return ['pickup', 'aimshot'].includes(type) ? type : null;
}
const middleOf = (numbers) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1];

const shortest = Math.min(...lengths).toFixed(1);
const longest = Math.max(...lengths).toFixed(1);
console.log(
  `a night: ${middleOf(lengths).toFixed(1)} min (${shortest} to ${longest}),`,
  `a goal every ${middleOf(gaps).toFixed(0)}s, went to a last round: ${lastRounds} of ${nights}`,
);
const perMinute = Object.entries(counts)
  .sort(([, a], [, b]) => b - a)
  .map(([name, count]) => [name, +((count / ticks) * 60 * 60).toFixed(1)]);
console.log('per minute:', Object.fromEntries(perMinute));
