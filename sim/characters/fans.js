// The coach's fans: someone climbs out of the crowd and plays for him, badly. A fan is not a fifth player.
// Like the dog, he's a few numbers in sim.fans that run about and can be hit, so everything else can go on
// counting to four.
//
// What a fan is made of:
//   team, k       who he is: his team, and 0 or 1 for which of its two
//   by            the player whose idea he was
//   now, t        what he's doing, from NOW, and for how many seconds
//   x, z, vx, vz  where he is, and how fast he's going
//   sx            the side he came from, or is leaving by: -1 or 1
//   kick, bump    seconds until he can kick again, and until he can walk into someone again
import { PITCH, STEP, clamp, heading, mix, wrap } from '../rules.js';

// Over the boards, playing, knocked over, going home
export const NOW = { climb: 0, play: 1, flat: 2, home: 3 };
export const FAN = {
  max: 2, // on each team
  climb: 0.9, // seconds to get over the boards
  lasts: 10, // seconds he plays for
  tired: 2, // and how many of those he spends puffing
  flat: 1.7, // seconds on the floor
  speed: 6,
  puffed: 1.6, // how fast he goes when he's tired
  home: 4.5, // and on the way home
  wide: 1.1, // how close he has to be to walk into someone
  hit: 1.5, // how close a player has to be to flatten him
  kick: 15, // how hard he kicks
  wild: 0.9, // how far off his kicks can be, in radians
  sorry: 0.4, // how many seconds he staggers you for
};
const HALF_W = PITCH.w / 2;
const HALF_L = PITCH.l / 2;

export function createFans(sim, kit) {
  const { players, ball } = sim;
  const { at, attack, flat, emit, rnd, stun, spend } = kit;

  const playingFor = (team) => sim.fans.filter((fan) => fan.team === team && fan.now < NOW.flat);
  const benchFull = (player) => playingFor(player.team).length >= FAN.max;

  // Over the nearest side, a bit ahead of whoever called him
  function callFan(player) {
    const { team } = player;
    const from = at(player);
    const side = from.x < 0 ? -1 : 1;
    const z = clamp(from.z + attack(team) * 2, -HALF_L + 3, HALF_L - 3);
    const which = playingFor(team).some((fan) => fan.k === 0) ? 1 : 0;
    // Anyone still on his way home makes room
    sim.fans = sim.fans.filter((fan) => fan.team !== team || fan.k !== which);
    spend(player);
    sim.fans.push({
      team,
      k: which,
      by: player.id,
      now: NOW.climb,
      x: side * (HALF_W + 2.6),
      z,
      vx: 0,
      vz: 0,
      sx: side,
      t: 0,
      kick: 0,
      bump: 0,
    });
    emit('sub', { x: side * HALF_W, y: 1, z }, { by: player.id });
  }

  // ---------- Every tick ----------
  function runFans() {
    for (const fan of sim.fans) {
      updateFan(fan);
    }
    sim.fans = sim.fans.filter((fan) => Math.abs(fan.x) < HALF_W + 2.7);
  }

  function updateFan(fan) {
    fan.t += STEP;
    fan.kick = Math.max(0, fan.kick - STEP);
    fan.bump = Math.max(0, fan.bump - STEP);
    if (fan.now === NOW.climb) {
      climbIn(fan);
      return;
    }
    if (fan.now === NOW.play) {
      if (struck(fan)) {
        return;
      }
      play(fan);
    }
    if (fan.now === NOW.flat) {
      lieThere(fan);
    }
    if (fan.now === NOW.home) {
      fan.vx = fan.sx * FAN.home;
      fan.vz = 0;
    }
    move(fan);
  }

  function climbIn(fan) {
    const over = Math.min(1, fan.t / FAN.climb);
    fan.x = fan.sx * mix(HALF_W + 2.6, HALF_W - 1.3, over);
    if (over >= 1) {
      fan.now = NOW.play;
      fan.t = 0;
      fan.vx = -fan.sx * 3;
    }
  }

  function play(fan) {
    if (sim.phase === 'play') {
      chaseTheBall(fan);
    } else {
      fan.vx *= 0.9;
      fan.vz *= 0.9;
    }
    if (fan.t > FAN.lasts) {
      goHome(fan);
    }
  }

  function lieThere(fan) {
    if (fan.t > 0.8) {
      fan.vx *= 0.88;
      fan.vz *= 0.88;
    }
    if (fan.t > FAN.flat) {
      goHome(fan);
    }
  }

  // Out by the nearest side
  function goHome(fan) {
    fan.now = NOW.home;
    fan.t = 0;
    fan.sx = fan.x < 0 ? -1 : 1;
  }

  function move(fan) {
    fan.x += fan.vx * STEP;
    fan.z = clamp(fan.z + fan.vz * STEP, -HALF_L + 0.6, HALF_L - 0.6);
    if (fan.now !== NOW.home) {
      fan.x = clamp(fan.x, -HALF_W + 0.6, HALF_W - 0.6);
    }
  }

  // ---------- Playing ----------
  // Straight at the ball, like a toddler
  function chaseTheBall(fan) {
    const tired = fan.t > FAN.lasts - FAN.tired;
    const target = whereTo(fan);
    const distance = flat(target, fan) || 1;
    const wobble = Math.sin(fan.t * 2.3 + fan.k * 2) * 0.5;
    const { dx, dz } = heading(Math.atan2(target.x - fan.x, target.z - fan.z) + wobble);
    let speed = distance < 0.6 ? 0 : FAN.speed;
    if (tired) {
      speed = FAN.puffed;
    }
    fan.vx = mix(fan.vx, dx * speed, 0.07);
    fan.vz = mix(fan.vz, dz * speed, 0.07);
    if (tired) {
      return;
    }
    if (sim.owner) {
      walkInto(fan, sim.owner);
    } else {
      kickIfClose(fan);
    }
  }

  // If his side has the ball, he gets in somebody's way instead
  function whereTo(fan) {
    const { owner } = sim;
    if (owner?.team === fan.team) {
      const from = at(owner);
      const nearest = players
        .filter((player) => player.team !== fan.team && player.state !== 'down')
        .sort((a, b) => flat(at(a), from) - flat(at(b), from))[0];
      if (nearest) {
        return at(nearest);
      }
    }
    return sim.lob || (owner ? at(owner) : ball.translation());
  }

  function kickIfClose(fan) {
    const position = ball.translation();
    const close = flat(position, fan) < 1 + sim.ballR * 0.3 && position.y < 1.3;
    if (sim.hot || sim.lob || fan.kick > 0 || !close) {
      return;
    }
    // Roughly the right way
    const goalZ = (attack(fan.team) * PITCH.l) / 2;
    const atGoal = Math.atan2(-position.x, goalZ - position.z);
    const { dx, dz } = heading(atGoal + (rnd() - 0.5) * FAN.wild);
    fan.kick = 0.8;
    sim.lastTouch = players[fan.by];
    ball.setLinvel({ x: dx * FAN.kick, y: 3.5, z: dz * FAN.kick }, true);
    emit('kick', position, { by: -1, kind: 'fan', c: 0.3, dx, dz });
  }

  function walkInto(fan, owner) {
    if (owner.team === fan.team || fan.bump > 0 || flat(at(owner), fan) >= FAN.wide) {
      return;
    }
    const speed = Math.hypot(fan.vx, fan.vz) || 1;
    fan.bump = 1.5;
    const landed = stun(owner, fan.vx / speed, fan.vz / speed, players[fan.by], 4, {
      t: FAN.sorry,
      push: 4,
    });
    if (landed) {
      emit('sorry', { x: fan.x, y: 1, z: fan.z }, { by: fan.by });
    }
  }

  // ---------- Getting hit ----------
  // By anything that would floor a player, whoever's it is
  const struck = (fan) => struckByPlayer(fan) || struckByBall(fan) || struckByShot(fan);

  function flatten(fan, dx, dz, by) {
    fan.now = NOW.flat;
    fan.t = 0;
    fan.vx = dx * 10;
    fan.vz = dz * 10;
    emit('fanout', { x: fan.x, y: 1, z: fan.z }, { by: by ? by.id : -1, dx, dz });
  }

  function struckByPlayer(fan) {
    for (const player of players) {
      const from = at(player);
      const distance = flat(from, fan);
      const move = player.act;
      const { x, z } = player.body.linvel();
      const swinging = move && move.t <= sim.moves[move.kind].fells;
      const thrown = player.state === 'down' && !player.off && Math.hypot(x, z) > 6;
      const roped = move?.kind === 'rodeo' && flat(ball.translation(), fan) < 1.2;
      const bodyHit = (swinging || thrown) && distance <= FAN.hit;
      if (!roped && !bodyHit) {
        continue;
      }
      if (swinging) {
        move.landed = true;
        player.miss = 0;
        if (move.kind === 'punch') {
          move.t = Math.min(move.t, 0.04);
        }
      }
      const dx = (fan.x - from.x) / (distance || 1);
      const dz = (fan.z - from.z) / (distance || 1);
      flatten(fan, dx, dz, player);
      return true;
    }
    return false;
  }

  function struckByBall(fan) {
    const position = ball.translation();
    const { x, z } = ball.linvel();
    const speed = Math.hypot(x, z);
    if (!sim.hot || speed <= 13 || position.y >= 2.4 || flat(position, fan) >= 1.2) {
      return false;
    }
    flatten(fan, x / speed, z / speed, sim.hot.by);
    return true;
  }

  function struckByShot(fan) {
    const shot = sim.shots.find((other) => flat(other, fan) < 0.7);
    if (!shot) {
      return false;
    }
    shot.life = 0;
    flatten(fan, shot.dx, shot.dz, shot.by);
    return true;
  }

  // One of theirs in front of you, for turning a punch toward
  function fanNear(player, reach = 2.4) {
    const from = at(player);
    return sim.fans.find((fan) => {
      const direction = Math.atan2(fan.x - from.x, fan.z - from.z);
      return (
        fan.now === NOW.play &&
        fan.team !== player.team &&
        flat(fan, from) < reach &&
        Math.abs(wrap(direction - player.face)) < 1.2
      );
    });
  }

  return { benchFull, callFan, runFans, flatten, fanNear };
}
