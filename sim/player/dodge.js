// Dodging: a hop from standing, a step from a jog, a roll from a sprint. Hits pass through you early on, which
// slipped() in hits.js checks.
import { BALL_DODGE, DIVE, DODGE, JOG, SECOND_WIND, heading } from '../rules.js';

export function createDodge(sim, kit) {
  const { tune } = sim;
  const { emit, at, go, act, tire } = kit;

  // Where the stick would have you jogging. on: whether you're pushing it at all
  function cruise(player) {
    const { x, z } = player.input;
    const stick = Math.hypot(x, z);
    if (stick <= 0.25) {
      return { x: 0, z: 0, on: false };
    }
    const scale = (tune.speed * 0.85 * Math.min(1, stick / JOG)) / stick;
    return { x: x * scale, z: z * scale, on: true };
  }

  // Your speed picks the dodge. Its direction is player.way, which needn't be the way you're running
  function dodgeKind(player) {
    if (player.ran > 0) {
      return 'roll';
    }
    return cruise(player).on ? 'step' : 'hop';
  }

  const dodgeCost = (player) => (sim.owner === player ? BALL_DODGE : DODGE[dodgeKind(player)].cost);
  // Enough breath for the dodge you'd do now
  const fresh = (player) => !player.spent && player.wind >= dodgeCost(player) - 0.001;
  // How much breath you need before you can dodge or sprint, which the ring at your feet draws
  const breathNeeded = (player) => Math.max(dodgeCost(player), player.spent ? SECOND_WIND : 0);

  function dodge(player) {
    const kind = dodgeKind(player);
    const seconds = DODGE[kind].dur;
    const cost = dodgeCost(player);
    if (kind === 'roll' && !cruise(player).on) {
      player.face = player.way;
    }
    act(player, kind, seconds);
    player.act.n = player.way;
    player.cdDodge = seconds + 0.45;
    player.slip = DIVE.slip;
    player.comboT = 0;
    player.combo = 0;
    tire(player, cost);
    emit(kind, at(player), { by: player.id });
  }

  // You keep running underneath it: whatever part of your run is across the dodge carries on, and all of it
  // comes back after
  function dodging(player) {
    const move = player.act;
    const { speed } = DODGE[move.kind];
    const { dx, dz } = heading(move.n);
    const run = cruise(player);
    const along = run.x * dx + run.z * dz;
    const acrossX = run.x - dx * along;
    const acrossZ = run.z - dz * along;
    go(player, dx * speed + acrossX * 0.7, dz * speed + acrossZ * 0.7);
    if (move.t > 0) {
      return;
    }

    player.state = 'up';
    player.act = null;
    if (move.kind === 'roll') {
      player.sprint = 0;
      if (!run.on) {
        player.slow = 0.12;
      }
    }
    if (run.on) {
      go(player, run.x, run.z);
    } else {
      go(player, dx * 4, dz * 4);
    }
  }

  return { cruise, fresh, breathNeeded, dodge, dodging };
}
