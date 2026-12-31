// Slow phones: does the game back off in time, and only when it helps?
import assert from 'node:assert/strict';
import { createEaser } from '../view/base/ease.js';
import { test } from './test.js';

const SHARPEST = 2;

// frameRate(seconds, sharpness): how fast this phone draws at that moment
function usePhone(frameRate, seconds) {
  const ease = createEaser(SHARPEST);
  const phone = { lite: false, ratio: SHARPEST, liteAt: 0, softAt: 0, changes: 0 };
  let now = 0;
  while (now < seconds) {
    const frame = 1 / frameRate(now, phone.ratio);
    now += frame;
    const change = ease(frame);
    if (!change) {
      continue;
    }
    phone.changes++;
    Object.assign(phone, change);
    phone.liteAt ||= now;
    if (phone.ratio < SHARPEST) {
      phone.softAt ||= now;
    }
  }
  return phone;
}

test('a fast phone keeps everything', () => {
  assert.equal(usePhone(() => 60, 120).changes, 0);
});

test('and so does one with the odd hitch', () => {
  const hitches = (now) => (now % 5 < 0.15 ? 12 : 60);
  assert.equal(usePhone(hitches, 120).changes, 0);
});

test('one slow goal is enough to drop the extras, and then some sharpness', () => {
  const slowGoal = (now, ratio) => {
    const isGoal = now > 10 && now < 12;
    if (!isGoal) {
      return 60;
    }
    return ratio < SHARPEST ? 40 : 17;
  };
  const { liteAt, softAt } = usePhone(slowGoal, 14);
  assert(liteAt > 10 && liteAt < 11.2, `it dropped the extras at ${liteAt} s`);
  assert(softAt && softAt < 12.5, `it got less sharp at ${softAt} s`);
});

test('saving power at 30 a second, it stays sharp, because blurring is no help', () => {
  const { lite, ratio, changes } = usePhone(() => 30, 60);
  assert(lite);
  assert.equal(ratio, SHARPEST);
  assert(changes <= 5);
});

test('saving power, and slow at goals as well, it still gets help', () => {
  const slowGoals = (now, ratio) => {
    const isGoal = now > 30 && now % 10 < 2;
    return isGoal && ratio >= 1.7 ? 16 : 30;
  };
  const { ratio } = usePhone(slowGoals, 60);
  assert(ratio < 1.7 && ratio >= 1, `it ended up at ${ratio}`);
});

test('a hopeless one ends up at the lightest', () => {
  assert.equal(usePhone(() => 15, 120).ratio, 1);
});
