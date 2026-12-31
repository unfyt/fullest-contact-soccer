// Getting hit. knock floors someone and stun only staggers them. Both say whether it landed, because a dodge
// or a parry beats them.
import { DAMAGE, DODGE, HEAL_WAIT, MISS_COST, ZERO, heading } from '../rules.js';

// How strong the house rules are. Check with tests/curses.js
const HURT = 1.5; // glass jaws: how much more it hurts
const FLY = 1.4; // and how much further you go

// Running out of health turns any hit into this one: the long way down
const KNOCKOUT = { up: 11, spin: 24, extra: 1.1, stop: 0.16 };
// Going down like this isn't somebody else's doing, so it isn't counted
const OWN_FAULT = ['trip', 'goal', 'slap', 'wet'];

export function createHits(sim, kit) {
  const { tune } = sim;
  const { rnd, emit, at, on, go, drop, cast, addItem, dropItem, tire } = kit;

  // Take some health. True if that was the last of it
  function damage(victim, amount) {
    victim.hurt = HEAL_WAIT;
    victim.hp = Math.max(0, victim.hp - amount * (on('fists', victim.team) ? HURT : 1));
    return victim.hp <= 0;
  }

  // Whatever they were in the middle of, they aren't now
  function interrupt(victim) {
    victim.act = null;
    victim.aim = null;
    victim.tell = 0;
    victim.sprint = 0;
    victim.combo = 0;
    victim.comboT = 0;
  }

  // Did they dodge it?
  function slipped(victim, by) {
    if (!by) {
      return false;
    }
    const move = victim.act;
    const dodge = DODGE[move?.kind];
    const isDive = ['dive', 'barge'].includes(by.act?.kind);
    // Dives are forgiving: any dodge beats one, for a while
    const slippedDive = isDive && victim.slip > 0 && ['up', 'act'].includes(victim.state);
    const midDodge = dodge && move.t >= move.dur * (1 - dodge.safe);
    if (!slippedDive && !midDodge) {
      return false;
    }
    // Only counts as a trick once per dodge
    if (!move?.landed) {
      emit('ole', at(victim), { by: victim.id });
    }
    if (move) {
      move.landed = true;
    }
    return true;
  }

  const canBeHit = (victim, by, ranged) =>
    victim.state !== 'down' && !(victim.inv > 0) && !slipped(victim, by) && !kit.parried(victim, by, ranged);

  // Floor someone. Both players lock in place for a beat, then the victim launches. Nobody else is paused, so
  // this works online.
  // by is who did it, or null. In options:
  //   kind     what it was, for the sound and the words
  //   dmg      health it takes
  //   ranged   nobody's body touched them, so whoever did it doesn't freeze, and it can't be reversed
  //   up, spin how high they go and how fast they turn
  //   stop     how long both freeze
  //   extra    longer on the floor
  //   limp     and how long they limp afterwards
  //   ko       it's a knockout, whatever health they have
  function knock(victim, dx, dz, power, by, options = {}) {
    if (!canBeHit(victim, by, options.ranged)) {
      return false;
    }
    const knockedOut = options.ko || (!!options.dmg && damage(victim, options.dmg));
    const hit = knockedOut
      ? { ...options, ...KNOCKOUT, kind: options.kind === 'head' ? 'head' : 'ko' }
      : options;
    const sprinting = victim.sprint > 0.5;
    const force = power * (sprinting ? 1.25 : 1) * (on('fists', victim.team) ? FLY : 1);

    drop(victim, dx, dz, 6);
    interrupt(victim);
    victim.state = 'down';
    victim.t = tune.down + (sprinting ? 0.4 : 0) + (hit.extra || 0);
    victim.buf = null;
    victim.flung = 0;
    if (hit.limp) {
      victim.limp = hit.limp + victim.t;
    }
    count(victim, by, hit.kind, knockedOut);
    sendFlying(victim, dx, dz, force, hit);
    if (by && !hit.ranged) {
      by.stop = victim.stop;
    }
    if (by) {
      loseCharacter(victim, dx, dz);
    }
    emit('hit', at(victim), {
      victim: victim.id,
      by: by ? by.id : -1,
      power: force,
      kind: hit.kind || 'haymaker',
      dx,
      dz,
    });
    return true;
  }

  // For the awards
  function count(victim, by, kind, knockedOut) {
    if (!OWN_FAULT.includes(kind) && (by || kind !== 'slip')) {
      victim.stats.floored++;
    }
    if (by && by !== victim) {
      by.stats.hits++;
      if (knockedOut) {
        by.stats.kos++;
      }
    }
  }

  // Not yet: they freeze first, and updatePlayer lets go of them
  function sendFlying(victim, dx, dz, force, hit) {
    const spin = hit.spin ?? force * 0.8;
    victim.body.lockRotations(false, true);
    victim.col.setFriction(0.7);
    victim.stop = hit.stop ?? 0.09;
    victim.launch = {
      lin: { x: dx * force, y: hit.up ?? 3.5 + force * 0.3, z: dz * force },
      ang: { x: dz * spin, y: (rnd() - 0.5) * 9, z: -dx * spin },
    };
  }

  // It lands on the floor for anyone to take
  function loseCharacter(victim, dx, dz) {
    if (victim.item && !cast(victim)) {
      dropItem(victim, dx, dz);
    }
    // The reel was still spinning, so the crate pops back out
    if (victim.roll > 0) {
      victim.roll = 0;
      const { x, z } = at(victim);
      const crate = victim.gold ? 'gold' : 'box';
      addItem(crate, x + dx * 3 + dz * 1.5, z + dz * 3 - dx * 1.5, 0, x, 1.8, z);
    }
  }

  // Light hit: lose the ball, stay on your feet. Unless it was the last of your health.
  // t: how long it lasts. push: how hard. stop: how long both freeze. n: which punch it was, or -1 if it
  // wasn't one
  function stun(victim, dx, dz, by, dmg, { t = 0.6, push = 9, stop = 0, n = -1 } = {}) {
    const ranged = n < 0;
    if (!canBeHit(victim, by, ranged)) {
      return false;
    }
    if (damage(victim, dmg)) {
      return knock(victim, dx, dz, tune.shove * 0.75, by, { ko: true, ranged });
    }
    drop(victim, dx, dz, 4);
    interrupt(victim);
    victim.state = 'stun';
    victim.t = t;
    by.stats.hits++;
    if (stop) {
      victim.stop = stop;
      by.stop = stop;
      victim.launch = { lin: { x: dx * push, y: 0, z: dz * push }, ang: ZERO };
    } else {
      go(victim, dx * push, dz * push);
    }
    emit('stun', at(victim), { victim: victim.id, by: by.id, dx, dz, n });
    return true;
  }

  // Swinging at nothing: each miss in a row costs more, and the third puts you on the floor
  function miss(player, slow, cost = MISS_COST) {
    // Only just up: that was them mashing to get there
    if (player.inv > 0.7) {
      return;
    }
    player.miss = player.missT > 0 ? player.miss + 1 : 1;
    player.missT = 2.5;
    player.combo = 0;
    player.comboT = 0;
    player.stats.missed++;
    if (cost) {
      tire(player, cost);
    }
    player.slow = slow * (player.miss > 1 ? 1.7 : 1);
    if (player.miss >= 3) {
      player.miss = 0;
      player.missT = 0;
      player.stats.tripped++;
      const { dx, dz } = heading(player.face);
      knock(player, dx, dz, 5, null, { kind: 'trip', up: 2.5, spin: 9, stop: 0.05 });
    }
  }

  // Someone who was thrown floors whoever they land on
  function bowl(thrown, victim, velocity, speed) {
    const { x, z } = velocity;
    knock(victim, x / speed, z / speed, tune.shove * 0.9, sim.players[thrown.thrower], {
      kind: 'bowled',
      ranged: true,
      dmg: DAMAGE.bowled,
      stop: 0.1,
    });
  }

  return { interrupt, slipped, knock, stun, miss, bowl };
}
