// Numbers and small maths shared by the whole sim. The view reads these too.
//
// Distances are in metres, times in seconds, and angles in radians.

// ---------- The court and the ball ----------
export const PITCH = { w: 22, l: 34, goalW: 7, goalH: 3, goalD: 2.6 };
export const BALL_R = 0.42;
export const DRAG = 0.45; // how quickly a rolling ball slows down
export const G = 22; // gravity
export const STAND_Y = 0.9; // how high the middle of someone standing is
export const STUCK = 4; // seconds the ball can sit still before it's dropped back in

// ---------- Time ----------
export const STEP = 1 / 60; // one tick
export const OPENING = 1.7; // before the first kickoff, while the camera has a look around
export const GOAL_TIME = 3.4; // after a goal
export const PICK_TIME = 10; // to pick a twist
export const ROUND = 3; // goals to win a round
export const NIGHT = 3; // rounds to win the night

// ---------- Settings ----------
// The sliders in the dev menu start here
export const DEFAULTS = {
  speed: 8,
  sprint: 1.45, // how many times faster than that a sprint is
  shove: 14, // how hard hits are
  down: 1.2, // seconds on the floor
  sway: 1, // how fast the crosshair moves
  bots: 1, // how good they are
  bounce: 0.65,
  stamina: 2.2, // seconds of sprinting
  freeze: 0, // 1: bots stand still
  cast: 0, // people are always this character, counting from 1. 0 is off
  crowd: 1, // how many times more often than usual it joins in. 0 is never
};

// ---------- Running ----------
export const JOG = 0.7; // stick length for a full jog; 1 is a sprint
// Nobody used to catch a breakaway. Behind the ball when the other team has it, you're up to this much
// faster, fading to nothing between far and near metres from them: it gets you close, not the tackle. And
// running with the ball is a little slower than without.
export const CHASE = { boost: 0.3, near: 2, far: 4 };
export const WITH_BALL = 0.95;

// ---------- Breath ----------
export const REST = 0.6; // seconds before it starts coming back
export const CATCH = 3; // seconds to get all of it back
export const TACKLE_COST = 0.25;
export const MISS_COST = 0.2;
export const SECOND_WIND = 0.35; // once you've run out, how much you need before you can sprint or dodge
// What any dodge costs with the ball. You need the breath before you go, so it's one, then a wait
export const BALL_DODGE = 0.75;

// ---------- Moves ----------
// Dodges, by speed: a short hop from standing, a quick step from a jog, a roll out of a sprint. Hits pass
// through you for the first part (safe) of any of them.
export const DODGE = {
  hop: { dur: 0.2, speed: 8, cost: 0.25, safe: 0.9 },
  step: { dur: 0.18, speed: 13, cost: 0.35, safe: 0.8 },
  roll: { dur: 0.42, speed: 12.5, cost: 0.45, safe: 0.65 },
};
// The dive: a crouch everyone can see (ready), then the leap (dur). Miss, and you're on your face for a while
// (whiff). slip: how long after starting any dodge a dive goes straight through you, so you needn't time it
// to the frame.
export const DIVE = { ready: 0.18, dur: 0.44, pace: 1.2, wide: 1.1, whiff: 0.95, slip: 0.4, cost: 0.15 };
// With the ball, Fire is one move at any speed. Without a character it's a barge: a crouch (ready), then a
// charge. Dodge it from as far off as close, and they fumble the ball.
export const BARGE = { ready: 0.28, dur: 0.32, speed: 13, wide: 1.3, close: 2.1, cost: 0.6 };
export const GET_UP = 0.92; // what each press leaves of your time on the floor
export const TOSS = 0.7; // seconds to hold its icon to throw your character away
// Letting go of Kick sends the ball where you're aiming
export const KICK = {
  // How fast it goes
  soft: 11, // the gentlest flick
  hard: 27, // the hardest flick
  held: 30, // charged, but not all the way
  cannon: 36, // charged all the way
  // How hard a flick is, 0 to 1
  tap: 0.6, // a plain press
  firm: 0.5, // from here up, the goal wins when it's in line with your teammate
  // Holding it
  wait: 0.15, // seconds before it starts to charge
  full: 0.75, // seconds until it's a cannon
  pace: 0.45, // how much of your speed you keep meanwhile
  // Finding your teammate
  snap: 0.3, // how far off your aim can be
  near: 2, // how close and how far they can be
  far: 18,
};

// ---------- Getting hurt ----------
export const HP = 100;
export const HEAL_WAIT = 3; // seconds without a hit before it comes back
export const HEAL = 12; // how much comes back a second
export const DAMAGE = {
  punch: [12, 14, 30],
  shot: 15,
  leg: 30,
  tackle: 45,
  barge: 35,
  body: 60,
  cannon: 60,
  head: HP,
  reversal: 45,
  dodgeball: 35,
  throw: 40,
  swap: 5,
  quake: 10,
  dragged: 35,
  bowled: 30,
};
// Where the crosshair is on the body: sideways from the middle, and height off the ground
export function zoneAt(sideways, height) {
  const off = Math.abs(sideways);
  if (height > 1.32 && height < 2 && off < 0.33) {
    return 'head';
  }
  if (height > 0.6 && height <= 1.32 && off < 0.5) {
    return 'body';
  }
  if (height > 0 && height <= 0.6 && off < 0.38) {
    return 'leg';
  }
  return 'miss';
}

// ---------- Celebrating ----------
// time: how long one takes. after: when the scorer starts one if they haven't. near: how close a teammate
// gets roped in
export const PARTY = { time: 2.2, after: 0.8, near: 5 };
// Their order is saved, so add to the end. Poses are in view/players/poses.js
export const SOLO = ['fish', 'slide', 'spin', 'robot'];
export const DUO = ['bump', 'row', 'five'];
// 0 up: alone. 20 up: with a teammate. 30 up: you're the teammate
export const partyOf = (which) => (which < 20 ? SOLO[which] : DUO[which % 10]);

// Counted all night, for the awards
export const STATS = ['hits', 'kos', 'floored', 'missed', 'tripped', 'goals'];

// ---------- Small maths ----------
export const ZERO = { x: 0, y: 0, z: 0 };
export const clamp = (value, least, most) => Math.max(least, Math.min(most, value));
// Part of the way from one number to another: 0 is from, 1 is to
export const mix = (from, to, part) => from + (to - from) * part;
// The same angle, between half a turn left and half a turn right
export const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
// Turn toward an angle the short way round, but no more than most
export const turn = (from, to, most) => from + clamp(wrap(to - from), -most, most);
// An angle as a direction along the floor, 1 metre long
export const heading = (angle) => ({ dx: Math.sin(angle), dz: Math.cos(angle) });
