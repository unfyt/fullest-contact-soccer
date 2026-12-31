// Decides when a slow device should lose something: the extras first, then sharpness in steps. No browser
// code, so tests/ease.test.js can play any phone at it.
const FAST = 0.024; // seconds. A frame longer than this is slow
const POWER_SAVING = 0.042; // the same, for a phone that only allows 30 frames a second
const ENOUGH = 30; // how much slowness it takes to change something
const SETTLE = { loading: 1, change: 0.4 }; // seconds to wait after each before judging again
const LESS_SHARP = 0.35;

// sharp: how many of the screen's pixels we draw for each one on the page. Give what it returns each frame's
// length in seconds, and you get back what to change, { lite, ratio }, or null.
export function createEaser(sharp) {
  let ratio = sharp;
  let lite = false; // without the extras
  let budget = FAST;
  let slowness = 0;
  let settling = SETTLE.loading;
  let givenUp = false;

  function giveSomethingUp() {
    if (!lite) {
      lite = true;
    } else if (ratio > 1) {
      ratio = Math.max(1, ratio - LESS_SHARP);
    } else if (budget < POWER_SAVING) {
      // Less sharpness didn't help, so pixels weren't the problem: most likely the phone is saving power and
      // only allows 30 frames a second. Give the sharpness back, but keep watching for it dropping below
      // that.
      budget = POWER_SAVING;
      ratio = sharp;
    } else {
      givenUp = true;
    }
  }

  return (seconds) => {
    if (settling > 0) {
      settling -= seconds;
      return null;
    }
    if (givenUp) {
      return null;
    }
    const slow = howSlow(seconds, budget);
    slowness = slow ? slowness + slow : Math.max(0, slowness - 0.5);
    if (slowness < ENOUGH) {
      return null;
    }
    slowness = 0;
    settling = SETTLE.change;
    giveSomethingUp();
    return { lite, ratio };
  };
}

// Very slow frames count for more, because a goal or a scrap is over in two seconds and has to be caught
// while it lasts
function howSlow(seconds, budget) {
  if (seconds > budget * 2) {
    return 3;
  }
  if (seconds > budget * 1.35) {
    return 2;
  }
  return seconds > budget ? 1 : 0;
}
