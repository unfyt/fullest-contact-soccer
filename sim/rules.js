// Numbers and small maths shared by the whole sim. The view reads these too.

export const PITCH = { w: 22, l: 34, goalW: 7, goalH: 3, goalD: 2.6 };
// crowd: how many times more often than usual it joins in. 0 is never
export const DEFAULTS = {
  speed: 8,
  sprint: 1.45,
  shove: 14,
  down: 1.2,
  sway: 1,
  bots: 1,
  bounce: 0.65,
  stamina: 2.2,
  freeze: 0,
  cast: 0,
  crowd: 1,
};
// JOG: stick length for a full jog; 1 is a sprint
export const BALL_R = 0.42;
export const STEP = 1 / 60;
export const JOG = 0.7;
// goals to win a round, rounds to win the night, seconds to pick a twist
export const ROUND = 3;
export const NIGHT = 3;
export const PICK_TIME = 10;
// health, seconds without a hit before it comes back, and how much a second
export const HP = 100;
export const HEAL_WAIT = 3;
export const HEAL = 12;
// seconds before breath comes back, seconds to refill, and what a tackle and a missed swing take
export const REST = 0.6;
export const CATCH = 3;
export const TACKLE_COST = 0.25;
export const MISS_COST = 0.2;
// Dodges, by speed: a short hop from standing, a quick step from a jog, a roll out of a sprint. Hits pass
// through you for the first part (safe) of either.
export const DODGE = {
  hop: { dur: 0.2, speed: 8, cost: 0.25, safe: 0.9 },
  step: { dur: 0.18, speed: 13, cost: 0.35, safe: 0.8 },
  roll: { dur: 0.42, speed: 12.5, cost: 0.45, safe: 0.65 },
};
// Nobody used to catch a breakaway. Behind the ball when the other team has it, you're up to this much
// faster, fading to nothing between far and near metres from them: it gets you close, not the tackle. And
// running with the ball is a little slower than without.
export const CHASE = { boost: 0.3, near: 2, far: 4 };
export const WITH_BALL = 0.95;
// once you've run out, how much breath you need back before you can sprint or dodge
export const SECOND_WIND = 0.35;
// what any dodge costs with the ball. You need the breath before you go, so it's one, then a wait
export const BALL_DODGE = 0.75;
// The dive: a crouch everyone can see (ready), then the leap (dur). Miss, and you're on your face for a while
// (whiff). slip: how long after starting any dodge a dive goes straight through you, so you needn't time it
// to the frame.
export const DIVE = { ready: 0.18, dur: 0.44, pace: 1.2, wide: 1.1, whiff: 0.95, slip: 0.4, cost: 0.15 };
export const GET_UP = 0.92; // what each press leaves of your time on the floor
// After a goal: how long it lasts, how long a celebration takes, when the scorer starts one if they haven't,
// and how close a teammate gets roped in. Their order is saved, so add to the end. Poses are in
// view/players/poses.js
export const OPENING = 1.7; // before the first kickoff, while the camera has a look around
export const GOAL_TIME = 3.4;
export const PARTY = { time: 2.2, after: 0.8, near: 5 };
export const SOLO = ['fish', 'slide', 'spin', 'robot'];
export const DUO = ['bump', 'row', 'five'];
// 0 up: alone. 20 up: with a teammate. 30 up: you're the teammate
export const partyOf = (n) => (n < 20 ? SOLO[n] : DUO[n % 10]);
// Kicking: letting go of Kick sends the ball where you're aiming. soft to hard is what a flick can do, tap is
// a plain press (0 to 1 between them). Hold for longer than wait and it charges, slowing you to pace, until
// it's a cannon at full. snap is how far off (radians) your aim can be and still find your teammate, if
// they're between near and far. firm: from this strength up, the goal wins when both are in line.
export const KICK = {
  soft: 11,
  hard: 27,
  held: 30,
  cannon: 36,
  tap: 0.6,
  wait: 0.15,
  full: 0.75,
  pace: 0.45,
  snap: 0.3,
  near: 2,
  far: 18,
  firm: 0.5,
};
export const STUCK = 4; // seconds the ball can sit still before it's dropped back in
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
export const TOSS = 0.7; // seconds to hold its icon to throw your character away
// With the ball, Fire is one move at any speed. Without a character it's a barge: a crouch (ready), then a
// charge. Dodge it from as far off as close, and they fumble the ball.
export const BARGE = { ready: 0.28, dur: 0.32, speed: 13, wide: 1.3, close: 2.1, cost: 0.6 };
// counted all night, for the awards
export const STATS = ['hits', 'kos', 'floored', 'missed', 'tripped', 'goals'];
export const STAND_Y = 0.9;
export const G = 22;
export const DRAG = 0.45;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const turn = (a, b, k) => a + clamp(wrap(b - a), -k, k);
export const mix = (a, b, k) => a + (b - a) * k;

// Where the crosshair is on the body. u is sideways from the middle, v is height off the ground, in metres
export const zoneAt = (u, v) => {
  const a = Math.abs(u);
  return v > 1.32 && v < 2 && a < 0.33
    ? 'head'
    : v > 0.6 && v <= 1.32 && a < 0.5
      ? 'body'
      : v > 0 && v <= 0.6 && a < 0.38
        ? 'leg'
        : 'miss';
};

// An angle as a direction along the floor, 1 metre long
export const heading = (angle) => ({ dx: Math.sin(angle), dz: Math.cos(angle) });
export const ZERO = { x: 0, y: 0, z: 0 };
