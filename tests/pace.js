// For tuning: plays bot nights and prints how they unfold. Bots aren't people, so use it to compare, not to
// judge. Usage: node tests/pace.js [how many nights]
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
await RAPIER.init();

const nights = +(process.argv[2] ?? 12);
const s = createSim(RAPIER);
const secs = [];
const gaps = [];
const rounds = [];
const count = {};
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
let ticks = 0;
for (let i = 0; i < nights; i++) {
  s.newMatch();
  let t = 0;
  let last = 0;
  while (s.phase !== 'over' && t < 60 * 1800) {
    s.step();
    t++;
    for (const e of s.events.splice(0)) {
      const k =
        e.type === 'hit'
          ? e.kind
          : e.type === 'stun'
            ? e.n < 0
              ? 'hip shot'
              : 'punch ' + (e.n + 1)
            : ['pickup', 'aimshot'].includes(e.type)
              ? e.type
              : null;
      if (k) {
        count[k] = (count[k] || 0) + 1;
      }
      if (e.type === 'goal') {
        gaps.push((t - last) / 60);
        last = t;
      }
    }
  }
  ticks += t;
  secs.push(t / 60);
  rounds.push(s.rounds.join('-'));
}
console.log(
  `a night: ${(mid(secs) / 60).toFixed(1)} min (${(Math.min(...secs) / 60).toFixed(1)} to ${(Math.max(...secs) / 60).toFixed(1)}), a goal every ${mid(gaps).toFixed(0)}s, went to a last round: ${rounds.filter((r) => /2/.test(r)).length} of ${nights}`,
);
console.log(
  'per minute:',
  Object.fromEntries(
    Object.entries(count)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, +((v / ticks) * 3600).toFixed(1)]),
  ),
);
