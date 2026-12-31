// The cowboy: an aimed shot that takes timing, a quick one from the hip, a lasso, and the ball on a rope.
import { DAMAGE, STAND_Y, STEP, clamp, mix, turn, zoneAt, PITCH } from '../rules.js';

// the ball swings round him, width out, and knocks over anyone within reach of it, unless they dive under.
// Hang on for all of hold and he's dizzy
export const RODEO = { ready: 0.35, hold: 1.6, dizzy: 1, width: 2.2, reach: 1.1, spin: 11, pace: 0.6 };
// seconds a lasso drags you, and presses to break it
const DRAG_TIME = 0.95;
const BREAK = 4;

export const cowboy = {
  ammo: 3,
  ranged: true,
  moves: { still: 'Hold to aim', jog: 'Hip shot', sprint: 'Lasso', ball: 'Rodeo' },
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
    spend,
    regain,
    drop,
    slipped,
    parried,
    pick,
    angTo,
    seize,
    place,
    fat,
    hold,
    kept,
    settled,
    over,
    fling,
    goalward,
  },
) {
  const { players, ball, tune } = sim;
  const { w, l } = PITCH;

  // ---------- Shooting ----------
  function hipShot(p) {
    const v = pick(p, p.face, 1.2, 18);
    if (v) {
      p.face = angTo(p, v, 1 / 34);
    }
    const pos = at(p);
    const dx = Math.sin(p.face);
    const dz = Math.cos(p.face);
    p.cdFire = 0.8;
    p.aimAnim = 0.35;
    sim.shots.push({ x: pos.x + dx * 0.7, y: 1.05, z: pos.z + dz * 0.7, dx, dz, life: 0.55, by: p });
    spend(p);
    emit('shot', { x: pos.x + dx, y: 1.1, z: pos.z + dz }, { by: p.id, dx, dz });
  }
  function startAim(p) {
    const v = pick(p, p.face, 1.7, 40) || pick(p, p.face, 4, 40);
    p.state = 'aim';
    p.aim = {
      v,
      t: 0,
      a: (++p.aims * 2.4 + p.id) % 6.28,
      b: (p.aims * 3.7) % 6.28,
      u: 0,
      h: 1,
      zone: 'miss',
    };
    emit('aim', at(p), { by: p.id });
  }
  function aiming(p) {
    const A = p.aim;
    const vel = p.body.linvel();
    const m = Math.hypot(p.input.x, p.input.z);
    go(p, vel.x * 0.75, vel.z * 0.75);
    // push the stick at someone else to switch
    if (m > 0.5) {
      A.v = pick(p, Math.atan2(p.input.x, p.input.z), 0.9, 40) || A.v;
    }
    if (!A.v || A.v.state === 'down') {
      A.v = pick(p, p.face, 4, 40) || A.v;
    }
    if (A.v) {
      p.face = turn(p.face, angTo(p, A.v), 0.3);
    }
    A.t += STEP;
    // Swings up and down past the ends of the body, so the head goes by quickly. Steadies the longer you wait.
    const s = tune.sway;
    const run = A.v ? Math.min(1, Math.hypot(A.v.body.linvel().x, A.v.body.linvel().z) / 11) : 0;
    const calm = mix(1, 0.6, Math.min(1, A.t / 1.8));
    A.a += STEP * 2.5 * s * (1 + run * 0.5);
    A.b += STEP * 3.7 * s * (1 + run * 0.6);
    A.u = Math.sin(A.b) * 0.62 * calm * (1 + run * 0.9) + Math.sin(A.b * 2.3) * 0.1;
    A.h = 1 + Math.sin(A.a) * 1.22 + Math.sin(A.a * 2.7) * 0.08;
    A.zone = !A.v || A.v.state === 'down' || A.v.inv > 0 ? 'miss' : zoneAt(A.u, A.h);
    if ((p.input.fire || A.t < 0.3) && A.t < 4) {
      return;
    }

    const pos = at(p);
    const z = A.zone;
    const f = p.face;
    const dx = Math.sin(f);
    const dz = Math.cos(f);
    const q = A.v ? at(A.v) : { x: pos.x + dx * 20, y: 0.9, z: pos.z + dz * 20 };
    spend(p);
    p.state = 'up';
    p.aim = null;
    p.cdFire = 1;
    p.aimAnim = 0.45;
    p.slow = 0.3;
    go(p, -dx * 6, -dz * 6);
    emit(
      'aimshot',
      { x: pos.x + dx, y: 1.15, z: pos.z + dz },
      {
        by: p.id,
        zone: z,
        dx,
        dz,
        tx: q.x + dz * -A.u + (z === 'miss' ? dx * 12 : 0),
        ty: q.y - 0.9 + A.h,
        tz: q.z + dx * A.u + (z === 'miss' ? dz * 12 : 0),
      },
    );
    if (z === 'head') {
      knock(A.v, dx, dz, tune.shove * 0.75, p, { kind: 'head', ranged: true, dmg: DAMAGE.head });
    }
    if (z === 'body') {
      knock(A.v, dx, dz, tune.shove * 1.5, p, {
        kind: 'body',
        ranged: true,
        dmg: DAMAGE.body,
        up: 5,
        stop: 0.13,
      });
    }
    if (z === 'leg') {
      // legs go out from under them: they pitch forward the way they were heading
      const u = A.v.body.linvel();
      const s2 = Math.hypot(u.x, u.z);
      const fx = s2 > 1 ? u.x / s2 : Math.sin(A.v.face);
      const fz = s2 > 1 ? u.z / s2 : Math.cos(A.v.face);
      knock(A.v, fx, fz, 4 + s2 * 0.6, p, {
        kind: 'leg',
        ranged: true,
        dmg: DAMAGE.leg,
        up: 3.5,
        spin: 9,
        limp: 5,
        stop: 0.12,
      });
    }
  }
  function updateShots() {
    for (const s of sim.shots) {
      for (let k = 0; k < 2 && s.life > 0; k++) {
        // two sub-steps so fast shots can't skip past anyone
        s.x += s.dx * 17 * STEP;
        s.z += s.dz * 17 * STEP;
        s.life -= STEP / 2;
        const b = ball.translation();
        if (
          sim.owner !== s.by &&
          sim.phase === 'play' &&
          Math.hypot(b.x - s.x, b.z - s.z) < 0.65 &&
          b.y < 1.9
        ) {
          if (sim.owner) {
            sim.owner.noGrab = 0.5;
            sim.owner = null;
          }
          sim.lastTouch = s.by;
          sim.lob = null;
          s.life = 0;
          ball.setLinvel({ x: s.dx * 18, y: 3, z: s.dz * 18 }, true);
          emit('ping', b, { by: s.by.id });
          break;
        }
        for (const v of players) {
          if (v === s.by || v.state === 'down') {
            continue;
          }
          const q = at(v);
          if (Math.hypot(q.x - s.x, q.z - s.z) < 0.6 && q.y < 2.2) {
            stun(v, s.dx, s.dz, s.by, DAMAGE.shot);
            s.life = 0;
            break;
          }
        }
        if (s.life > 0 && (Math.abs(s.x) > w / 2 || Math.abs(s.z) > l / 2)) {
          s.life = 0;
          emit('spark', s);
        }
      }
    }
    sim.shots = sim.shots.filter((s) => s.life > 0);
  }

  // ---------- The lasso, which is how his dive ends ----------
  function lasso(p, v) {
    if (v.state === 'held' || v.inv > 0 || slipped(v, p) || parried(v, p)) {
      return;
    }
    seize(v);
    p.miss = 0;
    p.sprint = 0;
    act(p, 'drag', DRAG_TIME, [v]);
    emit('lasso', at(p), { by: p.id, victim: v.id });
  }
  // over your head, then along the floor behind you
  function drag(p) {
    const A = p.act;
    const [v] = A.hits;
    if (v?.state !== 'held') {
      p.state = 'up';
      p.act = null;
      return;
    }
    if (Math.hypot(p.input.x, p.input.z) > 0.12) {
      p.face = turn(p.face, Math.atan2(p.input.x, p.input.z), 0.07);
    }
    const pos = at(p);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const k = Math.min(1, (1 - A.t / A.dur) / 0.22);
    const r = mix(1.2, -1.9, k);
    go(p, fx * 10.5, fz * 10.5);
    if (A.n >= BREAK) {
      p.state = 'stun';
      p.act = null;
      p.t = 0.6;
      v.state = 'up';
      v.inv = 0.7;
      emit('escape', at(v), { by: v.id, victim: p.id });
      return;
    }
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      p.slow = 0.2;
      regain(p);
      v.state = 'up';
      v.inv = 0;
      knock(v, fz, -fx, tune.shove * 0.6, p, { kind: 'dragged', dmg: DAMAGE.dragged, spin: 12, stop: 0.08 });
      return;
    }
    v.face = p.face;
    place(v, pos.x + fx * r, STAND_Y + Math.sin(k * Math.PI) * 1.9, pos.z + fz * r);
    v.body.setLinvel({ x: p.body.linvel().x, y: 0, z: p.body.linvel().z }, true);
  }

  // ---------- With the ball: round on a rope ----------
  function swing(p) {
    const q = at(p);
    const A = p.act;
    const k = Math.min(1, (A.dur - A.t) / RODEO.ready);
    const a = A.n - RODEO.spin * A.t;
    const r = mix(0.95, RODEO.width, k) + fat();
    ball.setTranslation(
      {
        x: clamp(q.x + Math.sin(a) * r, sim.ballR - w / 2, w / 2 - sim.ballR),
        y: mix(sim.ballR, 1.4, k),
        z: clamp(q.z + Math.cos(a) * r, sim.ballR - l / 2, l / 2 - sim.ballR),
      },
      true,
    );
    ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  // any hit knocks it loose
  function spinning(p) {
    const A = p.act;
    const q = at(p);
    if (!kept(p, RODEO)) {
      return;
    }
    if (settled(p)) {
      const b = ball.translation();
      for (const v of players) {
        const u = at(v);
        const d = flat(u, q) || 1;
        // a dive goes underneath
        if (
          v === p ||
          A.hits.has(v) ||
          v.act?.kind === 'dive' ||
          Math.hypot(u.x - b.x, u.z - b.z) > RODEO.reach + fat()
        ) {
          continue;
        }
        if (
          knock(v, (u.x - q.x) / d, (u.z - q.z) / d, tune.shove * 0.9, p, {
            kind: 'dodgeball',
            ranged: true,
            dmg: DAMAGE.dodgeball,
            stop: 0.1,
          })
        ) {
          A.hits.add(v);
        }
      }
    }
    // or it's a shield that never ends
    if (A.t <= 0) {
      drop(p, Math.sin(p.face), Math.cos(p.face), 4);
      p.noGrab = RODEO.dizzy;
      p.state = 'stun';
      p.act = null;
      p.t = RODEO.dizzy;
      emit('dizzy', q, { by: p.id });
    }
  }
  // A bot heads for the goal, and lets go when it's close, or before time runs out
  function drive(p, inp) {
    const { d, way } = goalward(p, inp);
    if (p.act.t < (d < 14 ? RODEO.hold - 0.3 : 0.45) && Math.random() < 0.06) {
      inp.dodge = true;
      inp.way = way;
    }
  }

  return {
    still: startAim,
    jog: hipShot,
    ball: (p) => hold(p, 'rodeo', RODEO),
    touch: lasso,
    aiming,
    updateShots,
    acts: {
      drag: {
        tick: drag,
        grips: true,
        mash: (A) => {
          A.n++;
        },
      },
      rodeo: { tick: spinning, ball: swing, flick: fling, waits: RODEO.hold, says: 'Flick it!', bot: drive },
    },
    bot: { far: (p, d) => (d > 7 ? 'still' : 'jog') },
  };
}
