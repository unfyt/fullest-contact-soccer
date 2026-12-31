// The sim ticks 60 times a second and the screen may not, so this blends between ticks. Online, it also hides
// the host's corrections by gliding from where things were drawn to where they really are.
import { BALL_R } from '../../sim.js';
import { HAT } from '../../sim/characters/magician.js';
import { T, sim } from './setup.js';
import { ballMesh, chars } from '../players/characters.js';

const tv = new T.Vector3();
const bPrev = new T.Vector3(0, 1.5, 0);
const bCur = bPrev.clone();
const bq0 = new T.Quaternion();
const bq1 = new T.Quaternion();
export function capture() {
  bPrev.copy(bCur);
  bCur.copy(sim.ball.translation());
  bq0.copy(bq1);
  bq1.copy(sim.ball.rotation());
  if (bPrev.distanceTo(bCur) > 3) {
    bPrev.copy(bCur);
  }
  for (const c of chars) {
    c.prev.copy(c.cur);
    c.cur.copy(c.p.body.translation());
    if (c.prev.distanceTo(c.cur) > 3) {
      c.prev.copy(c.cur);
    }
    c.q0.copy(c.q1);
    c.q1.copy(c.p.body.rotation());
  }
}
capture();
capture();
const bOld = new T.Vector3();
const bErr = new T.Vector3();
const glide = (err, old, cur) => {
  err.add(old).sub(cur);
  if (err.length() > 5) {
    err.set(0, 0, 0);
  }
};
function shift(c, p, q) {
  c.prev.add(tv.copy(p).sub(c.old));
  c.cur.copy(p);
  glide(c.err, c.old, c.cur);
  if (!c.err.lengthSq()) {
    c.prev.copy(c.cur);
  }
  c.q0.copy(q);
  c.q1.copy(q);
}
function shiftBall() {
  const p = sim.ball.translation();
  bPrev.add(tv.copy(p).sub(bOld));
  bCur.copy(p);
  glide(bErr, bOld, bCur);
  if (!bErr.lengthSq()) {
    bPrev.copy(bCur);
  }
}

export function beforeCorrection() {
  for (const c of chars) {
    c.old = c.cur.clone();
  }
  bOld.copy(bCur);
}
export function afterCorrection() {
  for (const c of chars) {
    shift(c, c.p.body.translation(), c.p.body.rotation());
  }
  shiftBall();
}
// it's under the hat
export function placeBall(a, dt) {
  ballMesh.scale.setScalar(
    sim.owner?.act?.kind === 'hat' && sim.owner.act.t < HAT.hold ? 0.001 : sim.ballR / BALL_R,
  );
  bErr.multiplyScalar(Math.exp(-dt * 11));
  ballMesh.position.lerpVectors(bPrev, bCur, a).add(bErr);
  ballMesh.quaternion.slerpQuaternions(bq0, bq1, a);
}
