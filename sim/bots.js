// Bots. They only choose an input, the same {x, z, kick, to, pow, fire} a person sends, and everything else
// follows from the rules. Only the host runs this, so Math.random() is fine here. Anything a bot remembers
// between ticks is lost if the host changes.
//
// think, below, is the whole of it: a list of things to do, most urgent first. Each is a function that says
// true if it settled what to press.
//
// What a bot remembers, on its player:
//   tell    seconds left of the "!" before a swing, and plan is who it's for and how: { victim, speed }
//   think   seconds until it may swing again
//   aimFor  how long to hold an aimed shot, or a kick
//   side    which way it's weaving with the ball, -1 or 1
//   force   which Fire move to do, whatever its speed: 'still', 'jog' or 'sprint'
import { BARGE, JOG, KICK, PITCH, STEP, clamp, wrap } from './rules.js';
import { PRANK } from './crowd.js';

const NOBODY = 99; // how far away someone is when there isn't anyone
const HALF_W = PITCH.w / 2;

export function createBots(sim, kit) {
  const { players, ball, tune } = sim;
  const { at, attack, mateOf, flat, angTo, pass, emit, star, canParty, fresh, WORN } = kit;
  const { peelNear, fanNear } = kit;

  function think(player) {
    player.input = { x: 0, z: 0, kick: false, fire: false, dodge: false };
    player.force = null;
    // Frozen is a setting, for trying things out on them. In practice they only do what the lesson says
    if (tune.freeze || sim.practice) {
      player.tell = 0;
      if (!tune.freeze) {
        sim.script?.(player, player.input);
      }
      return;
    }
    forgetOldPass(player);
    if (busy(player)) {
      return;
    }
    if (canParty(player)) {
      joinTheParty(player);
      return;
    }
    const foes = foesByDistance(player);
    const foe = foes[0];
    const decided =
      avoidTrouble(player, foes) ||
      followPlan(player) ||
      hitFan(player) ||
      useSpareMove(player, foe) ||
      escapePunt(player) ||
      keepPunching(player, foe);
    if (!decided) {
      playFootball(player, foes);
    }
  }

  function playFootball(player, foes) {
    const { owner } = sim;
    if (owner === player) {
      playWithBall(player, foes[0]);
    } else if (player.recv) {
      meetPass(player);
    } else if (owner && owner.team !== player.team) {
      defend(player, owner);
    } else if (owner) {
      support(player, owner, foes);
    } else {
      chaseLooseBall(player, foes[0]);
    }
  }

  // ---------- Small things the rest is made of ----------
  const distanceTo = (player, other) => flat(at(other), at(player));
  const canFire = (player) => sim.owner !== player && player.cdFire <= 0;
  // How far off someone is from straight ahead, in radians
  const angleOff = (player, other) => Math.abs(wrap(angTo(player, other) - player.face));
  const goalZ = (player) => (attack(player.team) * PITCH.l) / 2;
  // What they know about their character
  const knowHow = (player) => WORN[player.item]?.bot;

  function foesByDistance(player) {
    return players
      .filter((other) => other.team !== player.team && other.state !== 'down')
      .sort((a, b) => distanceTo(player, a) - distanceTo(player, b));
  }

  // Push the stick toward a place, unless they're already within stop metres of it
  function runTo(player, x, z, { sprint = false, stop = 0.4 } = {}) {
    const from = at(player);
    const dx = x - from.x;
    const dz = z - from.z;
    const distance = Math.hypot(dx, dz);
    const hasBreath = !player.spent && (player.wind > 0.3 || player.sprint > 0);
    const push = sprint && hasBreath ? 1 : JOG;
    if (distance > stop) {
      player.input.x = (dx / distance) * push;
      player.input.z = (dz / distance) * push;
    }
  }

  // Do a character's move, if there is one. True if there was
  function use(player, speed) {
    if (!speed) {
      return false;
    }
    player.input.fire = true;
    player.force = speed;
    return true;
  }

  // Bots show their hand before they swing: a "!", then followPlan does it
  function warn(player, victim, speed) {
    player.tell = 0.3 / (0.6 + 0.4 * tune.bots);
    player.plan = { victim, speed };
    emit('tell', at(player), { by: player.id });
  }

  // Swing at them, once they're close enough and it's had wait seconds to think about it
  function tryHit(player, victim, wait) {
    const distance = distanceTo(player, victim);
    const canDive = player.sprint > 0.6 && distance < 4 && distance > 2 && angleOff(player, victim) < 0.5;
    const outOfReach = !canDive && distance > 2.6;
    if (victim.inv > 0 || player.cdFire > 0 || player.slow > 0 || outOfReach) {
      player.think = Math.min(player.think, (wait * (0.5 + Math.random())) / tune.bots);
      return;
    }
    player.think -= STEP;
    if (player.think <= 0) {
      player.think = wait;
      warn(player, victim, canDive ? 'sprint' : 'jog');
    }
  }

  // A crate or a loose character worth going for, if they aren't anyone yet
  function lootNear(player) {
    if (player.item || player.roll) {
      return null;
    }
    return sim.items.find((item) => item.t > 0.5 && flat(item, at(player)) < 9);
  }

  function fetch(player, loot) {
    runTo(player, loot.x, loot.z, { sprint: true, stop: 0.1 });
  }

  // ---------- When there's nothing to decide ----------
  function forgetOldPass(player) {
    if (!player.recv) {
      return;
    }
    player.recv.t -= STEP;
    if (player.recv.t <= 0) {
      player.recv = null;
    }
  }

  // Aiming, being held, on the floor or in the middle of a move
  function busy(player) {
    if (player.state === 'aim') {
      player.input.fire = player.aim.t < player.aimFor;
      return true;
    }
    if (player.state === 'held') {
      player.input.kick = Math.random() < 0.12 * tune.bots; // wriggle
      return true;
    }
    const duringMove = sim.moves[player.act?.kind]?.bot;
    if (duringMove) {
      duringMove(player, player.input);
      return true;
    }
    return player.state !== 'up';
  }

  function joinTheParty(player) {
    const scorer = star();
    player.tell = 0;
    if (scorer !== player) {
      const { x, z } = at(scorer);
      runTo(player, x, z, { sprint: true, stop: 1.6 });
    }
  }

  // ---------- Before anything about the ball ----------
  // See it coming, sometimes: slip sideways out of a tackle or a punch
  function avoidTrouble(player, foes) {
    const attacker = foes.find(
      (foe) =>
        foe.act && distanceTo(player, foe) < sim.moves[foe.act.kind].scares && angleOff(foe, player) < 0.5,
    );
    if (!attacker) {
      return false;
    }
    if (canFire(player) && use(player, knowHow(player)?.attacked?.(player))) {
      return true;
    }
    const chance = attacker.act.kind === 'dive' ? 0.013 : 0.035;
    if (player.cdDodge > 0 || Math.random() >= chance * tune.bots) {
      return false;
    }
    const way = attacker.face + (Math.random() < 0.5 ? 1.4 : -1.4);
    player.input.x = Math.sin(way);
    player.input.z = Math.cos(way);
    if (fresh(player)) {
      player.input.way = wrap(way);
      player.input.dodge = true;
    }
    return true;
  }

  // The "!" is showing. Close in, and swing when it's over
  function followPlan(player) {
    // The host changed, and the plan went with them
    if (player.tell > 0 && !player.plan) {
      player.tell = 0;
    }
    if (!(player.tell > 0)) {
      return false;
    }
    const { victim, speed } = player.plan;
    const from = at(player);
    const to = at(victim);
    player.tell -= STEP;
    if (speed === 'sprint') {
      runTo(player, to.x, to.z, { sprint: true, stop: 0 });
    } else {
      player.input.x = clamp((to.x - from.x) * 0.2, -0.4, 0.4);
      player.input.z = clamp((to.z - from.z) * 0.2, -0.4, 0.4);
    }
    if (player.tell <= 0) {
      player.face = angTo(player, victim, speed === 'sprint' ? 0.05 : 0);
      use(player, speed);
      player.aimFor = 0.7 + Math.random() * 1.1;
    }
    return true;
  }

  // One of the other coach's fans, in the way
  function hitFan(player) {
    const fan = canFire(player) && fanNear(player);
    const canHit = !player.item || player.sprint > 0.5;
    if (!fan || !canHit || Math.random() >= 0.05 * tune.bots) {
      return false;
    }
    const from = at(player);
    player.face = Math.atan2(fan.x - from.x, fan.z - from.z);
    return use(player, player.item ? 'sprint' : 'jog');
  }

  // Nothing better to do with their character
  function useSpareMove(player, foe) {
    const nearest = foe ? distanceTo(player, foe) : NOBODY;
    return canFire(player) && use(player, knowHow(player)?.spare?.(player, nearest));
  }

  // Out from under it, most of the time
  function escapePunt(player) {
    const { lob } = sim;
    const from = at(player);
    if (!lob || flat(lob, from) >= 2.2) {
      return false;
    }
    const distance = flat(lob, from) || 1;
    player.input.x = ((from.x - lob.x) / distance) * JOG;
    player.input.z = ((from.z - lob.z) / distance) * JOG;
    return tune.bots > 0 && Math.random() < 0.8;
  }

  // Landed one: keep swinging, if they're quick enough
  function keepPunching(player, foe) {
    const midCombo = player.comboT > 0 && !player.item;
    if (!midCombo || !foe || foe.inv || distanceTo(player, foe) >= 3.2) {
      return false;
    }
    const { x, z } = at(foe);
    runTo(player, x, z, { stop: 0.2 });
    player.force = 'jog';
    player.input.fire = player.cdFire <= 0 && Math.random() < 0.16 * tune.bots;
    return true;
  }

  // ---------- With the ball ----------
  function playWithBall(player, foe) {
    const { input } = player;
    const from = at(player);
    const mate = mateOf(player);
    const toGoal = Math.hypot(from.x, goalZ(player) - from.z);
    const nearest = foe ? distanceTo(player, foe) : NOBODY;
    const foeIsBehind = !!foe && (at(foe).z - from.z) * attack(player.team) < 0;
    const open = nearest > 3.5 || foeIsBehind;

    if (player.charge > 0) {
      // Charging a cannon, or letting go early if someone's coming
      aimKick(player, player.charge < player.aimFor && nearest > 2.2);
      runTo(player, 0, goalZ(player));
      return;
    }
    if (player.call > 0 && mate.state !== 'down') {
      player.call = 0;
      pass(player);
      return;
    }
    if (player.cdFire <= 0) {
      input.fire = wantsBallMove(player, foe, { nearest, open, toGoal });
    }
    runTo(player, clamp(from.x, -2, 2), goalZ(player), { sprint: open });
    if (!open) {
      if (wantsToPass(player, mate)) {
        pass(player);
        return;
      }
      weave(player);
    }
    const facingGoal = Math.abs(wrap(player.face - Math.atan2(-from.x, goalZ(player) - from.z))) < 0.9;
    if (toGoal < 12 && facingGoal && Math.random() < 0.05) {
      aimKick(player, true);
      player.aimFor = nearest > 4.5 && Math.random() < 0.5 ? KICK.full : 0;
    }
  }

  // Hold Kick, straight ahead and as hard as it goes. Letting go is the kick
  function aimKick(player, holding) {
    player.input.kick = holding;
    player.input.pow = 1;
    player.input.to = wrap(player.face);
  }

  // Their one move with the ball: when someone's close, and for the characters, now and then on the way to
  // goal
  function wantsBallMove(player, foe, { nearest, open, toGoal }) {
    if (!player.item) {
      return (
        !open &&
        nearest < 3.6 &&
        player.wind > BARGE.cost &&
        !player.spent &&
        angleOff(player, foe) < 0.7 &&
        Math.random() < 0.04 * tune.bots
      );
    }
    const ownIdea = knowHow(player)?.ball;
    if (ownIdea) {
      return ownIdea(player, nearest, toGoal);
    }
    let chance = 0;
    if (nearest < 4.5) {
      chance = 0.03;
    } else if (toGoal < 16) {
      chance = 0.012;
    }
    return Math.random() < chance * tune.bots;
  }

  function wantsToPass(player, mate) {
    const distance = distanceTo(player, mate);
    const ahead = (at(mate).z - at(player).z) * attack(player.team);
    return mate.state === 'up' && distance > 4 && distance < 17 && ahead > -6 && Math.random() < 0.03;
  }

  // Side to side past whoever's in the way, and off the walls
  function weave(player) {
    const { input } = player;
    const { x } = at(player);
    if (Math.random() < 0.02) {
      player.side *= -1;
    }
    let side = player.side;
    if (x > HALF_W - 3) {
      side = -1;
    } else if (x < 3 - HALF_W) {
      side = 1;
    }
    input.x += side * 0.7;
    const tooFar = Math.hypot(input.x, input.z) / JOG;
    if (tooFar > 1) {
      input.x /= tooFar;
      input.z /= tooFar;
    }
  }

  // A pass is on its way
  function meetPass(player) {
    const position = ball.translation();
    if (flat(position, at(player)) < 6) {
      const velocity = ball.linvel();
      const x = position.x + velocity.x * 0.25;
      const z = position.z + velocity.z * 0.25;
      runTo(player, x, z, { stop: 0.1 });
    } else {
      runTo(player, player.recv.x, player.recv.z, { sprint: true });
    }
  }

  // ---------- They have the ball ----------
  // One bot presses, and the other holds the goal side
  function defend(player, owner) {
    const mate = mateOf(player);
    const distance = distanceTo(player, owner);
    const closest = mate.state === 'down' || distance <= distanceTo(mate, owner);
    const loot = lootNear(player);
    if (closest && owner.act?.kind === 'rodeo' && !(player.tell > 0)) {
      waitOutRodeo(player, owner, distance);
    } else if (closest) {
      press(player, owner, distance);
    } else if (loot) {
      fetch(player, loot);
    } else {
      guardGoal(player, owner, distance);
    }

    const farMove = knowHow(player)?.far;
    const inRange = distance > 4 && distance < 16;
    const ready = !(player.tell > 0) && player.cdFire <= 0;
    if (farMove && ready && inRange && Math.random() < 0.012 * tune.bots) {
      warn(player, owner, farMove(player, distance));
    }
  }

  // Wait at the edge of it, then dive under
  function waitOutRodeo(player, owner, distance) {
    const from = at(player);
    const to = at(owner);
    if (distance < 3.4) {
      runTo(player, from.x * 2 - to.x, from.z * 2 - to.z);
    } else if (distance > 4.6) {
      runTo(player, to.x, to.z, { sprint: true });
    }
    if (distance < 5.5 && player.cdFire <= 0 && Math.random() < 0.03 * tune.bots) {
      warn(player, owner, 'sprint');
    }
  }

  function press(player, owner, distance) {
    const position = at(owner);
    const velocity = owner.body.linvel();
    const x = position.x + velocity.x * 0.2;
    const z = position.z + velocity.z * 0.2;
    runTo(player, x, z, { sprint: distance > 3 || owner.sprint > 0.3, stop: 0.2 });
    tryHit(player, owner, 0.4);
  }

  // Halfway between them and the goal
  function guardGoal(player, owner, distance) {
    const { x, z } = at(owner);
    runTo(player, x * 0.5, (z - goalZ(player)) / 2, { sprint: distance > 9 });
    if (distance < 1.9) {
      tryHit(player, owner, 0.6);
    }
  }

  // ---------- Their teammate has the ball ----------
  // Clear the road, or run ahead
  function support(player, owner, foes) {
    const from = at(owner);
    const inTheWay = foes.slice().sort((a, b) => flat(at(a), from) - flat(at(b), from))[0];
    const loot = lootNear(player);
    if (inTheWay && distanceTo(player, inTheWay) < 4 && player.cdFire <= 0) {
      const { x, z } = at(inTheWay);
      runTo(player, x, z, { sprint: distanceTo(player, inTheWay) > 2.5, stop: 0.2 });
      tryHit(player, inTheWay, 0.5);
    } else if (loot) {
      fetch(player, loot);
    } else {
      const ahead = from.z + attack(player.team) * 6;
      const otherSide = from.x > 0 ? -5 : 5;
      const sprint = Math.abs(ahead - at(player).z) > 4;
      runTo(player, otherSide, clamp(ahead, -13, 13), { sprint });
    }
  }

  // ---------- Nobody has the ball ----------
  // Whoever's nearer goes for it, and the other one drops back
  function chaseLooseBall(player, foe) {
    const mate = mateOf(player);
    const position = ball.translation();
    const velocity = ball.linvel();
    const distance = flat(position, at(player));
    const mateDistance = flat(position, at(mate));
    const loot = lootNear(player);
    const ready = canFire(player) && !(player.tell > 0);
    if (ready && use(player, knowHow(player)?.loose?.(player, distance))) {
      return;
    }
    if (mate.state === 'down' || distance <= mateDistance + 0.3) {
      const x = position.x + velocity.x * 0.2;
      const z = position.z + velocity.z * 0.2;
      runTo(player, x, z, { sprint: distance > 5, stop: 0.1 });
    } else if (loot) {
      fetch(player, loot);
    } else {
      runTo(player, position.x * 0.5, clamp((position.z - goalZ(player)) / 2, -14, 14));
    }
    if (foe && distance < 3) {
      tryHit(player, foe, 1.2);
    }
  }

  // ---------- Banana peels and spilled drinks ----------
  // One of the two bots on a team watches where it's going, and the other one doesn't
  const isCareful = (player, prank) => !((prank.sz * 10 + player.id) & 1);

  function watchStep(player) {
    const { prank } = sim;
    const { input } = player;
    const push = Math.hypot(input.x, input.z);
    const onTheFloor = prank && prank.kind <= 1 && prank.t >= PRANK.fly;
    if (!onTheFloor || player.state !== 'up' || push < 0.3 || !isCareful(player, prank)) {
      return;
    }
    const isPeel = prank.kind === 0;
    if (isPeel && canFire(player) && peelNear(player) && Math.random() < 0.1) {
      use(player, 'jog'); // through it, with a fist
      return;
    }
    goRound(player, prank, push);
  }

  // Turn 45 degrees away from it, if they're about to step in it
  function goRound(player, prank, push) {
    const { input } = player;
    const from = at(player);
    const dx = prank.x - from.x;
    const dz = prank.z - from.z;
    const wayX = input.x / push;
    const wayZ = input.z / push;
    const ahead = dx * wayX + dz * wayZ;
    const aside = dx * wayZ - dz * wayX;
    const width = PRANK.reach[prank.kind] + 0.6;
    if (ahead < 0 || ahead > 4 || Math.abs(aside) > width) {
      return;
    }
    const side = aside > 0 ? -1 : 1;
    const x = wayX + wayZ * side;
    const z = wayZ - wayX * side;
    const scale = push / Math.hypot(x, z);
    input.x = x * scale;
    input.z = z * scale;
  }

  return (player) => {
    think(player);
    if (!tune.freeze && !sim.practice) {
      watchStep(player);
    }
  };
}
