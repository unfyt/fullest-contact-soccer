// Decides when a slow device should lose something: the extras first, then sharpness in steps. No browser
// code, so tests/ease.test.js can play any phone at it. Give it each frame's length in seconds. It returns
// what to change, or null.
export function createEaser(sharp) {
  let ratio = sharp;
  let lite = false;
  let budget = 0.024;
  let slow = 0;
  let rest = 1;
  let done = false;
  return (raw) => {
    // just loaded, or just changed something: let it settle
    if (rest > 0) {
      rest -= raw;
      return null;
    }
    if (done) {
      return null;
    }
    // Very slow frames count for more, because a goal or a scrap is over in two seconds and has to be caught
    // while it lasts
    slow =
      raw > budget
        ? slow + (raw > budget * 1.35 ? 2 : 1) + (raw > budget * 2 ? 1 : 0)
        : Math.max(0, slow - 0.5);
    if (slow < 30) {
      return null;
    }
    slow = 0;
    rest = 0.4;
    if (!lite) {
      lite = true;
    } else if (ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
    }
    // Less sharpness didn't help, so pixels weren't the problem: most likely the phone is saving power and
    // only allows 30 frames a second. Give the sharpness back, but keep watching for it dropping below that.
    else if (budget < 0.04) {
      budget = 0.042;
      ratio = sharp;
    } else {
      done = true;
    }
    return { lite, ratio };
  };
}
