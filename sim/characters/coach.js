// The coach: a fan off the stands to play for you, a smack with a clipboard, a tackle that puts them in the
// stands, and a very high kick. A fan is not a fifth player. Like the dog, he's a few numbers in sim.fans
// that run about and can be hit, so everything else can go on counting to four. team and k (0 or 1) say who
// he is, by whose idea it was, now what he's doing (see NOW), t how long he's been doing it, sx which side he
// came from. kick and bump are waits, before he can touch the ball again and before he can walk into someone
// again.
import { G, PITCH, STAND_Y, STEP, clamp, mix, wrap } from '../rules.js';

// over the boards, playing, knocked over, going home
export const NOW = { climb: 0, play: 1, flat: 2, home: 3 };
// max: on each team. wild: how far off his kicks can be, in radians. sorry: how long he staggers you for
export const FAN = {
  max: 2,
  climb: 0.9,
  lasts: 10,
  tired: 2,
  speed: 6,
  puffed: 1.6,
  home: 4.5,
  flat: 1.7,
  wide: 1.1,
  hit: 1.5,
  kick: 15,
  wild: 0.9,
  sorry: 0.4,
};
// SUB: how long he holds the sign up
export const SMACK = { ready: 0.18, swing: 0.24, lunge: 12, reach: 1.9, cone: 1.2, dmg: 12, cost: 0.3 };
export const SUB = 0.7;
export const PUNT = { ready: 0.35, air: 1.55, far: 15, wide: 1.4, dmg: 35 };
// being sent off: seconds over, sitting there and climbing back, longer if it was a knockout. out: how far
// behind the boards
export const OFF = { fly: 0.6, sit: 0.6, back: 0.5, ko: 0.6, out: 1.2 };

export const coach = {
  ammo: 2,
  moves: { still: "You're in!", jog: 'Smack', sprint: 'Take a lap!', ball: 'Punt' },
  create,
};

function create(
  sim,
  {
    at,
    attack,
    flat,
    emit,
    rnd,
    knock,
    stun,
    act,
    go,
    tire,
    miss,
    spend,
    regain,
    slipped,
    parried,
    pick,
    angTo,
    steer,
    stand,
  },
) {
  const { players, ball, tune } = sim;
  const { w, l } = PITCH;
  const mine = (team) => sim.fans.filter((f) => f.team === team && f.now < NOW.flat);
  const full = (p) => mine(p.team).length >= FAN.max;

  // ---------- His moves ----------
  function sub(p) {
    if (full(p)) {
      smack(p);
      return;
    }
    p.cdFire = 1;
    act(p, 'sub', SUB);
    emit('signal', at(p), { by: p.id });
  }
  // the clipboard, wound up behind him while he keeps running, then round in front
  function smack(p) {
    const v = pick(p, p.face, 0.9, 4.5);
    const f = !v && fanNear(p);
    const q = at(p);
    const u = p.body.linvel();
    if (v) {
      p.face = angTo(p, v, 1 / SMACK.lunge);
    } else if (f) {
      p.face = Math.atan2(f.x - q.x, f.z - q.z);
    }
    p.cdFire = 0.9;
    act(p, 'smack', SMACK.ready + SMACK.swing);
    p.act.n = Math.min(SMACK.lunge, Math.max(tune.speed * 0.85, Math.hypot(u.x, u.z)));
    emit('backswing', q, { by: p.id }); // n: how fast he was going
  }
  function smacking(p) {
    const A = p.act;
    const q = at(p);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const swing = A.t <= SMACK.swing;
    const sp = swing ? SMACK.lunge : A.n;
    go(p, fx * sp, fz * sp);
    if (swing && !A.header) {
      A.header = true;
      emit('swipe', q, { by: p.id });
    }
    if (swing) {
      for (const v of players) {
        if (
          v.team === p.team ||
          A.hits.has(v) ||
          v.state === 'down' ||
          v.state === 'held' ||
          flat(at(v), q) > SMACK.reach ||
          Math.abs(wrap(angTo(p, v) - p.face)) > SMACK.cone
        ) {
          continue;
        }
        const had = sim.owner === v;
        A.hits.add(v);
        if (
          stun(v, fz * 0.8 + fx * 0.3, -fx * 0.8 + fz * 0.3, p, SMACK.dmg, { t: 0.65, push: 9, stop: 0.06 })
        ) {
          // knocked aside, so they aren't in his way
          A.landed = true;
          p.miss = 0;
          emit('smack', at(v), { by: p.id, victim: v.id });
          // out in front, to run on to
          if (had) {
            ball.setTranslation(
              {
                x: clamp(q.x + fx * 1.3, sim.ballR - w / 2, w / 2 - sim.ballR),
                y: sim.ballR,
                z: clamp(q.z + fz * 1.3, sim.ballR - l / 2, l / 2 - sim.ballR),
              },
              true,
            );
            ball.setLinvel({ x: fx * 9, y: 1, z: fz * 9 }, true);
            p.noGrab = 0;
          }
        }
        if (p.act !== A) {
          return;
        }
      }
    }
    if (A.t > 0) {
      return;
    }
    const { landed } = A;
    p.state = 'up';
    p.act = null;
    if (landed) {
      go(p, fx * tune.speed, fz * tune.speed);
    } else {
      miss(p, 0.5, SMACK.cost);
    }
  }
  function punt(p) {
    p.cdFire = 1;
    p.sprint = 0;
    act(p, 'punt', PUNT.ready);
    emit('crouch', at(p), { by: p.id });
  }
  // the nearest side, a bit ahead of him
  function come(p) {
    const q = at(p);
    const s = q.x < 0 ? -1 : 1;
    const x = s * (w / 2 + 2.6);
    const z = clamp(q.z + attack(p.team) * 2, -l / 2 + 3, l / 2 - 3);
    const k = mine(p.team).some((f) => f.k === 0) ? 1 : 0;
    sim.fans = sim.fans.filter((f) => f.team !== p.team || f.k !== k);
    spend(p);
    sim.fans.push({
      team: p.team,
      k,
      by: p.id,
      now: NOW.climb,
      x,
      z,
      vx: 0,
      vz: 0,
      sx: s,
      t: 0,
      kick: 0,
      bump: 0,
    });
    emit('sub', { x: (s * w) / 2, y: 1, z }, { by: p.id });
  }
  function boot(p) {
    // leans toward someone, if they're far enough to go over
    const q = at(p);
    const v = pick(p, p.face, 0.35, 20);
    const far = v ? flat(at(v), q) : 0;
    const u = v?.body.linvel();
    const on = far > 6;
    const x = clamp(on ? at(v).x + u.x * 0.5 : q.x + Math.sin(p.face) * PUNT.far, -w / 2 + 2, w / 2 - 2);
    const z = clamp(on ? at(v).z + u.z * 0.5 : q.z + Math.cos(p.face) * PUNT.far, -l / 2 + 3, l / 2 - 3);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const bx = clamp(q.x + fx * 0.9, -w / 2 + 1, w / 2 - 1);
    const bz = clamp(q.z + fz * 0.9, -l / 2 + 1, l / 2 - 1);
    ball.setTranslation({ x: bx, y: 1.3, z: bz }, true);
    ball.setAngvel({ x: fz * 9, y: 0, z: -fx * 9 }, true);
    sim.owner = null;
    sim.hot = null;
    sim.lastTouch = p;
    p.noGrab = 0.8;
    p.kickAnim = 0.3;
    sim.lob = { x, z, vx: (x - bx) / PUNT.air, vz: (z - bz) / PUNT.air, t: 0, by: p.id };
    emit('punt', q, { by: p.id, dx: fx, dz: fz });
  }
  function signalling(p) {
    const v = p.body.linvel();
    go(p, v.x * 0.75, v.z * 0.75);
    if (p.act.t <= 0) {
      p.state = 'up';
      p.act = null;
      come(p);
    }
  }
  // up to the punt. Lose the ball first and there isn't one
  function winding(p) {
    steer(p, tune.speed * 0.4);
    if (sim.owner !== p) {
      p.state = 'up';
      p.act = null;
      p.slow = 0.3;
      return;
    }
    if (p.act.t <= 0) {
      p.state = 'up';
      p.act = null;
      boot(p);
    }
  }
  // Take a lap: over the boards, a moment to think about it, and back over. It's how his dive ends
  function sendOff(p, v) {
    if (
      v.state === 'held' ||
      v.inv > 0 ||
      slipped(v, p) ||
      parried(v, p) ||
      !knock(v, Math.sin(p.face), Math.cos(p.face), 10, p, { kind: 'lap', dmg: 30, stop: 0.12 })
    ) {
      return;
    }
    const q = at(v);
    v.off = OFF.fly + OFF.sit + OFF.back + (v.hp > 0 ? 0 : OFF.ko);
    v.offX = q.x || 0.01;
    v.offZ = q.z;
    v.col.setSensor(true);
    p.state = 'up';
    p.act = null;
    p.sprint = 0;
    p.miss = 0;
    p.slow = 0.25;
    regain(p);
  }
  function lap(p, mashed) {
    if (mashed && p.off > OFF.back) {
      p.off = Math.max(OFF.back, p.off - 0.05);
    }
    p.off -= STEP;
    const s = Math.sign(p.offX);
    const z = clamp(p.offZ, -l / 2 + 3, l / 2 - 3);
    const x = s * (w / 2 + OFF.out);
    const inside = s * (w / 2 - 1.1);
    const T = OFF.fly + OFF.sit + OFF.back;
    if (p.off <= 0) {
      p.body.setTranslation({ x: inside, y: STAND_Y, z }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      stand(p);
      p.inv = 1;
      emit('up', at(p), { by: p.id });
      return;
    }
    const up = clamp((T - p.off) / OFF.fly, 0, 1);
    const back = clamp(1 - p.off / OFF.back, 0, 1);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    if (up >= 1) {
      p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    if (back > 0) {
      p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      p.face = Math.atan2(-s, 0);
    }
    p.body.setTranslation(
      back > 0
        ? { x: mix(x, inside, back), y: STAND_Y + Math.sin(back * Math.PI) * 1.3, z }
        : {
            x: mix(p.offX, x, up),
            y: mix(STAND_Y, 0.6, up) + Math.sin(up * Math.PI) * 3.2,
            z: mix(p.offZ, z, up),
          },
      true,
    );
  }

  // ---------- The ball, coming down ----------
  // It follows its arc exactly, so it lands where the ring says. Everyone near there goes down, friends too
  function falling() {
    const L = sim.lob;
    if (!L) {
      return;
    }
    if (sim.owner || sim.phase !== 'play') {
      sim.lob = null;
      return;
    }
    L.t += STEP;
    ball.setLinvel({ x: L.vx, y: G * (PUNT.air / 2 - L.t), z: L.vz }, true);
    const under = (v) => v.id !== L.by && flat(at(v), L) < PUNT.wide;
    // heads are higher than the floor
    if (L.t < PUNT.air - 0.1 || (L.t < PUNT.air && !players.some(under))) {
      return;
    }
    const by = players[L.by];
    const s = Math.hypot(L.vx, L.vz) || 1;
    sim.lob = null;
    ball.setLinvel({ x: L.vx * 0.35, y: 5, z: L.vz * 0.35 }, true);
    emit('thud', { x: L.x, y: 0, z: L.z });
    for (const v of players) {
      if (under(v)) {
        knock(v, L.vx / s, L.vz / s, 8, by, { kind: 'bonk', ranged: true, dmg: PUNT.dmg, stop: 0.1 });
      }
    }
    for (const f of sim.fans) {
      if (f.now === NOW.play && flat(f, L) < PUNT.wide) {
        flatten(f, L.vx / s, L.vz / s, by);
      }
    }
  }

  // ---------- The fan ----------
  function flatten(f, dx, dz, by) {
    f.now = NOW.flat;
    f.t = 0;
    f.vx = dx * 10;
    f.vz = dz * 10;
    emit('fanout', { x: f.x, y: 1, z: f.z }, { by: by ? by.id : -1, dx, dz });
  }
  // by anything that would floor a player, whoever's it is
  function struck(f) {
    const b = ball.translation();
    for (const p of players) {
      const q = at(p);
      const d = flat(q, f);
      const A = p.act;
      const v = p.body.linvel();
      const hit = A && A.t <= sim.moves[A.kind].fells;
      const thrown = p.state === 'down' && !p.off && Math.hypot(v.x, v.z) > 6;
      const rope = A?.kind === 'rodeo' && flat(b, f) < 1.2;
      if (!rope && (!(hit || thrown) || d > FAN.hit)) {
        continue;
      }
      if (hit) {
        A.landed = true;
        p.miss = 0;
        if (A.kind === 'punch') {
          A.t = Math.min(A.t, 0.04);
        }
      }
      flatten(f, (f.x - q.x) / (d || 1), (f.z - q.z) / (d || 1), p);
      return true;
    }
    const u = ball.linvel();
    const s = Math.hypot(u.x, u.z);
    if (sim.hot && s > 13 && b.y < 2.4 && flat(b, f) < 1.2) {
      flatten(f, u.x / s, u.z / s, sim.hot.by);
      return true;
    }
    const shot = sim.shots.find((o) => flat(o, f) < 0.7);
    if (shot) {
      shot.life = 0;
      flatten(f, shot.dx, shot.dz, shot.by);
      return true;
    }
    return false;
  }
  // straight at the ball, like a toddler. If his side has it, he gets in somebody's way
  function chase(f) {
    const b = ball.translation();
    const o = sim.owner;
    const tired = f.t > FAN.lasts - FAN.tired;
    let to = sim.lob || (o ? at(o) : b);
    if (o?.team === f.team) {
      const c = at(o);
      const foe = players
        .filter((v) => v.team !== f.team && v.state !== 'down')
        .sort((u, v) => flat(at(u), c) - flat(at(v), c))[0];
      if (foe) {
        to = at(foe);
      }
    }
    const d = flat(to, f) || 1;
    const a = Math.atan2(to.x - f.x, to.z - f.z) + Math.sin(f.t * 2.3 + f.k * 2) * 0.5;
    const sp = tired ? FAN.puffed : d < 0.6 ? 0 : FAN.speed;
    f.vx = mix(f.vx, Math.sin(a) * sp, 0.07);
    f.vz = mix(f.vz, Math.cos(a) * sp, 0.07);
    if (tired) {
      return;
    }
    if (!o && !sim.hot && !sim.lob && f.kick <= 0 && flat(b, f) < 1 + sim.ballR * 0.3 && b.y < 1.3) {
      // roughly the right way
      const way = Math.atan2(-b.x, (attack(f.team) * l) / 2 - b.z) + (rnd() - 0.5) * FAN.wild;
      const dx = Math.sin(way);
      const dz = Math.cos(way);
      f.kick = 0.8;
      sim.lastTouch = players[f.by];
      ball.setLinvel({ x: dx * FAN.kick, y: 3.5, z: dz * FAN.kick }, true);
      emit('kick', b, { by: -1, kind: 'fan', c: 0.3, dx, dz });
    }
    if (o && o.team !== f.team && f.bump <= 0 && flat(at(o), f) < FAN.wide) {
      const s = Math.hypot(f.vx, f.vz) || 1;
      f.bump = 1.5;
      if (stun(o, f.vx / s, f.vz / s, players[f.by], 4, { t: FAN.sorry, push: 4 })) {
        emit('sorry', { x: f.x, y: 1, z: f.z }, { by: f.by });
      }
    }
  }
  function updateFans() {
    falling();
    for (const f of sim.fans) {
      f.t += STEP;
      f.kick = Math.max(0, f.kick - STEP);
      f.bump = Math.max(0, f.bump - STEP);
      if (f.now === NOW.climb) {
        const k = Math.min(1, f.t / FAN.climb);
        f.x = f.sx * mix(w / 2 + 2.6, w / 2 - 1.3, k);
        if (k >= 1) {
          f.now = NOW.play;
          f.t = 0;
          f.vx = -f.sx * 3;
        }
        continue;
      }
      if (f.now === NOW.play) {
        if (struck(f)) {
          continue;
        }
        if (sim.phase === 'play') {
          chase(f);
        } else {
          f.vx *= 0.9;
          f.vz *= 0.9;
        }
        if (f.t > FAN.lasts) {
          f.now = NOW.home;
          f.t = 0;
          f.sx = f.x < 0 ? -1 : 1;
        }
      }
      if (f.now === NOW.flat) {
        if (f.t > 0.8) {
          f.vx *= 0.88;
          f.vz *= 0.88;
        }
        if (f.t > FAN.flat) {
          f.now = NOW.home;
          f.t = 0;
          f.sx = f.x < 0 ? -1 : 1;
        }
      }
      if (f.now === NOW.home) {
        f.vx = f.sx * FAN.home;
        f.vz = 0;
      }
      f.x += f.vx * STEP;
      f.z = clamp(f.z + f.vz * STEP, -l / 2 + 0.6, l / 2 - 0.6);
      if (f.now !== NOW.home) {
        f.x = clamp(f.x, -w / 2 + 0.6, w / 2 - 0.6);
      }
    }
    sim.fans = sim.fans.filter((f) => Math.abs(f.x) < w / 2 + 2.7);
  }
  // One of theirs in front of you, for turning a punch toward
  const fanNear = (p, r = 2.4) =>
    sim.fans.find(
      (f) =>
        f.now === NOW.play &&
        f.team !== p.team &&
        flat(f, at(p)) < r &&
        Math.abs(wrap(Math.atan2(f.x - at(p).x, f.z - at(p).z) - p.face)) < 1.2,
    );
  // For a bot: call someone when nobody's close and he isn't needed
  const spare = (p, near) => {
    const own = sim.owner;
    return (
      !full(p) &&
      near > 4.5 &&
      (own?.team === p.team ||
        flat(ball.translation(), at(p)) > (sim.fans.some((v) => v.team === p.team) ? 10 : 6)) &&
      Math.random() < 0.03 * tune.bots &&
      'still'
    );
  };
  return {
    still: sub,
    jog: smack,
    ball: punt,
    touch: sendOff,
    updateFans,
    lap,
    fanNear,
    // the bench is full, so it's a smack from standing too
    reads: (p, way) => (way === 'still' && full(p) ? 'jog' : way),
    acts: {
      sub: { tick: signalling },
      smack: { tick: smacking, scares: 5, fells: SMACK.swing },
      punt: { tick: winding },
    },
    // the punt, only when he's about to lose it anyway
    bot: { spare, ball: (p, near, d) => near < 4.5 && d > 12 && Math.random() < 0.03 * tune.bots },
  };
}
