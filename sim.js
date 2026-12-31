// Game rules and physics. No rendering, no DOM: the same file runs in Node for tests.
// Every player, human or bot, is driven by the same input: {x, z, kick, to, pow, fire, dodge, way}. Stick length sets the gait. way is the direction of a dodge.
// Kick goes off when it's let go: to is where it's aimed (without it, the way the stick points) and pow how hard, 0 to 1.
// Around it: sim/rules.js (numbers), sim/items.js (characters and crates), sim/twists.js (house rules), sim/crowd.js (what the crowd throws in), sim/coach.js (the coach and his fans), sim/bots.js (bot decisions), sim/snapshot.js (save and load).
import { BALL_DODGE, BARGE, HAT, RODEO, SECOND_WIND, BALL_R, BREAK, CARRY, CATCH, CHASE, DAMAGE, DEFAULTS, DIVE, DODGE, DUO, DRAG, DRAG_TIME, G, GET_UP, GOAL_TIME, HEAL, HEAL_WAIT, HEFT, HP, JOG, KICK, LEVITATE, MISS_COST, NIGHT, OPENING, PARRY, PARTY, PICK_TIME, PITCH, QUAKE, REST, ROUND, SOLO, STAND_Y, STATS, STEP, STUCK, TACKLE_COST, TOSS, WITH_BALL, WRIGGLE, clamp, mix, moveName, partyOf, turn, wrap, zoneAt } from './sim/rules.js';
import { GOLD, ITEMS, ITEM_IDS, MAX_LOOT, SPIN, draw } from './sim/items.js';
import { TWISTS, TWIST_IDS, landsOn } from './sim/twists.js';
import { PRANK, createCrowd } from './sim/crowd.js';
import { createCoach } from './sim/coach.js';
import { createBots } from './sim/bots.js';
import { createSnapshot } from './sim/snapshot.js';
export { PITCH, DEFAULTS, BALL_R, STEP, JOG } from './sim/rules.js';

export function createSim(R, tune = { ...DEFAULTS }) {
  const world = new R.World({ x: 0, y: -G, z: 0 });
  world.timestep = STEP;
  const { w, l, goalD } = PITCH, H = 12;

  // Arena: tall walls so nothing leaves, chamfered corners so the ball never gets stuck
  const box = (x, y, z, hx, hy, hz, yaw = 0) => world.createCollider(
    R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0.1).setRestitution(0.6));
  box(0, -0.5, 0, 40, 0.5, 40).setFriction(0.6);
  box(0, H + 0.5, 0, 40, 0.5, 40);
  for (const s of [-1, 1]) {
    box(s * (w / 2 + 2), H / 2, 0, 2, H / 2, l / 2 + 4);
    for (const t of [-1, 1]) box(t * w / 2, H / 2, s * l / 2, 2, H / 2, 0.5, t * s * Math.PI / 4);
  }
  // The end walls and goals, rebuilt when a twist changes their size
  const goals = [0, 1].map(() => ({ w: 0, h: 0 })), walls = [[], []];      // by the team defending it
  const goalAt = z => goals[z < 0 ? 1 : 0];
  function buildEnd(team, gw, gh) {
    const goal = goals[team], ends = [], s = team ? -1 : 1; if (goal.w === gw) return;
    for (const c of walls[team]) world.removeCollider(c, false);
    goal.w = gw; goal.h = gh; walls[team] = ends; const side = (w - gw) / 4, deep = goalD / 2;      // solid all the way back: a ball once got wedged in a gap above the goal
    for (const t of [-1, 1]) ends.push(box(t * (gw / 2 + side), H / 2, s * (l / 2 + deep), side, H / 2, deep));
    ends.push(box(0, gh + 5, s * (l / 2 + deep), gw / 2, 5, deep), box(0, H / 2, s * (l / 2 + goalD + 0.5), gw / 2 + 1, H / 2, 0.5));
  }

  const ball = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 1, 0).setLinearDamping(DRAG).setAngularDamping(0.8).setCcdEnabled(true));
  const ballCol = world.createCollider(R.ColliderDesc.ball(BALL_R).setMass(0.5).setFriction(0.6), ball);

  const noStats = () => Object.fromEntries(STATS.map(k => [k, 0]));
  const players = [0, 0, 1, 1].map((team, id) => {
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(id, STAND_Y, 0).lockRotations().setAngularDamping(1).setCanSleep(false));
    const col = world.createCollider(R.ColliderDesc.capsule(0.5, 0.4).setMass(5).setFriction(0).setRestitution(0.35), body);
    return { id, team, body, col, item: null, ammo: 0, human: false, input: { x: 0, z: 0 }, was: {}, hp: HP, stats: noStats() };
  });

  const sim = {
    world, ball, players, tune, remote: false, practice: false, script: null,      // script: in practice, what the others do. They stand still without one
    tick: 0, rng: 1, items: [], itemT: 4, itemId: 0, owner: null, score: [0, 0], phase: 'ready', timer: 1, events: [], shots: [], goals, ballR: BALL_R,
    hot: null, lob: null, fans: [], lastTouch: null, idle: 0, prank: null, prankT: PRANK.first, rounds: [0, 0], twists: [], choices: [],      // rounds won, house rules so far, and the three on offer
    needs: p => Math.max(dodgeCost(p), p.spent ? SECOND_WIND : 0), step, kickoff, label, gait, wantsFlick, lineUp, first: 0,
    newMatch() {
      const hs = players.filter(p => p.human); sim.score = [0, 0]; sim.rounds = [0, 0]; sim.twists = []; sim.choices = []; applyTwists(); sim.first = hs.length === 1 ? hs[0].team : Math.random() * 2 | 0;
      sim.items = []; sim.itemT = 4; sim.prank = null; sim.prankT = sim.practice ? PRANK.practice : PRANK.first; sim.rng = Math.random() * 1e9 | 0; for (const p of players) { p.item = null; p.ammo = 0; p.roll = 0; p.hp = HP; p.stats = noStats(); }
      kickoff(); if (!sim.practice) sim.timer = OPENING;
    },
  };
  // Seeded, and part of the saved state, so a guest replaying the same moment gets the same bounce
  const rnd = () => { let t = sim.rng = (sim.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const emit = (type, p, extra) => sim.events.push({ type, x: p.x, y: p.y, z: p.z, ...extra });
  const attack = team => (team === 0 ? -1 : 1);      // team 0 attacks toward -z
  const at = p => p.body.translation();
  const mateOf = p => players.find(v => v.team === p.team && v !== p);
  const on = (id, team = -1) => sim.twists.some(t => t.id === id && (t.team === team || t.team < 0));      // does it affect this team? Without one: is it shared?
  const fat = () => sim.ballR - BALL_R;                // how much further out things happen with a bigger ball
  const SLIP = 0.6, ALL_SLIP = 0.28, HURT = 1.5, FLY = 1.4, BARN = [12, 4.5];      // how strong each one is. Check with tests/curses.js: sliding as much as everyone does on shared ice, a cursed team let in 87% of the goals
  function applyTwists() {
    for (const p of players) p.body.setGravityScale(on('moon', p.team) ? 0.41 : 1, true); ball.setGravityScale(on('moon') ? 0.41 : 1, true);
    sim.ballR = on('ball') ? 0.9 : BALL_R; ballCol.setRadius(sim.ballR);
    for (const t of [0, 1]) if (on('goals', t)) buildEnd(t, ...BARN); else buildEnd(t, PITCH.goalW, PITCH.goalH);
  }
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const go = (p, x, z) => p.body.setLinvel({ x, y: p.body.linvel().y, z }, true);

  // ---------- The one rule: what a button does depends on how fast you're going ----------
  function gait(p) {
    if (p.force) return p.force;
    return p.sprint > 0.5 && !(p.comboT > 0) ? 'sprint' : Math.hypot(p.input.x, p.input.z) < 0.25 ? 'still' : 'jog';
  }
  // Close to goal and facing it: a throw is a shot, and doesn't lean toward anyone
  function facingGoal(p) {
    const q = at(p), gz = attack(p.team) * l / 2, dz = Math.cos(p.face);
    if (dz * gz <= 0 || Math.abs(gz - q.z) > 11) return false;
    return Math.abs(q.x + Math.sin(p.face) * (gz - q.z) / dz) < goalAt(gz).w / 2 + 1;
  }
  const atPeel = (p, g) => g === 'jog' && peelNear(p);      // anyone can punch a banana peel, characters too
  function label(p, btn) {                             // drives the text on the buttons
    const g = gait(p); if (p.state === 'held') return 'Wriggle!'; if (p.state === 'down') return 'Get up!'; if (btn === 'fire' && canParty(p)) return 'Celebrate';
    if (btn === 'fire') return doing(p)?.says || (p.state === 'aim' ? 'Let go!' : p.comboT > 0 && !p.item && g !== 'sprint' ? ['Punch', 'Again!', 'Haymaker!'][p.combo] : moveName(sim.owner === p ? 'ball' : g === 'still' && p.item === 'coach' && full(p) ? 'jog' : g, sim.owner !== p && atPeel(p, g) ? null : p.item));
    if (p.charge >= KICK.full) return 'Cannon!';
    return sim.owner === mateOf(p) ? 'Call for it' : 'Kick';
  }

  function stand(p) {
    p.state = 'up'; p.t = 0; p.act = null; p.aim = null; p.sprint = 0; if (p.off) p.col.setSensor(false); p.off = 0; if (!(p.hp > 0)) p.hp = HP;
    p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    p.body.lockRotations(true, true);
    p.col.setFriction(0);
  }

  function kickoff() {
    sim.owner = null; sim.phase = 'ready'; sim.timer = 0.9; sim.shots.length = 0; sim.hot = null; sim.lob = null; sim.fans = []; sim.idle = 0; if (sim.prank?.kind === 2) sim.prank = null;      // the dog goes home. Whatever's on the floor stays there
    // Whoever conceded gets the ball, like real soccer; it also stops every match opening with a pile-up
    ball.setTranslation({ x: 0, y: 1.2, z: -attack(sim.first) * 2.6 }, true);
    ball.setLinvel({ x: 0, y: 0, z: 0 }, true); ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    players.forEach((p, i) => {
      const back = -attack(p.team), front = i % 2 === 0;
      stand(p);
      Object.assign(p, {
        cdFire: 0, inv: 0, noGrab: 0, kickAnim: 0, aimAnim: 0, slow: 0, call: 0, limp: 0, stop: 0, hurt: 0, combo: 0, comboT: 0, miss: 0, missT: 0, wind: 1, rest: 0, spent: 0, cdDodge: 0, ran: 0, way: 0, flung: 0, thrower: 0, hold: 0, slip: 0, wet: 0, charge: 0, to: 0, pow: 0, offX: 0, offZ: 0, launch: null, buf: null, was: {}, stride: 0, aims: 0,
        face: attack(p.team) > 0 ? 0 : Math.PI, think: 0, tell: 0, plan: null, force: null, recv: null, side: i % 3 ? 1 : -1, aimFor: 1,
        home: { x: front ? 0 : (p.team ? -5 : 5), z: back * (front ? (p.team === sim.first ? 4 : 7) : 11) },
      });
      if (p.item && !cast(p) && !sim.practice) { spend(p); if (!p.ammo) runOut(p); }      // nobody stays the same person all night
      if (on('armed', p.team) && !p.item && !p.roll && !sim.practice) { p.item = 'gun'; p.ammo = ITEMS.gun.ammo; }
      p.body.setTranslation({ x: p.home.x, y: STAND_Y, z: p.home.z }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
  }

  // ---------- Taking hits ----------
  function drop(v, dx, dz, pop) {
    if (sim.owner !== v) return;
    sim.owner = null; v.noGrab = 0.6;
    ball.setLinvel({ x: dx * 4 + (rnd() - 0.5) * 6, y: pop, z: dz * 4 + (rnd() - 0.5) * 6 }, true);
  }
  // Running out of health turns any hit into this one: the long way down
  const KO = { up: 11, spin: 24, extra: 1.1, stop: 0.16 };
  function damage(v, n) { v.hurt = HEAL_WAIT; v.hp = Math.max(0, v.hp - n * (on('fists', v.team) ? HURT : 1)); return v.hp <= 0; }
  // Did they dodge it? Only counts as a trick once per dodge
  function slipped(v, by) {
    const A = v.act, D = A && DODGE[A.kind]; if (!by) return false;
    if (['dive', 'barge'].includes(by.act?.kind) && v.slip > 0 && ['up', 'act'].includes(v.state)) { if (!A?.landed) emit('ole', at(v), { by: v.id }); if (A) A.landed = true; return true; }      // dives are forgiving
    if (!D || A.t < A.dur * (1 - D.safe)) return false;
    if (!A.landed) { A.landed = true; emit('ole', at(v), { by: v.id }); }
    return true;
  }
  // Both players lock in place for a beat, then the victim launches. Nobody else is paused, so this works online.
  function knock(v, dx, dz, power, by, o = {}) {
    if (v.state === 'down' || v.inv > 0 || slipped(v, by) || parried(v, by, o.ranged)) return false;
    const ko = o.ko || (!!o.dmg && damage(v, o.dmg)); if (ko) o = { ...o, ...KO, kind: o.kind === 'head' ? 'head' : 'ko' };
    const fast = v.sprint > 0.5, pw = power * (fast ? 1.25 : 1) * (on('fists', v.team) ? FLY : 1), stop = o.stop ?? 0.09, sp = o.spin ?? pw * 0.8;
    drop(v, dx, dz, 6);
    v.state = 'down'; v.act = null; v.aim = null; v.t = tune.down + (fast ? 0.4 : 0) + (o.extra || 0); v.buf = null; v.tell = 0; v.sprint = 0; v.combo = 0; v.comboT = 0; v.flung = 0;
    if (!['trip', 'goal', 'slap', 'wet'].includes(o.kind) && (by || o.kind !== 'slip')) v.stats.floored++;
    if (by && by !== v) { by.stats.hits++; if (ko) by.stats.kos++; }
    if (o.limp) v.limp = o.limp + v.t;
    v.body.lockRotations(false, true);
    v.col.setFriction(0.7);
    v.stop = stop;
    v.launch = { lin: { x: dx * pw, y: o.up ?? 3.5 + pw * 0.3, z: dz * pw }, ang: { x: dz * sp, y: (rnd() - 0.5) * 9, z: -dx * sp } };
    if (by && !o.ranged) by.stop = stop;
    if (by && v.item && !cast(v)) dropItem(v, dx, dz);
    if (by && v.roll > 0) { v.roll = 0; const q = at(v); addItem(v.gold ? 'gold' : 'box', q.x + dx * 3 + dz * 1.5, q.z + dz * 3 - dx * 1.5, 0, q.x, 1.8, q.z); }      // still spinning: anyone's again
    emit('hit', at(v), { victim: v.id, by: by ? by.id : -1, power: pw, kind: o.kind || 'haymaker', dx, dz });
    return true;
  }
  // ---------- Characters and crates ----------
  // When it's set (free play, a lesson, or the dev menu), people are always one character and never run out
  const cast = p => (p.human && ITEM_IDS[tune.cast - 1]) || null;
  function addItem(kind, x, z, ammo, sx, sy, sz) {
    const c = v => clamp(v, -w / 2 + 1.5, w / 2 - 1.5);
    sim.items.push({ id: ++sim.itemId, kind, x: c(x), z: clamp(z, -l / 2 + 2, l / 2 - 2), ammo, t: 0, sx, sy, sz });
  }
  function dropItem(v, dx, dz) {
    if (v.ammo <= 0) { runOut(v); return; }            // knocked over during their last use: nothing left to pick up
    const q = at(v), item = v.item; addItem(item, q.x + dx * 3 + dz * 1.5, q.z + dz * 3 - dx * 1.5, v.ammo, q.x, 1.8, q.z);
    v.item = null; v.ammo = 0; emit('drop', q, { by: v.id, item });
  }
  // The last use doesn't take the costume off halfway through a move: updatePlayer calls runOut once you're back on your feet
  function spend(p) { if (p.item && !cast(p)) p.ammo = Math.max(0, p.ammo - 1); }
  function regain(p) { if (!p.item || cast(p) || p.ammo >= ITEMS[p.item].ammo) return; p.ammo++; emit('regain', at(p), { by: p.id }); }
  function runOut(p) { p.item = null; p.ammo = 0; emit('empty', at(p), { by: p.id }); }
  function wearIt(p, item, ammo) { p.item = item; p.ammo = ammo; p.cdFire = Math.max(p.cdFire, 0.25); emit('pickup', at(p), { by: p.id, item }); }
  function updateItems() {
    for (const i of sim.items) {
      i.t += STEP; if (i.t < 0.9) continue;
      const p = players.find(p => !p.item && !p.roll && p.state === 'up' && flat(at(p), i) < 1.2);
      if (!p) continue;
      i.t = 99; if (ITEMS[i.kind]) { wearIt(p, i.kind, i.ammo); continue; }
      const gold = i.kind === 'gold'; p.gold = gold * 1; p.prize = ITEM_IDS.indexOf(draw(gold, rnd)); p.roll = SPIN; emit('crate', at(p), { by: p.id, gold });      // already decided; the reel is for show
    }
    sim.items = sim.items.filter(i => i.t < 16);
    if (sim.phase !== 'play' || (sim.itemT -= STEP) > 0) return;
    sim.itemT = sim.practice ? 4 : 9;
    if (sim.items.length + players.filter(p => p.item || p.roll).length >= MAX_LOOT) return;
    const b = ball.translation(); let x = 0, z = 0;    // somewhere away from the ball, so going for it costs you
    for (let k = 0; k < 12; k++) { x = (rnd() - 0.5) * 17; z = (rnd() - 0.5) * 24; if (Math.hypot(x - b.x, z - b.z) > 8) break; }
    addItem(rnd() < GOLD ? 'gold' : 'box', x, z, 0, x, 15, z); emit('item', { x, y: 0, z });
  }

  // Light hit: lose the ball, stay on your feet. Unless it was the last of your health.
  function stun(v, dx, dz, by, dmg, { t = 0.6, push = 9, stop = 0, n = -1 } = {}) {
    if (v.state === 'down' || v.inv > 0 || slipped(v, by) || parried(v, by, n < 0)) return false;
    if (damage(v, dmg)) return knock(v, dx, dz, tune.shove * 0.75, by, { ko: true, ranged: n < 0 });
    drop(v, dx, dz, 4); by.stats.hits++;
    v.state = 'stun'; v.act = null; v.aim = null; v.t = t; v.tell = 0; v.sprint = 0; v.combo = 0; v.comboT = 0;
    if (stop) { v.stop = by.stop = stop; v.launch = { lin: { x: dx * push, y: 0, z: dz * push }, ang: { x: 0, y: 0, z: 0 } }; } else go(v, dx * push, dz * push);
    emit('stun', at(v), { victim: v.id, by: by.id, dx, dz, n });
    return true;
  }
  // Swinging at nothing: each miss in a row costs more, and the third puts you on the floor
  function miss(p, slow, cost = MISS_COST) {
    if (p.inv > 0.7) return;                           // only just up: that was them mashing to get there
    p.miss = p.missT > 0 ? p.miss + 1 : 1; p.missT = 2.5; p.combo = 0; p.comboT = 0; p.stats.missed++; if (cost) tire(p, cost);
    p.slow = slow * (p.miss > 1 ? 1.7 : 1);
    if (p.miss < 3) return;
    p.miss = 0; p.missT = 0; p.stats.tripped++;
    knock(p, Math.sin(p.face), Math.cos(p.face), 5, null, { kind: 'trip', up: 2.5, spin: 9, stop: 0.05 });
  }

  // ---------- Kick ----------
  const reach = (d, t) => d * DRAG / (1 - Math.exp(-DRAG * t));      // launch speed to cover d in t, allowing for drag
  function launch(p, dx, dz, v, up) {                  // set the ball clear of the kicker, then send it
    const pos = at(p), b = ball.translation();
    const d = 0.95 + fat(), mx = w / 2 - sim.ballR, mz = l / 2 - sim.ballR; ball.setTranslation({ x: clamp(pos.x + dx * d, -mx, mx), y: Math.max(b.y, sim.ballR), z: clamp(pos.z + dz * d, -mz, mz) }, true);      // never inside a wall
    ball.setLinvel({ x: dx * v, y: up, z: dz * v }, true); ball.setAngvel({ x: dz * v / sim.ballR, y: 0, z: -dx * v / sim.ballR }, true);
    sim.owner = null; sim.hot = null; sim.lastTouch = p; p.noGrab = 0.45; p.kickAnim = 0.3; const way = Math.atan2(dx, dz); if (!cruise(p).on || Math.abs(wrap(way - p.face)) < 0.6) p.face = way;      // kicking it behind you doesn't turn you round
  }
  // Where a pass should go: to their feet, allowing for how they're running
  function meet(p, m) {
    const b = at(p), q = at(m), v = m.body.linvel(), t = clamp(flat(q, b) / 14, 0.3, 1), x = clamp(q.x + v.x * t * 0.7, -9.5, 9.5), z = clamp(q.z + v.z * t * 0.7, -15, 15), d = Math.hypot(x - b.x, z - b.z) || 1;
    return { m, x, z, d, dx: (x - b.x) / d, dz: (z - b.z) / d };
  }
  function pass(p, to = meet(p, mateOf(p))) {          // at the pace that gets there, however hard it was kicked
    to.m.recv = { x: to.x, z: to.z, t: 1.6 }; launch(p, to.dx, to.dz, reach(to.d, clamp(to.d / 15, 0.3, 1.1)) + 1.5, 0.6);
    emit('kick', at(p), { by: p.id, kind: 'pass', c: 0.15 });
  }
  // Where the stick would have you jogging
  const cruise = p => { const { x, z } = p.input, m = Math.hypot(x, z), k = m > 0.25 ? tune.speed * 0.85 * Math.min(1, m / JOG) / m : 0; return { x: x * k, z: z * k, on: k > 0 }; };
  // Your speed picks the dodge, and p.way is its direction, which needn't be the way you're running
  const dodgeKind = p => (p.ran > 0 ? 'roll' : cruise(p).on ? 'step' : 'hop'), dodgeCost = p => (sim.owner === p ? BALL_DODGE : DODGE[dodgeKind(p)].cost);
  const fresh = p => !p.spent && p.wind >= dodgeCost(p) - 0.001;      // enough breath for the dodge you'd do now
  function dodge(p) {
    const moving = cruise(p).on, kind = dodgeKind(p), D = DODGE[kind], d = p.way;
    if (kind === 'roll' && !moving) p.face = d;
    p.state = 'act'; p.act = { kind, n: d, t: D.dur, dur: D.dur, hits: new Set() }; p.cdDodge = D.dur + 0.45; p.slip = DIVE.slip; p.comboT = 0; p.combo = 0;
    tire(p, dodgeCost(p)); emit(kind, at(p), { by: p.id });
  }
  // Aim assist: pull near misses inside the posts. Null if it's nowhere near the goal
  function onTarget(p, from, dx, dz) {
    const gz = attack(p.team) * l / 2; if (dz * gz <= 0) return null;
    const hitX = from.x + dx * (gz - from.z) / dz, r = goalAt(gz).w / 2 - 0.5 - sim.ballR, tx = clamp(hitX + (p.human ? 0 : (Math.random() - 0.5) * 8), -r, r);
    if (Math.abs(hitX - tx) >= 3) return null;
    const x = tx - from.x, z = gz - from.z, m = Math.hypot(x, z) || 1; return { dx: x / m, dz: z / m };
  }
  function shoot(p, v, up, kind, way = p.face) {
    const f = { dx: Math.sin(way), dz: Math.cos(way) }, { dx, dz } = onTarget(p, at(p), f.dx, f.dz) || f;
    launch(p, dx, dz, v, up);
    if (kind === 'cannon' || kind === 'throw') sim.hot = { by: p, t: 1.6, age: 0, hit: new Set(), toss: kind === 'throw' };      // flattens whoever it meets
    emit('kick', at(p), { by: p.id, kind, c: kind === 'cannon' ? 1 : 0.6, dx, dz });
  }
  // What letting go right now would do. The arrow at your feet draws this, so it can't say one thing and do another
  function lineUp(p) {
    const f = { dx: Math.sin(p.to), dz: Math.cos(p.to) }, full = p.charge >= KICK.full, k = clamp((p.charge - KICK.wait) / (KICK.full - KICK.wait), 0, 1), goal = onTarget(p, at(p), f.dx, f.dz), m = mateOf(p);
    if (!full && m.state !== 'down' && !(goal && (p.pow >= KICK.firm || k > 0.5))) {
      const to = meet(p, m); if (to.d > KICK.near && to.d < KICK.far && to.dx * f.dx + to.dz * f.dz > Math.cos(KICK.snap)) return { ...to, k, full, mate: true };
    }
    return { ...(goal || f), k, full, goal: !!goal, v: full ? KICK.cannon : mix(mix(KICK.soft, KICK.hard, p.pow), KICK.held, k) };
  }
  function doKick(p) {
    const q = ball.translation(); if (sim.owner !== p && (sim.owner || sim.hot || flat(q, at(p)) > 1.9 + fat() || q.y > 2.4 + fat())) { p.kickAnim = 0.3; return; }
    const L = lineUp(p); p.charge = 0; if (L.mate) { pass(p, L); return; }
    shoot(p, L.v, L.full ? 2 : mix(0.8, 2.4, p.pow), L.full ? 'cannon' : 'shot', p.to);
    if (L.full) { go(p, -L.dx * 5, -L.dz * 5); p.slow = 0.25; }
  }
  // Holding Kick charges it, for as long as you have the ball and stay on your feet
  function charge(p) {
    const was = p.charge; if (sim.owner !== p || p.state !== 'up') { p.charge = 0; return; } if (!p.input.kick) return;
    p.charge = Math.min(KICK.full, was + STEP);
    if (was <= KICK.wait && p.charge > KICK.wait) emit('windup', at(p), { by: p.id }); if (was < KICK.full && p.charge >= KICK.full) emit('loaded', at(p), { by: p.id });
  }

  // ---------- Fire ----------
  function pick(p, ang, cone, range) {                 // nearest opponent inside a cone
    let best = range, out = null; const pos = at(p);
    for (const v of players) {
      if (v.team === p.team || v.state === 'down' || v.state === 'held') continue;
      const q = at(v), d = flat(q, pos); if (d < best && Math.abs(wrap(Math.atan2(q.x - pos.x, q.z - pos.z) - ang)) < cone) { best = d; out = v; }
    }
    return out;
  }
  const angTo = (p, v, lead = 0) => { const a = at(p), q = at(v), u = v.body.linvel(), t = flat(a, q) * lead; return Math.atan2(q.x + u.x * t - a.x, q.z + u.z * t - a.z); };

  function tire(p, n) {                                // out of breath: no sprinting until you ease off and get some back
    p.rest = REST; p.wind = Math.max(0, p.wind - n); if (p.wind || p.spent) return;
    p.spent = 1; emit('puffed', at(p), { by: p.id });
  }
  function tackle(p) {
    tire(p, TACKLE_COST);
    const v = pick(p, p.face, 0.6, 7); if (v) p.face = angTo(p, v, 1 / 14 + DIVE.ready / Math.max(1, flat(at(v), at(p))));      // the direction is settled now, so moving off it works
    act(p, 'dive', DIVE.ready + DIVE.dur); p.act.n = ITEM_IDS.indexOf(p.item) + 1; p.cdFire = 1; emit('crouch', at(p), { by: p.id });
  }
  function leap(p) {
    if (sim.owner === p) { sim.owner = null; p.noGrab = 0.4; }
    p.body.setLinvel({ x: 0, y: 4.6, z: 0 }, true); emit('dive', at(p), { by: p.id });
  }
  function faceplant(p) {                              // dived at nothing
    p.stats.missed++; p.combo = 0; p.comboT = 0; tire(p, DIVE.cost); p.sprint = 0; p.slow = 0.7;
    if (knock(p, Math.sin(p.face), Math.cos(p.face), 5, null, { kind: 'trip', up: 1.5, spin: 7, stop: 0.03 })) { p.t = DIVE.whiff; p.stats.tripped++; }
  }

  // ---------- Celebrating ----------
  const canParty = p => sim.phase === 'goal' && p.team !== sim.first;      // sim.first conceded
  function star() {                                    // whoever scored. For an own goal, whoever was nearest
    if (sim.lastTouch && canParty(sim.lastTouch)) return sim.lastTouch;
    return players.filter(canParty).sort((a, b) => flat(at(a), ball.translation()) - flat(at(b), ball.translation()))[0];
  }
  function celebrate(p) {
    if (!canParty(p) || p.state !== 'up') return;
    const m = mateOf(p), both = m.state === 'up' && flat(at(p), at(m)) < PARTY.near, n = both ? 20 + (rnd() * DUO.length | 0) : rnd() * SOLO.length | 0;
    act(p, 'party', PARTY.time, both ? [m] : []); p.act.n = n; p.sprint = 0;
    if (both) { act(m, 'party', PARTY.time, [p]); m.act.n = n + 10; m.sprint = 0; const a = angTo(p, m), row = partyOf(n) === 'row'; p.face = row ? wrap(a + Math.PI) : a; m.face = wrap(a + Math.PI); }      // in the boat you both face the same way
    emit('party', at(p), { by: p.id, victim: both ? m.id : -1, name: partyOf(n) });
  }
  function party(p) {
    const A = p.act, kind = partyOf(A.n), gone = A.dur - A.t, [o] = A.hits, fx = Math.sin(p.face), fz = Math.cos(p.face), vel = p.body.linvel();
    if (A.t <= 0 || (o && o.act?.kind !== 'party')) { p.state = 'up'; p.act = null; return; }      // over, or someone flattened your friend
    if (kind === 'slide') { const s = Math.max(0, 10 - gone * 7); go(p, fx * s, fz * s); return; }
    if (o && A.n >= 30 && gone < 0.6) {                // the teammate comes to the scorer
      const q = at(o), a = at(p), dir = kind === 'row' ? -1 : 1, dx = (q.x + Math.sin(o.face) * dir * 1.15 - a.x) * 8, dz = (q.z + Math.cos(o.face) * dir * 1.15 - a.z) * 8, k = Math.min(1, 13 / (Math.hypot(dx, dz) || 1)); go(p, dx * k, dz * k); return;
    }
    go(p, vel.x * 0.8, vel.z * 0.8);
    if (kind === 'five' && A.n < 30 && gone > 0.95) {  // a bit too hard
      emit('slap', at(p), { by: p.id, victim: o.id }); p.inv = o.inv = 0;
      knock(p, -fx, -fz, 8, null, { kind: 'slap', stop: 0.12 }); knock(o, fx, fz, 8, null, { kind: 'slap', stop: 0.12 });
    }
  }
  const act = (p, kind, dur, hits = []) => { p.state = 'act'; p.act = { kind, n: 0, t: dur, dur, hits: new Set(hits) }; };
  // Punch, punch, haymaker. Landing one opens a short window for the next; missing closes it.
  function punch(p) {
    const v = pick(p, p.face, 1.4, 3.4), n = p.comboT > 0 ? p.combo : 0; if (v) p.face = angTo(p, v); else if (fanNear(p)) { const f = fanNear(p), q = at(p); p.face = Math.atan2(f.x - q.x, f.z - q.z); } else if (peelNear(p)) { const q = at(p); p.face = Math.atan2(sim.prank.x - q.x, sim.prank.z - q.z); }
    p.cdFire = 0.9; p.state = 'act'; p.act = { kind: 'punch', n, t: 0.2, dur: 0.2, hits: new Set() }; emit('lunge', at(p), { by: p.id, n });
  }
  function landPunch(p, v, n, dx, dz) {
    if (n === 2) { if (!knock(v, dx, dz, tune.shove, p, { dmg: DAMAGE.punch[2], stop: 0.12 })) return false; p.combo = 0; p.comboT = 0; p.cdFire = 0.7; return true; }
    if (!stun(v, dx, dz, p, DAMAGE.punch[n], { t: 0.5, push: 6, stop: 0.05, n })) return false;
    p.combo = n + 1; p.comboT = 0.6; p.cdFire = 0.1; return true;
  }
  function hipShot(p) {
    const v = pick(p, p.face, 1.2, 18); if (v) p.face = angTo(p, v, 1 / 34);
    const pos = at(p), dx = Math.sin(p.face), dz = Math.cos(p.face);
    p.cdFire = 0.8; p.aimAnim = 0.35;
    sim.shots.push({ x: pos.x + dx * 0.7, y: 1.05, z: pos.z + dz * 0.7, dx, dz, life: 0.55, by: p }); spend(p);
    emit('shot', { x: pos.x + dx, y: 1.1, z: pos.z + dz }, { by: p.id, dx, dz });
  }
  function startAim(p) {
    const v = pick(p, p.face, 1.7, 40) || pick(p, p.face, 4, 40);
    p.state = 'aim'; p.aim = { v, t: 0, a: (++p.aims * 2.4 + p.id) % 6.28, b: p.aims * 3.7 % 6.28, u: 0, h: 1, zone: 'miss' }; emit('aim', at(p), { by: p.id });
  }
  // ---------- The luchador ----------
  // Standing: brace. Whoever hits you during it goes over your shoulder instead. Bullets bounce off, and a cannonball gets caught.
  function parry(p) { p.cdFire = 1; act(p, 'parry', PARRY.dur); emit('parry', at(p), { by: p.id }); }
  const braced = v => v.act?.kind === 'parry' && v.act.t > v.act.dur - PARRY.safe;
  function parried(v, by, ranged) {
    if (!by || by === v) return false;
    if (v.act?.kind === 'slam') return true;           // busy slamming someone
    if (!braced(v)) return false;
    if (ranged || by.state === 'down' || by.state === 'held' || flat(at(by), at(v)) > 4) { if (!v.act.landed) regain(v); v.act.landed = true; emit('block', at(v), { by: v.id }); return true; }
    seize(by); v.face = angTo(v, by); v.miss = 0; act(v, 'slam', 0.42, [by]); regain(v); emit('reverse', at(v), { by: v.id, victim: by.id });
    return true;
  }
  function slam(p) {                                   // up and over
    const A = p.act, [v] = A.hits, pos = at(p), fx = Math.sin(p.face), fz = Math.cos(p.face), th = (1 - A.t / A.dur) * Math.PI * 0.85, r = Math.cos(th) * 1.3; go(p, 0, 0);
    if (v?.state !== 'held') { p.state = 'up'; p.act = null; return; }
    if (A.t > 0) { place(v, pos.x + fx * r, pos.y + Math.sin(th) * 1.75, pos.z + fz * r); v.face = p.face; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); return; }
    p.state = 'up'; p.act = null; p.cdFire = 0.4; v.state = 'up'; v.inv = 0; knock(v, -fx, -fz, tune.shove, p, { kind: 'reversal', dmg: DAMAGE.reversal, up: 4, spin: 14, stop: 0.12 }); v.flung = 2; v.thrower = p.id;
  }
  // Jogging: arms out, and scoop up the first opponent or loose ball in the way. With the ball and nobody close, just hoist it.
  function lariat(p) {
    const v = pick(p, p.face, 0.9, 5); p.cdFire = 1;
    if (v) p.face = angTo(p, v); act(p, 'lariat', 0.42); emit('lariat', at(p), { by: p.id });
  }
  const place = (v, x, y, z) => v.body.setTranslation({ x: clamp(x, -w / 2 + 0.45, w / 2 - 0.45), y, z: clamp(z, -l / 2 + 0.45, l / 2 - 0.45) }, true);
  function seize(v) {
    drop(v, 0, 0, 5); v.state = 'held'; v.act = null; v.aim = null; v.tell = 0; v.sprint = 0; v.combo = 0; v.comboT = 0; v.buf = null;
  }
  function lift(p, v) {                                // overhead, until you throw them or they wriggle out
    seize(v); if (sim.owner === p) { sim.owner = null; p.noGrab = 0.4; }
    p.sprint = 0; p.miss = 0; p.buf = null; act(p, 'carry', CARRY, [v]); spend(p); emit('lift', at(p), { by: p.id, victim: v.id });
  }
  function heft(p) {                                   // the same, with the ball. updateBall keeps it up there
    sim.owner = sim.lastTouch = p; sim.hot = null; p.recv = null; p.sprint = 0; p.miss = 0; p.buf = null; act(p, 'carry', HEFT); spend(p); emit('heft', at(p), { by: p.id });
  }
  // Down at their chest: thrown flat from overhead, it went over anyone close
  const aimDown = (p, f) => { const t = Math.max(0.04, (flat(at(p), at(f)) - 1) / 25); return clamp((1.1 - ball.translation().y) / t + G * t / 2, -14, 2); };
  function carry(p) {
    const A = p.act, [v] = A.hits, m = Math.min(1, Math.hypot(p.input.x, p.input.z)), pos = at(p), sp = tune.speed * 0.55 * m, hasBall = !v && sim.owner === p;
    if (!hasBall && v?.state !== 'held') { p.state = 'up'; p.act = null; return; }      // someone knocked it out of your hands
    if (m > 0.12) p.face = turn(p.face, Math.atan2(p.input.x, p.input.z), 0.16);
    const dx = Math.sin(p.face), dz = Math.cos(p.face), now = p.buf?.b === 'fire' && A.t < A.dur - 0.15; go(p, m > 0.12 ? dx * sp : 0, m > 0.12 ? dz * sp : 0);
    if (hasBall) {
      if (A.t <= 0) { p.state = 'up'; p.act = null; return; }
      if (now) { p.buf = null; p.state = 'up'; p.act = null; p.cdFire = 0.8; const f = !facingGoal(p) && pick(p, p.face, 0.35, 14); if (f) p.face = angTo(p, f, 1 / 25); shoot(p, 25, f ? aimDown(p, f) : 0.5, 'throw'); }
      return;
    }
    if (A.t <= 0) { p.state = 'stun'; p.act = null; p.t = 0.7; v.state = 'up'; v.inv = 0.7; v.body.setLinvel({ x: dx * 5, y: 3, z: dz * 5 }, true); emit('escape', at(v), { by: v.id, victim: p.id }); return; }
    if (now) {
      p.buf = null; const f = !facingGoal(p) && pick(p, p.face, 0.4, 12); if (f) p.face = angTo(p, f, 1 / 22); const tx = Math.sin(p.face), tz = Math.cos(p.face); p.state = 'up'; p.act = null; p.cdFire = 0.8; v.state = 'up'; v.inv = 0; place(v, pos.x + tx, 1.3, pos.z + tz);      // low enough to go in a goal, or to take out a friend
      knock(v, tx, tz, tune.shove * 1.6, p, { kind: 'throw', dmg: DAMAGE.throw, up: 3.2, stop: 0.12 }); v.flung = 2.5; v.thrower = p.id; return;
    }
    v.face = p.face; v.body.setTranslation({ x: pos.x, y: pos.y + 1.85, z: pos.z }, true); v.body.setLinvel({ x: p.body.linvel().x, y: 0, z: p.body.linvel().z }, true);
  }
  // ---------- The magician ----------
  function castSwap(p) { const v = pick(p, p.face, 1.2, 17) || pick(p, p.face, 4, 17); p.cdFire = 1.2; if (v) p.face = angTo(p, v); act(p, 'cast', 0.42, v ? [v] : []); emit('cast', at(p), { by: p.id }); }
  function swap(p, v) {                                // trade places, and take the ball if they had it
    spend(p); if (!v || v.state === 'down' || v.state === 'held' || v.inv > 0 || slipped(v, p)) { p.slow = 0.5; emit('fizzle', at(p), { by: p.id }); return; }
    const a = { ...at(p) }, b = { ...at(v) }, had = sim.owner === v || sim.owner === p; if (had) sim.owner = null;
    p.body.setTranslation({ x: b.x, y: STAND_Y, z: b.z }, true); v.body.setTranslation({ x: a.x, y: STAND_Y, z: a.z }, true); go(p, 0, 0);
    stun(v, 0, 0, p, DAMAGE.swap, { t: 0.55, push: 0 }); emit('swap', b, { by: p.id, victim: v.id, tx: a.x, tz: a.z });
    if (had) { ball.setTranslation({ x: b.x + Math.sin(p.face) * 0.9, y: sim.ballR, z: b.z + Math.cos(p.face) * 0.9 }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true); sim.owner = sim.lastTouch = p; p.noGrab = 0; }
  }
  // Standing: lift the ball from a distance, even off someone's feet, then flick to send it any way you like
  const inReach = p => (!sim.owner || sim.owner !== mateOf(p)) && flat(ball.translation(), at(p)) < LEVITATE.reach;
  function summon(p) {
    const b = ball.translation(), q = at(p), o = sim.owner; p.cdFire = 1; if (inReach(p)) p.face = Math.atan2(b.x - q.x, b.z - q.z);
    act(p, 'cast', 0.3, o && o !== p && inReach(p) ? [o] : []); p.act.n = 1; emit('cast', q, { by: p.id });
  }
  function levitate(p) {
    const o = sim.owner; if (!inReach(p) || (o && o !== p && slipped(o, p))) { p.slow = 0.5; emit('fizzle', at(p), { by: p.id }); return; }
    if (o && o !== p) o.noGrab = 0.6;
    sim.owner = sim.lastTouch = p; sim.hot = null; p.recv = null; p.sprint = 0; p.miss = 0; if (p.buf?.b !== 'dodge') p.buf = null;
    act(p, 'levitate', LEVITATE.hold); spend(p); emit('levitate', ball.translation(), { by: p.id });
  }
  function hover(p) {                                  // updateBall keeps it in the air. Getting hit drops it
    const A = p.act, vel = p.body.linvel(), { x, z } = p.input, aimed = Math.hypot(x, z) > 0.25; go(p, vel.x * 0.7, vel.z * 0.7);
    if (sim.owner !== p) { p.state = 'up'; p.act = null; return; }
    if (aimed) p.face = turn(p.face, Math.atan2(x, z), 0.2);
    if (p.buf?.b === 'fire' && A.t < A.dur - 0.15) { p.buf = null; fling(p, aimed ? Math.atan2(x, z) : p.face); }      // Fire again works too, the way the stick points
    else if (A.t <= 0) { p.state = 'up'; p.act = null; p.slow = 0.3; p.noGrab = 0.3; sim.owner = null; }
  }
  function fling(p, way) {
    const b = ball.translation(), f = { dx: Math.sin(way), dz: Math.cos(way) }; let to = onTarget(p, b, f.dx, f.dz), near = 14;
    if (!to) for (const v of players) {                // not a shot, so lean toward an opponent in the way
      const q = at(v), u = v.body.linvel(), d = flat(q, b), x = q.x + u.x * d / 27 - b.x, z = q.z + u.z * d / 27 - b.z, m = Math.hypot(x, z) || 1;
      if (v.team !== p.team && v.state !== 'down' && d < near && (x * f.dx + z * f.dz) / m > 0.94) { near = d; to = { dx: x / m, dz: z / m }; }
    }
    const { dx, dz } = to || f; if (p.act.kind !== 'levitate') { const q = at(p); ball.setTranslation({ x: clamp(q.x + dx, sim.ballR - w / 2, w / 2 - sim.ballR), y: 1.3, z: clamp(q.z + dz, sim.ballR - l / 2, l / 2 - sim.ballR) }, true); }      // out of the rope, or the hat
    ball.setLinvel({ x: dx * 27, y: 1, z: dz * 27 }, true); ball.setAngvel({ x: dz * 27 / sim.ballR, y: 0, z: -dx * 27 / sim.ballR }, true);
    sim.owner = null; sim.lastTouch = p; sim.hot = { by: p, t: 1.6, age: 0, hit: new Set(), toss: true };
    p.state = 'up'; p.act = null; p.noGrab = 0.45; p.cdFire = 0.9; p.aimAnim = 0.35; p.face = Math.atan2(dx, dz); emit('fling', b, { by: p.id, dx, dz });
  }

  // ---------- Fire with the ball ----------
  // One move each, whatever speed you're going, so there's nothing to remember and Fire never throws the ball away.
  function barge(p) {                                  // shoulder down, straight through them, and the ball comes too
    if (p.spent || p.wind < BARGE.cost) { p.cdFire = 0.2; emit('nope', at(p), { by: p.id, n: BARGE.cost }); return; }
    const v = pick(p, p.face, 0.6, 5); if (v) p.face = angTo(p, v, 1 / 13); tire(p, BARGE.cost); p.cdFire = 1; p.sprint = 0; act(p, 'barge', BARGE.ready + BARGE.dur); emit('crouch', at(p), { by: p.id });
  }
  function charging(p) {
    const A = p.act, q = at(p), fx = Math.sin(p.face), fz = Math.cos(p.face), v0 = p.body.linvel(); if (sim.owner !== p) { p.state = 'up'; p.act = null; p.slow = 0.3; return; }
    if (A.t > BARGE.dur) { go(p, v0.x * 0.8, v0.z * 0.8); return; } if (A.t + STEP > BARGE.dur) emit('barge', q, { by: p.id }); go(p, fx * BARGE.speed, fz * BARGE.speed);
    for (const v of players) {
      const u = at(v); if (v === p || A.hits.has(v) || v.state === 'down' || v.inv > 0 || Math.hypot(u.x - q.x - fx * 0.7, u.z - q.z - fz * 0.7) > (v.slip > 0 ? BARGE.close : BARGE.wide)) continue; A.hits.add(v);
      if (slipped(v, p)) { drop(p, fx, fz, 3); p.state = 'stun'; p.act = null; p.t = 0.6; p.stats.missed++; emit('fumble', q, { by: p.id }); return; }      // nothing there to lean on
      if (knock(v, fx, fz, tune.shove * 1.1, p, { kind: 'barge', dmg: DAMAGE.barge, stop: 0.1 })) A.landed = true; if (p.act !== A) return;
    }
    if (A.t <= 0) { p.state = 'up'; p.act = null; if (!A.landed) p.slow = 0.35; }
  }
  const steer = (p, sp) => { const { x, z } = p.input, m = Math.min(1, Math.hypot(x, z) / JOG), on = m > 0.12; if (on) p.face = turn(p.face, Math.atan2(x, z), 0.16); go(p, on ? Math.sin(p.face) * sp * m : 0, on ? Math.cos(p.face) * sp * m : 0); };
  function hold(p, kind, H) { p.cdFire = 1; p.sprint = 0; p.miss = 0; p.buf = null; sim.lastTouch = p; act(p, kind, H.ready + H.hold); p.act.n = wrap(p.face + RODEO.spin * p.act.dur); spend(p); emit(kind, at(p), { by: p.id }); }      // n: where on its circle the ball starts
  function holding(p) {                                // the rodeo and the hat. updateBall puts the ball where it goes, and any hit knocks it loose
    const A = p.act, H = A.kind === 'hat' ? HAT : RODEO, q = at(p); if (sim.owner !== p) { p.state = 'up'; p.act = null; return; }
    steer(p, tune.speed * H.pace); const { x, z } = p.input;
    if (p.buf?.b === 'fire' && settled(p)) { p.buf = null; fling(p, Math.hypot(x, z) > 0.25 ? Math.atan2(x, z) : p.face); return; }
    if (A.kind === 'rodeo' && settled(p)) { const b = ball.translation(); for (const v of players) {
      const u = at(v), d = flat(u, q) || 1; if (v === p || A.hits.has(v) || v.act?.kind === 'dive' || Math.hypot(u.x - b.x, u.z - b.z) > RODEO.reach + fat()) continue;      // a dive goes underneath
      if (knock(v, (u.x - q.x) / d, (u.z - q.z) / d, tune.shove * 0.9, p, { kind: 'dodgeball', ranged: true, dmg: DAMAGE.dodgeball, stop: 0.1 })) A.hits.add(v);
    } }
    if (A.t <= 0 && A.kind === 'rodeo') { drop(p, Math.sin(p.face), Math.cos(p.face), 4); p.noGrab = RODEO.dizzy; p.state = 'stun'; p.act = null; p.t = RODEO.dizzy; emit('dizzy', q, { by: p.id }); return; }      // or it's a shield that never ends
    if (A.t <= 0) { p.state = 'up'; p.act = null; p.slow = 0.3; const fx = Math.sin(p.face), fz = Math.cos(p.face); ball.setTranslation({ x: clamp(q.x + fx, sim.ballR - w / 2, w / 2 - sim.ballR), y: sim.ballR + 0.3, z: clamp(q.z + fz, sim.ballR - l / 2, l / 2 - sim.ballR) }, true); }
  }
  // ---------- The coach ----------
  const { updateFans, lap, sendOff, fanNear, full, COACH, COACH_MOVES } = createCoach(sim, { at, attack, flat, emit, rnd, knock, stun, act, go, tire, miss, spend, regain, slipped, parried, pick, angTo, steer, stand });
  const WITH_IT = { gun: p => hold(p, 'rodeo', RODEO), luchador: p => { p.cdFire = 1; heft(p); }, magician: p => hold(p, 'hat', HAT), coach: COACH.ball };

  // ---------- How a dive ends ----------
  // Everyone's dive looks the same coming, with the same speed and reach. A character changes what happens when it lands.
  // touch(p, v): on reaching an opponent, instead of the tackle. land(p): on hitting the floor, true if it caught anyone.
  const ENDING = { gun: { touch: lasso }, luchador: { land: quake }, magician: { touch: blink }, coach: { touch: sendOff } };
  function quake(p) {
    const q = at(p); let n = 0; emit('quake', q, { by: p.id });
    for (const v of players) { const u = at(v), d = flat(u, q); if (v.team !== p.team && d < QUAKE && v.state !== 'held' && stun(v, (u.x - q.x) / (d || 1), (u.z - q.z) / (d || 1), p, DAMAGE.quake, { t: 0.55, push: 8 })) n++; }
    return n > 0;
  }
  function blink(p, v) {                               // straight through them, out the other side with the ball
    const had = sim.owner === v, q = { ...at(v) }, a = { ...at(p) }, fx = Math.sin(p.face), fz = Math.cos(p.face); if (had) sim.owner = null;
    if (!stun(v, 0, 0, p, DAMAGE.swap, { t: 0.55, push: 0 })) { if (had && sim.owner === null && v.state !== 'down') sim.owner = v; return; }
    place(p, q.x + fx * 1.6, STAND_Y, q.z + fz * 1.6); p.state = 'up'; p.act = null; p.miss = 0; p.sprint = 0; go(p, fx * tune.speed, fz * tune.speed); if (had) regain(p); emit('blink', at(p), { by: p.id, victim: v.id, tx: a.x, tz: a.z });
    if (had) { const b = at(p); ball.setTranslation({ x: clamp(b.x + fx * 0.9, -w / 2 + sim.ballR, w / 2 - sim.ballR), y: sim.ballR, z: clamp(b.z + fz * 0.9, -l / 2 + sim.ballR, l / 2 - sim.ballR) }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true); sim.owner = sim.lastTouch = p; p.noGrab = 0; }
  }
  function lasso(p, v) {
    if (v.state === 'held' || v.inv > 0 || slipped(v, p) || parried(v, p)) return;
    seize(v); p.miss = 0; p.sprint = 0; act(p, 'drag', DRAG_TIME, [v]); emit('lasso', at(p), { by: p.id, victim: v.id });
  }
  function drag(p) {                                   // over your head, then along the floor behind you
    const A = p.act, [v] = A.hits; if (v?.state !== 'held') { p.state = 'up'; p.act = null; return; }
    if (Math.hypot(p.input.x, p.input.z) > 0.12) p.face = turn(p.face, Math.atan2(p.input.x, p.input.z), 0.07);
    const pos = at(p), fx = Math.sin(p.face), fz = Math.cos(p.face), k = Math.min(1, (1 - A.t / A.dur) / 0.22), r = mix(1.2, -1.9, k); go(p, fx * 10.5, fz * 10.5);
    if (A.n >= BREAK) { p.state = 'stun'; p.act = null; p.t = 0.6; v.state = 'up'; v.inv = 0.7; emit('escape', at(v), { by: v.id, victim: p.id }); return; }
    if (A.t <= 0) { p.state = 'up'; p.act = null; p.slow = 0.2; regain(p); v.state = 'up'; v.inv = 0; knock(v, fz, -fx, tune.shove * 0.6, p, { kind: 'dragged', dmg: DAMAGE.dragged, spin: 12, stop: 0.08 }); return; }
    v.face = p.face; place(v, pos.x + fx * r, STAND_Y + Math.sin(k * Math.PI) * 1.9, pos.z + fz * r); v.body.setLinvel({ x: p.body.linvel().x, y: 0, z: p.body.linvel().z }, true);
  }

  // What a character does to Fire, by speed. Anything missing falls back to the bare-handed move.
  const FIRE_WITH = { gun: { still: startAim, jog: hipShot }, luchador: { still: parry, jog: lariat }, magician: { still: summon, jog: castSwap }, coach: COACH };
  function doFire(p, g) {
    if (canParty(p)) { celebrate(p); return; }
    if (p.cdFire > 0) return;
    if (sim.owner === p) (WITH_IT[p.item] || barge)(p); else if (g === 'sprint') tackle(p); else (!atPeel(p, g) && FIRE_WITH[p.item]?.[g] || punch)(p);      // everyone has the dive
  }

  function updateAim(p) {
    const A = p.aim, vel = p.body.linvel(), m = Math.hypot(p.input.x, p.input.z); go(p, vel.x * 0.75, vel.z * 0.75);
    if (m > 0.5) A.v = pick(p, Math.atan2(p.input.x, p.input.z), 0.9, 40) || A.v;      // push the stick at someone else to switch
    if (!A.v || A.v.state === 'down') A.v = pick(p, p.face, 4, 40) || A.v;
    if (A.v) p.face = turn(p.face, angTo(p, A.v), 0.3);
    A.t += STEP;
    // Swings up and down past the ends of the body, so the head goes by quickly. Steadies the longer you wait.
    const s = tune.sway, run = A.v ? Math.min(1, Math.hypot(A.v.body.linvel().x, A.v.body.linvel().z) / 11) : 0, calm = mix(1, 0.6, Math.min(1, A.t / 1.8));
    A.a += STEP * 2.5 * s * (1 + run * 0.5); A.b += STEP * 3.7 * s * (1 + run * 0.6);
    A.u = Math.sin(A.b) * 0.62 * calm * (1 + run * 0.9) + Math.sin(A.b * 2.3) * 0.1;
    A.h = 1 + Math.sin(A.a) * 1.22 + Math.sin(A.a * 2.7) * 0.08;
    A.zone = !A.v || A.v.state === 'down' || A.v.inv > 0 ? 'miss' : zoneAt(A.u, A.h);
    if ((p.input.fire || A.t < 0.3) && A.t < 4) return;

    const pos = at(p), z = A.zone, f = p.face, dx = Math.sin(f), dz = Math.cos(f), q = A.v ? at(A.v) : { x: pos.x + dx * 20, y: 0.9, z: pos.z + dz * 20 };
    spend(p); p.state = 'up'; p.aim = null; p.cdFire = 1; p.aimAnim = 0.45; p.slow = 0.3; go(p, -dx * 6, -dz * 6);
    emit('aimshot', { x: pos.x + dx, y: 1.15, z: pos.z + dz }, { by: p.id, zone: z, dx, dz, tx: q.x + dz * -A.u + (z === 'miss' ? dx * 12 : 0), ty: q.y - 0.9 + A.h, tz: q.z + dx * A.u + (z === 'miss' ? dz * 12 : 0) });
    if (z === 'head') knock(A.v, dx, dz, tune.shove * 0.75, p, { kind: 'head', ranged: true, dmg: DAMAGE.head });
    if (z === 'body') knock(A.v, dx, dz, tune.shove * 1.5, p, { kind: 'body', ranged: true, dmg: DAMAGE.body, up: 5, stop: 0.13 });
    if (z === 'leg') {                                 // legs go out from under them: they pitch forward the way they were heading
      const u = A.v.body.linvel(), s2 = Math.hypot(u.x, u.z), fx = s2 > 1 ? u.x / s2 : Math.sin(A.v.face), fz = s2 > 1 ? u.z / s2 : Math.cos(A.v.face);
      knock(A.v, fx, fz, 4 + s2 * 0.6, p, { kind: 'leg', ranged: true, dmg: DAMAGE.leg, up: 3.5, spin: 9, limp: 5, stop: 0.12 });
    }
  }

  // ---------- The moves ----------
  function dodging(p) {                                // you keep running underneath it: whatever part of your run is across the dodge carries on, and all of it comes back after
    const A = p.act, D = DODGE[A.kind], ux = Math.sin(A.n), uz = Math.cos(A.n), c = cruise(p), along = c.x * ux + c.z * uz; go(p, ux * D.speed + (c.x - ux * along) * 0.7, uz * D.speed + (c.z - uz * along) * 0.7);
    if (A.t > 0) return;
    p.state = 'up'; p.act = null; if (A.kind === 'roll') { p.sprint = 0; if (!c.on) p.slow = 0.12; } if (c.on) go(p, c.x, c.z); else go(p, ux * 4, uz * 4);
  }
  function casting(p) {                                // n: 0 to swap places, 1 to lift the ball
    const A = p.act, vel = p.body.linvel(); go(p, vel.x * 0.7, vel.z * 0.7); if (A.n && p.buf?.b === 'dodge') p.buf.t = 0.16;      // an early flick waits for the ball
    if (A.t <= 0) { p.state = 'up'; p.act = null; if (A.n) levitate(p); else swap(p, [...A.hits][0]); }
  }
  function bracing(p) {
    const A = p.act, vel = p.body.linvel(); go(p, vel.x * 0.7, vel.z * 0.7); if (A.t <= 0) { p.state = 'up'; p.act = null; if (!A.landed) miss(p, 0.5); }
  }
  function sweeping(p) {                               // the lariat, arms out
    const A = p.act, pos = at(p), fx = Math.sin(p.face), fz = Math.cos(p.face);
    go(p, fx * 12.5, fz * 12.5); const b = ball.translation(), near = (q, r) => Math.hypot(q.x - pos.x - fx * 0.7, q.z - pos.z - fz * 0.7) < r;
    const v = players.find(v => v.team !== p.team && !['down', 'held'].includes(v.state) && v.inv <= 0 && near(at(v), 1.5) && !slipped(v, p) && !parried(v, p)); if (p.act !== A) return;
    if (v) lift(p, v); else if (!sim.owner && p.noGrab <= 0 && near(b, 1.3 + fat()) && b.y < 2.4 + fat()) heft(p); else if (A.t <= 0) { p.state = 'up'; p.act = null; miss(p, 0.7); }
  }
  function striking(p) {                               // a dive or a punch: forward, into whoever is there
    const A = p.act, pos = at(p), vel = p.body.linvel(), fx = Math.sin(p.face), fz = Math.cos(p.face);
    const dive = A.kind === 'dive', end = dive ? ENDING[ITEM_IDS[A.n - 1]] : null, sp = dive ? tune.speed * tune.sprint * DIVE.pace : 14;
    if (dive && A.t > DIVE.dur) { go(p, vel.x * 0.93, vel.z * 0.93); return; } if (dive && A.t + STEP > DIVE.dur) leap(p); go(p, fx * sp, fz * sp);
    if (A.kind === 'punch' && swat(p, fx, fz)) { A.landed = true; p.miss = 0; }
    for (const v of players) {
      if (v === p || A.hits.has(v)) continue;
      const q = at(v);
      if (Math.hypot(q.x - pos.x - fx * 0.7, q.z - pos.z - fz * 0.7) < (dive ? DIVE.wide : 1.25) && Math.abs(q.y - pos.y) < 1.8) {
        A.hits.add(v); if (end?.touch && v.team !== p.team) { if (v.state !== 'down') end.touch(p, v); if (p.act !== A) return; continue; }
        if (dive ? knock(v, fx, fz, tune.shove * 1.35, p, { kind: 'tackle', dmg: DAMAGE.tackle, stop: 0.12 }) : landPunch(p, v, A.n, fx, fz)) { A.landed = true; p.miss = 0; if (!dive) { A.t = Math.min(A.t, 0.04); break; } }
        if (p.act !== A) return;                       // they reversed it
      }
    }
    const b = ball.translation();                      // a diving header, if the ball is there
    if (dive && !A.header && !sim.owner && p.noGrab <= 0 && Math.hypot(b.x - pos.x - fx * 0.8, b.z - pos.z - fz * 0.8) < 1.3 && b.y < 2.6) { A.header = true; shoot(p, 24, 2.5, 'header'); }
    if (A.t <= 0) { p.state = 'up'; p.act = null; p.sprint = 0; if (dive) emit('flop', pos, { by: p.id }); if (end?.land) { if (end.land(p)) A.landed = true; if (p.state !== 'up') return; } if (A.landed || A.header) p.slow = dive ? 0.25 : 0.05; else if (dive) faceplant(p); else miss(p, 0.45); }
  }

  // Where the ball is while a move holds it
  const over = (p, up) => { const q = at(p), v = p.body.linvel(); ball.setTranslation({ x: q.x, y: q.y + up, z: q.z }, true); ball.setLinvel({ x: v.x, y: 0, z: v.z }, true); };
  function float() { const b = ball.translation(), u = ball.linvel(); ball.setLinvel({ x: u.x * 0.85, y: (LEVITATE.height - b.y) * 7 + 0.4, z: u.z * 0.85 }, true); ball.setAngvel({ x: 0, y: 5, z: 0 }, true); }
  function swing(p) {
    const q = at(p), A = p.act, k = Math.min(1, (A.dur - A.t) / RODEO.ready), a = A.n - RODEO.spin * A.t, r = mix(0.95, RODEO.width, k) + fat();
    ball.setTranslation({ x: clamp(q.x + Math.sin(a) * r, sim.ballR - w / 2, w / 2 - sim.ballR), y: mix(sim.ballR, 1.4, k), z: clamp(q.z + Math.cos(a) * r, sim.ballR - l / 2, l / 2 - sim.ballR) }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  // Everything that takes a moment to do. p.act.kind is a name in here, and p.act is only numbers, so it can be saved and sent.
  // Order matters: saves store the position in this list, so add to the end. To add one, put an entry here and start it with act().
  //   tick(p): what it does each tick, after its clock (p.act.t, counting down) has moved. Required, and it has to end the move.
  //   ball(p): it has hold of the ball, and this puts the ball in its place. Nobody can take it, not even the dog.
  //   flick(p, way): a flick, or letting go of the ball button, does this instead of dodging. waits: not until p.act.t is under this.
  //   grips: whoever is in p.act.hits is held. mash(act): what each of their presses does. Without it they can't get out.
  //   scares: how close it gets before a bot tries to dodge it. fells: from this many seconds before the end, it knocks a fan over.
  //   says: what Fire's button says meanwhile.
  const MOVES = sim.moves = {
    dive: { tick: striking, scares: 5, fells: DIVE.dur },
    punch: { tick: striking, scares: 2.5, fells: 9 },
    step: { tick: dodging },
    roll: { tick: dodging },
    hop: { tick: dodging },
    parry: { tick: bracing },
    carry: { tick: carry, ball: p => over(p, 0.95 + sim.ballR), grips: true, mash: A => { A.t -= WRIGGLE; }, says: 'Throw!' },
    lariat: { tick: sweeping, scares: 5, fells: 9 },
    cast: { tick: casting },
    slam: { tick: slam, grips: true },
    drag: { tick: drag, grips: true, mash: A => { A.n++; } },
    levitate: { tick: hover, ball: float, flick: fling, says: 'Flick it!' },
    party: { tick: party },
    barge: { tick: charging, scares: 5, fells: BARGE.dur },
    rodeo: { tick: holding, ball: swing, flick: fling, waits: RODEO.hold, says: 'Flick it!' },
    hat: { tick: holding, ball: p => over(p, 1.2), flick: fling, waits: HAT.hold, says: 'Flick it!' },
    ...COACH_MOVES,
  };
  const doing = p => MOVES[p.act?.kind], settled = p => !(p.act.t >= doing(p).waits);      // settled: an early flick waits
  // The screen asks this, so that a thumb already holding a button can flick too
  function wantsFlick(p) { return p.state === 'act' && (!!doing(p).flick || (p.act.kind === 'cast' && p.act.n === 1)); }

  // ---------- Per-player update ----------
  function updatePlayer(p) {
    const inp = p.input;
    if (p.stop > 0) {                                  // hit-freeze
      p.stop -= STEP; p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (p.stop <= 0 && p.launch) { p.body.setLinvel(p.launch.lin, true); p.body.setAngvel(p.launch.ang, true); p.launch = null; }
      return;
    }
    for (const k of ['cdFire', 'inv', 'noGrab', 'kickAnim', 'aimAnim', 'slow', 'call', 'limp', 'hurt', 'comboT', 'missT', 'rest', 'cdDodge', 'ran', 'flung', 'slip', 'wet']) p[k] = Math.max(0, p[k] - STEP);
    if (inp.kick) { p.to = inp.to ?? (Math.hypot(inp.x, inp.z) > 0.25 ? Math.atan2(inp.x, inp.z) : wrap(p.face)); p.pow = inp.pow ?? KICK.tap; }
    else if (p.was.kick && (p.state === 'up' || p.act?.kind in DODGE || doing(p)?.flick)) p.buf = { b: 'boot', t: 0.16 };      // let go: that's the kick
    for (const b of ['kick', 'fire', 'dodge']) { if (inp[b] && !p.was[b]) p.buf = { b, t: 0.16 }; p.was[b] = !!inp[b]; }
    if (inp.dodge) p.way = inp.way ?? (Math.hypot(inp.x, inp.z) > 0.25 ? Math.atan2(inp.x, inp.z) : wrap(p.face));
    if (p.buf && (p.buf.t -= STEP) <= 0) p.buf = null;
    // Hold the character's own icon to toss it over your shoulder, for anyone to pick up
    p.hold = inp.drop && p.item && !cast(p) && ['up', 'act'].includes(p.state) ? Math.min(TOSS, p.hold + STEP) : 0;
    if (p.hold >= TOSS && p.state === 'up') { p.hold = 0; dropItem(p, -Math.sin(p.face), -Math.cos(p.face)); }
    if (!p.rest) p.wind = Math.min(1, p.wind + STEP / CATCH);
    if (!p.hurt && p.hp > 0) p.hp = Math.min(HP, p.hp + HEAL * STEP);
    if (p.roll > 0 && (p.roll -= STEP) <= 0) { p.roll = 0; if (!p.item) wearIt(p, ITEM_IDS[p.prize], ITEMS[ITEM_IDS[p.prize]].ammo); }
    if (p.item && p.ammo <= 0 && p.state === 'up' && !cast(p)) runOut(p);
    charge(p); const vel = p.body.linvel(), loading = p.charge > KICK.wait;

    if (p.state === 'held') {
      const c = players.find(c => doing(c)?.grips && c.act.hits.has(p)); if (!c) { p.state = 'up'; p.inv = 0.4; } else if (p.buf && doing(c).mash) { p.buf = null; doing(c).mash(c.act); } return;
    }
    if (p.state === 'down' && p.off > 0) { const press = !!p.buf; p.buf = null; if (press) emit('mash', at(p), { by: p.id }); lap(p, press); return; }
    if (p.state === 'down') {
      if (p.buf) { p.buf = null; if (p.t > 0) p.t *= GET_UP; else p.t = -1; p.body.setLinvel({ x: vel.x * 0.85, y: vel.y, z: vel.z * 0.85 }, true); emit('mash', at(p), { by: p.id }); }      // mashing helps, a little. It slows the slide too, and once your time is up a press gets you up even if you are still sliding
      const pos = at(p); p.t -= STEP; if (p.flung && Math.abs(pos.z) > l / 2 + 0.4) { p.flung = 0; emit('delivered', pos, { victim: p.id }); }
      const s = Math.hypot(vel.x, vel.z); if (p.flung && s > 5) for (const v of players) {      // anyone a thrown player lands on goes down too
        if (v === p || v.id === p.thrower || v.state === 'down') continue; const q = at(v); if (flat(q, pos) < 1.35 && Math.abs(q.y - pos.y) < 1.7) knock(v, vel.x / s, vel.z / s, tune.shove * 0.9, players[p.thrower], { kind: 'bowled', ranged: true, dmg: DAMAGE.bowled, stop: 0.1 });
      }
      if ((p.t <= 0 && Math.hypot(vel.x, vel.y, vel.z) < 3) || p.t < -0.8) {
        p.body.setTranslation({ x: pos.x, y: Math.max(pos.y, STAND_Y), z: pos.z }, true);
        stand(p); p.inv = 1; emit('up', pos, { by: p.id });
      }
      return;
    }
    if (p.state === 'stun') { p.t -= STEP; go(p, vel.x * 0.9, vel.z * 0.9); if (p.t <= 0) { p.state = 'up'; p.inv = 0.4; } return; }
    if (p.state === 'aim') { updateAim(p); return; }
    if (p.state === 'act') {
      const M = doing(p); if (M.flick && ['dodge', 'boot'].includes(p.buf?.b)) { if (settled(p)) { const way = p.buf.b === 'boot' ? p.to : p.way; p.buf = null; M.flick(p, way); return; } p.buf.t = 0.16; }      // the ball button lets it go too
      p.act.t -= STEP; M.tick(p); return;
    }

    if (p.buf?.b === 'dodge' && p.cdDodge <= 0 && p.slow <= 0 && p.limp <= 0) { p.buf = null; if (fresh(p)) { dodge(p); return; } emit('nope', at(p), { by: p.id }); }
    const mag = Math.min(1, Math.hypot(inp.x, inp.z)), dir = Math.atan2(inp.x, inp.z), off = Math.abs(wrap(dir - p.face));
    if (p.sprint > 0.5 && mag > 0.25 && off > 2) { p.sprint = 0; p.slow = 0.22; emit('skid', at(p), { by: p.id }); }
    if (mag <= 0.92 && p.wind > SECOND_WIND) p.spent = 0;
    // A combo keeps you on your feet: holding the stick at full doesn't turn the next punch into a tackle
    const want = mag > 0.92 && !p.spent && !(p.comboT > 0) && p.limp <= 0 && p.slow <= 0 && !loading && off < 2, before = p.sprint;
    p.sprint = clamp(p.sprint + (want ? STEP / 0.35 : -STEP / 0.15), 0, 1);
    if (before <= 0.5 && p.sprint > 0.5) emit('sprint', at(p), { by: p.id });
    if (want) tire(p, STEP / tune.stamina);
    if (p.sprint > 0.5) p.ran = 0.45;                  // a double tap means letting go for a moment, so a sprint counts for a little longer
    const S = p.sprint, jog = tune.speed * 0.85;
    let sp = mix(jog * Math.min(1, mag / JOG), tune.speed * tune.sprint, S);
    if (!p.human) sp *= 0.78 + 0.14 * tune.bots;
    sp *= ITEMS[p.item]?.pace ?? 1;
    const o = sim.owner; if (o === p) sp *= WITH_BALL; else if (o && o.team !== p.team && (at(o).z - at(p).z) * attack(o.team) > 0) sp *= 1 + CHASE.boost * clamp((flat(at(o), at(p)) - CHASE.near) / (CHASE.far - CHASE.near), 0, 1);
    if (p.limp > 0) sp *= 0.55;
    if (p.slow > 0) sp *= 0.3;
    if (loading) { sp *= KICK.pace; p.face = turn(p.face, p.to, 0.2); }
    else if (mag > 0.12) p.face = turn(p.face, dir, mix(0.26, 0.05, S));
    const h = S > 0.3 ? p.face : dir, k = mix(0.2, 0.11, S) * (on('ice') ? ALL_SLIP : on('ice', p.team) ? SLIP : 1) * (p.wet > 0 ? 0.12 : 1), push = mag > 0.12 ? 1 : 0;     // at speed you go where you face, not where you point
    go(p, vel.x + (Math.sin(h) * sp * push - vel.x) * k, vel.z + (Math.cos(h) * sp * push - vel.z) * k);

    const b = p.buf?.b;
    if (b === 'boot') { p.buf = null; doKick(p); }
    else if (b === 'kick') { p.buf = null; if (sim.owner && sim.owner === mateOf(p)) { sim.owner.call = 0.8; emit('call', at(p), { by: p.id }); } }
    else if (b === 'fire' && p.cdFire <= 0) { p.buf = null; doFire(p, gait(p)); }
  }

  function updateShots() {
    for (const s of sim.shots) {
      for (let k = 0; k < 2 && s.life > 0; k++) {      // two sub-steps so fast shots can't skip past anyone
        s.x += s.dx * 17 * STEP; s.z += s.dz * 17 * STEP; s.life -= STEP / 2;
        const b = ball.translation();
        if (sim.owner !== s.by && sim.phase === 'play' && Math.hypot(b.x - s.x, b.z - s.z) < 0.65 && b.y < 1.9) {
          if (sim.owner) { sim.owner.noGrab = 0.5; sim.owner = null; }
          sim.lastTouch = s.by; sim.lob = null; s.life = 0; ball.setLinvel({ x: s.dx * 18, y: 3, z: s.dz * 18 }, true); emit('ping', b, { by: s.by.id }); break;
        }
        for (const v of players) {
          if (v === s.by || v.state === 'down') continue;
          const q = at(v); if (Math.hypot(q.x - s.x, q.z - s.z) < 0.6 && q.y < 2.2) { stun(v, s.dx, s.dz, s.by, DAMAGE.shot); s.life = 0; break; }
        }
        if (s.life > 0 && (Math.abs(s.x) > w / 2 || Math.abs(s.z) > l / 2)) { s.life = 0; emit('spark', s); }
      }
    }
    sim.shots = sim.shots.filter(s => s.life > 0);
  }

  function updateBall() {
    const b = ball.translation();
    if (sim.hot) {                                     // a cannon shot or a thrown ball flattens whoever is in the way
      const H = sim.hot, u = ball.linvel(), s = Math.hypot(u.x, u.z); H.t -= STEP; H.age += STEP;
      for (const v of players) {
        if (H.hit.has(v) || (v === H.by && H.age < 0.4) || s < 13) continue;
        const q = at(v); if (Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < 1.25 + fat()) { H.hit.add(v); if (braced(v)) { heft(v); regain(v); break; } if (knock(v, u.x / s, u.z / s, tune.shove * (H.toss ? 1 : 1.4), H.by, { kind: H.toss ? 'dodgeball' : 'cannon', ranged: true, dmg: H.toss ? DAMAGE.dodgeball : DAMAGE.cannon, stop: 0.13 })) ball.setLinvel({ x: u.x * 0.8, y: Math.max(u.y, 2), z: u.z * 0.8 }, true); }
      }
      if (H.t <= 0 || s < 13) sim.hot = null;          // caught, or slowed down
    }
    if (sim.owner && (sim.owner.state === 'down' || sim.owner.state === 'stun')) sim.owner = null;
    const o = sim.owner;
    if (o && o.sprint > 0.5) for (const v of players) {  // a sprinter's touches are loose enough to nick
      if (v.team !== o.team && v.state === 'up' && v.noGrab <= 0 && flat(b, at(v)) < 0.95 + fat() && flat(b, at(v)) < flat(b, at(o))) { sim.owner = v; o.noGrab = 0.4; sim.lastTouch = v; emit('touch', b, { by: v.id }); break; }
    }
    if (!sim.owner && !sim.hot && !sim.lob && b.y < 1.5 + fat()) {
      let best = 1.3 + fat();
      for (const p of players) { if (p.state !== 'up' || p.noGrab > 0) continue; const d = flat(b, at(p)); if (d < best) { best = d; sim.owner = p; } }
      if (sim.owner) { sim.lastTouch = sim.owner; sim.owner.recv = null; emit('touch', b, { by: sim.owner.id }); }
    }
    const p = sim.owner;
    if (!p) return;
    if (doing(p)?.ball) { doing(p).ball(p); return; }
    p.stride += STEP * 9;
    const q = at(p), v = p.body.linvel(), far = 0.95 + fat() + p.sprint * (0.45 + 0.45 * Math.sin(p.stride));
    const ex = q.x + Math.sin(p.face) * far - b.x, ez = q.z + Math.cos(p.face) * far - b.z;
    if (Math.hypot(ex, ez) > 3 + fat()) { sim.owner = null; return; }
    const k = mix(16, 10, p.sprint), vx = v.x + ex * k, vz = v.z + ez * k;
    ball.setLinvel({ x: vx, y: Math.min(ball.linvel().y, 1), z: vz }, true);
    ball.setAngvel({ x: vz / sim.ballR, y: 0, z: -vx / sim.ballR }, true);
  }

  // A drop ball: if it hasn't moved for a while and no person is holding it, pop it back toward the middle
  function unstick() {
    const v = ball.linvel(), b = ball.translation(); sim.idle = Math.hypot(v.x, v.z) < 0.3 && !sim.owner?.human ? sim.idle + STEP : 0;
    if (sim.idle < STUCK || sim.practice) return;
    const d = Math.hypot(b.x, b.z) || 1; sim.idle = 0; if (sim.owner) { sim.owner.noGrab = 0.8; sim.owner = null; }
    ball.setLinvel({ x: -b.x / d * 7 + (rnd() - 0.5) * 4, y: 9, z: -b.z / d * 7 + (rnd() - 0.5) * 4 }, true); emit('dropball', b);
  }

  // ---------- Rounds and house rules ----------
  function endRound() {
    const team = sim.score[0] > sim.score[1] ? 0 : 1; sim.rounds[team]++;
    if (sim.rounds[team] >= NIGHT) { sim.phase = 'over'; emit('over', { x: 0, y: 0, z: 0 }); return; }
    const left = TWIST_IDS.filter(id => TWISTS[id].for !== 'all' && !on(id, landsOn(id, 1 - team))); sim.choices = Array.from({ length: 3 }, () => left.splice(rnd() * left.length | 0, 1)[0]);
    sim.phase = 'pick'; sim.timer = PICK_TIME; emit('round', { x: 0, y: 0, z: 0 }, { team });
  }
  // The losers pick what lands on the winners, or a perk for themselves. They conceded last, so that's sim.first. The first person to tap decides; bots take a moment.
  function waitForPick() {
    sim.timer -= STEP; if (sim.timer > PICK_TIME - 0.4) return;
    const people = players.filter(p => p.human && p.team === sim.first), vote = people.map(p => p.input.vote).find(v => v >= 1 && v <= 3);
    if (!vote && sim.timer > (people.length ? 0 : PICK_TIME - 3)) return;
    const id = sim.choices[vote ? vote - 1 : rnd() * 3 | 0];
    const team = landsOn(id, sim.first), extra = {}; sim.twists.push({ id, team });
    if (Math.min(...sim.rounds) === NIGHT - 1) {       // the last round: one more, for everyone
      const left = TWIST_IDS.filter(t => !sim.twists.some(u => u.id === t)); extra.last = left[rnd() * left.length | 0]; sim.twists.push({ id: extra.last, team: -1 });
    }
    sim.choices = []; sim.score = [0, 0]; applyTwists(); emit('twist', { x: 0, y: 0, z: 0 }, { id, team, ...extra }); kickoff();
  }

  // ---------- One tick ----------
  const { updateCrowd, send, peelNear, swat } = createCrowd(sim, { at, flat, emit, rnd, knock }); sim.send = send;
  const think = createBots(sim, { at, attack, mateOf, flat, angTo, pass, emit, star, canParty, fresh, peelNear, fanNear, full });
  Object.assign(sim, createSnapshot(sim, { at, applyTwists }));
  const reversed = players.slice().reverse();
  function step() {
    ballCol.setRestitution(tune.bounce);
    for (const p of players) { const c = cast(p); if (c) { p.item = c; p.ammo = ITEMS[c].ammo; p.roll = 0; } }
    if (sim.remote) { /* the host decides kickoffs, goals and pickups */ } else if (sim.phase === 'ready') {
      if ((sim.timer -= STEP) <= 0) { sim.phase = 'play'; emit('whistle', { x: 0, y: 0, z: 0 }); }
    } else if (sim.phase === 'goal') {
      const s = star(), late = GOAL_TIME - PARTY.after; if (sim.timer < late && sim.timer > late - 0.8 && !players.some(p => p.act?.kind === 'party')) celebrate(s);
      if ((sim.timer -= STEP) <= 0) {
        if (!sim.practice && Math.max(...sim.score) >= ROUND) endRound(); else kickoff();
      }
    } else if (sim.phase === 'pick') waitForPick();
    const live = sim.phase === 'play' || sim.phase === 'goal';
    // Swap who goes first each tick, so neither team gets to react to fresher information
    for (const p of sim.tick++ % 2 ? players : reversed) {
      if (p.human) p.force = null; else if (live && !sim.remote) think(p);
      if (!live) { p.input = { x: 0, z: 0 }; }
      updatePlayer(p);
    }
    if (live) { updateShots(); if (sim.remote) for (const i of sim.items) i.t += STEP; else updateItems(); updateCrowd(); updateFans(); }
    if (sim.phase === 'play') { updateBall(); if (!sim.remote) unstick(); } else sim.hot = null;
    world.step();

    const b = ball.translation(), goal = goalAt(b.z);
    if (!(Math.abs(b.x) < w / 2 + 0.2 && Math.abs(b.z) < l / 2 + (b.y > goal.h + 0.3 || Math.abs(b.x) > goal.w / 2 + 0.3 ? 0.2 : goalD + 1) && b.y > -2 && b.y < 20)) {      // anywhere but the court or a goal
      ball.setTranslation({ x: 0, y: 2, z: 0 }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true); sim.owner = null; sim.hot = null; sim.lob = null;
    }
    if (!sim.remote && sim.phase === 'play' && Math.abs(b.z) > l / 2 + sim.ballR && Math.abs(b.x) < goal.w / 2 + 0.3 && b.y < goal.h + 0.3) {
      const team = b.z < 0 ? 0 : 1, s = Math.sign(b.z);
      sim.score[team]++; if (sim.lastTouch?.team === team) sim.lastTouch.stats.goals++; sim.first = 1 - team; sim.phase = 'goal'; sim.timer = GOAL_TIME; sim.owner = null;
      emit('goal', b, { team, by: sim.lastTouch ? sim.lastTouch.id : -1, own: !!sim.lastTouch && sim.lastTouch.team !== team });
      for (const p of players) {                       // the goal explodes, on the side that let it in. The others have something to do
        if (p.team === team) continue;
        const q = at(p), dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) || 1;
        if (d < 11) { p.inv = 0; knock(p, dx / d, Math.abs(q.z) > l / 2 ? -s : dz / d, 19 - d * 0.8, null, { kind: 'goal', stop: 0.05 }); }
      }
    }
  }

  applyTwists(); kickoff();
  return sim;
}
