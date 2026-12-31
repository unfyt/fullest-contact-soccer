// Slow phones: does the game back off in time, and only when it helps?
import assert from 'node:assert/strict';
import { createEaser } from '../view/base/ease.js';

// fps(t, ratio): how fast this phone draws at that moment
function phone(fps, seconds, sharp = 2) {
  const ease = createEaser(sharp);
  const s = { lite: false, ratio: sharp, liteAt: 0, softAt: 0, changes: 0 };
  for (let t = 0; t < seconds;) {
    const raw = 1 / fps(t, s);
    t += raw;
    const r = ease(raw);
    if (r) {
      s.changes++;
      Object.assign(s, r);
      if (!s.liteAt) {
        s.liteAt = t;
      }
      if (!s.softAt && s.ratio < sharp) {
        s.softAt = t;
      }
    }
  }
  return s;
}
const fine = phone(() => 60, 120);
assert.equal(fine.changes, 0, 'a fast phone keeps everything');
assert.equal(phone((t) => (t % 5 < 0.15 ? 12 : 60), 120).changes, 0, 'and so does one with the odd hitch');
const busy = phone((t, s) => (t > 10 && t < 12 ? (s.ratio < 2 ? 40 : 17) : 60), 14);
assert(busy.liteAt > 10 && busy.liteAt < 11.2, 'one slow goal should be enough to drop the extras');
assert(busy.softAt && busy.softAt < 12.5, 'and then some sharpness');
const saving = phone(() => 30, 60);
assert(saving.lite);
assert.equal(saving.ratio, 2, 'capped at 30, blurring it is no help');
assert(saving.changes <= 5);
const both = phone((t, s) => (t > 30 && t % 10 < 2 ? (s.ratio < 1.7 ? 30 : 16) : 30), 60);
assert(both.ratio < 1.7, 'capped at 30 and dropping below it still gets help');
assert(both.ratio >= 1);
assert.equal(phone(() => 15, 120).ratio, 1, 'a hopeless one ends up at the lightest');
console.log('ease ok: fast, hitching, busy, power-saving and hopeless phones');
