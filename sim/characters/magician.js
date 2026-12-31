// The magician: lifts the ball from across the court, swaps places, blinks through people, and hides the ball
// under his hat. The rare one.
import { DAMAGE, STAND_Y, clamp, turn, PITCH } from '../rules.js';

// how far away he can lift the ball, for how many seconds, and how high
const LEVITATE = { reach: 11, hold: 2.4, height: 1.9 };
export const HAT = { ready: 0.2, hold: 2.4, pace: 0.9 }; // how long it stays under there

export const magician = {
  ammo: 3,
  rare: true,
  moves: { still: 'Levitate', jog: 'Swap', sprint: 'Blink', ball: 'Under the hat' },
  create,
};

function create(
  sim,
  {
    at,
    attack,
    flat,
    emit,
    stun,
    act,
    go,
    spend,
    regain,
    slipped,
    pick,
    angTo,
    mateOf,
    place,
    hold,
    kept,
    over,
    fling,
    goalward,
  },
) {
  const { ball, tune } = sim;
  const { w, l } = PITCH;

  function castSwap(p) {
    const v = pick(p, p.face, 1.2, 17) || pick(p, p.face, 4, 17);
    p.cdFire = 1.2;
    if (v) {
      p.face = angTo(p, v);
    }
    act(p, 'cast', 0.42, v ? [v] : []);
    emit('cast', at(p), { by: p.id });
  }
  // trade places, and take the ball if they had it
  function swap(p, v) {
    spend(p);
    if (!v || v.state === 'down' || v.state === 'held' || v.inv > 0 || slipped(v, p)) {
      p.slow = 0.5;
      emit('fizzle', at(p), { by: p.id });
      return;
    }
    const a = { ...at(p) };
    const b = { ...at(v) };
    const had = sim.owner === v || sim.owner === p;
    if (had) {
      sim.owner = null;
    }
    p.body.setTranslation({ x: b.x, y: STAND_Y, z: b.z }, true);
    v.body.setTranslation({ x: a.x, y: STAND_Y, z: a.z }, true);
    go(p, 0, 0);
    stun(v, 0, 0, p, DAMAGE.swap, { t: 0.55, push: 0 });
    emit('swap', b, { by: p.id, victim: v.id, tx: a.x, tz: a.z });
    if (had) {
      ball.setTranslation(
        { x: b.x + Math.sin(p.face) * 0.9, y: sim.ballR, z: b.z + Math.cos(p.face) * 0.9 },
        true,
      );
      ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
      sim.owner = sim.lastTouch = p;
      p.noGrab = 0;
    }
  }
  // Standing: lift the ball from a distance, even off someone's feet, then flick to send it any way you like
  const inReach = (p) =>
    (!sim.owner || sim.owner !== mateOf(p)) && flat(ball.translation(), at(p)) < LEVITATE.reach;
  function summon(p) {
    const b = ball.translation();
    const q = at(p);
    const o = sim.owner;
    p.cdFire = 1;
    if (inReach(p)) {
      p.face = Math.atan2(b.x - q.x, b.z - q.z);
    }
    act(p, 'cast', 0.3, o && o !== p && inReach(p) ? [o] : []);
    p.act.n = 1;
    emit('cast', q, { by: p.id });
  }
  // n: 0 to swap places, 1 to lift the ball
  function casting(p) {
    const A = p.act;
    const vel = p.body.linvel();
    go(p, vel.x * 0.7, vel.z * 0.7);
    // an early flick waits for the ball
    if (A.n && p.buf?.b === 'dodge') {
      p.buf.t = 0.16;
    }
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      if (A.n) {
        levitate(p);
      } else {
        swap(p, [...A.hits][0]);
      }
    }
  }
  function levitate(p) {
    const o = sim.owner;
    if (!inReach(p) || (o && o !== p && slipped(o, p))) {
      p.slow = 0.5;
      emit('fizzle', at(p), { by: p.id });
      return;
    }
    if (o && o !== p) {
      o.noGrab = 0.6;
    }
    sim.owner = sim.lastTouch = p;
    sim.hot = null;
    p.recv = null;
    p.sprint = 0;
    p.miss = 0;
    if (p.buf?.b !== 'dodge') {
      p.buf = null;
    }
    act(p, 'levitate', LEVITATE.hold);
    spend(p);
    emit('levitate', ball.translation(), { by: p.id });
  }
  // float keeps it in the air. Getting hit drops it
  function hover(p) {
    const A = p.act;
    const vel = p.body.linvel();
    const { x, z } = p.input;
    const aimed = Math.hypot(x, z) > 0.25;
    go(p, vel.x * 0.7, vel.z * 0.7);
    if (sim.owner !== p) {
      p.state = 'up';
      p.act = null;
      return;
    }
    if (aimed) {
      p.face = turn(p.face, Math.atan2(x, z), 0.2);
    }
    if (p.buf?.b === 'fire' && A.t < A.dur - 0.15) {
      p.buf = null;
      fling(p, aimed ? Math.atan2(x, z) : p.face);
    } // Fire again works too, the way the stick points
    else if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      p.slow = 0.3;
      p.noGrab = 0.3;
      sim.owner = null;
    }
  }
  function float() {
    const b = ball.translation();
    const u = ball.linvel();
    ball.setLinvel({ x: u.x * 0.85, y: (LEVITATE.height - b.y) * 7 + 0.4, z: u.z * 0.85 }, true);
    ball.setAngvel({ x: 0, y: 5, z: 0 }, true);
  }
  // How his dive ends straight through them, out the other side with the ball
  function blink(p, v) {
    const had = sim.owner === v;
    const q = { ...at(v) };
    const a = { ...at(p) };
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    if (had) {
      sim.owner = null;
    }
    if (!stun(v, 0, 0, p, DAMAGE.swap, { t: 0.55, push: 0 })) {
      if (had && sim.owner === null && v.state !== 'down') {
        sim.owner = v;
      }
      return;
    }
    place(p, q.x + fx * 1.6, STAND_Y, q.z + fz * 1.6);
    p.state = 'up';
    p.act = null;
    p.miss = 0;
    p.sprint = 0;
    go(p, fx * tune.speed, fz * tune.speed);
    if (had) {
      regain(p);
    }
    emit('blink', at(p), { by: p.id, victim: v.id, tx: a.x, tz: a.z });
    if (had) {
      const b = at(p);
      ball.setTranslation(
        {
          x: clamp(b.x + fx * 0.9, -w / 2 + sim.ballR, w / 2 - sim.ballR),
          y: sim.ballR,
          z: clamp(b.z + fz * 0.9, -l / 2 + sim.ballR, l / 2 - sim.ballR),
        },
        true,
      );
      ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
      sim.owner = sim.lastTouch = p;
      p.noGrab = 0;
    }
  }
  // With the ball: under the hat. Any hit knocks it out
  function hiding(p) {
    const A = p.act;
    const q = at(p);
    if (!kept(p, HAT)) {
      return;
    }
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      p.slow = 0.3;
      const fx = Math.sin(p.face);
      const fz = Math.cos(p.face);
      ball.setTranslation(
        {
          x: clamp(q.x + fx, sim.ballR - w / 2, w / 2 - sim.ballR),
          y: sim.ballR + 0.3,
          z: clamp(q.z + fz, sim.ballR - l / 2, l / 2 - sim.ballR),
        },
        true,
      );
    }
  }
  // Bots: flick it at the goal, and carry it there under the hat
  function aim(p, inp) {
    if (p.act.t < LEVITATE.hold - 0.6 && Math.random() < 0.05) {
      const b = ball.translation();
      inp.dodge = true;
      inp.way = Math.atan2(-b.x, (attack(p.team) * l) / 2 - b.z);
    }
  }
  function drive(p, inp) {
    const { d, way } = goalward(p, inp);
    if (p.act.t < (d < 14 ? 1.3 : 0.45) && Math.random() < 0.06) {
      inp.dodge = true;
      inp.way = way;
    }
  }

  return {
    still: summon,
    jog: castSwap,
    ball: (p) => hold(p, 'hat', HAT),
    touch: blink,
    acts: {
      cast: { tick: casting },
      levitate: { tick: hover, ball: float, flick: fling, says: 'Flick it!', bot: aim },
      hat: {
        tick: hiding,
        ball: (p) => over(p, 1.2),
        flick: fling,
        waits: HAT.hold,
        says: 'Flick it!',
        bot: drive,
      },
    },
    bot: {
      far: (p, d) => (d < LEVITATE.reach - 1 && Math.random() < 0.6 ? 'still' : 'jog'),
      loose: (p, d) => d > 2.5 && d < LEVITATE.reach - 1 && Math.random() < 0.012 * tune.bots && 'still',
    },
  };
}
