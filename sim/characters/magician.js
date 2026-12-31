// The magician: lifts the ball from across the court, swaps places, blinks through people, and hides the ball
// under his hat. The rare one.
import { DAMAGE, PITCH, STAND_Y, ZERO, heading, turn } from '../rules.js';

// How far away he can lift the ball, for how many seconds, and how high
const LEVITATE = { reach: 11, hold: 2.4, height: 1.9 };
export const HAT = { ready: 0.2, hold: 2.4, pace: 0.9 }; // how long it stays under there
// What a cast turns into, in player.act.n
const SWAP = 0;
const LIFT = 1;

export const magician = {
  ammo: 3,
  rare: true,
  moves: { still: 'Levitate', jog: 'Swap', sprint: 'Blink', ball: 'Under the hat' },
  create,
};

function create(sim, kit) {
  const { ball, tune } = sim;
  const { at, attack, flat, mateOf, emit, go, coast, act, finish, pick, angTo, spend, regain } = kit;
  const { stun, slipped, place } = kit;
  const { putInside, hold, kept, over, fling, goalward } = kit;

  function fizzle(player) {
    player.slow = 0.5;
    emit('fizzle', at(player), { by: player.id });
  }

  function takeBall(player) {
    sim.owner = player;
    sim.lastTouch = player;
  }

  // ---------- Casting, which comes before both a swap and a lift ----------
  function casting(player) {
    const move = player.act;
    coast(player, 0.7);
    // An early flick waits for the ball
    if (move.n === LIFT && player.buf?.b === 'dodge') {
      player.buf.t = 0.16;
    }
    if (move.t > 0) {
      return;
    }
    finish(player);
    if (move.n === LIFT) {
      levitate(player);
    } else {
      swap(player, [...move.hits][0]);
    }
  }

  // ---------- Jogging: trade places, and take the ball if they had it ----------
  function castSwap(player) {
    const victim = pick(player, player.face, 1.2, 17) || pick(player, player.face, 4, 17);
    player.cdFire = 1.2;
    if (victim) {
      player.face = angTo(player, victim);
    }
    act(player, 'cast', 0.42, victim ? [victim] : []);
    player.act.n = SWAP;
    emit('cast', at(player), { by: player.id });
  }

  function swap(player, victim) {
    spend(player);
    if (
      !victim ||
      victim.state === 'down' ||
      victim.state === 'held' ||
      victim.inv > 0 ||
      slipped(victim, player)
    ) {
      fizzle(player);
      return;
    }
    const mine = { ...at(player) };
    const theirs = { ...at(victim) };
    const getsBall = sim.owner === victim || sim.owner === player;
    if (getsBall) {
      sim.owner = null;
    }
    player.body.setTranslation({ x: theirs.x, y: STAND_Y, z: theirs.z }, true);
    victim.body.setTranslation({ x: mine.x, y: STAND_Y, z: mine.z }, true);
    go(player, 0, 0);
    stun(victim, 0, 0, player, DAMAGE.swap, { t: 0.55, push: 0 });
    emit('swap', theirs, { by: player.id, victim: victim.id, tx: mine.x, tz: mine.z });
    if (getsBall) {
      const { dx, dz } = heading(player.face);
      ball.setTranslation({ x: theirs.x + dx * 0.9, y: sim.ballR, z: theirs.z + dz * 0.9 }, true);
      ball.setLinvel(ZERO, true);
      takeBall(player);
      player.noGrab = 0;
    }
  }

  // ---------- Standing: lift the ball ----------
  // From a distance, even off someone's feet, then flick to send it any way you like
  function canLift(player) {
    const mateHasIt = sim.owner && sim.owner === mateOf(player);
    return !mateHasIt && flat(ball.translation(), at(player)) < LEVITATE.reach;
  }

  function castLift(player) {
    const { owner } = sim;
    const from = at(player);
    const inReach = canLift(player);
    player.cdFire = 1;
    if (inReach) {
      const to = ball.translation();
      player.face = Math.atan2(to.x - from.x, to.z - from.z);
    }
    const offTheirFeet = owner && owner !== player && inReach;
    act(player, 'cast', 0.3, offTheirFeet ? [owner] : []);
    player.act.n = LIFT;
    emit('cast', from, { by: player.id });
  }

  function levitate(player) {
    const { owner } = sim;
    const someoneElse = owner && owner !== player;
    if (!canLift(player) || (someoneElse && slipped(owner, player))) {
      fizzle(player);
      return;
    }
    if (someoneElse) {
      owner.noGrab = 0.6;
    }
    takeBall(player);
    sim.hot = null;
    player.recv = null;
    player.sprint = 0;
    player.miss = 0;
    if (player.buf?.b !== 'dodge') {
      player.buf = null;
    }
    act(player, 'levitate', LEVITATE.hold);
    spend(player);
    emit('levitate', ball.translation(), { by: player.id });
  }

  // He can't walk while it's up. Getting hit drops it
  function levitating(player) {
    const move = player.act;
    coast(player, 0.7);
    if (sim.owner !== player) {
      finish(player);
      return;
    }
    const { x, z } = player.input;
    const aimed = Math.hypot(x, z) > 0.25;
    if (aimed) {
      player.face = turn(player.face, Math.atan2(x, z), 0.2);
    }
    // Fire again works too, the way the stick points
    if (player.buf?.b === 'fire' && move.t < move.dur - 0.15) {
      player.buf = null;
      fling(player, aimed ? Math.atan2(x, z) : player.face);
    } else if (move.t <= 0) {
      finish(player);
      player.slow = 0.3;
      player.noGrab = 0.3;
      sim.owner = null;
    }
  }

  // Keeps the ball in the air
  function floatBall() {
    const { y } = ball.translation();
    const velocity = ball.linvel();
    const lift = (LEVITATE.height - y) * 7 + 0.4;
    ball.setLinvel({ x: velocity.x * 0.85, y: lift, z: velocity.z * 0.85 }, true);
    ball.setAngvel({ x: 0, y: 5, z: 0 }, true);
  }

  // ---------- The blink, which is how his dive ends ----------
  // Straight through them, and out the other side with the ball
  function blink(player, victim) {
    const from = { ...at(player) };
    const through = { ...at(victim) };
    const { dx, dz } = heading(player.face);
    const hadBall = sim.owner === victim;
    if (hadBall) {
      sim.owner = null;
    }
    if (!stun(victim, 0, 0, player, DAMAGE.swap, { t: 0.55, push: 0 })) {
      // They dodged, so they still have it
      if (hadBall && sim.owner === null && victim.state !== 'down') {
        sim.owner = victim;
      }
      return;
    }
    place(player, through.x + dx * 1.6, STAND_Y, through.z + dz * 1.6);
    finish(player);
    player.miss = 0;
    player.sprint = 0;
    go(player, dx * tune.speed, dz * tune.speed);
    if (hadBall) {
      regain(player);
    }
    emit('blink', at(player), { by: player.id, victim: victim.id, tx: from.x, tz: from.z });
    if (hadBall) {
      const now = at(player);
      putInside(now.x + dx * 0.9, sim.ballR, now.z + dz * 0.9);
      ball.setLinvel(ZERO, true);
      takeBall(player);
      player.noGrab = 0;
    }
  }

  // ---------- With the ball: under the hat ----------
  // Any hit knocks it out
  function hiding(player) {
    if (!kept(player, HAT) || player.act.t > 0) {
      return;
    }
    finish(player);
    player.slow = 0.3;
    const from = at(player);
    const { dx, dz } = heading(player.face);
    putInside(from.x + dx, sim.ballR + 0.3, from.z + dz);
  }

  // ---------- For bots ----------
  function flickAtGoal(player, input) {
    if (player.act.t < LEVITATE.hold - 0.6 && Math.random() < 0.05) {
      const from = ball.translation();
      const goalZ = (attack(player.team) * PITCH.l) / 2;
      input.dodge = true;
      input.way = Math.atan2(-from.x, goalZ - from.z);
    }
  }

  function carryToGoal(player, input) {
    const { d: distance, way } = goalward(player, input);
    const letGoBelow = distance < 14 ? 1.3 : 0.45;
    if (player.act.t < letGoBelow && Math.random() < 0.06) {
      input.dodge = true;
      input.way = way;
    }
  }

  const comfortable = LEVITATE.reach - 1;

  return {
    still: castLift,
    jog: castSwap,
    ball: (player) => hold(player, 'hat', HAT),
    touch: blink,
    acts: {
      cast: { tick: casting },
      levitate: {
        tick: levitating,
        ball: floatBall,
        flick: fling,
        says: 'Flick it!',
        bot: flickAtGoal,
      },
      hat: {
        tick: hiding,
        ball: (player) => over(player, 1.2),
        flick: fling,
        waits: HAT.hold,
        says: 'Flick it!',
        bot: carryToGoal,
      },
    },
    bot: {
      far: (player, distance) => (distance < comfortable && Math.random() < 0.6 ? 'still' : 'jog'),
      loose: (player, distance) =>
        distance > 2.5 && distance < comfortable && Math.random() < 0.012 * tune.bots && 'still',
    },
  };
}
