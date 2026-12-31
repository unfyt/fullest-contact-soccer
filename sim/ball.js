// The ball: what it is, who has it, everything that sends it somewhere, and what it does by itself. A new
// kind of ball starts here. Facts about it (sim.owner, sim.hot) stay on sim, because everyone reads them and
// they're saved.
import { BALL_R, DAMAGE, DRAG, PITCH, STEP, STUCK, clamp, mix, wrap } from './rules.js';

export function createBall(sim, R, kit) {
  const { players, tune } = sim;
  const { rnd, emit, attack, at, mateOf, on, flat, goalAt } = kit;
  const { w, l } = PITCH;
  const ball = (sim.ball = sim.world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(0, 1, 0)
      .setLinearDamping(DRAG)
      .setAngularDamping(0.8)
      .setCcdEnabled(true),
  ));
  const ballCol = sim.world.createCollider(R.ColliderDesc.ball(BALL_R).setMass(0.5).setFriction(0.6), ball);
  // hot: a cannon or a thrown ball. idle: how long it's been still
  Object.assign(sim, { ballR: BALL_R, owner: null, lastTouch: null, hot: null, idle: 0 });

  const fat = () => sim.ballR - BALL_R; // how much further out things happen with a bigger ball
  // the size and weight the house rules want
  function fitBall() {
    ball.setGravityScale(on('moon') ? 0.41 : 1, true);
    sim.ballR = on('ball') ? 0.9 : BALL_R;
    ballCol.setRadius(sim.ballR);
  }
  function spot(y, z) {
    ball.setTranslation({ x: 0, y, z }, true);
    ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    sim.owner = null;
    sim.hot = null;
    sim.lob = null;
  }

  // ---------- Losing it, and holding it ----------
  function drop(v, dx, dz, pop) {
    if (sim.owner !== v) {
      return;
    }
    sim.owner = null;
    v.noGrab = 0.6;
    ball.setLinvel({ x: dx * 4 + (rnd() - 0.5) * 6, y: pop, z: dz * 4 + (rnd() - 0.5) * 6 }, true);
  }
  // Where the ball is while a move holds it
  const over = (p, up) => {
    const q = at(p);
    const v = p.body.linvel();
    ball.setTranslation({ x: q.x, y: q.y + up, z: q.z }, true);
    ball.setLinvel({ x: v.x, y: 0, z: v.z }, true);
  };

  // ---------- Sending it somewhere ----------
  // launch speed to cover d in t, allowing for drag
  const reach = (d, t) => (d * DRAG) / (1 - Math.exp(-DRAG * t));
  // set the ball clear of the kicker, then send it
  function launch(p, dx, dz, v, up) {
    const pos = at(p);
    const b = ball.translation();
    const d = 0.95 + fat();
    const mx = w / 2 - sim.ballR;
    const mz = l / 2 - sim.ballR;
    // never inside a wall
    ball.setTranslation(
      { x: clamp(pos.x + dx * d, -mx, mx), y: Math.max(b.y, sim.ballR), z: clamp(pos.z + dz * d, -mz, mz) },
      true,
    );
    ball.setLinvel({ x: dx * v, y: up, z: dz * v }, true);
    ball.setAngvel({ x: (dz * v) / sim.ballR, y: 0, z: (-dx * v) / sim.ballR }, true);
    sim.owner = null;
    sim.hot = null;
    sim.lastTouch = p;
    p.noGrab = 0.45;
    p.kickAnim = 0.3;
    const way = Math.atan2(dx, dz);
    // kicking it behind you doesn't turn you round
    if (!kit.cruise(p).on || Math.abs(wrap(way - p.face)) < 0.6) {
      p.face = way;
    }
  }
  // Where a pass should go: to their feet, allowing for how they're running
  function meet(p, m) {
    const b = at(p);
    const q = at(m);
    const v = m.body.linvel();
    const t = clamp(flat(q, b) / 14, 0.3, 1);
    const x = clamp(q.x + v.x * t * 0.7, -9.5, 9.5);
    const z = clamp(q.z + v.z * t * 0.7, -15, 15);
    const d = Math.hypot(x - b.x, z - b.z) || 1;
    return { m, x, z, d, dx: (x - b.x) / d, dz: (z - b.z) / d };
  }
  // at the pace that gets there, however hard it was kicked
  function pass(p, to = meet(p, mateOf(p))) {
    to.m.recv = { x: to.x, z: to.z, t: 1.6 };
    launch(p, to.dx, to.dz, reach(to.d, clamp(to.d / 15, 0.3, 1.1)) + 1.5, 0.6);
    emit('kick', at(p), { by: p.id, kind: 'pass', c: 0.15 });
  }
  // Aim assist: pull near misses inside the posts. Null if it's nowhere near the goal
  function onTarget(p, from, dx, dz) {
    const gz = (attack(p.team) * l) / 2;
    if (dz * gz <= 0) {
      return null;
    }
    const hitX = from.x + (dx * (gz - from.z)) / dz;
    const r = goalAt(gz).w / 2 - 0.5 - sim.ballR;
    const tx = clamp(hitX + (p.human ? 0 : (Math.random() - 0.5) * 8), -r, r);
    if (Math.abs(hitX - tx) >= 3) {
      return null;
    }
    const x = tx - from.x;
    const z = gz - from.z;
    const m = Math.hypot(x, z) || 1;
    return { dx: x / m, dz: z / m };
  }
  function shoot(p, v, up, kind, way = p.face) {
    const f = { dx: Math.sin(way), dz: Math.cos(way) };
    const { dx, dz } = onTarget(p, at(p), f.dx, f.dz) || f;
    launch(p, dx, dz, v, up);
    // flattens whoever it meets
    if (kind === 'cannon' || kind === 'throw') {
      sim.hot = { by: p, t: 1.6, age: 0, hit: new Set(), toss: kind === 'throw' };
    }
    emit('kick', at(p), { by: p.id, kind, c: kind === 'cannon' ? 1 : 0.6, dx, dz });
  }
  function fling(p, way) {
    const b = ball.translation();
    const f = { dx: Math.sin(way), dz: Math.cos(way) };
    let to = onTarget(p, b, f.dx, f.dz);
    let near = 14;
    if (!to) {
      for (const v of players) {
        // not a shot, so lean toward an opponent in the way
        const q = at(v);
        const u = v.body.linvel();
        const d = flat(q, b);
        const x = q.x + (u.x * d) / 27 - b.x;
        const z = q.z + (u.z * d) / 27 - b.z;
        const m = Math.hypot(x, z) || 1;
        if (v.team !== p.team && v.state !== 'down' && d < near && (x * f.dx + z * f.dz) / m > 0.94) {
          near = d;
          to = { dx: x / m, dz: z / m };
        }
      }
    }
    const { dx, dz } = to || f;
    // out of the rope, or the hat
    if (p.act.kind !== 'levitate') {
      const q = at(p);
      ball.setTranslation(
        {
          x: clamp(q.x + dx, sim.ballR - w / 2, w / 2 - sim.ballR),
          y: 1.3,
          z: clamp(q.z + dz, sim.ballR - l / 2, l / 2 - sim.ballR),
        },
        true,
      );
    }
    ball.setLinvel({ x: dx * 27, y: 1, z: dz * 27 }, true);
    ball.setAngvel({ x: (dz * 27) / sim.ballR, y: 0, z: (-dx * 27) / sim.ballR }, true);
    sim.owner = null;
    sim.lastTouch = p;
    sim.hot = { by: p, t: 1.6, age: 0, hit: new Set(), toss: true };
    p.state = 'up';
    p.act = null;
    p.noGrab = 0.45;
    p.cdFire = 0.9;
    p.aimAnim = 0.35;
    p.face = Math.atan2(dx, dz);
    emit('fling', b, { by: p.id, dx, dz });
  }

  // ---------- Every tick ----------
  function updateBall() {
    const b = ball.translation();
    if (sim.hot) {
      // a cannon shot or a thrown ball flattens whoever is in the way
      const H = sim.hot;
      const u = ball.linvel();
      const s = Math.hypot(u.x, u.z);
      H.t -= STEP;
      H.age += STEP;
      for (const v of players) {
        if (H.hit.has(v) || (v === H.by && H.age < 0.4) || s < 13) {
          continue;
        }
        const q = at(v);
        if (Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < 1.25 + fat()) {
          H.hit.add(v);
          if (kit.catches(v)) {
            break;
          }
          if (
            kit.knock(v, u.x / s, u.z / s, tune.shove * (H.toss ? 1 : 1.4), H.by, {
              kind: H.toss ? 'dodgeball' : 'cannon',
              ranged: true,
              dmg: H.toss ? DAMAGE.dodgeball : DAMAGE.cannon,
              stop: 0.13,
            })
          ) {
            ball.setLinvel({ x: u.x * 0.8, y: Math.max(u.y, 2), z: u.z * 0.8 }, true);
          }
        }
      }
      // caught, or slowed down
      if (H.t <= 0 || s < 13) {
        sim.hot = null;
      }
    }
    if (sim.owner && (sim.owner.state === 'down' || sim.owner.state === 'stun')) {
      sim.owner = null;
    }
    const o = sim.owner;
    if (o && o.sprint > 0.5) {
      for (const v of players) {
        // a sprinter's touches are loose enough to nick
        if (
          v.team !== o.team &&
          v.state === 'up' &&
          v.noGrab <= 0 &&
          flat(b, at(v)) < 0.95 + fat() &&
          flat(b, at(v)) < flat(b, at(o))
        ) {
          sim.owner = v;
          o.noGrab = 0.4;
          sim.lastTouch = v;
          emit('touch', b, { by: v.id });
          break;
        }
      }
    }
    if (!sim.owner && !sim.hot && !sim.lob && b.y < 1.5 + fat()) {
      let best = 1.3 + fat();
      for (const p of players) {
        if (p.state !== 'up' || p.noGrab > 0) {
          continue;
        }
        const d = flat(b, at(p));
        if (d < best) {
          best = d;
          sim.owner = p;
        }
      }
      if (sim.owner) {
        sim.lastTouch = sim.owner;
        sim.owner.recv = null;
        emit('touch', b, { by: sim.owner.id });
      }
    }
    const p = sim.owner;
    if (!p) {
      return;
    }
    if (kit.doing(p)?.ball) {
      kit.doing(p).ball(p);
      return;
    }
    p.stride += STEP * 9;
    const q = at(p);
    const v = p.body.linvel();
    const far = 0.95 + fat() + p.sprint * (0.45 + 0.45 * Math.sin(p.stride));
    const ex = q.x + Math.sin(p.face) * far - b.x;
    const ez = q.z + Math.cos(p.face) * far - b.z;
    if (Math.hypot(ex, ez) > 3 + fat()) {
      sim.owner = null;
      return;
    }
    const k = mix(16, 10, p.sprint);
    const vx = v.x + ex * k;
    const vz = v.z + ez * k;
    ball.setLinvel({ x: vx, y: Math.min(ball.linvel().y, 1), z: vz }, true);
    ball.setAngvel({ x: vz / sim.ballR, y: 0, z: -vx / sim.ballR }, true);
  }

  // A drop ball: if it hasn't moved for a while and no person is holding it, pop it back toward the middle
  function unstick() {
    const v = ball.linvel();
    const b = ball.translation();
    sim.idle = Math.hypot(v.x, v.z) < 0.3 && !sim.owner?.human ? sim.idle + STEP : 0;
    if (sim.idle < STUCK || sim.practice) {
      return;
    }
    const d = Math.hypot(b.x, b.z) || 1;
    sim.idle = 0;
    if (sim.owner) {
      sim.owner.noGrab = 0.8;
      sim.owner = null;
    }
    ball.setLinvel(
      { x: (-b.x / d) * 7 + (rnd() - 0.5) * 4, y: 9, z: (-b.z / d) * 7 + (rnd() - 0.5) * 4 },
      true,
    );
    emit('dropball', b);
  }

  return {
    fat,
    drop,
    over,
    launch,
    pass,
    meet,
    onTarget,
    shoot,
    fling,
    fitBall,
    spot,
    updateBall,
    unstick,
    setBounce: () => ballCol.setRestitution(tune.bounce),
  };
}
