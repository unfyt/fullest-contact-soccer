// Kicking: letting go of Kick is the kick, and it goes where you aim. Sending the ball is in sim/ball.js.
import { KICK, STEP, clamp, heading, mix } from '../rules.js';

export function createKick(sim, kit) {
  const { ball } = sim;
  const { emit, at, mateOf, flat, go, fat, onTarget, meet, pass, shoot } = kit;

  // What letting go right now would do: a pass if mate is set, otherwise a shot at speed v. The arrow at your
  // feet draws this, so it can't say one thing and do another.
  //   k     how charged it is, 0 to 1. full: it's a cannon
  //   goal  aim assist found the goal
  function lineUp(player) {
    const aim = heading(player.to);
    const full = player.charge >= KICK.full;
    const charged = clamp((player.charge - KICK.wait) / (KICK.full - KICK.wait), 0, 1);
    const goal = onTarget(player, at(player), aim.dx, aim.dz);

    // With both in line, a gentle flick passes and a hard one shoots
    const hard = player.pow >= KICK.firm || charged > 0.5;
    const mate = mateOf(player);
    if (!full && mate.state !== 'down' && !(goal && hard)) {
      const to = meet(player, mate);
      const inRange = to.d > KICK.near && to.d < KICK.far;
      const inLine = to.dx * aim.dx + to.dz * aim.dz > Math.cos(KICK.snap);
      if (inRange && inLine) {
        return { ...to, k: charged, full, mate: true };
      }
    }

    const flicked = mix(KICK.soft, KICK.hard, player.pow);
    const speed = full ? KICK.cannon : mix(flicked, KICK.held, charged);
    return { ...(goal || aim), k: charged, full, goal: !!goal, v: speed };
  }

  function canReach(player) {
    if (sim.owner === player) {
      return true;
    }
    const position = ball.translation();
    const loose = !sim.owner && !sim.hot;
    return loose && flat(position, at(player)) <= 1.9 + fat() && position.y <= 2.4 + fat();
  }

  function doKick(player) {
    if (!canReach(player)) {
      player.kickAnim = 0.3; // at thin air
      return;
    }
    const plan = lineUp(player);
    player.charge = 0;
    if (plan.mate) {
      pass(player, plan);
      return;
    }
    if (plan.full) {
      shoot(player, plan.v, 2, 'cannon', player.to);
      // It kicks back
      go(player, -plan.dx * 5, -plan.dz * 5);
      player.slow = 0.25;
      return;
    }
    shoot(player, plan.v, mix(0.8, 2.4, player.pow), 'shot', player.to);
  }

  // Holding Kick charges it, for as long as you have the ball and stay on your feet
  function charge(player) {
    if (sim.owner !== player || player.state !== 'up') {
      player.charge = 0;
      return;
    }
    if (!player.input.kick) {
      return;
    }
    const before = player.charge;
    player.charge = Math.min(KICK.full, before + STEP);
    if (before <= KICK.wait && player.charge > KICK.wait) {
      emit('windup', at(player), { by: player.id });
    }
    if (before < KICK.full && player.charge >= KICK.full) {
      emit('loaded', at(player), { by: player.id });
    }
  }

  return { lineUp, doKick, charge };
}
