// Things more than one character does: grabbing people, and moves that keep hold of the ball.
import { JOG, PITCH, clamp, heading, turn, wrap } from '../rules.js';
import { RODEO } from '../characters/cowboy.js';

export function createShared(sim, kit) {
  const { tune } = sim;
  const { emit, attack, at, go, goalAt, drop, fling, spend, act, settled, interrupt } = kit;

  // ---------- People ----------
  // Put someone here, but never in a wall
  function place(player, x, y, z) {
    const maxX = PITCH.w / 2 - 0.45;
    const maxZ = PITCH.l / 2 - 0.45;
    player.body.setTranslation({ x: clamp(x, -maxX, maxX), y, z: clamp(z, -maxZ, maxZ) }, true);
  }

  // Someone has hold of them. They can't do anything but mash
  function seize(victim) {
    drop(victim, 0, 0, 5);
    interrupt(victim);
    victim.state = 'held';
    victim.buf = null;
  }

  // Walk where the stick says, turning gently
  function steer(player, topSpeed) {
    const { x, z } = player.input;
    const push = Math.min(1, Math.hypot(x, z) / JOG);
    if (push <= 0.12) {
      go(player, 0, 0);
      return;
    }
    player.face = turn(player.face, Math.atan2(x, z), 0.16);
    const { dx, dz } = heading(player.face);
    go(player, dx * topSpeed * push, dz * topSpeed * push);
  }

  // Close to goal and facing it: a throw is a shot, and doesn't lean toward anyone
  function facingGoal(player) {
    const from = at(player);
    const goalZ = (attack(player.team) * PITCH.l) / 2;
    const { dx, dz } = heading(player.face);
    if (dz * goalZ <= 0 || Math.abs(goalZ - from.z) > 11) {
      return false;
    }
    const crossesAt = from.x + (dx * (goalZ - from.z)) / dz;
    return Math.abs(crossesAt) < goalAt(goalZ).w / 2 + 1;
  }

  // ---------- Keeping hold of the ball ----------
  // Start a move that does. numbers is the move's own: how long to get ready, how long to hold, how fast to walk
  function hold(player, kind, numbers) {
    player.cdFire = 1;
    player.sprint = 0;
    player.miss = 0;
    player.buf = null;
    sim.lastTouch = player;
    act(player, kind, numbers.ready + numbers.hold);
    player.act.n = wrap(player.face + RODEO.spin * player.act.dur); // where on its circle the ball starts
    spend(player);
    emit(kind, at(player), { by: player.id });
  }

  // The start of every tick of one: false if that's over, because they lost the ball or sent it
  function kept(player, numbers) {
    if (sim.owner !== player) {
      player.state = 'up';
      player.act = null;
      return false;
    }
    steer(player, tune.speed * numbers.pace);
    if (player.buf?.b === 'fire' && settled(player)) {
      player.buf = null;
      const { x, z } = player.input;
      fling(player, Math.hypot(x, z) > 0.25 ? Math.atan2(x, z) : player.face);
      return false;
    }
    return true;
  }

  // For bots: run at the goal. Says how far it is, and which way
  function goalward(player, input) {
    const from = at(player);
    const goalZ = (attack(player.team) * PITCH.l) / 2;
    const distance = Math.hypot(from.x, goalZ - from.z);
    input.x = (-from.x / distance) * JOG;
    input.z = ((goalZ - from.z) / distance) * JOG;
    return { d: distance, way: Math.atan2(-from.x, goalZ - from.z) };
  }

  return { place, seize, steer, facingGoal, hold, kept, goalward };
}
