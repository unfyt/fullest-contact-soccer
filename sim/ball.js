// The ball: what it is, who has it, everything that sends it somewhere, and what it does by itself. A new
// kind of ball starts here.
//
// Facts about it stay on sim, because everyone reads them and they're saved:
//   sim.owner      who has it, or null
//   sim.lastTouch  who touched it last, who gets the goal
//   sim.hot        set while it's dangerous: a cannon or a thrown ball
//   sim.ballR      how big it is
//   sim.idle       how many seconds it's been still
import { BALL_R, DAMAGE, DRAG, PITCH, STEP, STUCK, ZERO, clamp, heading, mix, wrap } from './rules.js';

const REACH = 0.95; // how far in front of you the ball sits, and how close you have to be to nick it
const GRAB = 1.3; // how close a loose ball has to be before it's yours
const FLING_SPEED = 27;
const TOO_SLOW = 13; // a dangerous ball stops being dangerous below this speed

export function createBall(sim, R, kit) {
  const { players, tune, world } = sim;
  const { rnd, emit, attack, at, mateOf, on, flat, goalAt } = kit;

  const body = R.RigidBodyDesc.dynamic()
    .setTranslation(0, 1, 0)
    .setLinearDamping(DRAG)
    .setAngularDamping(0.8)
    .setCcdEnabled(true);
  const ball = world.createRigidBody(body);
  const shape = world.createCollider(R.ColliderDesc.ball(BALL_R).setMass(0.5).setFriction(0.6), ball);
  Object.assign(sim, { ball, ballR: BALL_R, owner: null, lastTouch: null, hot: null, idle: 0 });

  // ---------- What it is ----------
  // How much further out things happen with a bigger ball
  const fat = () => sim.ballR - BALL_R;

  // The size and weight the house rules want
  function fitBall() {
    ball.setGravityScale(on('moon') ? 0.41 : 1, true);
    sim.ballR = on('ball') ? 0.9 : BALL_R;
    shape.setRadius(sim.ballR);
  }

  function setBounce() {
    shape.setRestitution(tune.bounce);
  }

  // ---------- Putting it somewhere ----------
  // Somewhere down the middle, still, and nobody's
  function spot(y, z) {
    ball.setTranslation({ x: 0, y, z }, true);
    ball.setLinvel(ZERO, true);
    sim.owner = null;
    sim.hot = null;
    sim.lob = null;
  }

  // Above someone, while a move holds it there
  function over(player, height) {
    const position = at(player);
    const velocity = player.body.linvel();
    ball.setTranslation({ x: position.x, y: position.y + height, z: position.z }, true);
    ball.setLinvel({ x: velocity.x, y: 0, z: velocity.z }, true);
  }

  // Never inside a wall
  function putInside(x, y, z) {
    const maxX = PITCH.w / 2 - sim.ballR;
    const maxZ = PITCH.l / 2 - sim.ballR;
    ball.setTranslation({ x: clamp(x, -maxX, maxX), y, z: clamp(z, -maxZ, maxZ) }, true);
  }

  // Along the floor at this speed, rolling the right way
  function roll(dx, dz, speed, up) {
    ball.setLinvel({ x: dx * speed, y: up, z: dz * speed }, true);
    ball.setAngvel({ x: (dz * speed) / sim.ballR, y: 0, z: (-dx * speed) / sim.ballR }, true);
  }

  // Knocked off someone who had it
  function drop(player, dx, dz, up) {
    if (sim.owner !== player) {
      return;
    }
    sim.owner = null;
    player.noGrab = 0.6;
    ball.setLinvel({ x: dx * 4 + (rnd() - 0.5) * 6, y: up, z: dz * 4 + (rnd() - 0.5) * 6 }, true);
  }

  // ---------- Aiming it ----------
  // Aim assist: pull near misses inside the posts. Null if it's nowhere near the goal
  function onTarget(player, from, dx, dz) {
    const goalZ = (attack(player.team) * PITCH.l) / 2;
    const facingAway = dz * goalZ <= 0;
    if (facingAway) {
      return null;
    }
    const crossesAt = from.x + (dx * (goalZ - from.z)) / dz;
    const insidePost = goalAt(goalZ).w / 2 - 0.5 - sim.ballR;
    const botError = player.human ? 0 : (Math.random() - 0.5) * 8;
    const targetX = clamp(crossesAt + botError, -insidePost, insidePost);
    if (Math.abs(crossesAt - targetX) >= 3) {
      return null;
    }
    const x = targetX - from.x;
    const z = goalZ - from.z;
    const distance = Math.hypot(x, z) || 1;
    return { dx: x / distance, dz: z / distance };
  }

  // Where a pass should go: to their feet, allowing for how they're running.
  // m is the teammate, d how far, and dx, dz which way
  function meet(player, mate) {
    const from = at(player);
    const to = at(mate);
    const running = mate.body.linvel();
    const seconds = clamp(flat(to, from) / 14, 0.3, 1);
    const x = clamp(to.x + running.x * seconds * 0.7, -9.5, 9.5);
    const z = clamp(to.z + running.z * seconds * 0.7, -15, 15);
    const distance = Math.hypot(x - from.x, z - from.z) || 1;
    return { m: mate, x, z, d: distance, dx: (x - from.x) / distance, dz: (z - from.z) / distance };
  }

  // The opponent nearest to where it's being thrown, allowing for how they're running
  function leanToward(player, from, aim) {
    let nearest = 14;
    let best = null;
    for (const victim of players) {
      const position = at(victim);
      const running = victim.body.linvel();
      const distance = flat(position, from);
      const x = position.x + (running.x * distance) / FLING_SPEED - from.x;
      const z = position.z + (running.z * distance) / FLING_SPEED - from.z;
      const length = Math.hypot(x, z) || 1;
      const inTheWay = (x * aim.dx + z * aim.dz) / length > 0.94;
      if (victim.team !== player.team && victim.state !== 'down' && distance < nearest && inTheWay) {
        nearest = distance;
        best = { dx: x / length, dz: z / length };
      }
    }
    return best;
  }

  // ---------- Sending it ----------
  // The speed it has to leave at to cover a distance in that many seconds, allowing for drag
  const speedToCover = (distance, seconds) => (distance * DRAG) / (1 - Math.exp(-DRAG * seconds));

  // Set it clear of whoever's kicking, then send it
  function launch(player, dx, dz, speed, up) {
    const from = at(player);
    const gap = REACH + fat();
    putInside(from.x + dx * gap, Math.max(ball.translation().y, sim.ballR), from.z + dz * gap);
    roll(dx, dz, speed, up);
    sim.owner = null;
    sim.hot = null;
    sim.lastTouch = player;
    player.noGrab = 0.45;
    player.kickAnim = 0.3;

    // Kicking it behind you while you run doesn't turn you round
    const way = Math.atan2(dx, dz);
    if (!kit.cruise(player).on || Math.abs(wrap(way - player.face)) < 0.6) {
      player.face = way;
    }
  }

  // To their teammate, at the pace that gets there, however hard it was kicked
  function pass(player, to = meet(player, mateOf(player))) {
    to.m.recv = { x: to.x, z: to.z, t: 1.6 };
    const seconds = clamp(to.d / 15, 0.3, 1.1);
    launch(player, to.dx, to.dz, speedToCover(to.d, seconds) + 1.5, 0.6);
    emit('kick', at(player), { by: player.id, kind: 'pass', c: 0.15 });
  }

  // kind: 'shot', 'cannon', 'throw' or 'header'
  function shoot(player, speed, up, kind, way = player.face) {
    const aim = heading(way);
    const { dx, dz } = onTarget(player, at(player), aim.dx, aim.dz) || aim;
    launch(player, dx, dz, speed, up);
    if (kind === 'cannon' || kind === 'throw') {
      makeHot(player, kind === 'throw');
    }
    emit('kick', at(player), { by: player.id, kind, c: kind === 'cannon' ? 1 : 0.6, dx, dz });
  }

  // Out of a move that was holding it: at the goal, or at someone
  function fling(player, way) {
    const from = ball.translation();
    const aim = heading(way);
    const { dx, dz } = onTarget(player, from, aim.dx, aim.dz) || leanToward(player, from, aim) || aim;
    // Out of the rope, or the hat. A levitated ball goes from where it's floating
    if (player.act.kind !== 'levitate') {
      const position = at(player);
      putInside(position.x + dx, 1.3, position.z + dz);
    }
    roll(dx, dz, FLING_SPEED, 1);
    sim.owner = null;
    sim.lastTouch = player;
    makeHot(player, true);
    player.state = 'up';
    player.act = null;
    player.noGrab = 0.45;
    player.cdFire = 0.9;
    player.aimAnim = 0.35;
    player.face = Math.atan2(dx, dz);
    emit('fling', from, { by: player.id, dx, dz });
  }

  // From now on it flattens whoever it meets. toss: it was thrown, not kicked, which hurts less
  function makeHot(player, toss) {
    sim.hot = { by: player, t: 1.6, age: 0, hit: new Set(), toss };
  }

  // ---------- Every tick ----------
  function updateBall() {
    const position = ball.translation();
    if (sim.hot) {
      flattenPeople(position);
    }
    if (sim.owner?.state === 'down' || sim.owner?.state === 'stun') {
      sim.owner = null;
    }
    if (sim.owner?.sprint > 0.5) {
      letSomeoneNickIt(sim.owner, position);
    }
    if (!sim.owner) {
      letSomeoneGrabIt(position);
    }
    if (sim.owner) {
      stayWith(sim.owner, position);
    }
  }

  // A cannon shot or a thrown ball floors whoever is in the way
  function flattenPeople(position) {
    const hot = sim.hot;
    const velocity = ball.linvel();
    const speed = Math.hypot(velocity.x, velocity.z);
    hot.t -= STEP;
    hot.age += STEP;
    if (speed >= TOO_SLOW) {
      for (const victim of players) {
        const justThrewIt = victim === hot.by && hot.age < 0.4;
        if (hot.hit.has(victim) || justThrewIt || !touchesBall(victim, position)) {
          continue;
        }
        hot.hit.add(victim);
        if (kit.catches(victim)) {
          break;
        }
        flatten(victim, hot, velocity, speed);
      }
    }
    // Caught, or slowed down
    if (hot.t <= 0 || speed < TOO_SLOW) {
      sim.hot = null;
    }
  }

  function touchesBall(victim, position) {
    const { x, y, z } = at(victim);
    return Math.hypot(x - position.x, y - position.y, z - position.z) < 1.25 + fat();
  }

  function flatten(victim, hot, velocity, speed) {
    const power = tune.shove * (hot.toss ? 1 : 1.4);
    const floored = kit.knock(victim, velocity.x / speed, velocity.z / speed, power, hot.by, {
      kind: hot.toss ? 'dodgeball' : 'cannon',
      ranged: true,
      dmg: hot.toss ? DAMAGE.dodgeball : DAMAGE.cannon,
      stop: 0.13,
    });
    if (floored) {
      ball.setLinvel({ x: velocity.x * 0.8, y: Math.max(velocity.y, 2), z: velocity.z * 0.8 }, true);
    }
  }

  // A sprinter's touches are loose enough to nick
  function letSomeoneNickIt(owner, position) {
    for (const thief of players) {
      if (thief.team === owner.team || thief.state !== 'up' || thief.noGrab > 0) {
        continue;
      }
      const distance = flat(position, at(thief));
      if (distance < REACH + fat() && distance < flat(position, at(owner))) {
        sim.owner = thief;
        sim.lastTouch = thief;
        owner.noGrab = 0.4;
        emit('touch', position, { by: thief.id });
        return;
      }
    }
  }

  // Loose, slow enough and low enough: it goes to whoever's nearest
  function letSomeoneGrabIt(position) {
    if (sim.hot || sim.lob || position.y >= 1.5 + fat()) {
      return;
    }
    let nearest = GRAB + fat();
    for (const player of players) {
      if (player.state !== 'up' || player.noGrab > 0) {
        continue;
      }
      const distance = flat(position, at(player));
      if (distance < nearest) {
        nearest = distance;
        sim.owner = player;
      }
    }
    if (sim.owner) {
      sim.lastTouch = sim.owner;
      sim.owner.recv = null;
      emit('touch', position, { by: sim.owner.id });
    }
  }

  // Dribbling: it's pulled toward a spot in front of you. Some moves hold it their own way
  function stayWith(owner, position) {
    const move = kit.doing(owner);
    if (move?.ball) {
      move.ball(owner);
      return;
    }
    // At a sprint each touch pushes it out in front and lets it come back
    owner.stride += STEP * 9;
    const ahead = REACH + fat() + owner.sprint * (0.45 + 0.45 * Math.sin(owner.stride));
    const feet = at(owner);
    const { dx, dz } = heading(owner.face);
    const gapX = feet.x + dx * ahead - position.x;
    const gapZ = feet.z + dz * ahead - position.z;
    if (Math.hypot(gapX, gapZ) > 3 + fat()) {
      sim.owner = null;
      return;
    }
    const pull = mix(16, 10, owner.sprint);
    const running = owner.body.linvel();
    const x = running.x + gapX * pull;
    const z = running.z + gapZ * pull;
    ball.setLinvel({ x, y: Math.min(ball.linvel().y, 1), z }, true);
    ball.setAngvel({ x: z / sim.ballR, y: 0, z: -x / sim.ballR }, true);
  }

  // A drop ball: if it hasn't moved for a while and no person is holding it, pop it back toward the middle
  function unstick() {
    const velocity = ball.linvel();
    const still = Math.hypot(velocity.x, velocity.z) < 0.3 && !sim.owner?.human;
    sim.idle = still ? sim.idle + STEP : 0;
    if (sim.idle < STUCK || sim.practice) {
      return;
    }
    sim.idle = 0;
    if (sim.owner) {
      sim.owner.noGrab = 0.8;
      sim.owner = null;
    }
    const position = ball.translation();
    const distance = Math.hypot(position.x, position.z) || 1;
    const x = (-position.x / distance) * 7 + (rnd() - 0.5) * 4;
    const z = (-position.z / distance) * 7 + (rnd() - 0.5) * 4;
    ball.setLinvel({ x, y: 9, z }, true);
    emit('dropball', position);
  }

  return {
    fat,
    putInside,
    fitBall,
    setBounce,
    spot,
    over,
    drop,
    onTarget,
    meet,
    launch,
    pass,
    shoot,
    fling,
    updateBall,
    unstick,
  };
}
