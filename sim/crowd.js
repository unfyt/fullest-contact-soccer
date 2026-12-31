// The crowd joining in, about once a round: a banana peel, a spilled drink, or somebody's dog. One at a time,
// and always seen coming. sim.prank is the one that's out now: where it is, how it's moving (vx, vz), where
// it came from (sx, sz), its age (t) and who hit it last (by). Moving and slipping run for guests too,
// because it's all in the save. Only the host decides when one turns up.
import { DODGE, PITCH, STEP, clamp } from './rules.js';

export const PRANKS = ['peel', 'drink', 'dog']; // saved as positions, so add to the end
export const PRANK = {
  odds: [0.5, 0.25, 0.25],
  first: 14,
  every: [22, 18],
  // seconds: before the first, between them (at least, and up to this much more), and when you're messing
  // around
  practice: 7,
  fly: 1.1,
  lasts: [14, 16, 0],
  reach: [1, 1.6, 0], // in the air with a shadow under it, then how long it stays, and how wide it is
  swat: 16,
  wet: 0.9, // how fast a punched peel goes, and how long your shoes stay wet
  // speeds, how long it keeps the ball, when it gives up, and how close it has to get
  dog: { chase: 10.4, run: 8.6, hold: 5, tired: 7, tug: 0.95 },
};

// How long it stays on the floor. Only one can be out at a time, so with the crowd turned up it clears sooner
// to make room
export const lasting = (kind, tune) => Math.max(4, PRANK.lasts[kind] / Math.max(1, tune.crowd));

export function createCrowd(sim, { at, flat, emit, rnd, knock }) {
  const { players, ball, tune } = sim;
  const { w, l } = PITCH;
  const rest = () => (sim.practice ? PRANK.practice : PRANK.every[0] + rnd() * PRANK.every[1]);

  // kind: for tests and trying things out
  function send(kind = -1) {
    let r = rnd();
    if (kind < 0) {
      kind = PRANK.odds.findIndex((o) => (r -= o) < 0);
    }
    if (kind < 0) {
      kind = 0;
    }
    const b = ball.translation();
    const side = rnd() < 0.5 ? -1 : 1;
    let x = 0;
    let z = 0;
    // near the action, never on top of someone
    for (let k = 0; k < 12; k++) {
      x = clamp(b.x + (rnd() - 0.5) * 11, -w / 2 + 2, w / 2 - 2);
      z = clamp(b.z + (rnd() - 0.5) * 13, -l / 2 + 4, l / 2 - 4);
      if (players.every((p) => flat(at(p), { x, z }) > 2.5)) {
        break;
      }
    }
    const dog = kind === 2;
    const sx = side * (w / 2 + 3);
    const sz = clamp(z + (rnd() - 0.5) * 6, -l / 2 + 2, l / 2 - 2);
    sim.prank = { kind, x: dog ? sx : x, z: dog ? sz : z, vx: 0, vz: 0, sx, sz, t: 0, by: -1, has: 0 };
    emit('prank', { x: sx, y: 1, z: sz }, { kind });
  }

  // Over anyone on their feet and moving. Any dodge clears it, with the same grace as against a dive, and so
  // does diving
  const feet = (p) =>
    !(p.slip > 0) && (p.state === 'up' || (p.state === 'act' && !DODGE[p.act.kind] && p.act.kind !== 'dive'));
  function peel(P) {
    const going = Math.hypot(P.vx, P.vz);
    const k = 0.975;
    if (going) {
      P.x += P.vx * STEP;
      P.z += P.vz * STEP;
      P.vx *= k;
      P.vz *= k;
      if (going < 2) {
        P.vx = P.vz = 0;
        P.by = -1;
      }
      if (Math.abs(P.x) > w / 2 - 0.5) {
        P.x = clamp(P.x, -w / 2 + 0.5, w / 2 - 0.5);
        P.vx *= -0.7;
      }
      if (Math.abs(P.z) > l / 2 - 0.5) {
        P.z = clamp(P.z, -l / 2 + 0.5, l / 2 - 0.5);
        P.vz *= -0.7;
      }
    }
    for (const p of players) {
      if (p.id === P.by || !feet(p) || flat(at(p), P) > PRANK.reach[0]) {
        continue;
      }
      const v = p.body.linvel();
      const s = Math.hypot(v.x, v.z);
      // standing next to it is fine
      if (!going && s < 2) {
        continue;
      }
      const [dx, dz] = s < 2 ? [P.vx / going, P.vz / going] : [v.x / s, v.z / s];
      if (
        knock(p, dx, dz, 6, players[P.by] || null, {
          kind: 'slip',
          ranged: true,
          up: 5,
          spin: 11,
          stop: 0.06,
        })
      ) {
        if (P.by < 0) {
          p.stats.tripped++;
        }
        sim.prank = null;
        return;
      }
    }
  }
  // jog through and you skid. Sprint, and you're on your back
  function drink(P) {
    for (const p of players) {
      if (!feet(p) || p.inv > 0 || flat(at(p), P) > PRANK.reach[1]) {
        continue;
      }
      const v = p.body.linvel();
      const s = Math.hypot(v.x, v.z);
      if (s < 2) {
        continue;
      }
      if (p.sprint > 0.5) {
        if (knock(p, v.x / s, v.z / s, 8, null, { kind: 'wet', up: 3.5, spin: 9, stop: 0.06 })) {
          p.stats.tripped++;
        }
      } else {
        if (!p.wet) {
          emit('skid', at(p), { by: p.id });
        }
        p.wet = PRANK.wet;
      }
    }
  }
  // It wants the ball, and it's quicker than a jog. A dodge makes it miss, and touching the ball takes it back
  function dog(P) {
    const D = PRANK.dog;
    const b = ball.translation();
    const o = sim.owner;
    const leaving = P.has > 1 || sim.phase !== 'play';
    let x;
    let z;
    let sp;
    // somebody got it back
    if (P.has === 1 && (o || sim.hot)) {
      P.has = 2;
    }
    if (leaving) {
      P.has = 2;
      x = Math.sign(P.x || 1) * (w / 2 + 6);
      z = P.z;
      sp = D.chase;
    } else if (P.has) {
      // away from whoever is closest, never quite straight
      const n = players.reduce((m, p) => (flat(at(p), P) < flat(at(m), P) ? p : m));
      const q = at(n);
      const d = flat(q, P) || 1;
      const a = Math.sin(P.t * 3.1) * 0.9;
      const ux = (P.x - q.x) / d - (P.x / w) * 2.2;
      const uz = (P.z - q.z) / d - (P.z / l) * 2.6;
      x = P.x + ux * Math.cos(a) - uz * Math.sin(a);
      z = P.z + ux * Math.sin(a) + uz * Math.cos(a);
      sp = D.run;
      if (P.t > D.hold) {
        P.has = 2;
      }
    } else {
      x = b.x;
      z = b.z;
      sp = D.chase;
      if (P.t > D.tired) {
        P.has = 2;
      }
    }
    const dx = x - P.x;
    const dz = z - P.z;
    const d = Math.hypot(dx, dz) || 1;
    const k = P.has === 1 ? 0.12 : 0.09;
    P.vx += ((dx / d) * sp - P.vx) * k;
    P.vz += ((dz / d) * sp - P.vz) * k;
    P.x += P.vx * STEP;
    P.z += P.vz * STEP;
    if (P.has < 2) {
      P.z = clamp(P.z, -l / 2 + 2, l / 2 - 2);
      if (P.has) {
        P.x = clamp(P.x, -w / 2 + 1.5, w / 2 - 1.5);
      }
    }
    if (Math.abs(P.x) > w / 2 + 3.2 && P.t > 0.5) {
      sim.prank = null;
      return;
    }
    if (
      !P.has &&
      Math.hypot(b.x - P.x, b.z - P.z) < D.tug + sim.ballR &&
      b.y < 1.7 &&
      !sim.hot &&
      !sim.lob &&
      !(o?.act && (DODGE[o.act.kind] || sim.moves[o.act.kind].ball))
    ) {
      if (o) {
        o.noGrab = 0.7;
        sim.owner = null;
      }
      P.has = 1;
      P.t = 0;
      emit('fetch', { x: P.x, y: 1, z: P.z }, { victim: o ? o.id : -1 });
    }
    if (P.has === 1) {
      // pushed along at the end of its nose
      const s = Math.hypot(P.vx, P.vz) || 1;
      const reach = 0.75 + sim.ballR * 0.6;
      ball.setLinvel(
        {
          x: P.vx + (P.x + (P.vx / s) * reach - b.x) * 12,
          y: Math.min(ball.linvel().y, 1),
          z: P.vz + (P.z + (P.vz / s) * reach - b.z) * 12,
        },
        true,
      );
    }
  }

  function updateCrowd() {
    const P = sim.prank;
    if (!P) {
      if (sim.remote || sim.phase !== 'play' || (sim.prankT -= STEP * tune.crowd) > 0 || !tune.crowd) {
        return;
      }
      send();
      sim.prankT = rest();
      return;
    }
    P.t += STEP;
    if (P.kind === 2) {
      dog(P);
      return;
    }
    if (P.t < PRANK.fly) {
      return;
    }
    if (P.t > PRANK.fly + lasting(P.kind, tune)) {
      sim.prank = null;
      return;
    }
    if (P.kind) {
      drink(P);
    } else {
      peel(P);
    }
  }
  const onFloor = (P) => P && P.kind === 0 && P.t > PRANK.fly;
  // Is there a peel in front of you to hit? And hitting it: off it goes, and it's yours until it stops
  const peelNear = (p, r = 2.2) => {
    const P = sim.prank;
    if (!onFloor(P)) {
      return false;
    }
    const q = at(p);
    const dx = P.x - q.x;
    const dz = P.z - q.z;
    const d = Math.hypot(dx, dz);
    return d < r && dx * Math.sin(p.face) + dz * Math.cos(p.face) > d * 0.5;
  };
  function swat(p, fx, fz) {
    const P = sim.prank;
    const q = at(p);
    if (!onFloor(P) || P.by === p.id || Math.hypot(P.x - q.x - fx * 0.7, P.z - q.z - fz * 0.7) > 1.3) {
      return false;
    }
    P.vx = fx * PRANK.swat;
    P.vz = fz * PRANK.swat;
    P.by = p.id;
    P.t = PRANK.fly + 0.01;
    emit('swat', { x: P.x, y: 0.4, z: P.z }, { by: p.id, dx: fx, dz: fz });
    return true;
  }
  return { updateCrowd, send, peelNear, swat };
}
