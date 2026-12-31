// Everything about a player that isn't a pose: the sleeves and the hem blowing about, the head going in and out
// of the collar like a tortoise, the eyes, and whatever flaps on a costume.
import { T, app } from '../base/setup.js';
import { EYES, REST } from './body.js';
import { POSES } from './poses.js';

const DOWN = new T.Vector3(0, -1, 0);
const GONE = 0.001; // a size too small to see. At 0 it can't be drawn at all
const wind = new T.Vector3(); // scratch
const armTurn = new T.Quaternion();
const cuffTurn = new T.Quaternion();

// The most of the way to somewhere it can get in this time. Higher is quicker
const within = (seconds, quickness) => Math.min(1, seconds * quickness);

// how: what animateChar already knows about them this frame
//   down    on the floor
//   ready   in the crouch before a dive
//   scared  someone's diving or aiming at them
//   hit     frozen by a hit
//   run     how fast they're going, 0 to 1
export function updateLoose(char, seconds, how) {
  const { player } = char;
  char.downT = how.down ? char.downT + seconds : 0;
  const flat = how.down && char.downT > 0.28 && char.root.position.y < 1;
  const peeking = player.t > 0 && player.t < 0.35 && char.downT > 0.6; // about to get up
  const now = { ...how, flat, peeking, kind: player.act?.kind };
  tuckHead(char, seconds, now);
  moveSleeves(char, seconds, now);
  swingHem(char, seconds, now);
  stare(char, eyesFor(char, now), eyeLift(now));
  flapCostume(char, seconds, now);
}

// ---------- The head ----------
// How far into the collar, 0 to 1. Knocked out, it's gone. Scared, only the eyes show
function tuckFor({ flat, peeking, kind, ready, scared }) {
  if (flat) {
    return peeking ? 0.45 : 1;
  }
  if (kind === 'roll') {
    return 0.9;
  }
  if (kind === 'hop') {
    return 0.45;
  }
  if (ready) {
    return 0.3;
  }
  return scared ? 0.22 : 0;
}

// On a spring, so getting up, it pops out too far and settles
function tuckHead(char, seconds, now) {
  const step = Math.min(seconds, 0.033);
  if (now.hit) {
    char.tuckV = 0;
  } else {
    char.tuckV += ((tuckFor(now) - char.tuck) * 260 - char.tuckV * 17) * step;
    char.tuck = Math.max(-0.45, Math.min(1.08, char.tuck + char.tuckV * step));
  }
  const tucked = Math.max(0, char.tuck);
  char.skull.position.y = -0.46 * char.tuck;
  char.skull.scale.setScalar(REST.skull * (1 - 0.12 * tucked));
  // The legs go in a little too
  const pull = now.flat || now.kind === 'roll' ? tucked : 0;
  for (const leg of char.legs) {
    leg.position.y = REST.hip + pull * 0.07;
  }
  if (now.flat) {
    char.root.position.y += 0.1 * pull;
  }
}

// ---------- Sleeves and fists ----------
// [how big, how far out of the sleeve]
function fistsFor({ player }, { down, kind }) {
  if (down) {
    return [0.9, -0.05];
  }
  if (POSES[kind]?.fists) {
    return POSES[kind].fists;
  }
  const aboutToSwing = player.tell > 0 && player.sprint < 0.5;
  return aboutToSwing ? [1.6, 0.12] : [1, 0];
}

function moveSleeves(char, seconds, now) {
  const { player, fists, cuffs } = char;
  const { down, kind } = now;
  const [size, out] = fistsFor(char, now);
  const hasFists = POSES[kind]?.fists && kind !== 'dive';
  const stiff = !down && (hasFists || player.state === 'aim' || player.tell > 0);
  const isHaymaker = kind === 'punch' && player.act.n === 2;

  char.arms.forEach((arm, i) => {
    const otherHand = kind === 'punch' && Math.min(player.act.n, 1) !== i;
    const wantedSize = otherHand ? 1 : size * (isHaymaker ? 1.4 : 1);
    const wantedOut = otherHand ? 0 : out;
    const fist = fists[i];
    // Quick to grow, slow to shrink
    const quickness = within(seconds, wantedSize > fist.scale.x ? 22 : 9);
    fist.scale.setScalar(fist.scale.x + (wantedSize - fist.scale.x) * quickness);
    fist.position.y += (REST.fist - wantedOut - fist.position.y) * quickness;

    // Crisp while a move needs them, otherwise blown back by the run and pulled down
    if (stiff) {
      cuffs[i].quaternion.slerp(cuffTurn.identity(), within(seconds, 22));
    } else {
      cuffTurn.setFromUnitVectors(DOWN, hangOf(arm, player.body.linvel()));
      cuffs[i].quaternion.slerp(cuffTurn, within(seconds, 14));
    }
  });
}

// Which way a sleeve hangs, as the arm sees it
function hangOf(arm, speed) {
  arm.getWorldQuaternion(armTurn);
  wind.set(0, -1, 0).applyQuaternion(armTurn);
  wind.x -= speed.x * 0.07;
  wind.y -= 0.45 + speed.y * 0.05;
  wind.z -= speed.z * 0.07;
  wind.applyQuaternion(armTurn.invert()).normalize();
  wind.y = Math.min(wind.y, -0.25);
  return wind.normalize();
}

// ---------- The hem ----------
// It swings behind a run, bounces with each step, and opens like a parachute in the air
function swingHem(char, seconds, { down, flat, ready, run, kind }) {
  const { hem, phase, player } = char;
  const quickness = within(seconds, 22);
  const ease = (values, axis, to) => {
    values[axis] += (to - values[axis]) * quickness;
  };
  const inTheAir = (down && !flat) || (kind === 'dive' && !ready);
  const bounce = Math.abs(Math.cos(phase)) * 0.04 * run;
  let width = 1;
  if (inTheAir) {
    width = 1.1;
  } else if (ready) {
    width = 1.12;
  }
  ease(hem.rotation, 'x', down ? 0 : run * 0.12 + player.sprint * 0.12);
  ease(hem.rotation, 'z', down ? 0 : Math.sin(phase) * 0.1 * run);
  ease(hem.position, 'z', -0.05 * run);
  ease(hem.position, 'y', ready ? 0.02 : REST.hem + bounce);
  ease(hem.scale, 'x', width);
  ease(hem.scale, 'z', width);
}

// ---------- Eyes ----------
function eyesFor({ player, wearing }, { down, peeking, ready, scared, kind }) {
  if (wearing === 'blindfold' && !player.item) {
    return 'none';
  }
  if (down) {
    return peeking ? 'wide' : 'cross';
  }
  if (player.state === 'stun' || (player.stop > 0 && !kind)) {
    return 'shut';
  }
  const chargingIn = player.tell > 0 && player.sprint > 0.5;
  if (ready || scared || player.state === 'held' || kind === 'dive' || chargingIn) {
    return 'wide';
  }
  // Not all at the same time
  return (app.time + player.id * 1.1) % 3.9 < 0.12 ? 'blink' : 'eyes';
}

// How far the brows go up
function eyeLift({ ready, scared, kind }) {
  if (ready || scared) {
    return 0.04;
  }
  return kind === 'punch' ? -0.03 : 0;
}

// Only one pair of eyes at a time: the others shrink to nothing. look is a name from EYES, 'blink' or 'none'
export function stare(char, look, lift) {
  const masked = char.player.item === 'luchador' && !app.preview;
  const out = masked ? 0.4 : 0.35; // a mask pushes them out a little
  for (const name of EYES) {
    char.looks[name].scale.setScalar(name === look ? 1 : GONE);
    char.looks[name].position.z = out;
  }
  if (look === 'blink') {
    char.looks.eyes.scale.set(1, 0.12, 1);
  }
  char.brows.position.y = REST.brows[1] + lift;
  char.brows.position.z = out;
  char.brows.scale.setScalar(look === 'cross' ? GONE : 1);
}

// ---------- Costumes ----------
// A cape or a coat tail. See flap in items.js
function flapCostume({ kit, player }, seconds, { down, run }) {
  const costume = kit.find(({ id }) => id === player.item);
  if (!costume) {
    return;
  }
  const speed = player.body.linvel();
  const blown = Math.min(1.1, Math.hypot(speed.x, speed.z) * 0.085);
  const flutter = Math.sin(app.time * 17) * 0.05 * run;
  const lifted = down ? 0.1 : 0.06 + blown + flutter;
  for (const garment of costume.parts) {
    for (const flap of garment.children) {
      if (flap.name === 'flap') {
        flap.rotation.x += (lifted - flap.rotation.x) * within(seconds, 22);
      }
    }
  }
}

// Everything back where it hangs with nobody moving
export function hangStill(char) {
  char.tuck = 0;
  char.tuckV = 0;
  char.skull.position.y = 0;
  char.hem.rotation.set(0, 0, 0);
  char.hem.position.set(0, REST.hem, 0);
  char.hem.scale.setScalar(1);
  char.cuffs.forEach((cuff, i) => {
    cuff.quaternion.identity();
    cuff.position.y = REST.elbow;
    char.fists[i].scale.setScalar(1);
    char.fists[i].position.y = REST.fist;
  });
  for (const leg of char.legs) {
    leg.position.y = REST.hip;
  }
}
