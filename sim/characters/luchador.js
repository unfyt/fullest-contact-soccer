// The luchador: a parry, a lariat that scoops people up to throw, and an elbow drop.
import { DAMAGE, G, JOG, clamp, turn, wrap, PITCH } from '../rules.js';

// seconds he can hold someone overhead, and what each of their presses takes off it
const CARRY = 1.8;
const WRIGGLE = 0.2;
// seconds he can hold the ball overhead; how long a parry takes, and how much of it works
const HEFT = 3;
const PARRY = { dur: 0.6, safe: 0.42 };
const QUAKE = 3.4; // how far an elbow drop shakes

export const luchador = {
  ammo: 3,
  pace: 0.9,
  moves: { still: 'Parry', jog: 'Lariat', sprint: 'Elbow drop', ball: 'Overhead' },
  create,
};

function create(
  sim,
  {
    at,
    flat,
    emit,
    knock,
    stun,
    act,
    go,
    miss,
    spend,
    regain,
    drop,
    slipped,
    pick,
    angTo,
    facingGoal,
    shoot,
    seize,
    place,
    fat,
    over,
    goalward,
  },
) {
  const { players, ball, tune } = sim;
  const { l } = PITCH;

  // Standing: brace. Whoever hits you during it goes over your shoulder instead. Bullets bounce off, and a
  // cannonball gets caught.
  function parry(p) {
    p.cdFire = 1;
    act(p, 'parry', PARRY.dur);
    emit('parry', at(p), { by: p.id });
  }
  function bracing(p) {
    const A = p.act;
    const vel = p.body.linvel();
    go(p, vel.x * 0.7, vel.z * 0.7);
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      if (!A.landed) {
        miss(p, 0.5);
      }
    }
  }
  const braced = (v) => v.act?.kind === 'parry' && v.act.t > v.act.dur - PARRY.safe;
  function parried(v, by, ranged) {
    if (!by || by === v) {
      return false;
    }
    // busy slamming someone
    if (v.act?.kind === 'slam') {
      return true;
    }
    if (!braced(v)) {
      return false;
    }
    if (ranged || by.state === 'down' || by.state === 'held' || flat(at(by), at(v)) > 4) {
      if (!v.act.landed) {
        regain(v);
      }
      v.act.landed = true;
      emit('block', at(v), { by: v.id });
      return true;
    }
    seize(by);
    v.face = angTo(v, by);
    v.miss = 0;
    act(v, 'slam', 0.42, [by]);
    regain(v);
    emit('reverse', at(v), { by: v.id, victim: by.id });
    return true;
  }
  // up and over
  function slam(p) {
    const A = p.act;
    const [v] = A.hits;
    const pos = at(p);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const th = (1 - A.t / A.dur) * Math.PI * 0.85;
    const r = Math.cos(th) * 1.3;
    go(p, 0, 0);
    if (v?.state !== 'held') {
      p.state = 'up';
      p.act = null;
      return;
    }
    if (A.t > 0) {
      place(v, pos.x + fx * r, pos.y + Math.sin(th) * 1.75, pos.z + fz * r);
      v.face = p.face;
      v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }
    p.state = 'up';
    p.act = null;
    p.cdFire = 0.4;
    v.state = 'up';
    v.inv = 0;
    knock(v, -fx, -fz, tune.shove, p, {
      kind: 'reversal',
      dmg: DAMAGE.reversal,
      up: 4,
      spin: 14,
      stop: 0.12,
    });
    v.flung = 2;
    v.thrower = p.id;
  }
  function catches(v) {
    if (!braced(v)) {
      return false;
    }
    heft(v);
    regain(v);
    return true;
  }
  // Jogging: arms out, and scoop up the first opponent or loose ball in the way.
  function lariat(p) {
    const v = pick(p, p.face, 0.9, 5);
    p.cdFire = 1;
    if (v) {
      p.face = angTo(p, v);
    }
    act(p, 'lariat', 0.42);
    emit('lariat', at(p), { by: p.id });
  }
  // the lariat, arms out
  function sweeping(p) {
    const A = p.act;
    const pos = at(p);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    go(p, fx * 12.5, fz * 12.5);
    const b = ball.translation();
    const near = (q, r) => Math.hypot(q.x - pos.x - fx * 0.7, q.z - pos.z - fz * 0.7) < r;
    const v = players.find(
      (v) =>
        v.team !== p.team &&
        !['down', 'held'].includes(v.state) &&
        v.inv <= 0 &&
        near(at(v), 1.5) &&
        !slipped(v, p) &&
        !parried(v, p),
    );
    if (p.act !== A) {
      return;
    }
    if (v) {
      lift(p, v);
    } else if (!sim.owner && p.noGrab <= 0 && near(b, 1.3 + fat()) && b.y < 2.4 + fat()) {
      heft(p);
    } else if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      miss(p, 0.7);
    }
  }
  // overhead, until you throw them or they wriggle out
  function lift(p, v) {
    seize(v);
    if (sim.owner === p) {
      sim.owner = null;
      p.noGrab = 0.4;
    }
    p.sprint = 0;
    p.miss = 0;
    p.buf = null;
    act(p, 'carry', CARRY, [v]);
    spend(p);
    emit('lift', at(p), { by: p.id, victim: v.id });
  }
  // the same, with the ball. the ball in carry, below, keeps it up there
  function heft(p) {
    sim.owner = sim.lastTouch = p;
    sim.hot = null;
    p.recv = null;
    p.sprint = 0;
    p.miss = 0;
    p.buf = null;
    act(p, 'carry', HEFT);
    spend(p);
    emit('heft', at(p), { by: p.id });
  }
  // Down at their chest: thrown flat from overhead, it went over anyone close
  const aimDown = (p, f) => {
    const t = Math.max(0.04, (flat(at(p), at(f)) - 1) / 25);
    return clamp((1.1 - ball.translation().y) / t + (G * t) / 2, -14, 2);
  };
  function carry(p) {
    const A = p.act;
    const [v] = A.hits;
    const m = Math.min(1, Math.hypot(p.input.x, p.input.z));
    const pos = at(p);
    const sp = tune.speed * 0.55 * m;
    const hasBall = !v && sim.owner === p;
    // someone knocked it out of your hands
    if (!hasBall && v?.state !== 'held') {
      p.state = 'up';
      p.act = null;
      return;
    }
    if (m > 0.12) {
      p.face = turn(p.face, Math.atan2(p.input.x, p.input.z), 0.16);
    }
    const dx = Math.sin(p.face);
    const dz = Math.cos(p.face);
    const now = p.buf?.b === 'fire' && A.t < A.dur - 0.15;
    go(p, m > 0.12 ? dx * sp : 0, m > 0.12 ? dz * sp : 0);
    if (hasBall) {
      if (A.t <= 0) {
        p.state = 'up';
        p.act = null;
        return;
      }
      if (now) {
        p.buf = null;
        p.state = 'up';
        p.act = null;
        p.cdFire = 0.8;
        const f = !facingGoal(p) && pick(p, p.face, 0.35, 14);
        if (f) {
          p.face = angTo(p, f, 1 / 25);
        }
        shoot(p, 25, f ? aimDown(p, f) : 0.5, 'throw');
      }
      return;
    }
    if (A.t <= 0) {
      p.state = 'stun';
      p.act = null;
      p.t = 0.7;
      v.state = 'up';
      v.inv = 0.7;
      v.body.setLinvel({ x: dx * 5, y: 3, z: dz * 5 }, true);
      emit('escape', at(v), { by: v.id, victim: p.id });
      return;
    }
    if (now) {
      p.buf = null;
      const f = !facingGoal(p) && pick(p, p.face, 0.4, 12);
      if (f) {
        p.face = angTo(p, f, 1 / 22);
      }
      const tx = Math.sin(p.face);
      const tz = Math.cos(p.face);
      p.state = 'up';
      p.act = null;
      p.cdFire = 0.8;
      v.state = 'up';
      v.inv = 0;
      place(v, pos.x + tx, 1.3, pos.z + tz); // low enough to go in a goal, or to take out a friend
      knock(v, tx, tz, tune.shove * 1.6, p, { kind: 'throw', dmg: DAMAGE.throw, up: 3.2, stop: 0.12 });
      v.flung = 2.5;
      v.thrower = p.id;
      return;
    }
    v.face = p.face;
    v.body.setTranslation({ x: pos.x, y: pos.y + 1.85, z: pos.z }, true);
    v.body.setLinvel({ x: p.body.linvel().x, y: 0, z: p.body.linvel().z }, true);
  }
  // His dive ends in an elbow drop
  function quake(p) {
    const q = at(p);
    let n = 0;
    emit('quake', q, { by: p.id });
    for (const v of players) {
      const u = at(v);
      const d = flat(u, q);
      if (
        v.team !== p.team &&
        d < QUAKE &&
        v.state !== 'held' &&
        stun(v, (u.x - q.x) / (d || 1), (u.z - q.z) / (d || 1), p, DAMAGE.quake, { t: 0.55, push: 8 })
      ) {
        n++;
      }
    }
    return n > 0;
  }
  // a bot with the ball or someone overhead the ball: at the goal
  function deliver(p, inp) {
    if (!p.act.hits.size) {
      const { d } = goalward(p, inp);
      inp.fire = d < 15 && Math.abs(wrap(p.face - Math.atan2(inp.x, inp.z))) < 0.2 && Math.random() < 0.04;
      return;
    }
    // at their teammate if they're close, otherwise at the nearest goal
    const me = at(p);
    const u = players.find(
      (q) => q.team !== p.team && !['down', 'held'].includes(q.state) && flat(at(q), me) < 9,
    );
    const x = u ? at(u).x : 0;
    const z = u ? at(u).z : (Math.sign(me.z || 1) * l) / 2;
    const d = Math.hypot(x - me.x, z - me.z) || 1;
    inp.x = ((x - me.x) / d) * JOG;
    inp.z = ((z - me.z) / d) * JOG;
    // not on a timer, so mashing really can beat them to it
    inp.fire =
      p.act.t < 1.4 && Math.abs(wrap(p.face - Math.atan2(inp.x, inp.z))) < 0.2 && Math.random() < 0.03;
  }

  return {
    still: parry,
    jog: lariat,
    ball: (p) => {
      p.cdFire = 1;
      heft(p);
    },
    land: quake,
    parried,
    catches,
    acts: {
      parry: { tick: bracing },
      carry: {
        tick: carry,
        ball: (p) => over(p, 0.95 + sim.ballR),
        grips: true,
        mash: (A) => {
          A.t -= WRIGGLE;
        },
        says: 'Throw!',
        bot: deliver,
      },
      lariat: { tick: sweeping, scares: 5, fells: 9 },
      slam: { tick: slam, grips: true },
    },
    bot: { attacked: () => Math.random() < 0.06 * tune.bots && 'still' },
  };
}
