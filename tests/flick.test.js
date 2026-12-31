// The same flick should be the same kick on any phone, whatever its touch rate.
import assert from 'node:assert/strict';
import { RANGE, fitRange, readFlick, strength } from '../view/controls/flick.js';
import { average } from './duel.js';
import { describe, test } from './test.js';

const WAY = 0.7;
const START = { x: 100, y: 100 };

// A thumb that speeds up and slows down over a distance, as a phone would report it.
// perSecond: how often the phone looks. rest: how long it lay still first. late: when the phone first looked
function moveThumb({ pixels, ms, perSecond, rest = 0, late = 0 }) {
  const pointAt = (t) => {
    const share = Math.max(0, Math.min(1, (t - rest) / ms));
    const eased = share ** 3 * (10 - 15 * share + 6 * share * share);
    return {
      x: START.x + Math.cos(WAY) * pixels * eased,
      y: START.y + Math.sin(WAY) * pixels * eased,
      t,
    };
  };
  const points = [{ ...START, t: 0 }];
  for (let t = late; t < rest + ms; t += 1000 / perSecond) {
    if (t > rest) {
      points.push(pointAt(t));
    }
  }
  points.push(pointAt(rest + ms));
  return readFlick(points);
}

// One flick on lots of phones: four touch rates, each starting at eight moments, after three rests
function onEveryPhone(flick) {
  const read = [];
  for (const perSecond of [60, 90, 120, 240]) {
    for (let eighth = 0; eighth < 8; eighth++) {
      for (const rest of [0, 40, 400]) {
        const late = ((eighth / 8) * 1000) / perSecond;
        read.push(moveThumb({ ...flick, perSecond, rest, late }));
      }
    }
  }
  return read;
}
const FLICKS = {
  gentle: { pixels: 30, ms: 110 },
  medium: { pixels: 60, ms: 95 },
  hard: { pixels: 110, ms: 80 },
};
const powersOf = (name) => onEveryPhone(FLICKS[name]).map((read) => strength(read.speed));

describe('the same flick on every phone', () => {
  for (const name of Object.keys(FLICKS)) {
    test(`${name}: goes where it was flicked, about as hard`, () => {
      for (const read of onEveryPhone(FLICKS[name])) {
        assert(read.aimed);
        assert(Math.abs(Math.atan2(read.y, read.x) - WAY) < 0.05);
      }
      const powers = powersOf(name);
      const spread = Math.max(...powers) - Math.min(...powers);
      assert(spread < 0.3, `it came out ${spread} apart`);
    });
  }

  test('harder flicks are stronger', () => {
    const [gentle, medium, hard] = ['gentle', 'medium', 'hard'].map((name) => average(powersOf(name)));
    assert(gentle < 0.3, `gentle was ${gentle}`);
    assert(medium > gentle + 0.15, `medium was ${medium}, gentle ${gentle}`);
    assert(hard > 0.8, `hard was ${hard}`);
  });
});

test('a tap that wobbles is still a tap', () => {
  assert(!moveThumb({ pixels: 5, ms: 60, perSecond: 60 }).aimed);
});

test('dragged slowly to aim, it points where the thumb is and is not a flick', () => {
  const points = Array.from({ length: 60 }, (_, i) => ({ x: 100 + Math.min(i, 30), y: 100, t: i * 16 }));
  const read = readFlick(points);
  assert(read.aimed);
  assert(read.speed < 0.1);
  assert.equal(read.y, 0);
});

describe('fitting the range to your thumb', () => {
  test('both of your flicks land at the ends', () => {
    const mine = fitRange(0.9, 3);
    assert.equal(strength(0.9, mine), 0);
    assert.equal(strength(3, mine), 1);
    assert(strength(1.7, mine) < 0.6);
  });
  test('two that are alike change nothing', () => {
    assert.equal(fitRange(1, 1.2), null);
    assert.equal(strength(RANGE.hard), 1);
  });
});
