// The coach: a fan off the stands to play for you, a smack with a clipboard, a tackle that puts them in the
// stands, and a very high kick. The fans themselves are in fans.js.
import { G, PITCH, STAND_Y, STEP, ZERO, clamp, heading, mix, wrap } from '../rules.js';
import { NOW, createFans } from './fans.js';

export const SUB = 0.7; // how long he holds the sign up
export const SMACK = { ready: 0.18, swing: 0.24, lunge: 12, reach: 1.9, cone: 1.2, dmg: 12, cost: 0.3 };
// air: seconds until it lands. far: how many metres it goes. wide: how close to where it lands floors you
export const PUNT = { ready: 0.35, air: 1.55, far: 15, wide: 1.4, dmg: 35 };
// Being sent off: seconds going over, sitting there and climbing back, and extra for a knockout. out: how far
// behind the boards
export const OFF = { fly: 0.6, sit: 0.6, back: 0.5, ko: 0.6, out: 1.2 };
const HALF_W = PITCH.w / 2;
const HALF_L = PITCH.l / 2;

export const coach = {
  ammo: 2,
  moves: { still: "You're in!", jog: 'Smack', sprint: 'Take a lap!', ball: 'Punt' },
  create,
};

function create(sim, kit) {
  const { players, ball, tune } = sim;
  const { at, flat, emit, go, coast, act, finish, stand, steer, pick, angTo } = kit;
  const { knock, stun, miss, regain, slipped, parried, putInside } = kit;
  const { benchFull, callFan, runFans, flatten, fanNear } = createFans(sim, kit);

  // ---------- Standing: call a fan ----------
  function signal(player) {
    if (benchFull(player)) {
      smack(player);
      return;
    }
    player.cdFire = 1;
    act(player, 'sub', SUB);
    emit('signal', at(player), { by: player.id });
  }

  function signalling(player) {
    coast(player, 0.75);
    if (player.act.t <= 0) {
      finish(player);
      callFan(player);
    }
  }

  // ---------- Jogging: the clipboard ----------
  // Wound up behind him while he keeps running, then round in front
  function smack(player) {
    const from = at(player);
    const { x, z } = player.body.linvel();
    const victim = pick(player, player.face, 0.9, 4.5);
    const fan = !victim && fanNear(player);
    if (victim) {
      player.face = angTo(player, victim, 1 / SMACK.lunge);
    } else if (fan) {
      player.face = Math.atan2(fan.x - from.x, fan.z - from.z);
    }
    player.cdFire = 0.9;
    act(player, 'smack', SMACK.ready + SMACK.swing);
    // n: how fast he was going, so he can keep it up
    player.act.n = Math.min(SMACK.lunge, Math.max(tune.speed * 0.85, Math.hypot(x, z)));
    emit('backswing', from, { by: player.id });
  }

  function smacking(player) {
    const move = player.act;
    const facing = heading(player.face);
    const swinging = move.t <= SMACK.swing;
    const speed = swinging ? SMACK.lunge : move.n;
    go(player, facing.dx * speed, facing.dz * speed);
    if (swinging) {
      // header: whether the swing has been heard yet
      if (!move.header) {
        move.header = true;
        emit('swipe', at(player), { by: player.id });
      }
      swingAt(player, move, facing);
    }

    const reversed = player.act !== move;
    if (reversed || move.t > 0) {
      return;
    }
    finish(player);
    if (move.landed) {
      go(player, facing.dx * tune.speed, facing.dz * tune.speed);
    } else {
      miss(player, 0.5, SMACK.cost);
    }
  }

  function swingAt(player, move, { dx, dz }) {
    for (const victim of players) {
      if (move.hits.has(victim) || !canSmack(player, victim)) {
        continue;
      }
      const hadBall = sim.owner === victim;
      move.hits.add(victim);
      // Knocked aside, so they aren't in his way
      const asideX = dz * 0.8 + dx * 0.3;
      const asideZ = -dx * 0.8 + dz * 0.3;
      if (stun(victim, asideX, asideZ, player, SMACK.dmg, { t: 0.65, push: 9, stop: 0.06 })) {
        move.landed = true;
        player.miss = 0;
        emit('smack', at(victim), { by: player.id, victim: victim.id });
        if (hadBall) {
          popBallOut(player, dx, dz);
        }
      }
      if (player.act !== move) {
        return;
      }
    }
  }

  const canSmack = (player, victim) =>
    victim.team !== player.team &&
    victim.state !== 'down' &&
    victim.state !== 'held' &&
    flat(at(victim), at(player)) <= SMACK.reach &&
    Math.abs(wrap(angTo(player, victim) - player.face)) <= SMACK.cone;

  // Out in front, to run on to
  function popBallOut(player, dx, dz) {
    const from = at(player);
    putInside(from.x + dx * 1.3, sim.ballR, from.z + dz * 1.3);
    ball.setLinvel({ x: dx * 9, y: 1, z: dz * 9 }, true);
    player.noGrab = 0;
  }

  // ---------- Take a lap, which is how his dive ends ----------
  // Over the boards, a moment to think about it, and back over
  function sendOff(player, victim) {
    if (victim.state === 'held' || victim.inv > 0 || slipped(victim, player) || parried(victim, player)) {
      return;
    }
    const { dx, dz } = heading(player.face);
    if (!knock(victim, dx, dz, 10, player, { kind: 'lap', dmg: 30, stop: 0.12 })) {
      return;
    }
    const from = at(victim);
    victim.off = OFF.fly + OFF.sit + OFF.back + (victim.hp > 0 ? 0 : OFF.ko);
    victim.offX = from.x || 0.01; // never 0, because its sign is the side they go over
    victim.offZ = from.z;
    victim.col.setSensor(true);
    finish(player);
    player.sprint = 0;
    player.miss = 0;
    player.slow = 0.25;
    regain(player);
  }

  // One tick of it, for whoever was sent. player.off counts down
  function lap(player, mashed) {
    if (mashed && player.off > OFF.back) {
      player.off = Math.max(OFF.back, player.off - 0.05);
    }
    player.off -= STEP;

    const { body } = player;
    const side = Math.sign(player.offX);
    const seat = {
      x: side * (HALF_W + OFF.out),
      y: 0.6,
      z: clamp(player.offZ, -HALF_L + 3, HALF_L - 3),
    };
    const landing = { x: side * (HALF_W - 1.1), y: STAND_Y, z: seat.z };
    body.setLinvel(ZERO, true);
    if (player.off <= 0) {
      body.setTranslation(landing, true);
      stand(player);
      player.inv = 1;
      emit('up', at(player), { by: player.id });
    } else if (player.off < OFF.back) {
      climbBack(player, seat, landing, side);
    } else {
      flyOver(player, seat);
    }
  }

  function flyOver(player, seat) {
    const elapsed = OFF.fly + OFF.sit + OFF.back - player.off;
    const over = clamp(elapsed / OFF.fly, 0, 1);
    if (over >= 1) {
      player.body.setAngvel(ZERO, true);
    }
    const position = {
      x: mix(player.offX, seat.x, over),
      y: mix(STAND_Y, seat.y, over) + Math.sin(over * Math.PI) * 3.2,
      z: mix(player.offZ, seat.z, over),
    };
    player.body.setTranslation(position, true);
  }

  function climbBack(player, seat, landing, side) {
    const back = clamp(1 - player.off / OFF.back, 0, 1);
    player.body.setAngvel(ZERO, true);
    player.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    player.face = Math.atan2(-side, 0);
    const position = {
      x: mix(seat.x, landing.x, back),
      y: STAND_Y + Math.sin(back * Math.PI) * 1.3,
      z: seat.z,
    };
    player.body.setTranslation(position, true);
  }

  // ---------- With the ball: the punt ----------
  function punt(player) {
    player.cdFire = 1;
    player.sprint = 0;
    act(player, 'punt', PUNT.ready);
    emit('crouch', at(player), { by: player.id });
  }

  // Lose the ball first and there isn't one
  function windingUp(player) {
    steer(player, tune.speed * 0.4);
    if (sim.owner !== player) {
      finish(player);
      player.slow = 0.3;
    } else if (player.act.t <= 0) {
      finish(player);
      boot(player);
    }
  }

  // sim.lob is a punt in the air: x and z are where it lands, vx and vz how fast it's going there, t for how
  // long so far, and by who kicked it
  function boot(player) {
    const from = at(player);
    const { dx, dz } = heading(player.face);
    const target = puntTarget(player);
    const startX = clamp(from.x + dx * 0.9, -HALF_W + 1, HALF_W - 1);
    const startZ = clamp(from.z + dz * 0.9, -HALF_L + 1, HALF_L - 1);
    ball.setTranslation({ x: startX, y: 1.3, z: startZ }, true);
    ball.setAngvel({ x: dz * 9, y: 0, z: -dx * 9 }, true);
    sim.owner = null;
    sim.hot = null;
    sim.lastTouch = player;
    player.noGrab = 0.8;
    player.kickAnim = 0.3;
    sim.lob = {
      x: target.x,
      z: target.z,
      vx: (target.x - startX) / PUNT.air,
      vz: (target.z - startZ) / PUNT.air,
      t: 0,
      by: player.id,
    };
    emit('punt', from, { by: player.id, dx, dz });
  }

  // It leans toward someone, if they're far enough away to go over
  function puntTarget(player) {
    const from = at(player);
    const { dx, dz } = heading(player.face);
    let x = from.x + dx * PUNT.far;
    let z = from.z + dz * PUNT.far;
    const victim = pick(player, player.face, 0.35, 20);
    if (victim && flat(at(victim), from) > 6) {
      const position = at(victim);
      const running = victim.body.linvel();
      x = position.x + running.x * 0.5;
      z = position.z + running.z * 0.5;
    }
    return { x: clamp(x, -HALF_W + 2, HALF_W - 2), z: clamp(z, -HALF_L + 3, HALF_L - 3) };
  }

  // It follows its arc exactly, so it lands where the ring says
  function dropPunt() {
    const { lob } = sim;
    if (!lob) {
      return;
    }
    if (sim.owner || sim.phase !== 'play') {
      sim.lob = null;
      return;
    }
    lob.t += STEP;
    ball.setLinvel({ x: lob.vx, y: G * (PUNT.air / 2 - lob.t), z: lob.vz }, true);

    // Heads are higher than the floor, so it reaches those a little sooner
    const under = (player) => player.id !== lob.by && flat(at(player), lob) < PUNT.wide;
    const atHeadHeight = lob.t >= PUNT.air - 0.1;
    const atTheFloor = lob.t >= PUNT.air;
    if (atTheFloor || (atHeadHeight && players.some(under))) {
      landPunt(lob, under);
    }
  }

  // Everyone near there goes down, friends too
  function landPunt(lob, under) {
    const kicker = players[lob.by];
    const speed = Math.hypot(lob.vx, lob.vz) || 1;
    const dx = lob.vx / speed;
    const dz = lob.vz / speed;
    sim.lob = null;
    ball.setLinvel({ x: lob.vx * 0.35, y: 5, z: lob.vz * 0.35 }, true);
    emit('thud', { x: lob.x, y: 0, z: lob.z });
    for (const victim of players) {
      if (under(victim)) {
        knock(victim, dx, dz, 8, kicker, { kind: 'bonk', ranged: true, dmg: PUNT.dmg, stop: 0.1 });
      }
    }
    for (const fan of sim.fans) {
      if (fan.now === NOW.play && flat(fan, lob) < PUNT.wide) {
        flatten(fan, dx, dz, kicker);
      }
    }
  }

  // ---------- For bots ----------
  // Call someone when nobody's close and he isn't needed
  function spare(player, nearestFoe) {
    if (benchFull(player) || nearestFoe <= 4.5) {
      return false;
    }
    const hasFan = sim.fans.some((fan) => fan.team === player.team);
    const ballIsFar = flat(ball.translation(), at(player)) > (hasFan ? 10 : 6);
    const notNeeded = sim.owner?.team === player.team || ballIsFar;
    return notNeeded && Math.random() < 0.03 * tune.bots && 'still';
  }

  // The punt, only when he's about to lose it anyway
  const puntNow = (player, nearestFoe, toGoal) =>
    nearestFoe < 4.5 && toGoal > 12 && Math.random() < 0.03 * tune.bots;

  return {
    still: signal,
    jog: smack,
    ball: punt,
    touch: sendOff,
    lap,
    fanNear,
    updateFans() {
      dropPunt();
      runFans();
    },
    // The bench is full, so it's a smack from standing too
    reads: (player, speed) => (speed === 'still' && benchFull(player) ? 'jog' : speed),
    acts: {
      sub: { tick: signalling },
      smack: { tick: smacking, scares: 5, fells: SMACK.swing },
      punt: { tick: windingUp },
    },
    bot: { spare, ball: puntNow },
  };
}
