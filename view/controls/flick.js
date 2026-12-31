// How hard a flick was, from where the thumb was and when. No browser code, so tests/flick.test.js can try
// any phone's touch rate. Pixels in a page come out close to the same physical size on every phone, so the
// same flick reads about the same on all of them.
// ms worth looking at, the shortest stretch to measure over, and how far (px) counts as aiming
const RECENT = 180;
const STRETCH = 25;
const MOVED = 14;
// px per ms: a gentle flick and a proper one, until the tutorial has measured yours
export const RANGE = { soft: 0.45, hard: 1.8 };
const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// pts: [{x, y, t}] from touching down to letting go. Which way it was aimed, and the fastest it went just
// before letting go
export function readFlick(pts) {
  const first = pts[0];
  const end = pts.at(-1);
  const late = pts.filter((p) => end.t - p.t <= RECENT);
  let speed = 0;
  for (let i = 0; i < late.length; i++) {
    for (let j = i + 1; j < late.length; j++) {
      if (late[j].t - late[i].t >= STRETCH) {
        speed = Math.max(speed, far(late[i], late[j]) / (late[j].t - late[i].t));
      }
    }
  }
  // all over quicker than that
  if (late[0] === first) {
    speed = Math.max(speed, far(first, end) / Math.max(STRETCH, end.t - first.t));
  }
  // a flick after a hold goes where it went, wherever the thumb had drifted to
  const from = speed > 0.3 && far(late[0], end) >= MOVED ? late[0] : first;
  return {
    x: end.x - from.x,
    y: end.y - from.y,
    aimed: far(from, end) >= MOVED,
    speed,
    held: end.t - first.t,
  };
}
export const strength = (speed, { soft, hard } = RANGE) =>
  Math.max(0, Math.min(1, (speed - soft) / (hard - soft)));
// Your own range from one gentle flick and one hard one, with a little room at both ends. Null if they were
// too alike to tell apart
export function fitRange(soft, hard) {
  if (!(soft > 0.1) || !(hard > soft * 1.5)) {
    return null;
  }
  const lo = Math.min(1.2, soft * 1.1);
  const hi = Math.min(4, hard * 0.85);
  return hi > lo + 0.25 ? { soft: lo, hard: hi } : null;
}
