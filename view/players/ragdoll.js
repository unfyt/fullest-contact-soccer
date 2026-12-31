// Going limp when you're floored, and hats that fly off. Looks only: the body tumbles in the sim, and the limbs
// just hang off it.
import { T, rand } from '../base/setup.js';
import { scene } from '../base/scene.js';

const UP = new T.Vector3(0, 1, 0);
const DOWN = new T.Vector3(0, -1, 0);
const NECK = new T.Vector3(0, 0.66, 0);
const STEPS = 120; // a second
const DROP = 22 / (STEPS * STEPS); // how far something falls in one step, more each time
const DRAG = 0.985; // the part of its speed a limb keeps each step
const FLOOR = 0.1; // as low as a hand can get

const move = new T.Vector3(); // scratch
const anchor = new T.Vector3();

// ---------- Limbs ----------
// Each arm, each leg and the head is a weight on the end of a string
function strings(char) {
  const string = (joint, parent, at, length, rest) => ({ joint, parent, at, length, rest });
  return [
    ...char.arms.map((arm) => string(arm, char.top, arm.position, 0.62, DOWN)),
    ...char.legs.map((leg) => string(leg, char.body, leg.position, 0.52, DOWN)),
    { ...string(char.head, char.top, NECK, 0.4, UP), isHead: true },
  ];
}

export function flop(char, seconds) {
  char.root.updateMatrixWorld(true);
  char.rag ??= strings(char).map((string) => {
    const { joint, parent, at, length, rest } = string;
    move.copy(rest).applyQuaternion(joint.quaternion).multiplyScalar(length).add(at);
    const end = parent.localToWorld(move).clone();
    return { ...string, end, old: end.clone() }; // old: where it was a step ago, which gives its speed
  });
  const steps = Math.max(seconds > 0 ? 1 : 0, Math.round(seconds * STEPS));
  for (const string of char.rag) {
    string.parent.localToWorld(anchor.copy(string.at));
    for (let i = 0; i < steps; i++) {
      swing(string, anchor);
    }
    point(string);
  }
}

// Carry on, fall a bit, and stay on the end of the string
function swing({ end, old, length }, anchor) {
  move.copy(end).sub(old).multiplyScalar(DRAG);
  old.copy(end);
  end.add(move);
  end.y -= DROP;
  end.sub(anchor).setLength(length).add(anchor);
  if (end.y < FLOOR) {
    end.y = FLOOR;
    old.lerp(end, 0.4); // it drags
  }
}

// Turn the joint to where its weight ended up
function point({ joint, parent, at, rest, end, isHead }) {
  const way = parent.worldToLocal(move.copy(end)).sub(at).normalize();
  if (isHead) {
    way.lerp(UP, 0.45).normalize(); // necks don't bend that far
  }
  joint.quaternion.setFromUnitVectors(rest, way);
  if (isHead) {
    joint.position.copy(NECK).addScaledVector(way, 0.32);
  }
}

// ---------- Hats ----------
export function knockHat(char, dx, dz) {
  if (char.hatFly) {
    return;
  }
  char.hat.visible = true;
  scene.attach(char.hat);
  char.hatFly = {
    speed: new T.Vector3(dx * 5 + rand(-2, 2), 10, dz * 5 + rand(-2, 2)),
    spin: rand(8, 14),
  };
}

// Back on, if it's off
export function returnHat(char) {
  if (!char.hatFly) {
    return;
  }
  char.skull.add(char.hat);
  char.hat.position.set(0, 0, 0);
  char.hat.quaternion.identity();
  char.hat.scale.setScalar(1);
  char.hatFly = null;
}

export function flyHat(char, seconds) {
  if (!char.hatFly) {
    return;
  }
  if (char.player.state !== 'down') {
    returnHat(char);
    return;
  }
  const { hat, hatFly } = char;
  const { speed } = hatFly;
  speed.y -= 18 * seconds;
  hat.position.addScaledVector(speed, seconds);
  hat.rotation.x += hatFly.spin * seconds;
  hat.rotation.z += hatFly.spin * 0.6 * seconds;
  if (hat.position.y < 0.05) {
    // Bounce
    hat.position.y = 0.05;
    speed.multiplyScalar(0.5);
    speed.y = Math.abs(speed.y) * 0.6;
    hatFly.spin *= 0.5;
  }
}
