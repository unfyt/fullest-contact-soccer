// The same flick should be the same kick on any phone, whatever its touch rate.
import assert from 'node:assert/strict';
import { RANGE, fitRange, readFlick, strength } from '../view/controls/flick.js';

// A thumb speeding up and slowing down over dist px in ms, sampled hz times a second, after resting for a while
function thumb(dist, ms, hz, { rest = 0, offset = 0, way = 0.7 } = {}) {
  const pts = [{ x: 100, y: 100, t: 0 }];
  const at = (t) => {
    const u = Math.max(0, Math.min(1, (t - rest) / ms));
    const s = u * u * u * (10 - 15 * u + 6 * u * u);
    return { x: 100 + Math.cos(way) * dist * s, y: 100 + Math.sin(way) * dist * s, t };
  };
  for (let t = offset; t < rest + ms; t += 1000 / hz) {
    if (t > rest) {
      pts.push(at(t));
    }
  }
  pts.push(at(rest + ms));
  return readFlick(pts);
}
const FLICKS = { gentle: [30, 110], medium: [60, 95], hard: [110, 80] };
const power = {};
let spread = 0;
for (const [name, [d, ms]] of Object.entries(FLICKS)) {
  const all = [];
  for (const hz of [60, 90, 120, 240]) {
    for (let k = 0; k < 8; k++) {
      for (const rest of [0, 40, 400]) {
        const f = thumb(d, ms, hz, { rest, offset: ((k / 8) * 1000) / hz });
        assert(f.aimed);
        assert(Math.abs(Math.atan2(f.y, f.x) - 0.7) < 0.05, 'and it goes where it was flicked');
        all.push(strength(f.speed));
      }
    }
  }
  power[name] = all.reduce((a, b) => a + b) / all.length;
  spread = Math.max(spread, Math.max(...all) - Math.min(...all));
}
assert(power.gentle < 0.3 && power.medium > power.gentle + 0.15 && power.hard > 0.8, JSON.stringify(power));
assert(spread < 0.3, `the same flick came out ${spread.toFixed(2)} apart`);
assert(!thumb(5, 60, 60).aimed, 'a tap that wobbles is still a tap');
{
  // Held and dragged slowly to aim: it points where the thumb is, and isn't a flick
  const pts = Array.from({ length: 60 }, (_, i) => ({ x: 100 + Math.min(i, 30), y: 100, t: i * 16 }));
  const f = readFlick(pts);
  assert(f.aimed && f.speed < 0.1 && f.y === 0);
}
{
  // Your own range: both of your flicks land near the ends. Two flicks that are alike change nothing
  const mine = fitRange(0.9, 3);
  assert(strength(0.9, mine) === 0 && strength(3, mine) === 1 && strength(1.7, mine) < 0.6);
  assert.equal(fitRange(1, 1.2), null);
  assert(strength(RANGE.hard) === 1);
}
console.log(
  `flick ok: gentle ${power.gentle.toFixed(2)}, medium ${power.medium.toFixed(2)}, hard ${power.hard.toFixed(2)}, at most ${spread.toFixed(2)} apart between phones`,
);
