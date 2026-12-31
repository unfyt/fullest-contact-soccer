// The Fire button, for someone who isn't a character: punch, punch, haymaker. At a sprint it's a dive, and with
// the ball it's a barge.
import { BARGE, DAMAGE, DIVE, STEP, TACKLE_COST, heading } from '../rules.js';
import { ITEM_IDS } from '../items.js';

const PUNCH = { dur: 0.2, speed: 14, reach: 1.25 };

export function createFire(sim, kit) {
  const { players, ball, tune } = sim;
  const { emit, at, flat, go, drop, shoot, act, tire, pick, angTo, atPeel, slipped, knock, stun, miss } = kit;

  function doFire(player, speed) {
    if (kit.canParty(player)) {
      kit.celebrate(player);
      return;
    }
    if (player.cdFire > 0) {
      return;
    }
    const character = kit.WORN[player.item];
    if (sim.owner === player) {
      const move = character?.ball || barge;
      move(player);
    } else if (speed === 'sprint') {
      tackle(player); // everyone has the dive
    } else {
      const move = (!atPeel(player, speed) && character?.[speed]) || punch;
      move(player);
    }
  }

  // How far someone is from just in front of you
  function gapInFront(from, { dx, dz }, target) {
    return Math.hypot(target.x - from.x - dx * 0.7, target.z - from.z - dz * 0.7);
  }

  function finish(player) {
    player.state = 'up';
    player.act = null;
  }

  // ---------- Punch ----------
  // Landing one opens a short window for the next; missing closes it
  function punch(player) {
    const which = player.comboT > 0 ? player.combo : 0;
    faceSomething(player);
    act(player, 'punch', PUNCH.dur);
    player.act.n = which;
    player.cdFire = 0.9;
    emit('lunge', at(player), { by: player.id, n: which });
  }

  // An opponent, or else a fan, or else a banana peel
  function faceSomething(player) {
    const victim = pick(player, player.face, 1.4, 3.4);
    if (victim) {
      player.face = angTo(player, victim);
      return;
    }
    const target = kit.fanNear(player) || (kit.peelNear(player) && sim.prank);
    if (target) {
      const from = at(player);
      player.face = Math.atan2(target.x - from.x, target.z - from.z);
    }
  }

  function punching(player) {
    const move = player.act;
    const from = at(player);
    const facing = heading(player.face);
    go(player, facing.dx * PUNCH.speed, facing.dz * PUNCH.speed);
    if (kit.swat(player, facing.dx, facing.dz)) {
      move.landed = true;
      player.miss = 0;
    }

    for (const victim of players) {
      if (victim === player || move.hits.has(victim)) {
        continue;
      }
      const position = at(victim);
      if (gapInFront(from, facing, position) >= PUNCH.reach || Math.abs(position.y - from.y) >= 1.8) {
        continue;
      }
      move.hits.add(victim);
      if (landPunch(player, victim, move.n, facing)) {
        move.landed = true;
        player.miss = 0;
        move.t = Math.min(move.t, 0.04); // that's enough: on to the next one
        break;
      }
      const reversed = player.act !== move;
      if (reversed) {
        return;
      }
    }

    if (move.t > 0) {
      return;
    }
    finish(player);
    player.sprint = 0;
    if (move.landed) {
      player.slow = 0.05;
    } else {
      miss(player, 0.45);
    }
  }

  // The first two stagger, and the third floors
  function landPunch(player, victim, which, { dx, dz }) {
    const dmg = DAMAGE.punch[which];
    if (which === 2) {
      if (!knock(victim, dx, dz, tune.shove, player, { dmg, stop: 0.12 })) {
        return false;
      }
      player.combo = 0;
      player.comboT = 0;
      player.cdFire = 0.7;
      return true;
    }
    if (!stun(victim, dx, dz, player, dmg, { t: 0.5, push: 6, stop: 0.05, n: which })) {
      return false;
    }
    player.combo = which + 1;
    player.comboT = 0.6;
    player.cdFire = 0.1;
    return true;
  }

  // ---------- Dive ----------
  // Starts with a crouch, so people can see it coming
  function tackle(player) {
    tire(player, TACKLE_COST);
    const victim = pick(player, player.face, 0.6, 7);
    if (victim) {
      // The direction is settled now, so moving off it works
      const distance = Math.max(1, flat(at(victim), at(player)));
      player.face = angTo(player, victim, 1 / 14 + DIVE.ready / distance);
    }
    act(player, 'dive', DIVE.ready + DIVE.dur);
    player.act.n = ITEM_IDS.indexOf(player.item) + 1; // who you were when you jumped decides how it ends
    player.cdFire = 1;
    emit('crouch', at(player), { by: player.id });
  }

  function diving(player) {
    const move = player.act;
    const from = at(player);
    if (move.t > DIVE.dur) {
      const { x, z } = player.body.linvel();
      go(player, x * 0.93, z * 0.93); // still crouching
      return;
    }
    if (move.t + STEP > DIVE.dur) {
      leap(player);
    }
    const facing = heading(player.face);
    const speed = tune.speed * tune.sprint * DIVE.pace;
    go(player, facing.dx * speed, facing.dz * speed);

    const character = kit.WORN[ITEM_IDS[move.n - 1]];
    diveInto(player, move, from, facing, character);
    if (player.act !== move) {
      return; // it turned into something else, or they reversed it
    }
    headTheBall(player, move, from, facing);
    if (move.t <= 0) {
      landDive(player, move, from, character);
    }
  }

  function leap(player) {
    if (sim.owner === player) {
      sim.owner = null;
      player.noGrab = 0.4;
    }
    player.body.setLinvel({ x: 0, y: 4.6, z: 0 }, true);
    emit('dive', at(player), { by: player.id });
  }

  function diveInto(player, move, from, facing, character) {
    for (const victim of players) {
      if (victim === player || move.hits.has(victim)) {
        continue;
      }
      const position = at(victim);
      if (gapInFront(from, facing, position) >= DIVE.wide || Math.abs(position.y - from.y) >= 1.8) {
        continue;
      }
      move.hits.add(victim);
      if (character?.touch && victim.team !== player.team) {
        if (victim.state !== 'down') {
          character.touch(player, victim);
        }
      } else if (
        knock(victim, facing.dx, facing.dz, tune.shove * 1.35, player, {
          kind: 'tackle',
          dmg: DAMAGE.tackle,
          stop: 0.12,
        })
      ) {
        move.landed = true;
        player.miss = 0;
      }
      if (player.act !== move) {
        return;
      }
    }
  }

  // A diving header, if the ball is there
  function headTheBall(player, move, from, facing) {
    if (move.header || sim.owner || player.noGrab > 0) {
      return;
    }
    const position = ball.translation();
    const gap = Math.hypot(position.x - from.x - facing.dx * 0.8, position.z - from.z - facing.dz * 0.8);
    if (gap < 1.3 && position.y < 2.6) {
      move.header = true;
      shoot(player, 24, 2.5, 'header');
    }
  }

  function landDive(player, move, from, character) {
    finish(player);
    player.sprint = 0;
    emit('flop', from, { by: player.id });
    if (character?.land) {
      if (character.land(player)) {
        move.landed = true;
      }
      if (player.state !== 'up') {
        return;
      }
    }
    if (move.landed || move.header) {
      player.slow = 0.25;
    } else {
      faceplant(player);
    }
  }

  // Dived at nothing
  function faceplant(player) {
    player.stats.missed++;
    player.combo = 0;
    player.comboT = 0;
    tire(player, DIVE.cost);
    player.sprint = 0;
    player.slow = 0.7;
    const { dx, dz } = heading(player.face);
    if (knock(player, dx, dz, 5, null, { kind: 'trip', up: 1.5, spin: 7, stop: 0.03 })) {
      player.t = DIVE.whiff;
      player.stats.tripped++;
    }
  }

  // ---------- Barge ----------
  // With the ball it's one move, whatever speed you're going, so there's nothing to remember and Fire never
  // throws the ball away. Shoulder down, straight through them, and the ball comes too
  function barge(player) {
    if (player.spent || player.wind < BARGE.cost) {
      player.cdFire = 0.2;
      emit('nope', at(player), { by: player.id, n: BARGE.cost });
      return;
    }
    const victim = pick(player, player.face, 0.6, 5);
    if (victim) {
      player.face = angTo(player, victim, 1 / 13);
    }
    tire(player, BARGE.cost);
    player.cdFire = 1;
    player.sprint = 0;
    act(player, 'barge', BARGE.ready + BARGE.dur);
    emit('crouch', at(player), { by: player.id });
  }

  function charging(player) {
    const move = player.act;
    if (sim.owner !== player) {
      finish(player);
      player.slow = 0.3;
      return;
    }
    if (move.t > BARGE.dur) {
      const { x, z } = player.body.linvel();
      go(player, x * 0.8, z * 0.8); // still crouching
      return;
    }
    const from = at(player);
    if (move.t + STEP > BARGE.dur) {
      emit('barge', from, { by: player.id });
    }
    const facing = heading(player.face);
    go(player, facing.dx * BARGE.speed, facing.dz * BARGE.speed);

    bargeInto(player, move, from, facing);
    if (player.act === move && move.t <= 0) {
      finish(player);
      if (!move.landed) {
        player.slow = 0.35;
      }
    }
  }

  function bargeInto(player, move, from, facing) {
    for (const victim of players) {
      if (victim === player || move.hits.has(victim) || victim.state === 'down' || victim.inv > 0) {
        continue;
      }
      // Someone who's just dodged has to be closer
      const reach = victim.slip > 0 ? BARGE.close : BARGE.wide;
      if (gapInFront(from, facing, at(victim)) > reach) {
        continue;
      }
      move.hits.add(victim);
      if (slipped(victim, player)) {
        fumble(player, from, facing);
        return;
      }
      const hit = { kind: 'barge', dmg: DAMAGE.barge, stop: 0.1 };
      if (knock(victim, facing.dx, facing.dz, tune.shove * 1.1, player, hit)) {
        move.landed = true;
      }
      if (player.act !== move) {
        return;
      }
    }
  }

  // Nothing there to lean on
  function fumble(player, from, { dx, dz }) {
    drop(player, dx, dz, 3);
    player.state = 'stun';
    player.act = null;
    player.t = 0.6;
    player.stats.missed++;
    emit('fumble', from, { by: player.id });
  }

  return { doFire, punching, diving, charging };
}
