// The player everyone is, person or bot: running, kicking, punching, diving, dodging and getting hit.
// Characters only change what's in their own file in sim/characters/, and anything they leave out falls back
// to this.
import {
  BALL_DODGE,
  BARGE,
  CATCH,
  CHASE,
  DAMAGE,
  DIVE,
  DODGE,
  DUO,
  GET_UP,
  HEAL,
  HEAL_WAIT,
  HP,
  JOG,
  KICK,
  MISS_COST,
  PARTY,
  PITCH,
  REST,
  SECOND_WIND,
  SOLO,
  STAND_Y,
  STATS,
  STEP,
  TACKLE_COST,
  TOSS,
  WITH_BALL,
  clamp,
  mix,
  partyOf,
  turn,
  wrap,
} from './rules.js';
import { RODEO } from './characters/cowboy.js';
import { ITEMS, ITEM_IDS, moveName } from './items.js';

export function createPlayers(sim, R, kit) {
  const { players, ball, tune } = sim;
  const {
    rnd,
    emit,
    attack,
    at,
    mateOf,
    on,
    flat,
    go,
    goalAt,
    fat,
    drop,
    pass,
    meet,
    onTarget,
    shoot,
    fling,
    cast,
    addItem,
    dropItem,
    spend,
    runOut,
    wearIt,
  } = kit;
  const { w, l } = PITCH;
  const noStats = () => Object.fromEntries(STATS.map((k) => [k, 0]));
  players.push(
    ...[0, 0, 1, 1].map((team, id) => {
      const body = sim.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(id, STAND_Y, 0)
          .lockRotations()
          .setAngularDamping(1)
          .setCanSleep(false),
      );
      const col = sim.world.createCollider(
        R.ColliderDesc.capsule(0.5, 0.4).setMass(5).setFriction(0).setRestitution(0.35),
        body,
      );
      return {
        id,
        team,
        body,
        col,
        item: null,
        ammo: 0,
        human: false,
        input: { x: 0, z: 0 },
        was: {},
        hp: HP,
        stats: noStats(),
      };
    }),
  );
  // how strong each house rule is. Check with tests/curses.js: sliding as much as everyone does on shared
  // ice, a cursed team let in 87% of the goals
  const SLIP = 0.6;
  const ALL_SLIP = 0.28;
  const HURT = 1.5;
  const FLY = 1.4;

  // ---------- The one rule: what a button does depends on how fast you're going ----------
  function gait(p) {
    if (p.force) {
      return p.force;
    }
    return p.sprint > 0.5 && !(p.comboT > 0)
      ? 'sprint'
      : Math.hypot(p.input.x, p.input.z) < 0.25
        ? 'still'
        : 'jog';
  }
  // Close to goal and facing it: a throw is a shot, and doesn't lean toward anyone
  function facingGoal(p) {
    const q = at(p);
    const gz = (attack(p.team) * l) / 2;
    const dz = Math.cos(p.face);
    if (dz * gz <= 0 || Math.abs(gz - q.z) > 11) {
      return false;
    }
    return Math.abs(q.x + (Math.sin(p.face) * (gz - q.z)) / dz) < goalAt(gz).w / 2 + 1;
  }
  const atPeel = (p, g) => g === 'jog' && kit.peelNear(p); // anyone can punch a banana peel, characters too
  // drives the text on the buttons
  function label(p, btn) {
    const g = gait(p);
    if (p.state === 'held') {
      return 'Wriggle!';
    }
    if (p.state === 'down') {
      return 'Get up!';
    }
    if (btn === 'fire' && kit.canParty(p)) {
      return 'Celebrate';
    }
    if (btn === 'fire') {
      return (
        doing(p)?.says ||
        (p.state === 'aim'
          ? 'Let go!'
          : p.comboT > 0 && !p.item && g !== 'sprint'
            ? ['Punch', 'Again!', 'Haymaker!'][p.combo]
            : moveName(
                sim.owner === p ? 'ball' : WORN[p.item]?.reads?.(p, g) || g,
                sim.owner !== p && atPeel(p, g) ? null : p.item,
              ))
      );
    }
    if (p.charge >= KICK.full) {
      return 'Cannon!';
    }
    return sim.owner === mateOf(p) ? 'Call for it' : 'Kick';
  }

  function stand(p) {
    p.state = 'up';
    p.t = 0;
    p.act = null;
    p.aim = null;
    p.sprint = 0;
    if (p.off) {
      p.col.setSensor(false);
    }
    p.off = 0;
    if (!(p.hp > 0)) {
      p.hp = HP;
    }
    p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    p.body.lockRotations(true, true);
    p.col.setFriction(0);
  }
  // for a kickoff: on your feet, with everything but your health and your character forgotten
  function reset(p) {
    stand(p);
    Object.assign(p, {
      cdFire: 0,
      inv: 0,
      noGrab: 0,
      kickAnim: 0,
      aimAnim: 0,
      slow: 0,
      call: 0,
      limp: 0,
      stop: 0,
      hurt: 0,
      combo: 0,
      comboT: 0,
      miss: 0,
      missT: 0,
      wind: 1,
      rest: 0,
      spent: 0,
      cdDodge: 0,
      ran: 0,
      way: 0,
      flung: 0,
      thrower: 0,
      hold: 0,
      slip: 0,
      wet: 0,
      charge: 0,
      to: 0,
      pow: 0,
      offX: 0,
      offZ: 0,
      launch: null,
      buf: null,
      was: {},
      stride: 0,
      aims: 0,
      think: 0,
      tell: 0,
      plan: null,
      force: null,
      recv: null,
      aimFor: 1,
    });
  }

  // ---------- Taking hits ----------
  // Running out of health turns any hit into this one: the long way down
  const KO = { up: 11, spin: 24, extra: 1.1, stop: 0.16 };
  function damage(v, n) {
    v.hurt = HEAL_WAIT;
    v.hp = Math.max(0, v.hp - n * (on('fists', v.team) ? HURT : 1));
    return v.hp <= 0;
  }
  // Did they dodge it? Only counts as a trick once per dodge
  function slipped(v, by) {
    const A = v.act;
    const D = A && DODGE[A.kind];
    if (!by) {
      return false;
    }
    // dives are forgiving
    if (['dive', 'barge'].includes(by.act?.kind) && v.slip > 0 && ['up', 'act'].includes(v.state)) {
      if (!A?.landed) {
        emit('ole', at(v), { by: v.id });
      }
      if (A) {
        A.landed = true;
      }
      return true;
    }
    if (!D || A.t < A.dur * (1 - D.safe)) {
      return false;
    }
    if (!A.landed) {
      A.landed = true;
      emit('ole', at(v), { by: v.id });
    }
    return true;
  }
  // Both players lock in place for a beat, then the victim launches. Nobody else is paused, so this works
  // online.
  function knock(v, dx, dz, power, by, o = {}) {
    if (v.state === 'down' || v.inv > 0 || slipped(v, by) || parried(v, by, o.ranged)) {
      return false;
    }
    const ko = o.ko || (!!o.dmg && damage(v, o.dmg));
    if (ko) {
      o = { ...o, ...KO, kind: o.kind === 'head' ? 'head' : 'ko' };
    }
    const fast = v.sprint > 0.5;
    const pw = power * (fast ? 1.25 : 1) * (on('fists', v.team) ? FLY : 1);
    const stop = o.stop ?? 0.09;
    const sp = o.spin ?? pw * 0.8;
    drop(v, dx, dz, 6);
    v.state = 'down';
    v.act = null;
    v.aim = null;
    v.t = tune.down + (fast ? 0.4 : 0) + (o.extra || 0);
    v.buf = null;
    v.tell = 0;
    v.sprint = 0;
    v.combo = 0;
    v.comboT = 0;
    v.flung = 0;
    if (!['trip', 'goal', 'slap', 'wet'].includes(o.kind) && (by || o.kind !== 'slip')) {
      v.stats.floored++;
    }
    if (by && by !== v) {
      by.stats.hits++;
      if (ko) {
        by.stats.kos++;
      }
    }
    if (o.limp) {
      v.limp = o.limp + v.t;
    }
    v.body.lockRotations(false, true);
    v.col.setFriction(0.7);
    v.stop = stop;
    v.launch = {
      lin: { x: dx * pw, y: o.up ?? 3.5 + pw * 0.3, z: dz * pw },
      ang: { x: dz * sp, y: (rnd() - 0.5) * 9, z: -dx * sp },
    };
    if (by && !o.ranged) {
      by.stop = stop;
    }
    if (by && v.item && !cast(v)) {
      dropItem(v, dx, dz);
    }
    // still spinning: anyone's again
    if (by && v.roll > 0) {
      v.roll = 0;
      const q = at(v);
      addItem(v.gold ? 'gold' : 'box', q.x + dx * 3 + dz * 1.5, q.z + dz * 3 - dx * 1.5, 0, q.x, 1.8, q.z);
    }
    emit('hit', at(v), { victim: v.id, by: by ? by.id : -1, power: pw, kind: o.kind || 'haymaker', dx, dz });
    return true;
  }
  // Light hit: lose the ball, stay on your feet. Unless it was the last of your health.
  function stun(v, dx, dz, by, dmg, { t = 0.6, push = 9, stop = 0, n = -1 } = {}) {
    if (v.state === 'down' || v.inv > 0 || slipped(v, by) || parried(v, by, n < 0)) {
      return false;
    }
    if (damage(v, dmg)) {
      return knock(v, dx, dz, tune.shove * 0.75, by, { ko: true, ranged: n < 0 });
    }
    drop(v, dx, dz, 4);
    by.stats.hits++;
    v.state = 'stun';
    v.act = null;
    v.aim = null;
    v.t = t;
    v.tell = 0;
    v.sprint = 0;
    v.combo = 0;
    v.comboT = 0;
    if (stop) {
      v.stop = by.stop = stop;
      v.launch = { lin: { x: dx * push, y: 0, z: dz * push }, ang: { x: 0, y: 0, z: 0 } };
    } else {
      go(v, dx * push, dz * push);
    }
    emit('stun', at(v), { victim: v.id, by: by.id, dx, dz, n });
    return true;
  }
  // Swinging at nothing: each miss in a row costs more, and the third puts you on the floor only just up:
  // that was them mashing to get there
  function miss(p, slow, cost = MISS_COST) {
    if (p.inv > 0.7) {
      return;
    }
    p.miss = p.missT > 0 ? p.miss + 1 : 1;
    p.missT = 2.5;
    p.combo = 0;
    p.comboT = 0;
    p.stats.missed++;
    if (cost) {
      tire(p, cost);
    }
    p.slow = slow * (p.miss > 1 ? 1.7 : 1);
    if (p.miss < 3) {
      return;
    }
    p.miss = 0;
    p.missT = 0;
    p.stats.tripped++;
    knock(p, Math.sin(p.face), Math.cos(p.face), 5, null, { kind: 'trip', up: 2.5, spin: 9, stop: 0.05 });
  }

  // ---------- Dodge ----------
  // Where the stick would have you jogging
  const cruise = (p) => {
    const { x, z } = p.input;
    const m = Math.hypot(x, z);
    const k = m > 0.25 ? (tune.speed * 0.85 * Math.min(1, m / JOG)) / m : 0;
    return { x: x * k, z: z * k, on: k > 0 };
  };
  // Your speed picks the dodge, and p.way is its direction, which needn't be the way you're running
  const dodgeKind = (p) => (p.ran > 0 ? 'roll' : cruise(p).on ? 'step' : 'hop');
  const dodgeCost = (p) => (sim.owner === p ? BALL_DODGE : DODGE[dodgeKind(p)].cost);
  const fresh = (p) => !p.spent && p.wind >= dodgeCost(p) - 0.001; // enough breath for the dodge you'd do now
  function dodge(p) {
    const moving = cruise(p).on;
    const kind = dodgeKind(p);
    const D = DODGE[kind];
    const d = p.way;
    if (kind === 'roll' && !moving) {
      p.face = d;
    }
    p.state = 'act';
    p.act = { kind, n: d, t: D.dur, dur: D.dur, hits: new Set() };
    p.cdDodge = D.dur + 0.45;
    p.slip = DIVE.slip;
    p.comboT = 0;
    p.combo = 0;
    tire(p, dodgeCost(p));
    emit(kind, at(p), { by: p.id });
  }
  // you keep running underneath it: whatever part of your run is across the dodge carries on, and all of it
  // comes back after
  function dodging(p) {
    const A = p.act;
    const D = DODGE[A.kind];
    const ux = Math.sin(A.n);
    const uz = Math.cos(A.n);
    const c = cruise(p);
    const along = c.x * ux + c.z * uz;
    go(p, ux * D.speed + (c.x - ux * along) * 0.7, uz * D.speed + (c.z - uz * along) * 0.7);
    if (A.t > 0) {
      return;
    }
    p.state = 'up';
    p.act = null;
    if (A.kind === 'roll') {
      p.sprint = 0;
      if (!c.on) {
        p.slow = 0.12;
      }
    }
    if (c.on) {
      go(p, c.x, c.z);
    } else {
      go(p, ux * 4, uz * 4);
    }
  }

  // ---------- Kick ----------
  // What letting go right now would do. The arrow at your feet draws this, so it can't say one thing and do
  // another
  function lineUp(p) {
    const f = { dx: Math.sin(p.to), dz: Math.cos(p.to) };
    const full = p.charge >= KICK.full;
    const k = clamp((p.charge - KICK.wait) / (KICK.full - KICK.wait), 0, 1);
    const goal = onTarget(p, at(p), f.dx, f.dz);
    const m = mateOf(p);
    if (!full && m.state !== 'down' && !(goal && (p.pow >= KICK.firm || k > 0.5))) {
      const to = meet(p, m);
      if (to.d > KICK.near && to.d < KICK.far && to.dx * f.dx + to.dz * f.dz > Math.cos(KICK.snap)) {
        return { ...to, k, full, mate: true };
      }
    }
    return {
      ...(goal || f),
      k,
      full,
      goal: !!goal,
      v: full ? KICK.cannon : mix(mix(KICK.soft, KICK.hard, p.pow), KICK.held, k),
    };
  }
  function doKick(p) {
    const q = ball.translation();
    if (sim.owner !== p && (sim.owner || sim.hot || flat(q, at(p)) > 1.9 + fat() || q.y > 2.4 + fat())) {
      p.kickAnim = 0.3;
      return;
    }
    const L = lineUp(p);
    p.charge = 0;
    if (L.mate) {
      pass(p, L);
      return;
    }
    shoot(p, L.v, L.full ? 2 : mix(0.8, 2.4, p.pow), L.full ? 'cannon' : 'shot', p.to);
    if (L.full) {
      go(p, -L.dx * 5, -L.dz * 5);
      p.slow = 0.25;
    }
  }
  // Holding Kick charges it, for as long as you have the ball and stay on your feet
  function charge(p) {
    const was = p.charge;
    if (sim.owner !== p || p.state !== 'up') {
      p.charge = 0;
      return;
    }
    if (!p.input.kick) {
      return;
    }
    p.charge = Math.min(KICK.full, was + STEP);
    if (was <= KICK.wait && p.charge > KICK.wait) {
      emit('windup', at(p), { by: p.id });
    }
    if (was < KICK.full && p.charge >= KICK.full) {
      emit('loaded', at(p), { by: p.id });
    }
  }

  // ---------- Fire ----------
  const act = (p, kind, dur, hits = []) => {
    p.state = 'act';
    p.act = { kind, n: 0, t: dur, dur, hits: new Set(hits) };
  };
  // nearest opponent inside a cone
  function pick(p, ang, cone, range) {
    let best = range;
    let out = null;
    const pos = at(p);
    for (const v of players) {
      if (v.team === p.team || v.state === 'down' || v.state === 'held') {
        continue;
      }
      const q = at(v);
      const d = flat(q, pos);
      if (d < best && Math.abs(wrap(Math.atan2(q.x - pos.x, q.z - pos.z) - ang)) < cone) {
        best = d;
        out = v;
      }
    }
    return out;
  }
  const angTo = (p, v, lead = 0) => {
    const a = at(p);
    const q = at(v);
    const u = v.body.linvel();
    const t = flat(a, q) * lead;
    return Math.atan2(q.x + u.x * t - a.x, q.z + u.z * t - a.z);
  };
  // out of breath: no sprinting until you ease off and get some back
  function tire(p, n) {
    p.rest = REST;
    p.wind = Math.max(0, p.wind - n);
    if (p.wind || p.spent) {
      return;
    }
    p.spent = 1;
    emit('puffed', at(p), { by: p.id });
  }
  function doFire(p, g) {
    if (kit.canParty(p)) {
      celebrate(p);
      return;
    }
    if (p.cdFire > 0) {
      return;
    }
    // everyone has the dive
    if (sim.owner === p) {
      (WORN[p.item]?.ball || barge)(p);
    } else if (g === 'sprint') {
      tackle(p);
    } else {
      ((!atPeel(p, g) && WORN[p.item]?.[g]) || punch)(p);
    }
  }
  // Punch, punch, haymaker. Landing one opens a short window for the next; missing closes it.
  function punch(p) {
    const v = pick(p, p.face, 1.4, 3.4);
    const n = p.comboT > 0 ? p.combo : 0;
    if (v) {
      p.face = angTo(p, v);
    } else if (fanNear(p)) {
      const f = fanNear(p);
      const q = at(p);
      p.face = Math.atan2(f.x - q.x, f.z - q.z);
    } else if (kit.peelNear(p)) {
      const q = at(p);
      p.face = Math.atan2(sim.prank.x - q.x, sim.prank.z - q.z);
    }
    p.cdFire = 0.9;
    p.state = 'act';
    p.act = { kind: 'punch', n, t: 0.2, dur: 0.2, hits: new Set() };
    emit('lunge', at(p), { by: p.id, n });
  }
  function landPunch(p, v, n, dx, dz) {
    if (n === 2) {
      if (!knock(v, dx, dz, tune.shove, p, { dmg: DAMAGE.punch[2], stop: 0.12 })) {
        return false;
      }
      p.combo = 0;
      p.comboT = 0;
      p.cdFire = 0.7;
      return true;
    }
    if (!stun(v, dx, dz, p, DAMAGE.punch[n], { t: 0.5, push: 6, stop: 0.05, n })) {
      return false;
    }
    p.combo = n + 1;
    p.comboT = 0.6;
    p.cdFire = 0.1;
    return true;
  }
  function tackle(p) {
    tire(p, TACKLE_COST);
    const v = pick(p, p.face, 0.6, 7);
    // the direction is settled now, so moving off it works
    if (v) {
      p.face = angTo(p, v, 1 / 14 + DIVE.ready / Math.max(1, flat(at(v), at(p))));
    }
    act(p, 'dive', DIVE.ready + DIVE.dur);
    p.act.n = ITEM_IDS.indexOf(p.item) + 1;
    p.cdFire = 1;
    emit('crouch', at(p), { by: p.id });
  }
  function leap(p) {
    if (sim.owner === p) {
      sim.owner = null;
      p.noGrab = 0.4;
    }
    p.body.setLinvel({ x: 0, y: 4.6, z: 0 }, true);
    emit('dive', at(p), { by: p.id });
  }
  // dived at nothing
  function faceplant(p) {
    p.stats.missed++;
    p.combo = 0;
    p.comboT = 0;
    tire(p, DIVE.cost);
    p.sprint = 0;
    p.slow = 0.7;
    if (
      knock(p, Math.sin(p.face), Math.cos(p.face), 5, null, { kind: 'trip', up: 1.5, spin: 7, stop: 0.03 })
    ) {
      p.t = DIVE.whiff;
      p.stats.tripped++;
    }
  }
  // a dive or a punch: forward, into whoever is there
  function striking(p) {
    const A = p.act;
    const pos = at(p);
    const vel = p.body.linvel();
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const dive = A.kind === 'dive';
    const end = dive ? WORN[ITEM_IDS[A.n - 1]] : null;
    const sp = dive ? tune.speed * tune.sprint * DIVE.pace : 14;
    if (dive && A.t > DIVE.dur) {
      go(p, vel.x * 0.93, vel.z * 0.93);
      return;
    }
    if (dive && A.t + STEP > DIVE.dur) {
      leap(p);
    }
    go(p, fx * sp, fz * sp);
    if (A.kind === 'punch' && kit.swat(p, fx, fz)) {
      A.landed = true;
      p.miss = 0;
    }
    for (const v of players) {
      if (v === p || A.hits.has(v)) {
        continue;
      }
      const q = at(v);
      if (
        Math.hypot(q.x - pos.x - fx * 0.7, q.z - pos.z - fz * 0.7) < (dive ? DIVE.wide : 1.25) &&
        Math.abs(q.y - pos.y) < 1.8
      ) {
        A.hits.add(v);
        if (end?.touch && v.team !== p.team) {
          if (v.state !== 'down') {
            end.touch(p, v);
          }
          if (p.act !== A) {
            return;
          }
          continue;
        }
        if (
          dive
            ? knock(v, fx, fz, tune.shove * 1.35, p, { kind: 'tackle', dmg: DAMAGE.tackle, stop: 0.12 })
            : landPunch(p, v, A.n, fx, fz)
        ) {
          A.landed = true;
          p.miss = 0;
          if (!dive) {
            A.t = Math.min(A.t, 0.04);
            break;
          }
        }
        // they reversed it
        if (p.act !== A) {
          return;
        }
      }
    }
    const b = ball.translation(); // a diving header, if the ball is there
    if (
      dive &&
      !A.header &&
      !sim.owner &&
      p.noGrab <= 0 &&
      Math.hypot(b.x - pos.x - fx * 0.8, b.z - pos.z - fz * 0.8) < 1.3 &&
      b.y < 2.6
    ) {
      A.header = true;
      shoot(p, 24, 2.5, 'header');
    }
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      p.sprint = 0;
      if (dive) {
        emit('flop', pos, { by: p.id });
      }
      if (end?.land) {
        if (end.land(p)) {
          A.landed = true;
        }
        if (p.state !== 'up') {
          return;
        }
      }
      if (A.landed || A.header) {
        p.slow = dive ? 0.25 : 0.05;
      } else if (dive) {
        faceplant(p);
      } else {
        miss(p, 0.45);
      }
    }
  }

  // With the ball: one move, whatever speed you're going, so there's nothing to remember and Fire never
  // throws the ball away shoulder down, straight through them, and the ball comes too
  function barge(p) {
    if (p.spent || p.wind < BARGE.cost) {
      p.cdFire = 0.2;
      emit('nope', at(p), { by: p.id, n: BARGE.cost });
      return;
    }
    const v = pick(p, p.face, 0.6, 5);
    if (v) {
      p.face = angTo(p, v, 1 / 13);
    }
    tire(p, BARGE.cost);
    p.cdFire = 1;
    p.sprint = 0;
    act(p, 'barge', BARGE.ready + BARGE.dur);
    emit('crouch', at(p), { by: p.id });
  }
  function charging(p) {
    const A = p.act;
    const q = at(p);
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const v0 = p.body.linvel();
    if (sim.owner !== p) {
      p.state = 'up';
      p.act = null;
      p.slow = 0.3;
      return;
    }
    if (A.t > BARGE.dur) {
      go(p, v0.x * 0.8, v0.z * 0.8);
      return;
    }
    if (A.t + STEP > BARGE.dur) {
      emit('barge', q, { by: p.id });
    }
    go(p, fx * BARGE.speed, fz * BARGE.speed);
    for (const v of players) {
      const u = at(v);
      if (
        v === p ||
        A.hits.has(v) ||
        v.state === 'down' ||
        v.inv > 0 ||
        Math.hypot(u.x - q.x - fx * 0.7, u.z - q.z - fz * 0.7) > (v.slip > 0 ? BARGE.close : BARGE.wide)
      ) {
        continue;
      }
      A.hits.add(v);
      // nothing there to lean on
      if (slipped(v, p)) {
        drop(p, fx, fz, 3);
        p.state = 'stun';
        p.act = null;
        p.t = 0.6;
        p.stats.missed++;
        emit('fumble', q, { by: p.id });
        return;
      }
      if (knock(v, fx, fz, tune.shove * 1.1, p, { kind: 'barge', dmg: DAMAGE.barge, stop: 0.1 })) {
        A.landed = true;
      }
      if (p.act !== A) {
        return;
      }
    }
    if (A.t <= 0) {
      p.state = 'up';
      p.act = null;
      if (!A.landed) {
        p.slow = 0.35;
      }
    }
  }

  // ---------- Celebrating ----------
  function celebrate(p) {
    if (!kit.canParty(p) || p.state !== 'up') {
      return;
    }
    const m = mateOf(p);
    const both = m.state === 'up' && flat(at(p), at(m)) < PARTY.near;
    const n = both ? 20 + ((rnd() * DUO.length) | 0) : (rnd() * SOLO.length) | 0;
    act(p, 'party', PARTY.time, both ? [m] : []);
    p.act.n = n;
    p.sprint = 0;
    // in the boat you both face the same way
    if (both) {
      act(m, 'party', PARTY.time, [p]);
      m.act.n = n + 10;
      m.sprint = 0;
      const a = angTo(p, m);
      const row = partyOf(n) === 'row';
      p.face = row ? wrap(a + Math.PI) : a;
      m.face = wrap(a + Math.PI);
    }
    emit('party', at(p), { by: p.id, victim: both ? m.id : -1, name: partyOf(n) });
  }
  function party(p) {
    const A = p.act;
    const kind = partyOf(A.n);
    const gone = A.dur - A.t;
    const [o] = A.hits;
    const fx = Math.sin(p.face);
    const fz = Math.cos(p.face);
    const vel = p.body.linvel();
    // over, or someone flattened your friend
    if (A.t <= 0 || (o && o.act?.kind !== 'party')) {
      p.state = 'up';
      p.act = null;
      return;
    }
    if (kind === 'slide') {
      const s = Math.max(0, 10 - gone * 7);
      go(p, fx * s, fz * s);
      return;
    }
    if (o && A.n >= 30 && gone < 0.6) {
      // the teammate comes to the scorer
      const q = at(o);
      const a = at(p);
      const dir = kind === 'row' ? -1 : 1;
      const dx = (q.x + Math.sin(o.face) * dir * 1.15 - a.x) * 8;
      const dz = (q.z + Math.cos(o.face) * dir * 1.15 - a.z) * 8;
      const k = Math.min(1, 13 / (Math.hypot(dx, dz) || 1));
      go(p, dx * k, dz * k);
      return;
    }
    go(p, vel.x * 0.8, vel.z * 0.8);
    if (kind === 'five' && A.n < 30 && gone > 0.95) {
      // a bit too hard
      emit('slap', at(p), { by: p.id, victim: o.id });
      p.inv = o.inv = 0;
      knock(p, -fx, -fz, 8, null, { kind: 'slap', stop: 0.12 });
      knock(o, fx, fz, 8, null, { kind: 'slap', stop: 0.12 });
    }
  }

  // ---------- For more than one character ----------
  const place = (v, x, y, z) =>
    v.body.setTranslation(
      { x: clamp(x, -w / 2 + 0.45, w / 2 - 0.45), y, z: clamp(z, -l / 2 + 0.45, l / 2 - 0.45) },
      true,
    );
  function seize(v) {
    drop(v, 0, 0, 5);
    v.state = 'held';
    v.act = null;
    v.aim = null;
    v.tell = 0;
    v.sprint = 0;
    v.combo = 0;
    v.comboT = 0;
    v.buf = null;
  }
  const steer = (p, sp) => {
    const { x, z } = p.input;
    const m = Math.min(1, Math.hypot(x, z) / JOG);
    const on = m > 0.12;
    if (on) {
      p.face = turn(p.face, Math.atan2(x, z), 0.16);
    }
    go(p, on ? Math.sin(p.face) * sp * m : 0, on ? Math.cos(p.face) * sp * m : 0);
  };
  // n: where on its circle the ball starts
  function hold(p, kind, H) {
    p.cdFire = 1;
    p.sprint = 0;
    p.miss = 0;
    p.buf = null;
    sim.lastTouch = p;
    act(p, kind, H.ready + H.hold);
    p.act.n = wrap(p.face + RODEO.spin * p.act.dur);
    spend(p);
    emit(kind, at(p), { by: p.id });
  }
  // The start of a tick of a move that keeps the ball: false if that's over, because he lost it or sent it
  function kept(p, H) {
    if (sim.owner !== p) {
      p.state = 'up';
      p.act = null;
      return false;
    }
    steer(p, tune.speed * H.pace);
    const { x, z } = p.input;
    if (p.buf?.b === 'fire' && settled(p)) {
      p.buf = null;
      fling(p, Math.hypot(x, z) > 0.25 ? Math.atan2(x, z) : p.face);
      return false;
    }
    return true;
  }
  // For bots: run at the goal. Says how far it is, and which way
  const goalward = (p, inp) => {
    const me = at(p);
    const gz = (attack(p.team) * l) / 2;
    const d = Math.hypot(me.x, gz - me.z);
    inp.x = (-me.x / d) * JOG;
    inp.z = ((gz - me.z) / d) * JOG;
    return { d, way: Math.atan2(-me.x, gz - me.z) };
  };

  // ---------- The characters ----------
  // settled: an early flick waits
  const doing = (p) => MOVES[p.act?.kind];
  const settled = (p) => !(p.act.t >= doing(p).waits);
  // Everyone is the same player, and a character is only what's different about them. Each has a file in
  // sim/characters/, which makes:
  // still(p), jog(p): Fire without the ball. ball(p): Fire with it. Anything missing falls back to what
  // everyone does.
  // touch(p, v): their dive reached an opponent, instead of the tackle. land(p): their dive hit the floor,
  // true if it caught anyone.
  //     Everyone's dive looks the same coming, with the same speed and reach, so only the end can differ.
  // acts: their entries in MOVES. reads(p, way): which move the button should name, if it isn't the usual
  // one.
  // bot: what a bot does with it. Each says how to press Fire ('still' or 'jog'), or nothing. attacked(p):
  // someone's coming at them.
  // spare(p, near): nothing better to do. far(p, d): the ball's carrier is out of reach. loose(p, d): the
  // ball is free. ball(p, near, d): true to use the move with the ball.
  Object.assign(kit, {
    stand,
    knock,
    stun,
    act,
    tire,
    miss,
    slipped,
    pick,
    angTo,
    steer,
    facingGoal,
    seize,
    place,
    hold,
    kept,
    settled,
    goalward,
    cruise,
    doing,
    fresh,
    celebrate,
    parried: (...a) => parried(...a),
  });
  const WORN = Object.fromEntries(ITEM_IDS.map((id) => [id, ITEMS[id].create(sim, kit)]));
  // What the rest of the rules needs from them: parries happen when you're hit, shots and fans outlive the
  // character who sent them
  const { parried, catches } = WORN.luchador;
  const { aiming, updateShots } = WORN.gun;
  const { updateFans, lap, fanNear } = WORN.coach;

  // Everything that takes a moment to do: what everyone can do, then each character's own (acts, in their
  // files). p.act.kind is a name in
  // here, and p.act is only numbers, so it can be saved and sent. Saves store the position in this list, so
  // when it changes, so does ROOM in net.js.
  // tick(p): what it does each tick, after its clock (p.act.t, counting down) has moved. Required, and it has
  // to end the move.
  // ball(p): it has hold of the ball, and this puts the ball in its place. Nobody can take it, not even the
  // dog.
  // flick(p, way): a flick, or letting go of the ball button, does this instead of dodging. waits: not until
  // p.act.t is under this.
  // grips: whoever is in p.act.hits is held. mash(act): what each of their presses does. Without it they
  // can't get out.
  // scares: how close it gets before a bot tries to dodge it. fells: from this many seconds before the end,
  // it knocks a fan over.
  //   says: what Fire's button says meanwhile. bot(p, input): what a bot does meanwhile. Without it, nothing.
  const MOVES = (sim.moves = Object.assign(
    {
      dive: { tick: striking, scares: 5, fells: DIVE.dur },
      punch: { tick: striking, scares: 2.5, fells: 9 },
      step: { tick: dodging },
      roll: { tick: dodging },
      hop: { tick: dodging },
      party: { tick: party },
      barge: { tick: charging, scares: 5, fells: BARGE.dur },
    },
    ...ITEM_IDS.map((id) => WORN[id].acts),
  ));
  // The screen asks this, so that a thumb already holding a button can flick too
  function wantsFlick(p) {
    return p.state === 'act' && (!!doing(p).flick || (p.act.kind === 'cast' && p.act.n === 1));
  }

  // ---------- Every tick ----------
  function updatePlayer(p) {
    const inp = p.input;
    if (p.stop > 0) {
      // hit-freeze
      p.stop -= STEP;
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (p.stop <= 0 && p.launch) {
        p.body.setLinvel(p.launch.lin, true);
        p.body.setAngvel(p.launch.ang, true);
        p.launch = null;
      }
      return;
    }
    for (const k of [
      'cdFire',
      'inv',
      'noGrab',
      'kickAnim',
      'aimAnim',
      'slow',
      'call',
      'limp',
      'hurt',
      'comboT',
      'missT',
      'rest',
      'cdDodge',
      'ran',
      'flung',
      'slip',
      'wet',
    ]) {
      p[k] = Math.max(0, p[k] - STEP);
    }
    // let go: that's the kick
    if (inp.kick) {
      p.to = inp.to ?? (Math.hypot(inp.x, inp.z) > 0.25 ? Math.atan2(inp.x, inp.z) : wrap(p.face));
      p.pow = inp.pow ?? KICK.tap;
    } else if (p.was.kick && (p.state === 'up' || p.act?.kind in DODGE || doing(p)?.flick)) {
      p.buf = { b: 'boot', t: 0.16 };
    }
    for (const b of ['kick', 'fire', 'dodge']) {
      if (inp[b] && !p.was[b]) {
        p.buf = { b, t: 0.16 };
      }
      p.was[b] = !!inp[b];
    }
    if (inp.dodge) {
      p.way = inp.way ?? (Math.hypot(inp.x, inp.z) > 0.25 ? Math.atan2(inp.x, inp.z) : wrap(p.face));
    }
    if (p.buf && (p.buf.t -= STEP) <= 0) {
      p.buf = null;
    }
    // Hold the character's own icon to toss it over your shoulder, for anyone to pick up
    p.hold =
      inp.drop && p.item && !cast(p) && ['up', 'act'].includes(p.state) ? Math.min(TOSS, p.hold + STEP) : 0;
    if (p.hold >= TOSS && p.state === 'up') {
      p.hold = 0;
      dropItem(p, -Math.sin(p.face), -Math.cos(p.face));
    }
    if (!p.rest) {
      p.wind = Math.min(1, p.wind + STEP / CATCH);
    }
    if (!p.hurt && p.hp > 0) {
      p.hp = Math.min(HP, p.hp + HEAL * STEP);
    }
    if (p.roll > 0 && (p.roll -= STEP) <= 0) {
      p.roll = 0;
      if (!p.item) {
        wearIt(p, ITEM_IDS[p.prize], ITEMS[ITEM_IDS[p.prize]].ammo);
      }
    }
    if (p.item && p.ammo <= 0 && p.state === 'up' && !cast(p)) {
      runOut(p);
    }
    charge(p);
    const vel = p.body.linvel();
    const loading = p.charge > KICK.wait;

    if (p.state === 'held') {
      const c = players.find((c) => doing(c)?.grips && c.act.hits.has(p));
      if (!c) {
        p.state = 'up';
        p.inv = 0.4;
      } else if (p.buf && doing(c).mash) {
        p.buf = null;
        doing(c).mash(c.act);
      }
      return;
    }
    if (p.state === 'down' && p.off > 0) {
      const press = !!p.buf;
      p.buf = null;
      if (press) {
        emit('mash', at(p), { by: p.id });
      }
      lap(p, press);
      return;
    }
    if (p.state === 'down') {
      // mashing helps, a little. It slows the slide too, and once your time is up a press gets you up even if
      // you are still sliding
      if (p.buf) {
        p.buf = null;
        if (p.t > 0) {
          p.t *= GET_UP;
        } else {
          p.t = -1;
        }
        p.body.setLinvel({ x: vel.x * 0.85, y: vel.y, z: vel.z * 0.85 }, true);
        emit('mash', at(p), { by: p.id });
      }
      const pos = at(p);
      p.t -= STEP;
      if (p.flung && Math.abs(pos.z) > l / 2 + 0.4) {
        p.flung = 0;
        emit('delivered', pos, { victim: p.id });
      }
      const s = Math.hypot(vel.x, vel.z);
      if (p.flung && s > 5) {
        for (const v of players) {
          // anyone a thrown player lands on goes down too
          if (v === p || v.id === p.thrower || v.state === 'down') {
            continue;
          }
          const q = at(v);
          if (flat(q, pos) < 1.35 && Math.abs(q.y - pos.y) < 1.7) {
            knock(v, vel.x / s, vel.z / s, tune.shove * 0.9, players[p.thrower], {
              kind: 'bowled',
              ranged: true,
              dmg: DAMAGE.bowled,
              stop: 0.1,
            });
          }
        }
      }
      if ((p.t <= 0 && Math.hypot(vel.x, vel.y, vel.z) < 3) || p.t < -0.8) {
        p.body.setTranslation({ x: pos.x, y: Math.max(pos.y, STAND_Y), z: pos.z }, true);
        stand(p);
        p.inv = 1;
        emit('up', pos, { by: p.id });
      }
      return;
    }
    if (p.state === 'stun') {
      p.t -= STEP;
      go(p, vel.x * 0.9, vel.z * 0.9);
      if (p.t <= 0) {
        p.state = 'up';
        p.inv = 0.4;
      }
      return;
    }
    if (p.state === 'aim') {
      aiming(p);
      return;
    }
    if (p.state === 'act') {
      const M = doing(p);
      // the ball button lets it go too
      if (M.flick && ['dodge', 'boot'].includes(p.buf?.b)) {
        if (settled(p)) {
          const way = p.buf.b === 'boot' ? p.to : p.way;
          p.buf = null;
          M.flick(p, way);
          return;
        }
        p.buf.t = 0.16;
      }
      p.act.t -= STEP;
      M.tick(p);
      return;
    }

    if (p.buf?.b === 'dodge' && p.cdDodge <= 0 && p.slow <= 0 && p.limp <= 0) {
      p.buf = null;
      if (fresh(p)) {
        dodge(p);
        return;
      }
      emit('nope', at(p), { by: p.id });
    }
    const mag = Math.min(1, Math.hypot(inp.x, inp.z));
    const dir = Math.atan2(inp.x, inp.z);
    const off = Math.abs(wrap(dir - p.face));
    if (p.sprint > 0.5 && mag > 0.25 && off > 2) {
      p.sprint = 0;
      p.slow = 0.22;
      emit('skid', at(p), { by: p.id });
    }
    if (mag <= 0.92 && p.wind > SECOND_WIND) {
      p.spent = 0;
    }
    // A combo keeps you on your feet: holding the stick at full doesn't turn the next punch into a tackle
    const want =
      mag > 0.92 && !p.spent && !(p.comboT > 0) && p.limp <= 0 && p.slow <= 0 && !loading && off < 2;
    const before = p.sprint;
    p.sprint = clamp(p.sprint + (want ? STEP / 0.35 : -STEP / 0.15), 0, 1);
    if (before <= 0.5 && p.sprint > 0.5) {
      emit('sprint', at(p), { by: p.id });
    }
    if (want) {
      tire(p, STEP / tune.stamina);
    }
    // a double tap means letting go for a moment, so a sprint counts for a little longer
    if (p.sprint > 0.5) {
      p.ran = 0.45;
    }
    const S = p.sprint;
    const jog = tune.speed * 0.85;
    let sp = mix(jog * Math.min(1, mag / JOG), tune.speed * tune.sprint, S);
    if (!p.human) {
      sp *= 0.78 + 0.14 * tune.bots;
    }
    sp *= ITEMS[p.item]?.pace ?? 1;
    const o = sim.owner;
    if (o === p) {
      sp *= WITH_BALL;
    } else if (o && o.team !== p.team && (at(o).z - at(p).z) * attack(o.team) > 0) {
      sp *= 1 + CHASE.boost * clamp((flat(at(o), at(p)) - CHASE.near) / (CHASE.far - CHASE.near), 0, 1);
    }
    if (p.limp > 0) {
      sp *= 0.55;
    }
    if (p.slow > 0) {
      sp *= 0.3;
    }
    if (loading) {
      sp *= KICK.pace;
      p.face = turn(p.face, p.to, 0.2);
    } else if (mag > 0.12) {
      p.face = turn(p.face, dir, mix(0.26, 0.05, S));
    }
    // at speed you go where you face, not where you point
    const h = S > 0.3 ? p.face : dir;
    const k =
      mix(0.2, 0.11, S) * (on('ice') ? ALL_SLIP : on('ice', p.team) ? SLIP : 1) * (p.wet > 0 ? 0.12 : 1);
    const push = mag > 0.12 ? 1 : 0;
    go(p, vel.x + (Math.sin(h) * sp * push - vel.x) * k, vel.z + (Math.cos(h) * sp * push - vel.z) * k);

    const b = p.buf?.b;
    if (b === 'boot') {
      p.buf = null;
      doKick(p);
    } else if (b === 'kick') {
      p.buf = null;
      if (sim.owner && sim.owner === mateOf(p)) {
        sim.owner.call = 0.8;
        emit('call', at(p), { by: p.id });
      }
    } else if (b === 'fire' && p.cdFire <= 0) {
      p.buf = null;
      doFire(p, gait(p));
    }
  }

  Object.assign(sim, {
    gait,
    label,
    wantsFlick,
    lineUp,
    needs: (p) => Math.max(dodgeCost(p), p.spent ? SECOND_WIND : 0),
  });
  return { noStats, reset, updatePlayer, catches, updateShots, updateFans, fanNear, WORN };
}
