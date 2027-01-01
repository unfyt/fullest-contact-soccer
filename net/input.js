// What someone is pressing, packed small enough to send ten ticks of it at once: [x, z, buttons], then way if
// they're dodging, or way, to and pow if their kick has a direction. No browser code.
import { KICK, clamp } from '../sim/rules.js';

// Each button has a bit of its own
const KICKING = 1;
const FIRE = 2;
const VOTE = 4 | 8; // which twist, 0 to 3
const VOTE_SHIFT = 2;
const DODGE = 16;
const DROP = 32;
const AIMED = 64;
const PRESSES = KICKING | FIRE | DODGE | DROP | AIMED;

const round = (value) => Math.round(value * 100) / 100;

export function pack(input) {
  const { x, z, kick, fire, vote, dodge, drop, way, to, pow } = input;
  const aimed = to !== undefined;
  const buttons =
    (kick ? KICKING : 0) |
    (fire ? FIRE : 0) |
    ((vote || 0) << VOTE_SHIFT) |
    (dodge ? DODGE : 0) |
    (drop ? DROP : 0) |
    (aimed ? AIMED : 0);
  const packed = [round(x), round(z), buttons];
  if (aimed) {
    packed.push(round(way || 0), round(to), round(pow ?? KICK.tap));
  } else if (dodge) {
    packed.push(round(way));
  }
  return packed;
}

// It came from someone else's browser, so anything could be in it
export function unpack([x, z, buttons, way, to, pow]) {
  const input = {
    x: clamp(+x || 0, -1, 1),
    z: clamp(+z || 0, -1, 1),
    kick: !!(buttons & KICKING),
    fire: !!(buttons & FIRE),
    vote: (buttons & VOTE) >> VOTE_SHIFT,
    dodge: !!(buttons & DODGE),
    drop: !!(buttons & DROP),
  };
  if (buttons & DODGE) {
    input.way = +way || 0;
  }
  if (buttons & AIMED) {
    input.to = +to || 0;
    input.pow = clamp(+pow || 0, 0, 1);
  }
  return input;
}

// Two ticks of input as one, without losing a press
export function fold(earlier, later) {
  const [x, z, buttons] = later;
  const both = buttons | (earlier[2] & PRESSES);
  const way = buttons & DODGE ? later[3] : earlier[3];
  const [, , , , to, pow] = buttons & AIMED ? later : earlier;
  if (both & AIMED) {
    return [x, z, both, way ?? 0, to, pow];
  }
  return both & DODGE ? [x, z, both, way] : [x, z, both];
}
