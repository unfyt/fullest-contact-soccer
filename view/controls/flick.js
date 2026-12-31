// How hard a flick was, from where the thumb was and when. No browser code, so tests/flick.test.js can try any
// phone's touch rate. Pixels in a page come out close to the same physical size on every phone, so the same
// flick reads about the same on all of them.
const RECENT = 180; // ms before letting go that are worth looking at
const STRETCH = 25; // ms to measure over, at least
const MOVED = 14; // pixels that count as aiming
const PULLED_AWAY = 0.3; // px per ms. Faster than this at the end is a flick, not a drag

// px per ms: a gentle flick and a proper one, until the tutorial has measured yours
export const RANGE = { soft: 0.45, hard: 1.8 };

const between = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// path: [{x, y, t}] from touching down to letting go. Gives you
//   x, y    which way it was aimed
//   aimed   false if it hardly moved
//   speed   the fastest it went just before letting go, in px per ms
//   held    ms from touching down to letting go
export function readFlick(path) {
  const first = path[0];
  const end = path.at(-1);
  const recent = path.filter((point) => end.t - point.t <= RECENT);
  let speed = fastest(recent);
  const wasShort = recent[0] === first;
  if (wasShort) {
    speed = Math.max(speed, between(first, end) / Math.max(STRETCH, end.t - first.t));
  }
  // A flick after a hold goes where it went, wherever the thumb had drifted to
  const isFlick = speed > PULLED_AWAY && between(recent[0], end) >= MOVED;
  const from = isFlick ? recent[0] : first;
  return {
    x: end.x - from.x,
    y: end.y - from.y,
    aimed: between(from, end) >= MOVED,
    speed,
    held: end.t - first.t,
  };
}

function fastest(points) {
  let speed = 0;
  points.forEach((start, i) => {
    for (const end of points.slice(i + 1)) {
      const time = end.t - start.t;
      if (time >= STRETCH) {
        speed = Math.max(speed, between(start, end) / time);
      }
    }
  });
  return speed;
}

// 0 for the softest, 1 for the hardest
export const strength = (speed, { soft, hard } = RANGE) =>
  Math.max(0, Math.min(1, (speed - soft) / (hard - soft)));

// Your own range from one gentle flick and one hard one, with a little room at both ends. Null if they were
// too alike to tell apart
export function fitRange(gentle, hardest) {
  const canTell = gentle > 0.1 && hardest > gentle * 1.5;
  if (!canTell) {
    return null;
  }
  const soft = Math.min(1.2, gentle * 1.1);
  const hard = Math.min(4, hardest * 0.85);
  return hard > soft + 0.25 ? { soft, hard } : null;
}
