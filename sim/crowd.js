// The crowd joining in, about once a round: a banana peel, a spilled drink, or somebody's dog. One at a time,
// and always seen coming. Moving and slipping run for guests too, because it's all in the save. Only the host
// decides when one turns up.
//
// sim.prank is the one that's out now, or null:
//   kind     which one: its position in PRANKS
//   x, z     where it is, and vx, vz how it's moving
//   sx, sz   where it came from
//   t        its age in seconds. For the dog, since it last got the ball
//   by       who punched the peel last, or -1
//   has      for the dog: CHASING, CARRYING or LEAVING
import { DODGE, PITCH, STEP, clamp, heading } from './rules.js';

export const PRANKS = ['peel', 'drink', 'dog']; // saved as positions, so add to the end
const PEEL = 0;
const DRINK = 1;
const DOG = 2;
// What the dog is up to
const CHASING = 0;
const CARRYING = 1;
const LEAVING = 2;

// The lists have a number for each of PRANKS
export const PRANK = {
  odds: [0.5, 0.25, 0.25],
  first: 14, // seconds before the first one
  every: [22, 18], // seconds between them: at least this, and up to this much more
  practice: 7, // seconds between them when you're messing around
  fly: 1.1, // seconds in the air, with a shadow under it
  lasts: [14, 16, 0], // seconds it stays on the floor
  reach: [1, 1.6, 0], // how wide it is
  swat: 16, // how fast a punched peel goes
  wet: 0.9, // seconds your shoes stay wet
  dog: {
    chase: 10.4, // how fast it runs for the ball
    run: 8.6, // and away with it
    hold: 5, // seconds it keeps the ball
    tired: 7, // seconds before it gives up
    tug: 0.95, // how close it has to get
  },
};
const HALF_W = PITCH.w / 2;
const HALF_L = PITCH.l / 2;

// How long it stays on the floor. Only one can be out at a time, so with the crowd turned up it clears sooner
// to make room
export const lasting = (kind, tune) => Math.max(4, PRANK.lasts[kind] / Math.max(1, tune.crowd));

export function createCrowd(sim, kit) {
  const { players, ball, tune } = sim;
  const { at, flat, emit, rnd, knock } = kit;

  // ---------- Sending one ----------
  // kind is for tests and trying things out. Without it, it's drawn
  function send(kind = -1) {
    const drawn = drawKind(rnd());
    const which = kind < 0 ? drawn : kind;
    const side = rnd() < 0.5 ? -1 : 1;
    const spot = nearTheAction();
    const from = {
      x: side * (HALF_W + 3),
      z: clamp(spot.z + (rnd() - 0.5) * 6, -HALF_L + 2, HALF_L - 2),
    };
    const start = which === DOG ? from : spot; // the dog runs in, and the others are thrown
    sim.prank = {
      kind: which,
      x: start.x,
      z: start.z,
      vx: 0,
      vz: 0,
      sx: from.x,
      sz: from.z,
      t: 0,
      by: -1,
      has: CHASING,
    };
    emit('prank', { x: from.x, y: 1, z: from.z }, { kind: which });
  }

  function drawKind(roll) {
    let left = roll;
    for (const [kind, chance] of PRANK.odds.entries()) {
      left -= chance;
      if (left < 0) {
        return kind;
      }
    }
    return PEEL;
  }

  // Close to the ball, and never on top of someone
  function nearTheAction() {
    const position = ball.translation();
    let spot;
    for (let tries = 0; tries < 12; tries++) {
      spot = {
        x: clamp(position.x + (rnd() - 0.5) * 11, -HALF_W + 2, HALF_W - 2),
        z: clamp(position.z + (rnd() - 0.5) * 13, -HALF_L + 4, HALF_L - 4),
      };
      if (players.every((player) => flat(at(player), spot) > 2.5)) {
        break;
      }
    }
    return spot;
  }

  // ---------- Every tick ----------
  function updateCrowd() {
    const { prank } = sim;
    if (!prank) {
      waitForNext();
      return;
    }
    prank.t += STEP;
    if (prank.kind === DOG) {
      updateDog(prank);
      return;
    }
    const inTheAir = prank.t < PRANK.fly;
    if (inTheAir) {
      return;
    }
    if (prank.t > PRANK.fly + lasting(prank.kind, tune)) {
      sim.prank = null;
    } else if (prank.kind === DRINK) {
      updateDrink(prank);
    } else {
      updatePeel(prank);
    }
  }

  function waitForNext() {
    if (sim.remote || sim.phase !== 'play') {
      return;
    }
    sim.prankT -= STEP * tune.crowd;
    if (sim.prankT > 0 || !tune.crowd) {
      return;
    }
    send();
    const [least, more] = PRANK.every;
    sim.prankT = sim.practice ? PRANK.practice : least + rnd() * more;
  }

  // Can this trip them? Not in the middle of a dodge, with the same grace as against a dive, and not while
  // diving
  function hasFeetDown(player) {
    if (player.slip > 0) {
      return false;
    }
    const offTheFloor = player.act && (DODGE[player.act.kind] || player.act.kind === 'dive');
    return player.state === 'up' || (player.state === 'act' && !offTheFloor);
  }

  // ---------- The banana peel ----------
  function updatePeel(prank) {
    const sliding = slidePeel(prank);
    for (const player of players) {
      const clear = player.id === prank.by || !hasFeetDown(player);
      if (clear || flat(at(player), prank) > PRANK.reach[PEEL]) {
        continue;
      }
      if (slipOnPeel(player, prank, sliding)) {
        sim.prank = null;
        return;
      }
    }
  }

  // Once someone's punched it. Says how fast it was going, or 0
  function slidePeel(prank) {
    const speed = Math.hypot(prank.vx, prank.vz);
    if (!speed) {
      return 0;
    }
    prank.x += prank.vx * STEP;
    prank.z += prank.vz * STEP;
    prank.vx *= 0.975;
    prank.vz *= 0.975;
    if (speed < 2) {
      prank.vx = 0;
      prank.vz = 0;
      prank.by = -1;
    }
    // It bounces off the walls
    const maxX = HALF_W - 0.5;
    const maxZ = HALF_L - 0.5;
    if (Math.abs(prank.x) > maxX) {
      prank.x = clamp(prank.x, -maxX, maxX);
      prank.vx *= -0.7;
    }
    if (Math.abs(prank.z) > maxZ) {
      prank.z = clamp(prank.z, -maxZ, maxZ);
      prank.vz *= -0.7;
    }
    return speed;
  }

  function slipOnPeel(player, prank, sliding) {
    const { x, z } = player.body.linvel();
    const speed = Math.hypot(x, z);
    const standing = speed < 2;
    if (standing && !sliding) {
      return false; // standing next to it is fine
    }
    const dx = standing ? prank.vx / sliding : x / speed;
    const dz = standing ? prank.vz / sliding : z / speed;
    const puncher = players[prank.by] || null;
    const slipped = knock(player, dx, dz, 6, puncher, {
      kind: 'slip',
      ranged: true,
      up: 5,
      spin: 11,
      stop: 0.06,
    });
    if (slipped && !puncher) {
      player.stats.tripped++;
    }
    return slipped;
  }

  const onFloor = (prank) => prank && prank.kind === PEEL && prank.t > PRANK.fly;

  // Is there a peel in front of you to hit?
  function peelNear(player, reach = 2.2) {
    const { prank } = sim;
    if (!onFloor(prank)) {
      return false;
    }
    const from = at(player);
    const x = prank.x - from.x;
    const z = prank.z - from.z;
    const distance = Math.hypot(x, z);
    const { dx, dz } = heading(player.face);
    return distance < reach && x * dx + z * dz > distance * 0.5;
  }

  // Hitting it: off it goes, and it's yours until it stops
  function swat(player, dx, dz) {
    const { prank } = sim;
    if (!onFloor(prank) || prank.by === player.id) {
      return false;
    }
    const from = at(player);
    if (Math.hypot(prank.x - from.x - dx * 0.7, prank.z - from.z - dz * 0.7) > 1.3) {
      return false;
    }
    prank.vx = dx * PRANK.swat;
    prank.vz = dz * PRANK.swat;
    prank.by = player.id;
    prank.t = PRANK.fly + 0.01;
    emit('swat', { x: prank.x, y: 0.4, z: prank.z }, { by: player.id, dx, dz });
    return true;
  }

  // ---------- The spilled drink ----------
  // Jog through and you skid. Sprint, and you're on your back
  function updateDrink(prank) {
    for (const player of players) {
      const clear = !hasFeetDown(player) || player.inv > 0;
      if (clear || flat(at(player), prank) > PRANK.reach[DRINK]) {
        continue;
      }
      const { x, z } = player.body.linvel();
      const speed = Math.hypot(x, z);
      if (speed < 2) {
        continue;
      }
      if (player.sprint > 0.5) {
        const fall = { kind: 'wet', up: 3.5, spin: 9, stop: 0.06 };
        if (knock(player, x / speed, z / speed, 8, null, fall)) {
          player.stats.tripped++;
        }
        continue;
      }
      if (!player.wet) {
        emit('skid', at(player), { by: player.id });
      }
      player.wet = PRANK.wet;
    }
  }

  // ---------- The dog ----------
  // It wants the ball, and it's quicker than a jog. A dodge makes it miss, and touching the ball takes it back
  function updateDog(prank) {
    const leaving = prank.has === LEAVING || sim.phase !== 'play';
    if (prank.has === CARRYING && (sim.owner || sim.hot)) {
      prank.has = LEAVING; // somebody got it back
    }
    if (leaving) {
      leave(prank);
    } else if (prank.has) {
      runAway(prank);
    } else {
      chaseTheBall(prank);
    }

    const gone = Math.abs(prank.x) > HALF_W + 3.2 && prank.t > 0.5;
    if (gone) {
      sim.prank = null;
      return;
    }
    if (prank.has === CHASING && canFetch(prank)) {
      fetch(prank);
    }
    if (prank.has === CARRYING) {
      pushBall(prank);
    }
  }

  function leave(prank) {
    prank.has = LEAVING;
    const side = Math.sign(prank.x || 1);
    runDog(prank, side * (HALF_W + 6), prank.z, PRANK.dog.chase);
  }

  // From whoever is closest and from the walls, never quite straight
  function runAway(prank) {
    const closest = players.reduce((best, player) =>
      flat(at(player), prank) < flat(at(best), prank) ? player : best,
    );
    const from = at(closest);
    const distance = flat(from, prank) || 1;
    const awayX = (prank.x - from.x) / distance - (prank.x / PITCH.w) * 2.2;
    const awayZ = (prank.z - from.z) / distance - (prank.z / PITCH.l) * 2.6;
    const wobble = Math.sin(prank.t * 3.1) * 0.9;
    const x = prank.x + awayX * Math.cos(wobble) - awayZ * Math.sin(wobble);
    const z = prank.z + awayX * Math.sin(wobble) + awayZ * Math.cos(wobble);
    if (prank.t > PRANK.dog.hold) {
      prank.has = LEAVING;
    }
    runDog(prank, x, z, PRANK.dog.run);
  }

  function chaseTheBall(prank) {
    const { x, z } = ball.translation();
    if (prank.t > PRANK.dog.tired) {
      prank.has = LEAVING;
    }
    runDog(prank, x, z, PRANK.dog.chase);
  }

  // Toward a place, turning gradually
  function runDog(prank, x, z, speed) {
    const dx = x - prank.x;
    const dz = z - prank.z;
    const distance = Math.hypot(dx, dz) || 1;
    const grip = prank.has === CARRYING ? 0.12 : 0.09;
    prank.vx += ((dx / distance) * speed - prank.vx) * grip;
    prank.vz += ((dz / distance) * speed - prank.vz) * grip;
    prank.x += prank.vx * STEP;
    prank.z += prank.vz * STEP;
    if (prank.has !== LEAVING) {
      prank.z = clamp(prank.z, -HALF_L + 2, HALF_L - 2);
    }
    if (prank.has === CARRYING) {
      prank.x = clamp(prank.x, -HALF_W + 1.5, HALF_W - 1.5);
    }
  }

  function canFetch(prank) {
    const position = ball.translation();
    const close = Math.hypot(position.x - prank.x, position.z - prank.z) < PRANK.dog.tug + sim.ballR;
    const move = sim.owner?.act;
    const keptAway = move && (DODGE[move.kind] || sim.moves[move.kind].ball);
    return close && position.y < 1.7 && !sim.hot && !sim.lob && !keptAway;
  }

  function fetch(prank) {
    const { owner } = sim;
    if (owner) {
      owner.noGrab = 0.7;
      sim.owner = null;
    }
    prank.has = CARRYING;
    prank.t = 0;
    emit('fetch', { x: prank.x, y: 1, z: prank.z }, { victim: owner ? owner.id : -1 });
  }

  // Along at the end of its nose
  function pushBall(prank) {
    const position = ball.translation();
    const speed = Math.hypot(prank.vx, prank.vz) || 1;
    const reach = 0.75 + sim.ballR * 0.6;
    const noseX = prank.x + (prank.vx / speed) * reach;
    const noseZ = prank.z + (prank.vz / speed) * reach;
    const velocity = {
      x: prank.vx + (noseX - position.x) * 12,
      y: Math.min(ball.linvel().y, 1),
      z: prank.vz + (noseZ - position.z) * 12,
    };
    ball.setLinvel(velocity, true);
  }

  return { updateCrowd, send, peelNear, swat };
}
