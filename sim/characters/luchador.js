// The luchador: a parry, a lariat that scoops people up to throw, and an elbow drop.
import { DAMAGE, G, JOG, PITCH, ZERO, clamp, heading, turn, wrap } from '../rules.js';

const PARRY = { dur: 0.6, safe: 0.42 }; // how long it takes, and how much of that works
const LARIAT = { dur: 0.42, speed: 12.5, reach: 1.5 };
// How many seconds he can hold someone overhead, and what each of their presses takes off it
const CARRY = 1.8;
const WRIGGLE = 0.2;
const HEFT = 3; // and how many he can hold the ball
const QUAKE = 3.4; // how far an elbow drop shakes

export const luchador = {
  ammo: 3,
  pace: 0.9,
  moves: { still: 'Parry', jog: 'Lariat', sprint: 'Elbow drop', ball: 'Overhead' },
  create,
};

function create(sim, kit) {
  const { players, ball, tune } = sim;
  const { at, flat, emit, go, coast, act, finish, pick, angTo, miss, spend, regain } = kit;
  const { knock, stun, slipped, seize, place } = kit;
  const { fat, over, shoot, facingGoal, goalward } = kit;

  // ---------- Standing: the parry ----------
  // Whoever hits him during it goes over his shoulder instead. Bullets bounce off, and a cannonball gets
  // caught
  function parry(player) {
    player.cdFire = 1;
    act(player, 'parry', PARRY.dur);
    emit('parry', at(player), { by: player.id });
  }

  function bracing(player) {
    const move = player.act;
    coast(player, 0.7);
    if (move.t > 0) {
      return;
    }
    finish(player);
    if (!move.landed) {
      miss(player, 0.5);
    }
  }

  const braced = (player) => player.act?.kind === 'parry' && player.act.t > player.act.dur - PARRY.safe;

  // Asked whenever anyone is hit. True if the hit did nothing, because of this
  function parried(player, attacker, ranged) {
    if (!attacker || attacker === player) {
      return false;
    }
    const busySlamming = player.act?.kind === 'slam';
    if (busySlamming) {
      return true;
    }
    if (!braced(player)) {
      return false;
    }
    const outOfReach =
      ranged || attacker.state === 'down' || attacker.state === 'held' || flat(at(attacker), at(player)) > 4;
    if (outOfReach) {
      block(player);
    } else {
      reverse(player, attacker);
    }
    return true;
  }

  function block(player) {
    if (!player.act.landed) {
      regain(player);
    }
    player.act.landed = true;
    emit('block', at(player), { by: player.id });
  }

  function reverse(player, attacker) {
    seize(attacker);
    player.face = angTo(player, attacker);
    player.miss = 0;
    act(player, 'slam', 0.42, [attacker]);
    regain(player);
    emit('reverse', at(player), { by: player.id, victim: attacker.id });
  }

  // Up and over
  function slamming(player) {
    const move = player.act;
    const [victim] = move.hits;
    go(player, 0, 0);
    if (victim?.state !== 'held') {
      finish(player);
      return;
    }
    const { dx, dz } = heading(player.face);
    if (move.t > 0) {
      const angle = (1 - move.t / move.dur) * Math.PI * 0.85;
      const ahead = Math.cos(angle) * 1.3;
      const from = at(player);
      place(victim, from.x + dx * ahead, from.y + Math.sin(angle) * 1.75, from.z + dz * ahead);
      victim.face = player.face;
      victim.body.setLinvel(ZERO, true);
      return;
    }
    finish(player);
    player.cdFire = 0.4;
    victim.state = 'up';
    victim.inv = 0;
    const hit = { kind: 'reversal', dmg: DAMAGE.reversal, up: 4, spin: 14, stop: 0.12 };
    knock(victim, -dx, -dz, tune.shove, player, hit);
    victim.flung = 2;
    victim.thrower = player.id;
  }

  // A dangerous ball reached him. True if he caught it
  function catches(player) {
    if (!braced(player)) {
      return false;
    }
    liftBall(player);
    regain(player);
    return true;
  }

  // ---------- Jogging: the lariat ----------
  // Arms out, and scoop up the first opponent or loose ball in the way
  function lariat(player) {
    const victim = pick(player, player.face, 0.9, 5);
    player.cdFire = 1;
    if (victim) {
      player.face = angTo(player, victim);
    }
    act(player, 'lariat', LARIAT.dur);
    emit('lariat', at(player), { by: player.id });
  }

  function sweeping(player) {
    const move = player.act;
    const from = at(player);
    const { dx, dz } = heading(player.face);
    go(player, dx * LARIAT.speed, dz * LARIAT.speed);

    const inFront = (target, reach) =>
      Math.hypot(target.x - from.x - dx * 0.7, target.z - from.z - dz * 0.7) < reach;
    const victim = players.find(
      (other) =>
        other.team !== player.team &&
        !['down', 'held'].includes(other.state) &&
        other.inv <= 0 &&
        inFront(at(other), LARIAT.reach) &&
        !slipped(other, player) &&
        !parried(other, player),
    );
    const reversed = player.act !== move;
    if (reversed) {
      return;
    }

    const position = ball.translation();
    const canTakeBall = !sim.owner && player.noGrab <= 0;
    if (victim) {
      liftPerson(player, victim);
    } else if (canTakeBall && inFront(position, 1.3 + fat()) && position.y < 2.4 + fat()) {
      liftBall(player);
    } else if (move.t <= 0) {
      finish(player);
      miss(player, 0.7);
    }
  }

  // ---------- Overhead: someone, or the ball ----------
  // Both are the same move, carry. Whoever he's holding is in its hits, and with the ball that's empty
  function liftPerson(player, victim) {
    seize(victim);
    if (sim.owner === player) {
      sim.owner = null;
      player.noGrab = 0.4;
    }
    startCarrying(player, CARRY, [victim]);
    emit('lift', at(player), { by: player.id, victim: victim.id });
  }

  function liftBall(player) {
    sim.owner = player;
    sim.lastTouch = player;
    sim.hot = null;
    player.recv = null;
    startCarrying(player, HEFT);
    emit('heft', at(player), { by: player.id });
  }

  function startCarrying(player, seconds, people) {
    player.sprint = 0;
    player.miss = 0;
    player.buf = null;
    act(player, 'carry', seconds, people);
    spend(player);
  }

  function carrying(player) {
    const [victim] = player.act.hits;
    const hasBall = !victim && sim.owner === player;
    const knockedLoose = !hasBall && victim?.state !== 'held';
    if (knockedLoose) {
      finish(player);
      return;
    }
    walk(player);
    if (hasBall) {
      carryBall(player);
    } else {
      carryPerson(player, victim);
    }
  }

  function walk(player) {
    const { x, z } = player.input;
    const push = Math.min(1, Math.hypot(x, z));
    if (push <= 0.12) {
      go(player, 0, 0);
      return;
    }
    player.face = turn(player.face, Math.atan2(x, z), 0.16);
    const speed = tune.speed * 0.55 * push;
    const { dx, dz } = heading(player.face);
    go(player, dx * speed, dz * speed);
  }

  // Not in the first moment, or the press that picked them up would throw them
  const pressedThrow = (player) => player.buf?.b === 'fire' && player.act.t < player.act.dur - 0.15;

  function carryBall(player) {
    if (player.act.t <= 0) {
      finish(player);
    } else if (pressedThrow(player)) {
      throwBall(player);
    }
  }

  function throwBall(player) {
    player.buf = null;
    finish(player);
    player.cdFire = 0.8;
    const victim = !facingGoal(player) && pick(player, player.face, 0.35, 14);
    if (victim) {
      player.face = angTo(player, victim, 1 / 25);
    }
    shoot(player, 25, victim ? aimDown(player, victim) : 0.5, 'throw');
  }

  // Down at their chest: thrown flat from overhead, it went over anyone close
  function aimDown(player, victim) {
    const seconds = Math.max(0.04, (flat(at(player), at(victim)) - 1) / 25);
    return clamp((1.1 - ball.translation().y) / seconds + (G * seconds) / 2, -14, 2);
  }

  function carryPerson(player, victim) {
    if (player.act.t <= 0) {
      loseGrip(player, victim);
    } else if (pressedThrow(player)) {
      throwPerson(player, victim);
    } else {
      const { x, y, z } = at(player);
      const velocity = player.body.linvel();
      victim.face = player.face;
      victim.body.setTranslation({ x, y: y + 1.85, z }, true);
      victim.body.setLinvel({ x: velocity.x, y: 0, z: velocity.z }, true);
    }
  }

  // They wriggled out
  function loseGrip(player, victim) {
    const { dx, dz } = heading(player.face);
    player.state = 'stun';
    player.act = null;
    player.t = 0.7;
    victim.state = 'up';
    victim.inv = 0.7;
    victim.body.setLinvel({ x: dx * 5, y: 3, z: dz * 5 }, true);
    emit('escape', at(victim), { by: victim.id, victim: player.id });
  }

  function throwPerson(player, victim) {
    player.buf = null;
    const target = !facingGoal(player) && pick(player, player.face, 0.4, 12);
    if (target) {
      player.face = angTo(player, target, 1 / 22);
    }
    const { dx, dz } = heading(player.face);
    finish(player);
    player.cdFire = 0.8;
    victim.state = 'up';
    victim.inv = 0;
    // Low enough to go in a goal, or to take out a friend
    const from = at(player);
    place(victim, from.x + dx, 1.3, from.z + dz);
    const hit = { kind: 'throw', dmg: DAMAGE.throw, up: 3.2, stop: 0.12 };
    knock(victim, dx, dz, tune.shove * 1.6, player, hit);
    victim.flung = 2.5;
    victim.thrower = player.id;
  }

  // ---------- The elbow drop, which is how his dive ends ----------
  // True if it shook anyone
  function quake(player) {
    const from = at(player);
    let shaken = false;
    emit('quake', from, { by: player.id });
    for (const victim of players) {
      const position = at(victim);
      const distance = flat(position, from);
      if (victim.team === player.team || distance >= QUAKE || victim.state === 'held') {
        continue;
      }
      const dx = (position.x - from.x) / (distance || 1);
      const dz = (position.z - from.z) / (distance || 1);
      if (stun(victim, dx, dz, player, DAMAGE.quake, { t: 0.55, push: 8 })) {
        shaken = true;
      }
    }
    return shaken;
  }

  // ---------- For bots ----------
  const facingStick = (player, { x, z }) => Math.abs(wrap(player.face - Math.atan2(x, z))) < 0.2;

  // What to do with whatever's overhead. Not on a timer, so mashing really can beat them to it
  function deliver(player, input) {
    const hasPerson = player.act.hits.size > 0;
    if (hasPerson) {
      runAtTarget(player, input);
      input.fire = player.act.t < 1.4 && facingStick(player, input) && Math.random() < 0.03;
    } else {
      const { d: distance } = goalward(player, input);
      input.fire = distance < 15 && facingStick(player, input) && Math.random() < 0.04;
    }
  }

  // Their teammate if they're close, otherwise the nearest goal
  function runAtTarget(player, input) {
    const from = at(player);
    const teammate = players.find(
      (other) =>
        other.team !== player.team && !['down', 'held'].includes(other.state) && flat(at(other), from) < 9,
    );
    const nearestGoal = { x: 0, z: (Math.sign(from.z || 1) * PITCH.l) / 2 };
    const target = teammate ? at(teammate) : nearestGoal;
    const distance = Math.hypot(target.x - from.x, target.z - from.z) || 1;
    input.x = ((target.x - from.x) / distance) * JOG;
    input.z = ((target.z - from.z) / distance) * JOG;
  }

  return {
    still: parry,
    jog: lariat,
    ball: (player) => {
      player.cdFire = 1;
      liftBall(player);
    },
    land: quake,
    parried,
    catches,
    acts: {
      parry: { tick: bracing },
      carry: {
        tick: carrying,
        ball: (player) => over(player, 0.95 + sim.ballR),
        grips: true,
        mash: (move) => {
          move.t -= WRIGGLE;
        },
        says: 'Throw!',
        bot: deliver,
      },
      lariat: { tick: sweeping, scares: 5, fells: 9 },
      slam: { tick: slamming, grips: true },
    },
    bot: { attacked: () => Math.random() < 0.06 * tune.bots && 'still' },
  };
}
