// Game rules and physics. No rendering, no DOM: the same file can run on a Node server.
// Every player, human or bot, is driven by the same input: {x, z, kick, fire}. Stick length sets the gait.
export const PITCH = { w: 22, l: 34, goalW: 7, goalH: 3, goalD: 2.6 };
export const DEFAULTS = { speed: 8, sprint: 1.45, shove: 14, down: 1.2, sway: 1, bots: 1, bounce: 0.65 };
export const BALL_R = 0.42, STEP = 1 / 60, WIN = 5, AMMO = 6, JOG = 0.7;      // JOG: stick length for a full jog; 1 is a sprint
const STAND_Y = 0.9, G = 22, DRAG = 0.45;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const turn = (a, b, k) => a + clamp(wrap(b - a), -k, k);
const mix = (a, b, k) => a + (b - a) * k;

export const MOVES = {
  kick: { still: 'Cannon', jog: 'Pass', sprint: 'Strike' },
  fire: { still: 'Hold to aim', jog: 'Hip shot', sprint: 'Flying tackle' },
};
// Where the crosshair is on the body. u is sideways from the middle, v is height off the ground, in metres
export const zoneAt = (u, v) => { const a = Math.abs(u); return v > 1.32 && v < 2 && a < 0.33 ? 'head' : v > 0.6 && v <= 1.32 && a < 0.5 ? 'body' : v > 0 && v <= 0.6 && a < 0.38 ? 'leg' : 'miss'; };

export function createSim(R, tune = { ...DEFAULTS }) {
  const world = new R.World({ x: 0, y: -G, z: 0 });
  world.timestep = STEP;
  const { w, l, goalW, goalH, goalD } = PITCH, H = 12;

  // Arena: tall walls so nothing leaves, chamfered corners so the ball never gets stuck
  const box = (x, y, z, hx, hy, hz, yaw = 0) => world.createCollider(
    R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0.1).setRestitution(0.6));
  box(0, -0.5, 0, 40, 0.5, 40).setFriction(0.6);
  box(0, H + 0.5, 0, 40, 0.5, 40);
  for (const s of [-1, 1]) {
    box(s * (w / 2 + 0.5), H / 2, 0, 0.5, H / 2, l / 2 + 4);
    const side = (w - goalW) / 4;
    for (const t of [-1, 1]) {
      box(t * (goalW / 2 + side), H / 2, s * (l / 2 + 0.5), side, H / 2, 0.5);
      box(t * (goalW / 2 + 0.25), H / 2, s * (l / 2 + goalD / 2), 0.25, H / 2, goalD / 2);
      box(t * w / 2, H / 2, s * l / 2, 2, H / 2, 0.5, t * s * Math.PI / 4);
    }
    box(0, goalH + 4.5, s * (l / 2 + 0.5), goalW / 2, 4.5, 0.5);
    box(0, H / 2, s * (l / 2 + goalD + 0.5), goalW / 2 + 1, H / 2, 0.5);
    box(0, goalH + 0.5, s * (l / 2 + goalD / 2), goalW / 2, 0.5, goalD / 2);
  }

  const ball = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 1, 0).setLinearDamping(DRAG).setAngularDamping(0.8).setCcdEnabled(true));
  const ballCol = world.createCollider(R.ColliderDesc.ball(BALL_R).setMass(0.5).setFriction(0.6), ball);

  const players = [0, 0, 1, 1].map((team, id) => {
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(id, STAND_Y, 0).lockRotations().setAngularDamping(1).setCanSleep(false));
    const col = world.createCollider(R.ColliderDesc.capsule(0.5, 0.4).setMass(5).setFriction(0).setRestitution(0.35), body);
    return { id, team, body, col, gun: false, ammo: 0, human: false, input: { x: 0, z: 0 }, was: {} };
  });

  const sim = {
    world, ball, players, tune, remote: false, practice: false, tick: 0, rng: 1, items: [], itemT: 4, itemId: 0, owner: null, score: [0, 0], phase: 'ready', timer: 1, events: [], shots: [], hot: null, lastTouch: null,
    step, kickoff, label, gait, save, load, first: 0,
    newMatch() {
      const hs = players.filter(p => p.human); sim.score = [0, 0]; sim.first = hs.length === 1 ? hs[0].team : Math.random() * 2 | 0;
      sim.items = []; sim.itemT = 4; sim.rng = Math.random() * 1e9 | 0; for (const p of players) { p.gun = false; p.ammo = 0; }
      kickoff();
    },
  };
  // Seeded, and part of the saved state, so a guest replaying the same moment gets the same bounce
  const rnd = () => { let t = sim.rng = (sim.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const emit = (type, p, extra) => sim.events.push({ type, x: p.x, y: p.y, z: p.z, ...extra });
  const attack = team => (team === 0 ? -1 : 1);      // team 0 attacks toward -z
  const at = p => p.body.translation();
  const mateOf = p => players.find(v => v.team === p.team && v !== p);
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const go = (p, x, z) => p.body.setLinvel({ x, y: p.body.linvel().y, z }, true);

  // ---------- The one rule: what a button does depends on how fast you're going ----------
  function gait(p) {
    if (p.force) return p.force;
    return p.sprint > 0.5 ? 'sprint' : Math.hypot(p.input.x, p.input.z) < 0.25 ? 'still' : 'jog';
  }
  // Jogging close to goal and facing it: Kick shoots instead of passing
  function facingGoal(p) {
    const q = at(p), gz = attack(p.team) * l / 2, dz = Math.cos(p.face);
    if (dz * gz <= 0 || Math.abs(gz - q.z) > 11) return false;
    return Math.abs(q.x + Math.sin(p.face) * (gz - q.z) / dz) < goalW / 2 + 1;
  }
  function label(p, btn) {                             // drives the text on the buttons
    const g = gait(p);
    if (btn === 'fire') return p.state === 'aim' ? 'Let go!' : p.gun || g === 'sprint' ? MOVES.fire[g] : 'Shove';
    if (sim.owner === p) return g === 'jog' && facingGoal(p) ? 'Shoot' : MOVES.kick[g];
    return sim.owner === mateOf(p) ? 'Call for it' : 'Kick';
  }

  function stand(p) {
    p.state = 'up'; p.t = 0; p.act = null; p.aim = null; p.sprint = 0;
    p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    p.body.lockRotations(true, true);
    p.col.setFriction(0);
  }

  function kickoff() {
    sim.owner = null; sim.phase = 'ready'; sim.timer = 0.9; sim.shots.length = 0; sim.hot = null;
    // Whoever conceded gets the ball, like real soccer; it also stops every match opening with a pile-up
    ball.setTranslation({ x: 0, y: 1.2, z: -attack(sim.first) * 2.6 }, true);
    ball.setLinvel({ x: 0, y: 0, z: 0 }, true); ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    players.forEach((p, i) => {
      const back = -attack(p.team), front = i % 2 === 0;
      stand(p);
      Object.assign(p, {
        cdFire: 0, inv: 0, noGrab: 0, kickAnim: 0, aimAnim: 0, slow: 0, call: 0, limp: 0, stop: 0, launch: null, buf: null, was: {}, stride: 0, aims: 0,
        face: attack(p.team) > 0 ? 0 : Math.PI, think: 0, tell: 0, plan: null, force: null, recv: null, side: i % 3 ? 1 : -1, aimFor: 1,
        home: { x: front ? 0 : (p.team ? -5 : 5), z: back * (front ? (p.team === sim.first ? 4 : 7) : 11) },
      });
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
  // Both players lock in place for a beat, then the victim launches. Nobody else is paused, so this works online.
  function knock(v, dx, dz, power, by, o = {}) {
    if (v.state === 'down' || v.inv > 0) return false;
    const fast = v.sprint > 0.5, pw = power * (fast ? 1.25 : 1), stop = o.stop ?? 0.09, sp = o.spin ?? pw * 0.8;
    drop(v, dx, dz, 6);
    v.state = 'down'; v.act = null; v.aim = null; v.t = tune.down + (fast ? 0.4 : 0) + (o.extra || 0); v.buf = null; v.tell = 0; v.sprint = 0;
    if (o.limp) v.limp = o.limp + v.t;
    v.body.lockRotations(false, true);
    v.col.setFriction(0.7);
    v.stop = stop;
    v.launch = { lin: { x: dx * pw, y: o.up ?? 3.5 + pw * 0.3, z: dz * pw }, ang: { x: dz * sp, y: (rnd() - 0.5) * 9, z: -dx * sp } };
    if (by && !o.ranged) by.stop = stop;
    if (by && v.gun && !sim.practice) dropGun(v, dx, dz);
    emit('hit', at(v), { victim: v.id, by: by ? by.id : -1, power: pw, kind: o.kind || 'shove', dx, dz });
    return true;
  }
  // ---------- Pickups ----------
  function addItem(x, z, ammo, sx, sy, sz) {
    const c = v => clamp(v, -w / 2 + 1.5, w / 2 - 1.5);
    sim.items.push({ id: ++sim.itemId, x: c(x), z: clamp(z, -l / 2 + 2, l / 2 - 2), ammo, t: 0, sx, sy, sz });
  }
  function dropGun(v, dx, dz) {
    const q = at(v); addItem(q.x + dx * 3 + dz * 1.5, q.z + dz * 3 - dx * 1.5, v.ammo, q.x, 1.8, q.z);
    v.gun = false; v.ammo = 0; emit('dropgun', q, { by: v.id });
  }
  function spend(p) { if (sim.practice) return; if (--p.ammo <= 0) { p.gun = false; p.ammo = 0; emit('empty', at(p), { by: p.id }); } }
  function updateItems() {
    for (const i of sim.items) {
      i.t += STEP; if (i.t < 0.9) continue;
      const p = players.find(p => !p.gun && p.state === 'up' && flat(at(p), i) < 1.2);
      if (p) { p.gun = true; p.ammo = i.ammo; p.cdFire = Math.max(p.cdFire, 0.25); i.t = 99; emit('pickup', at(p), { by: p.id }); }
    }
    sim.items = sim.items.filter(i => i.t < 16);
    if (sim.practice || sim.phase !== 'play' || (sim.itemT -= STEP) > 0) return;
    sim.itemT = 13;
    if (sim.items.length + players.filter(p => p.gun).length >= 2) return;
    const b = ball.translation(); let x = 0, z = 0;    // somewhere away from the ball, so going for it costs you
    for (let k = 0; k < 12; k++) { x = (rnd() - 0.5) * 17; z = (rnd() - 0.5) * 24; if (Math.hypot(x - b.x, z - b.z) > 8) break; }
    addItem(x, z, AMMO, x, 15, z); emit('item', { x, y: 0, z });
  }

  function stun(v, dx, dz, by) {                       // light hit: lose the ball, stay on your feet
    if (v.state === 'down' || v.inv > 0) return;
    drop(v, dx, dz, 4);
    v.state = 'stun'; v.act = null; v.aim = null; v.t = 0.6; v.tell = 0; v.sprint = 0; go(v, dx * 9, dz * 9);
    emit('stun', at(v), { victim: v.id, by: by.id, dx, dz });
  }

  // ---------- Kick ----------
  const reach = (d, t) => d * DRAG / (1 - Math.exp(-DRAG * t));      // launch speed to cover d in t, allowing for drag
  function launch(p, dx, dz, v, up) {                  // set the ball clear of the kicker, then send it
    const pos = at(p), b = ball.translation();
    ball.setTranslation({ x: pos.x + dx * 0.95, y: Math.max(b.y, BALL_R), z: pos.z + dz * 0.95 }, true);
    ball.setLinvel({ x: dx * v, y: up, z: dz * v }, true); ball.setAngvel({ x: dz * v / BALL_R, y: 0, z: -dx * v / BALL_R }, true);
    sim.owner = null; sim.hot = null; sim.lastTouch = p; p.noGrab = 0.45; p.kickAnim = 0.3; p.face = Math.atan2(dx, dz);
  }
  function pass(p) {
    const b = at(p), m = mateOf(p), a = attack(p.team);
    let tx = b.x + Math.sin(p.face) * 9, tz = b.z + Math.cos(p.face) * 9;
    if (m.state !== 'down') {                          // to feet, or into space if they're ahead of you
      const q = at(m), v = m.body.linvel(), t = clamp(flat(q, b) / 14, 0.3, 1), ahead = (q.z - b.z) * a > 2;
      tx = clamp(q.x + v.x * t * 0.7, -9.5, 9.5); tz = clamp(q.z + v.z * t * 0.7 + (ahead ? a * 3.5 : 0), -15, 15);
      m.recv = { x: tx, z: tz, t: 1.6 };
    }
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1;
    launch(p, dx / d, dz / d, reach(d, clamp(d / 15, 0.3, 1.1)) + 1.5, 0.6);
    emit('kick', b, { by: p.id, kind: 'pass', c: 0.15 });
  }
  function shoot(p, v, up, kind) {
    const pos = at(p), gz = attack(p.team) * l / 2;
    let dx = Math.sin(p.face), dz = Math.cos(p.face);
    if (dz * gz > 0) {                                 // aim assist: pull near misses inside the posts
      const hitX = pos.x + dx * (gz - pos.z) / dz, r = goalW / 2 - 0.9, tx = clamp(hitX + (p.human ? 0 : (Math.random() - 0.5) * 5), -r, r);
      if (Math.abs(hitX - tx) < 6) { dx = tx - pos.x; dz = gz - pos.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; }
    }
    launch(p, dx, dz, v, up);
    if (kind === 'cannon') sim.hot = { by: p, t: 1.6, age: 0, hit: new Set() };
    emit('kick', at(p), { by: p.id, kind, c: kind === 'cannon' ? 1 : 0.6, dx, dz });
  }
  function doKick(p, g) {
    const q = ball.translation(), own = sim.owner === p;
    if (own) {
      if (g === 'still') { p.state = 'act'; p.act = { kind: 'windup', t: 0.42, dur: 0.42 }; emit('windup', at(p), { by: p.id }); }
      else if (g === 'sprint') shoot(p, 27, 2.4, 'strike');
      else if (facingGoal(p)) shoot(p, 21, 2, 'shot');
      else pass(p);
    } else if (!sim.owner && !sim.hot && flat(q, at(p)) < 1.9 && q.y < 2.4) shoot(p, g === 'sprint' ? 27 : 21, 2.4, 'strike');
    else if (sim.owner && sim.owner === mateOf(p)) { sim.owner.call = 0.8; emit('call', at(p), { by: p.id }); }
    else p.kickAnim = 0.3;
  }

  // ---------- Fire ----------
  function pick(p, ang, cone, range) {                 // nearest opponent inside a cone
    let best = range, out = null; const pos = at(p);
    for (const v of players) {
      if (v.team === p.team || v.state === 'down') continue;
      const q = at(v), d = flat(q, pos); if (d < best && Math.abs(wrap(Math.atan2(q.x - pos.x, q.z - pos.z) - ang)) < cone) { best = d; out = v; }
    }
    return out;
  }
  const angTo = (p, v, lead = 0) => { const a = at(p), q = at(v), u = v.body.linvel(), t = flat(a, q) * lead; return Math.atan2(q.x + u.x * t - a.x, q.z + u.z * t - a.z); };

  function doFire(p, g) {
    if (p.cdFire > 0) return;
    const pos = at(p);
    if (g === 'sprint') {                              // everyone has the tackle
      const v = pick(p, p.face, 0.6, 6); if (v) p.face = angTo(p, v, 0.05);
      if (sim.owner === p) { sim.owner = null; p.noGrab = 0.4; }
      p.cdFire = 1; p.state = 'act'; p.act = { kind: 'dive', t: 0.46, dur: 0.46, hits: new Set() };
      p.body.setLinvel({ x: 0, y: 4.6, z: 0 }, true); emit('dive', pos, { by: p.id });
    } else if (!p.gun) {                               // no gun: a shove
      const v = pick(p, p.face, 1.4, 3.4); if (v) p.face = angTo(p, v);
      p.cdFire = 0.9; p.state = 'act'; p.act = { kind: 'shove', t: 0.2, dur: 0.2, hits: new Set() }; emit('lunge', pos, { by: p.id });
    } else if (g === 'jog') {
      const v = pick(p, p.face, 1.2, 18); if (v) p.face = angTo(p, v, 1 / 34);
      const dx = Math.sin(p.face), dz = Math.cos(p.face);
      p.cdFire = 0.8; p.aimAnim = 0.35;
      sim.shots.push({ x: pos.x + dx * 0.7, y: 1.05, z: pos.z + dz * 0.7, dx, dz, life: 0.55, by: p }); spend(p);
      emit('shot', { x: pos.x + dx, y: 1.1, z: pos.z + dz }, { by: p.id, dx, dz });
    } else {
      const v = pick(p, p.face, 1.7, 40) || pick(p, p.face, 4, 40);
      p.state = 'aim'; p.aim = { v, t: 0, a: (++p.aims * 2.4 + p.id) % 6.28, b: p.aims * 3.7 % 6.28, u: 0, h: 1, zone: 'miss' }; emit('aim', pos, { by: p.id });
    }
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
    if (z === 'head') knock(A.v, dx, dz, tune.shove * 0.75, p, { kind: 'head', ranged: true, up: 11, spin: 24, extra: 1.1, stop: 0.16 });
    if (z === 'body') knock(A.v, dx, dz, tune.shove * 1.5, p, { kind: 'body', ranged: true, up: 5, stop: 0.13 });
    if (z === 'leg') {                                 // legs go out from under them: they pitch forward the way they were heading
      const u = A.v.body.linvel(), s2 = Math.hypot(u.x, u.z), fx = s2 > 1 ? u.x / s2 : Math.sin(A.v.face), fz = s2 > 1 ? u.z / s2 : Math.cos(A.v.face);
      knock(A.v, fx, fz, 4 + s2 * 0.6, p, { kind: 'leg', ranged: true, up: 3.5, spin: 9, limp: 5, stop: 0.12 });
    }
  }

  function updateAct(p) {
    const A = p.act, pos = at(p), vel = p.body.linvel(), fx = Math.sin(p.face), fz = Math.cos(p.face);
    A.t -= STEP;
    if (A.kind === 'windup') {
      go(p, vel.x * 0.7, vel.z * 0.7);
      if (Math.hypot(p.input.x, p.input.z) > 0.25) p.face = turn(p.face, Math.atan2(p.input.x, p.input.z), 0.09);
      if (A.t <= 0) { p.state = 'up'; p.act = null; if (sim.owner === p) { shoot(p, 36, 2, 'cannon'); go(p, -fx * 5, -fz * 5); p.slow = 0.25; } }
      return;
    }
    const dive = A.kind === 'dive', sp = dive ? tune.speed * tune.sprint * 1.3 : 14; go(p, fx * sp, fz * sp);
    for (const v of players) {
      if (v === p || A.hits.has(v)) continue;
      const q = at(v);
      if (Math.hypot(q.x - pos.x - fx * 0.7, q.z - pos.z - fz * 0.7) < 1.25 && Math.abs(q.y - pos.y) < 1.8) {
        A.hits.add(v);
        if (knock(v, fx, fz, tune.shove * (dive ? 1.35 : 0.9), p, dive ? { kind: 'tackle', stop: 0.12 } : {})) { A.landed = true; if (!dive) A.t = Math.min(A.t, 0.04); }
      }
    }
    const b = ball.translation();                      // a diving header, if the ball is there
    if (dive && !A.header && !sim.owner && p.noGrab <= 0 && Math.hypot(b.x - pos.x - fx * 0.8, b.z - pos.z - fz * 0.8) < 1.3 && b.y < 2.6) { A.header = true; shoot(p, 24, 2.5, 'header'); }
    if (A.t <= 0) { p.state = 'up'; p.act = null; p.sprint = 0; p.slow = dive ? (A.landed ? 0.25 : 0.7) : A.landed ? 0.05 : 0.45; if (dive) emit('flop', pos, { by: p.id }); }
  }

  // ---------- Per-player update ----------
  function updatePlayer(p) {
    const inp = p.input;
    if (p.stop > 0) {                                  // hit-freeze
      p.stop -= STEP; p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (p.stop <= 0 && p.launch) { p.body.setLinvel(p.launch.lin, true); p.body.setAngvel(p.launch.ang, true); p.launch = null; }
      return;
    }
    for (const k of ['cdFire', 'inv', 'noGrab', 'kickAnim', 'aimAnim', 'slow', 'call', 'limp']) p[k] = Math.max(0, p[k] - STEP);
    for (const b of ['kick', 'fire']) { if (inp[b] && !p.was[b]) p.buf = { b, t: 0.16 }; p.was[b] = !!inp[b]; }
    if (p.buf && (p.buf.t -= STEP) <= 0) p.buf = null;
    const vel = p.body.linvel();

    if (p.state === 'down') {
      const pos = at(p); p.t -= STEP;
      if ((p.t <= 0 && Math.hypot(vel.x, vel.y, vel.z) < 3) || p.t < -0.8) {
        p.body.setTranslation({ x: pos.x, y: Math.max(pos.y, STAND_Y), z: pos.z }, true);
        stand(p); p.inv = 1; emit('up', pos, { by: p.id });
      }
      return;
    }
    if (p.state === 'stun') { p.t -= STEP; go(p, vel.x * 0.9, vel.z * 0.9); if (p.t <= 0) { p.state = 'up'; p.inv = 0.4; } return; }
    if (p.state === 'aim') { updateAim(p); return; }
    if (p.state === 'act') { updateAct(p); return; }

    const mag = Math.min(1, Math.hypot(inp.x, inp.z)), dir = Math.atan2(inp.x, inp.z), off = Math.abs(wrap(dir - p.face));
    if (p.sprint > 0.5 && mag > 0.25 && off > 2) { p.sprint = 0; p.slow = 0.22; emit('skid', at(p), { by: p.id }); }
    const want = mag > 0.92 && p.limp <= 0 && p.slow <= 0 && off < 2, before = p.sprint;
    p.sprint = clamp(p.sprint + (want ? STEP / 0.5 : -STEP / 0.15), 0, 1);
    if (before <= 0.5 && p.sprint > 0.5) emit('sprint', at(p), { by: p.id });
    const S = p.sprint, jog = tune.speed * 0.85;
    let sp = mix(jog * Math.min(1, mag / JOG), tune.speed * tune.sprint, S);
    if (!p.human) sp *= 0.78 + 0.14 * tune.bots;
    if (p.limp > 0) sp *= 0.55;
    if (p.slow > 0) sp *= 0.3;
    if (mag > 0.12) p.face = turn(p.face, dir, mix(0.26, 0.05, S));
    const h = S > 0.3 ? p.face : dir, k = mix(0.2, 0.11, S), on = mag > 0.12 ? 1 : 0;     // at speed you go where you face, not where you point
    go(p, vel.x + (Math.sin(h) * sp * on - vel.x) * k, vel.z + (Math.cos(h) * sp * on - vel.z) * k);

    if (p.buf) { const b = p.buf.b; if (b === 'kick' || p.cdFire <= 0) { p.buf = null; (b === 'kick' ? doKick : doFire)(p, gait(p)); } }
  }

  function updateShots() {
    for (const s of sim.shots) {
      for (let k = 0; k < 2 && s.life > 0; k++) {      // two sub-steps so fast shots can't skip past anyone
        s.x += s.dx * 17 * STEP; s.z += s.dz * 17 * STEP; s.life -= STEP / 2;
        const b = ball.translation();
        if (sim.owner !== s.by && sim.phase === 'play' && Math.hypot(b.x - s.x, b.z - s.z) < 0.65 && b.y < 1.9) {
          if (sim.owner) { sim.owner.noGrab = 0.5; sim.owner = null; }
          sim.lastTouch = s.by; s.life = 0; ball.setLinvel({ x: s.dx * 18, y: 3, z: s.dz * 18 }, true); emit('ping', b, { by: s.by.id }); break;
        }
        for (const v of players) {
          if (v === s.by || v.state === 'down') continue;
          const q = at(v); if (Math.hypot(q.x - s.x, q.z - s.z) < 0.6 && q.y < 2.2) { stun(v, s.dx, s.dz, s.by); s.life = 0; break; }
        }
        if (s.life > 0 && (Math.abs(s.x) > w / 2 || Math.abs(s.z) > l / 2)) { s.life = 0; emit('spark', s); }
      }
    }
    sim.shots = sim.shots.filter(s => s.life > 0);
  }

  function updateBall() {
    const b = ball.translation();
    if (sim.hot) {                                     // a cannon shot flattens whoever is in the way
      const H = sim.hot, u = ball.linvel(), s = Math.hypot(u.x, u.z); H.t -= STEP; H.age += STEP;
      for (const v of players) {
        if (H.hit.has(v) || (v === H.by && H.age < 0.4) || s < 13) continue;
        const q = at(v); if (Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < 1.25) { H.hit.add(v); if (knock(v, u.x / s, u.z / s, tune.shove * 1.4, H.by, { kind: 'cannon', ranged: true, stop: 0.13 })) ball.setLinvel({ x: u.x * 0.8, y: Math.max(u.y, 2), z: u.z * 0.8 }, true); }
      }
      if (H.t <= 0 || s < 13) sim.hot = null;
    }
    if (sim.owner && (sim.owner.state === 'down' || sim.owner.state === 'stun')) sim.owner = null;
    const o = sim.owner;
    if (o && o.sprint > 0.5) for (const v of players) {  // a sprinter's touches are loose enough to nick
      if (v.team !== o.team && v.state === 'up' && v.noGrab <= 0 && flat(b, at(v)) < 0.95 && flat(b, at(v)) < flat(b, at(o))) { sim.owner = v; o.noGrab = 0.4; sim.lastTouch = v; emit('touch', b, { by: v.id }); break; }
    }
    if (!sim.owner && !sim.hot && b.y < 1.5) {
      let best = 1.3;
      for (const p of players) { if (p.state !== 'up' || p.noGrab > 0) continue; const d = flat(b, at(p)); if (d < best) { best = d; sim.owner = p; } }
      if (sim.owner) { sim.lastTouch = sim.owner; sim.owner.recv = null; emit('touch', b, { by: sim.owner.id }); }
    }
    const p = sim.owner;
    if (!p) return;
    p.stride += STEP * 9;
    const q = at(p), v = p.body.linvel(), far = 0.95 + p.sprint * (0.45 + 0.45 * Math.sin(p.stride));
    const ex = q.x + Math.sin(p.face) * far - b.x, ez = q.z + Math.cos(p.face) * far - b.z;
    if (Math.hypot(ex, ez) > 3) { sim.owner = null; return; }
    const k = mix(16, 10, p.sprint), vx = v.x + ex * k, vz = v.z + ez * k;
    ball.setLinvel({ x: vx, y: Math.min(ball.linvel().y, 1), z: vz }, true);
    ball.setAngvel({ x: vz / BALL_R, y: 0, z: -vx / BALL_R }, true);
  }

  // ---------- Bots ----------
  function think(p) {
    const me = at(p), b = ball.translation(), bv = ball.linvel(), a = attack(p.team), own = sim.owner, skill = tune.bots, mate = mateOf(p);
    const inp = p.input = { x: 0, z: 0, kick: false, fire: false };
    p.force = null;
    if (p.recv && (p.recv.t -= STEP) <= 0) p.recv = null;
    if (p.state === 'aim') { inp.fire = p.aim.t < p.aimFor; return; }
    if (p.state !== 'up') return;
    const to = (x, z, run = false, stop = 0.4) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), m = run ? 1 : JOG; if (d > stop) { inp.x = dx / d * m; inp.z = dz / d * m; } };
    if (sim.practice && p.team !== 0) { to(p.home.x, p.home.z, false, 0.5); if (own === p) pass(p); return; }
    const distTo = v => flat(at(v), me);
    const foes = players.filter(v => v.team !== p.team && v.state !== 'down').sort((u, v) => distTo(u) - distTo(v)), f = foes[0];

    // Bots show their hand before they swing
    if (p.tell > 0 && !p.plan) p.tell = 0;
    const it = !p.gun && sim.items.find(i => i.t > 0.5 && flat(i, me) < 9);
    if (p.tell > 0) {
      const { v, g } = p.plan, q = at(v); p.tell -= STEP;
      if (g === 'sprint') to(q.x, q.z, true, 0); else { inp.x = clamp((q.x - me.x) * 0.2, -0.4, 0.4); inp.z = clamp((q.z - me.z) * 0.2, -0.4, 0.4); }
      if (p.tell <= 0) { p.face = angTo(p, v, g === 'sprint' ? 0.05 : 0); inp.fire = true; p.force = g; p.aimFor = 0.7 + Math.random() * 1.1; }
      return;
    }
    const wind = (v, g) => { p.tell = 0.3 / (0.6 + 0.4 * skill); p.plan = { v, g }; emit('tell', me, { by: p.id }); };
    const tryHit = (v, wait) => {
      if (sim.practice) return;                         // leave the targets standing
      const d = distTo(v), dive = p.sprint > 0.6 && d < 4 && d > 2 && Math.abs(wrap(angTo(p, v) - p.face)) < 0.5;
      if (v.inv > 0 || p.cdFire > 0 || p.slow > 0 || (!dive && d > 2.6)) { p.think = Math.min(p.think, wait * (0.5 + Math.random()) / skill); return; }
      if ((p.think -= STEP) <= 0) { p.think = wait; wind(v, dive ? 'sprint' : 'jog'); }
    };

    if (own === p) {
      const gz = a * l / 2, d = Math.hypot(me.x, gz - me.z), ahead = (at(mate).z - me.z) * a, near = f ? distTo(f) : 99, open = !f || near > 3.5 || (at(f).z - me.z) * a < 0;
      if (p.call > 0 && mate.state !== 'down') { p.call = 0; pass(p); return; }
      to(clamp(me.x, -2, 2), gz, open);
      if (!open) {
        if (mate.state === 'up' && distTo(mate) > 4 && distTo(mate) < 17 && ahead > -6 && Math.random() < 0.03) { pass(p); return; }
        if (Math.random() < 0.02) p.side *= -1;
        inp.x += (me.x > w / 2 - 3 ? -1 : me.x < 3 - w / 2 ? 1 : p.side) * 0.7; const m = Math.hypot(inp.x, inp.z) / JOG; if (m > 1) { inp.x /= m; inp.z /= m; }
      }
      if (d < 12 && Math.abs(wrap(p.face - Math.atan2(-me.x, gz - me.z))) < 0.9 && Math.random() < 0.05) { inp.kick = true; p.force = near > 4.5 && Math.random() < 0.5 ? 'still' : 'sprint'; }
      return;
    }
    if (p.recv) { if (flat(b, me) < 6) to(b.x + bv.x * 0.25, b.z + bv.z * 0.25, false, 0.1); else to(p.recv.x, p.recv.z, true); return; }
    if (own && own.team !== p.team) {                  // one bot presses, the other holds the goal side
      const q = at(own), v = own.body.linvel(), d = distTo(own);
      if (mate.state === 'down' || d <= flat(q, at(mate))) { to(q.x + v.x * 0.2, q.z + v.z * 0.2, d > 3 || own.sprint > 0.3, 0.2); tryHit(own, 0.4); }
      else if (it) to(it.x, it.z, true, 0.1);
      else { to(q.x * 0.5, (q.z - a * l / 2) / 2, d > 9); if (d < 1.9) tryHit(own, 0.6); }
      if (p.gun && !(p.tell > 0) && p.cdFire <= 0 && d > 4 && Math.random() < 0.012 * skill) wind(own, d > 7 ? 'still' : 'jog');
      return;
    }
    if (own) {                                         // a teammate has it: run ahead, or clear the road
      const o = at(own), c = foes.slice().sort((u, v) => flat(at(u), o) - flat(at(v), o))[0];
      if (c && distTo(c) < 4 && p.cdFire <= 0) { const q = at(c); to(q.x, q.z, distTo(c) > 2.5, 0.2); tryHit(c, 0.5); }
      else if (it) to(it.x, it.z, true, 0.1);
      else to(o.x > 0 ? -5 : 5, clamp(o.z + a * 6, -13, 13), Math.abs(o.z + a * 6 - me.z) > 4);
      return;
    }
    const dMe = flat(b, me), dMate = flat(b, at(mate));
    if (mate.state === 'down' || dMe <= dMate + 0.3) to(b.x + bv.x * 0.2, b.z + bv.z * 0.2, dMe > 5, 0.1);
    else if (it) to(it.x, it.z, true, 0.1);
    else to(b.x * 0.5, clamp((b.z - a * l / 2) / 2, -14, 14));
    if (f && dMe < 3) tryHit(f, 1.2);
  }

  const reversed = players.slice().reverse();
  function step() {
    ballCol.setRestitution(tune.bounce);
    if (sim.practice) for (const p of players) if (p.human) { p.gun = true; p.ammo = AMMO; }
    if (sim.remote) { /* the host decides kickoffs, goals and pickups */ } else if (sim.phase === 'ready') {
      if ((sim.timer -= STEP) <= 0) { sim.phase = 'play'; emit('whistle', { x: 0, y: 0, z: 0 }); }
    } else if (sim.phase === 'goal') {
      if ((sim.timer -= STEP) <= 0) {
        if (!sim.practice && Math.max(...sim.score) >= WIN) { sim.phase = 'over'; emit('over', { x: 0, y: 0, z: 0 }); } else kickoff();
      }
    }
    const live = sim.phase === 'play' || sim.phase === 'goal';
    // Swap who goes first each tick, so neither team gets to react to fresher information
    for (const p of sim.tick++ % 2 ? players : reversed) {
      if (p.human) p.force = null; else if (live && !sim.remote) think(p);
      if (!live) { p.input = { x: 0, z: 0 }; }
      updatePlayer(p);
    }
    if (live) { updateShots(); if (sim.remote) for (const i of sim.items) i.t += STEP; else updateItems(); }
    if (sim.phase === 'play') updateBall(); else sim.hot = null;
    world.step();

    const b = ball.translation();
    if (!(Math.abs(b.x) < w && Math.abs(b.z) < l && b.y > -2 && b.y < 20)) {
      ball.setTranslation({ x: 0, y: 2, z: 0 }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true); sim.owner = null; sim.hot = null;
    }
    if (!sim.remote && sim.phase === 'play' && Math.abs(b.z) > l / 2 + BALL_R && Math.abs(b.x) < goalW / 2 + 0.3 && b.y < goalH + 0.3) {
      const team = b.z < 0 ? 0 : 1, s = Math.sign(b.z);
      sim.score[team]++; sim.first = 1 - team; sim.phase = 'goal'; sim.timer = 2.8; sim.owner = null;
      emit('goal', b, { team, by: sim.lastTouch ? sim.lastTouch.id : -1, own: !!sim.lastTouch && sim.lastTouch.team !== team });
      for (const p of players) {                       // the goal explodes
        const q = at(p), dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) || 1;
        if (d < 11) { p.inv = 0; knock(p, dx / d, Math.abs(q.z) > l / 2 ? -s : dz / d, 19 - d * 0.8, null, { kind: 'goal', stop: 0.05 }); }
      }
    }
  }

  // ---------- The whole match as plain numbers: sent to guests, and enough for any of them to take over ----------
  const STATES = ['up', 'down', 'stun', 'aim', 'act'], ACTS = ['windup', 'dive', 'shove'], PHASES = ['ready', 'play', 'goal', 'over'], GAITS = [null, 'still', 'jog', 'sprint'], BTN = ['kick', 'fire'];
  const n2 = v => Math.round(v * 100) / 100, n3 = v => Math.round(v * 1000) / 1000, v3 = v => [n3(v.x), n3(v.y), n3(v.z)], xyz = a => ({ x: a[0], y: a[1], z: a[2] });
  const mask = set => { let m = 0; if (set) for (const p of set) m |= 1 << p.id; return m; }, unmask = m => new Set(players.filter(p => m >> p.id & 1));
  const TIMERS = ['t', 'cdFire', 'inv', 'noGrab', 'slow', 'stop', 'limp', 'kickAnim', 'aimAnim', 'stride', 'call', 'tell'];

  function save() {
    const H = sim.hot;
    return [sim.tick, PHASES.indexOf(sim.phase), n2(sim.timer), sim.score[0], sim.score[1], sim.owner ? sim.owner.id : -1, sim.lastTouch ? sim.lastTouch.id : -1, sim.rng, sim.first, n2(sim.itemT), sim.itemId,
      H ? [H.by.id, n2(H.t), n2(H.age), mask(H.hit)] : 0,
      sim.shots.map(s => [n2(s.x), n2(s.z), n3(s.dx), n3(s.dz), n3(s.life), s.by.id]),
      sim.items.map(i => [i.id, n2(i.x), n2(i.z), i.ammo, n2(i.t), n2(i.sx), n2(i.sy), n2(i.sz)]),
      [...v3(ball.translation()), ...v3(ball.linvel()), ...v3(ball.angvel())],
      players.map(p => {
        const q = p.body.rotation(), A = p.act, M = p.aim, L = p.launch, inp = p.input;
        return [STATES.indexOf(p.state), p.human * 1 | p.gun * 2 | !!p.was.kick * 4 | !!p.was.fire * 8 | !!inp.kick * 16 | !!inp.fire * 32, GAITS.indexOf(p.force), p.ammo, p.aims, n2(inp.x), n2(inp.z), n3(wrap(p.face)), n3(p.sprint),
          v3(at(p)), v3(p.body.linvel()), TIMERS.map(k => n3(p[k])), p.buf ? [BTN.indexOf(p.buf.b), n2(p.buf.t)] : 0,
          p.state === 'down' ? [n3(q.x), n3(q.y), n3(q.z), n3(q.w), ...v3(p.body.angvel())] : 0,
          A ? [ACTS.indexOf(A.kind), n3(A.t), A.dur, !!A.landed * 1 | !!A.header * 2, mask(A.hits)] : 0,
          M ? [M.v ? M.v.id : -1, n3(M.t), n3(M.a), n3(M.b), n3(M.u), n3(M.h)] : 0,
          L ? [...v3(L.lin), ...v3(L.ang)] : 0];
      })];
  }
  function load(a) {
    const by = i => players[i] || null;
    sim.tick = a[0]; sim.phase = PHASES[a[1]]; sim.timer = a[2]; sim.score = [a[3], a[4]]; sim.owner = by(a[5]); sim.lastTouch = by(a[6]); sim.rng = a[7]; sim.first = a[8]; sim.itemT = a[9]; sim.itemId = a[10];
    sim.hot = a[11] ? { by: by(a[11][0]), t: a[11][1], age: a[11][2], hit: unmask(a[11][3]) } : null;
    sim.shots = a[12].map(s => ({ x: s[0], y: 1.05, z: s[1], dx: s[2], dz: s[3], life: s[4], by: by(s[5]) }));
    sim.items = a[13].map(i => ({ id: i[0], x: i[1], z: i[2], ammo: i[3], t: i[4], sx: i[5], sy: i[6], sz: i[7] }));
    const b = a[14]; ball.setTranslation(xyz(b), true); ball.setLinvel(xyz(b.slice(3)), true); ball.setAngvel(xyz(b.slice(6)), true);
    players.forEach((p, i) => {
      const d = a[15][i], f = d[1], down = d[0] === 1, q = d[13];
      if (down !== (p.state === 'down')) { p.body.lockRotations(!down, true); p.col.setFriction(down ? 0.7 : 0); }
      p.state = STATES[d[0]]; p.human = !!(f & 1); p.gun = !!(f & 2); p.was = { kick: !!(f & 4), fire: !!(f & 8) }; p.force = GAITS[d[2]]; p.ammo = d[3]; p.aims = d[4];
      p.input = { x: d[5], z: d[6], kick: !!(f & 16), fire: !!(f & 32) }; p.face = d[7]; p.sprint = d[8];
      p.body.setTranslation(xyz(d[9]), true); p.body.setLinvel(xyz(d[10]), true); TIMERS.forEach((k, j) => { p[k] = d[11][j]; });
      p.buf = d[12] ? { b: BTN[d[12][0]], t: d[12][1] } : null;
      p.body.setRotation(q ? { x: q[0], y: q[1], z: q[2], w: q[3] } : { x: 0, y: 0, z: 0, w: 1 }, true); p.body.setAngvel(q ? xyz(q.slice(4)) : { x: 0, y: 0, z: 0 }, true);
      p.act = d[14] ? { kind: ACTS[d[14][0]], t: d[14][1], dur: d[14][2], landed: !!(d[14][3] & 1), header: !!(d[14][3] & 2), hits: unmask(d[14][4]) } : null;
      const m = d[15]; p.aim = m ? { v: by(m[0]), t: m[1], a: m[2], b: m[3], u: m[4], h: m[5], zone: 'miss' } : null;
      p.launch = d[16] ? { lin: xyz(d[16]), ang: xyz(d[16].slice(3)) } : null;
    });
    for (const p of players) if (p.aim) { const A = p.aim; A.zone = !A.v || A.v.state === 'down' || A.v.inv > 0 ? 'miss' : zoneAt(A.u, A.h); }
  }

  kickoff();
  return sim;
}
