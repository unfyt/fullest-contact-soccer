// The sim ticks 60 times a second and the screen may not, so this blends between ticks. Online, it also hides
// the host's corrections by gliding from where things were drawn to where they really are.
//
// Everything that moves remembers where it was a tick ago and where it is now (prev and cur, and q0 and q1 for
// which way it's turned), and how far off it's still being drawn after a correction (err).
import { BALL_R } from '../../sim.js';
import { HAT } from '../../sim/characters/magician.js';
import { T, sim } from './setup.js';
import { ballMesh } from '../players/ball.js';
import { chars } from '../players/characters.js';

const TOO_FAR = 3; // metres in a tick. Any more and it was put there, so don't slide it across
const TOO_WRONG = 5; // metres. A correction bigger than this just jumps
const GLIDE = 11; // how quickly the ball closes the gap after a correction
const HIDDEN = 0.001; // a size too small to see. At 0 it can't be drawn at all

const kickoff = new T.Vector3(0, 1.5, 0);
const ball = {
  prev: kickoff.clone(),
  cur: kickoff.clone(),
  q0: new T.Quaternion(),
  q1: new T.Quaternion(),
  old: new T.Vector3(), // where it was before a correction
  err: new T.Vector3(),
};
const moved = new T.Vector3(); // scratch

// ---------- After every tick ----------
export function capture() {
  remember(ball, sim.ball);
  for (const char of chars) {
    remember(char, char.player.body);
  }
}

function remember(thing, body) {
  thing.prev.copy(thing.cur);
  thing.cur.copy(body.translation());
  if (thing.prev.distanceTo(thing.cur) > TOO_FAR) {
    thing.prev.copy(thing.cur);
  }
  thing.q0.copy(thing.q1);
  thing.q1.copy(body.rotation());
}

// Twice, so there's a tick before this one to blend from
capture();
capture();

// ---------- Around a correction ----------
export function beforeCorrection() {
  for (const char of chars) {
    char.old = char.cur.clone();
  }
  ball.old.copy(ball.cur);
}

export function afterCorrection() {
  for (const char of chars) {
    const { body } = char.player;
    correct(char, body.translation());
    char.q0.copy(body.rotation());
    char.q1.copy(body.rotation());
  }
  correct(ball, sim.ball.translation());
}

// Move it to where it really is, and keep the difference to glide over
function correct(thing, position) {
  thing.prev.add(moved.copy(position).sub(thing.old));
  thing.cur.copy(position);
  thing.err.add(thing.old).sub(thing.cur);
  if (thing.err.length() > TOO_WRONG) {
    thing.err.set(0, 0, 0);
  }
  if (!thing.err.lengthSq()) {
    thing.prev.copy(thing.cur);
  }
}

// ---------- Every frame ----------
// between: how far we are from the last tick to the next, 0 to 1. Players are placed by animateChar in
// view/players/characters.js
export function placeBall(between, seconds) {
  const move = sim.owner?.act;
  const underTheHat = move?.kind === 'hat' && move.t < HAT.hold;
  ballMesh.scale.setScalar(underTheHat ? HIDDEN : sim.ballR / BALL_R);
  ball.err.multiplyScalar(Math.exp(-seconds * GLIDE));
  ballMesh.position.lerpVectors(ball.prev, ball.cur, between).add(ball.err);
  ballMesh.quaternion.slerpQuaternions(ball.q0, ball.q1, between);
}
