// The cowboy: an aimed shot that takes timing, a quick one from the hip, a lasso, and the ball on a rope.
import { DAMAGE, PITCH, STAND_Y, STEP, ZERO, heading, mix, turn, zoneAt } from '../rules.js';

// The ball swings round him, width out, and knocks over anyone within reach of it, unless they dive under.
// Hang on for all of hold and he's dizzy
export const RODEO = { ready: 0.35, hold: 1.6, dizzy: 1, width: 2.2, reach: 1.1, spin: 11, pace: 0.6 };
// How many seconds a lasso drags you, how fast, and how many presses break it
const DRAG = { time: 0.95, speed: 10.5, presses: 4 };
const AIM = { least: 0.3, most: 4 }; // seconds before he can shoot, and before he has to
const SHOT_SPEED = 34;

export const cowboy = {
  ammo: 3,
  ranged: true,
  moves: { still: 'Hold to aim', jog: 'Hip shot', sprint: 'Lasso', ball: 'Rodeo' },
  create,
};

function create(sim, kit) {
  const { players, ball, tune } = sim;
  const { at, flat, emit, go, coast, act, finish, pick, angTo, spend, regain } = kit;
  const { knock, stun, slipped, parried, seize, place } = kit;
  const { fat, putInside, drop, hold, kept, settled, fling, goalward } = kit;

  // ---------- Jogging: from the hip ----------
  function hipShot(player) {
    const victim = pick(player, player.face, 1.2, 18);
    if (victim) {
      player.face = angTo(player, victim, 1 / SHOT_SPEED);
    }
    const from = at(player);
    const { dx, dz } = heading(player.face);
    player.cdFire = 0.8;
    player.aimAnim = 0.35;
    sim.shots.push({
      x: from.x + dx * 0.7,
      y: 1.05,
      z: from.z + dz * 0.7,
      dx,
      dz,
      life: 0.55,
      by: player,
    });
    spend(player);
    emit('shot', { x: from.x + dx, y: 1.1, z: from.z + dz }, { by: player.id, dx, dz });
  }

  function updateShots() {
    for (const shot of sim.shots) {
      // Two smaller steps, so fast shots can't skip past anyone
      for (let half = 0; half < 2 && shot.life > 0; half++) {
        moveShot(shot);
      }
    }
    sim.shots = sim.shots.filter((shot) => shot.life > 0);
  }

  function moveShot(shot) {
    shot.x += shot.dx * (SHOT_SPEED / 2) * STEP;
    shot.z += shot.dz * (SHOT_SPEED / 2) * STEP;
    shot.life -= STEP / 2;
    if (hitTheBall(shot) || hitSomeone(shot)) {
      shot.life = 0;
      return;
    }
    const inTheWall = Math.abs(shot.x) > PITCH.w / 2 || Math.abs(shot.z) > PITCH.l / 2;
    if (shot.life > 0 && inTheWall) {
      shot.life = 0;
      emit('spark', shot);
    }
  }

  // It pings off, even from someone's feet
  function hitTheBall(shot) {
    const position = ball.translation();
    const close = Math.hypot(position.x - shot.x, position.z - shot.z) < 0.65 && position.y < 1.9;
    if (sim.owner === shot.by || sim.phase !== 'play' || !close) {
      return false;
    }
    if (sim.owner) {
      sim.owner.noGrab = 0.5;
      sim.owner = null;
    }
    sim.lastTouch = shot.by;
    sim.lob = null;
    ball.setLinvel({ x: shot.dx * 18, y: 3, z: shot.dz * 18 }, true);
    emit('ping', position, { by: shot.by.id });
    return true;
  }

  function hitSomeone(shot) {
    for (const victim of players) {
      if (victim === shot.by || victim.state === 'down') {
        continue;
      }
      const position = at(victim);
      if (Math.hypot(position.x - shot.x, position.z - shot.z) < 0.6 && position.y < 2.2) {
        stun(victim, shot.dx, shot.dz, shot.by, DAMAGE.shot);
        return true;
      }
    }
    return false;
  }

  // ---------- Standing: the aimed shot ----------
  // player.aim is what he's aiming with. The names are short because it's sent to guests:
  //   v     who he's aiming at
  //   t     seconds spent aiming
  //   a, b  how far through its sway the crosshair is, up and down, and sideways
  //   u, h  where it is on the body: sideways from the middle, and height off the ground
  //   zone  what that would hit: 'head', 'body', 'leg' or 'miss'
  function startAim(player) {
    const victim = pick(player, player.face, 1.7, 40) || pick(player, player.face, 4, 40);
    player.aims++;
    player.state = 'aim';
    player.aim = {
      v: victim,
      t: 0,
      a: (player.aims * 2.4 + player.id) % 6.28,
      b: (player.aims * 3.7) % 6.28,
      u: 0,
      h: 1,
      zone: 'miss',
    };
    emit('aim', at(player), { by: player.id });
  }

  function aiming(player) {
    const { aim } = player;
    coast(player, 0.75);
    chooseTarget(player, aim);
    if (aim.v) {
      player.face = turn(player.face, angTo(player, aim.v), 0.3);
    }
    aim.t += STEP;
    sway(aim);

    const cantBeHit = !aim.v || aim.v.state === 'down' || aim.v.inv > 0;
    aim.zone = cantBeHit ? 'miss' : zoneAt(aim.u, aim.h);
    const stillAiming = player.input.fire || aim.t < AIM.least;
    if (!stillAiming || aim.t >= AIM.most) {
      fireAimed(player, aim);
    }
  }

  // Push the stick at someone else to switch
  function chooseTarget(player, aim) {
    const { x, z } = player.input;
    if (Math.hypot(x, z) > 0.5) {
      aim.v = pick(player, Math.atan2(x, z), 0.9, 40) || aim.v;
    }
    if (!aim.v || aim.v.state === 'down') {
      aim.v = pick(player, player.face, 4, 40) || aim.v;
    }
  }

  // The crosshair swings up and down past the ends of the body, so the head goes by quickly. It's wilder on
  // someone running, and steadies the longer you wait
  function sway(aim) {
    const velocity = aim.v?.body.linvel();
    const running = velocity ? Math.min(1, Math.hypot(velocity.x, velocity.z) / 11) : 0;
    const calm = mix(1, 0.6, Math.min(1, aim.t / 1.8));
    aim.a += STEP * 2.5 * tune.sway * (1 + running * 0.5);
    aim.b += STEP * 3.7 * tune.sway * (1 + running * 0.6);
    aim.u = Math.sin(aim.b) * 0.62 * calm * (1 + running * 0.9) + Math.sin(aim.b * 2.3) * 0.1;
    aim.h = 1 + Math.sin(aim.a) * 1.22 + Math.sin(aim.a * 2.7) * 0.08;
  }

  function fireAimed(player, aim) {
    const { v: victim, zone } = aim;
    const from = at(player);
    const { dx, dz } = heading(player.face);
    const target = victim ? at(victim) : { x: from.x + dx * 20, y: 0.9, z: from.z + dz * 20 };
    spend(player);
    player.state = 'up';
    player.aim = null;
    player.cdFire = 1;
    player.aimAnim = 0.45;
    player.slow = 0.3;
    go(player, -dx * 6, -dz * 6); // it kicks back

    // tx, ty, tz: where the bullet ends up. A miss carries on past them
    const past = zone === 'miss' ? 12 : 0;
    emit(
      'aimshot',
      { x: from.x + dx, y: 1.15, z: from.z + dz },
      {
        by: player.id,
        zone,
        dx,
        dz,
        tx: target.x + dz * -aim.u + dx * past,
        ty: target.y - 0.9 + aim.h,
        tz: target.z + dx * aim.u + dz * past,
      },
    );
    if (zone === 'head') {
      knock(victim, dx, dz, tune.shove * 0.75, player, { kind: 'head', ranged: true, dmg: DAMAGE.head });
    } else if (zone === 'body') {
      const hit = { kind: 'body', ranged: true, dmg: DAMAGE.body, up: 5, stop: 0.13 };
      knock(victim, dx, dz, tune.shove * 1.5, player, hit);
    } else if (zone === 'leg') {
      shootLeg(player, victim);
    }
  }

  // Legs go out from under them: they pitch forward, the way they were going
  function shootLeg(player, victim) {
    const { x, z } = victim.body.linvel();
    const speed = Math.hypot(x, z);
    const { dx, dz } = speed > 1 ? { dx: x / speed, dz: z / speed } : heading(victim.face);
    knock(victim, dx, dz, 4 + speed * 0.6, player, {
      kind: 'leg',
      ranged: true,
      dmg: DAMAGE.leg,
      up: 3.5,
      spin: 9,
      limp: 5,
      stop: 0.12,
    });
  }

  // ---------- The lasso, which is how his dive ends ----------
  function lasso(player, victim) {
    if (victim.state === 'held' || victim.inv > 0 || slipped(victim, player) || parried(victim, player)) {
      return;
    }
    seize(victim);
    player.miss = 0;
    player.sprint = 0;
    act(player, 'drag', DRAG.time, [victim]); // n counts their presses
    emit('lasso', at(player), { by: player.id, victim: victim.id });
  }

  function dragging(player) {
    const move = player.act;
    const [victim] = move.hits;
    if (victim?.state !== 'held') {
      finish(player);
      return;
    }
    const { x, z } = player.input;
    if (Math.hypot(x, z) > 0.12) {
      player.face = turn(player.face, Math.atan2(x, z), 0.07);
    }
    const facing = heading(player.face);
    go(player, facing.dx * DRAG.speed, facing.dz * DRAG.speed);

    if (move.n >= DRAG.presses) {
      breakFree(player, victim);
    } else if (move.t <= 0) {
      letGo(player, victim, facing);
    } else {
      pullAlong(player, victim, facing);
    }
  }

  function breakFree(player, victim) {
    player.state = 'stun';
    player.act = null;
    player.t = 0.6;
    victim.state = 'up';
    victim.inv = 0.7;
    emit('escape', at(victim), { by: victim.id, victim: player.id });
  }

  // Slung off to the side
  function letGo(player, victim, { dx, dz }) {
    finish(player);
    player.slow = 0.2;
    regain(player);
    victim.state = 'up';
    victim.inv = 0;
    const hit = { kind: 'dragged', dmg: DAMAGE.dragged, spin: 12, stop: 0.08 };
    knock(victim, dz, -dx, tune.shove * 0.6, player, hit);
  }

  // Over his head, then along the floor behind him
  function pullAlong(player, victim, { dx, dz }) {
    const move = player.act;
    const over = Math.min(1, (1 - move.t / move.dur) / 0.22);
    const ahead = mix(1.2, -1.9, over);
    const from = at(player);
    const height = STAND_Y + Math.sin(over * Math.PI) * 1.9;
    victim.face = player.face;
    place(victim, from.x + dx * ahead, height, from.z + dz * ahead);
    const { x, z } = player.body.linvel();
    victim.body.setLinvel({ x, y: 0, z }, true);
  }

  // ---------- With the ball: round on a rope ----------
  function spinning(player) {
    if (!kept(player, RODEO)) {
      return;
    }
    if (settled(player)) {
      floorAnyoneInReach(player);
    }
    // Or it's a shield that never ends
    if (player.act.t <= 0) {
      getDizzy(player);
    }
  }

  // Where the ball is on its circle
  function swingBall(player) {
    const move = player.act;
    const out = Math.min(1, (move.dur - move.t) / RODEO.ready);
    const { dx, dz } = heading(move.n - RODEO.spin * move.t);
    const distance = mix(0.95, RODEO.width, out) + fat();
    const from = at(player);
    putInside(from.x + dx * distance, mix(sim.ballR, 1.4, out), from.z + dz * distance);
    ball.setLinvel(ZERO, true);
  }

  // Friends too. A dive goes underneath
  function floorAnyoneInReach(player) {
    const { hits } = player.act;
    const from = at(player);
    const spot = ball.translation();
    for (const victim of players) {
      const position = at(victim);
      const reached = Math.hypot(position.x - spot.x, position.z - spot.z) <= RODEO.reach + fat();
      if (victim === player || hits.has(victim) || victim.act?.kind === 'dive' || !reached) {
        continue;
      }
      const distance = flat(position, from) || 1;
      const dx = (position.x - from.x) / distance;
      const dz = (position.z - from.z) / distance;
      const hit = { kind: 'dodgeball', ranged: true, dmg: DAMAGE.dodgeball, stop: 0.1 };
      if (knock(victim, dx, dz, tune.shove * 0.9, player, hit)) {
        hits.add(victim);
      }
    }
  }

  function getDizzy(player) {
    const { dx, dz } = heading(player.face);
    drop(player, dx, dz, 4);
    player.noGrab = RODEO.dizzy;
    player.state = 'stun';
    player.act = null;
    player.t = RODEO.dizzy;
    emit('dizzy', at(player), { by: player.id });
  }

  // ---------- For bots ----------
  // Head for the goal, and let go when it's close, or before time runs out
  function rideAtGoal(player, input) {
    const { d: distance, way } = goalward(player, input);
    const letGoBelow = distance < 14 ? RODEO.hold - 0.3 : 0.45;
    if (player.act.t < letGoBelow && Math.random() < 0.06) {
      input.dodge = true;
      input.way = way;
    }
  }

  return {
    still: startAim,
    jog: hipShot,
    ball: (player) => hold(player, 'rodeo', RODEO),
    touch: lasso,
    aiming,
    updateShots,
    acts: {
      drag: {
        tick: dragging,
        grips: true,
        mash: (move) => {
          move.n++;
        },
      },
      rodeo: {
        tick: spinning,
        ball: swingBall,
        flick: fling,
        waits: RODEO.hold,
        says: 'Flick it!',
        bot: rideAtGoal,
      },
    },
    bot: { far: (player, distance) => (distance > 7 ? 'still' : 'jog') },
  };
}
