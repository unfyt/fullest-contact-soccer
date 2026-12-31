// The whole match as plain numbers: sent to guests about 28 times a second, and enough for any of them to
// take over. Every field that affects play must be in both save() and load(). tests/save.test.js fails if you
// forget one.
import { STATS, wrap, zoneAt } from './rules.js';
import { ITEM_IDS, ON_COURT } from './items.js';
import { TWIST_IDS } from './twists.js';

export function createSnapshot(sim, { at, applyTwists }) {
  const { players, ball } = sim;
  const STATES = ['up', 'down', 'stun', 'aim', 'act', 'held'];
  const ACTS = Object.keys(sim.moves);
  const PHASES = ['ready', 'play', 'goal', 'over', 'pick'];
  const GAITS = [null, 'still', 'jog', 'sprint'];
  const BTN = ['kick', 'fire', 'dodge', 'boot'];
  const n2 = (v) => Math.round(v * 100) / 100;
  const n3 = (v) => Math.round(v * 1000) / 1000;
  const v3 = (v) => [n3(v.x), n3(v.y), n3(v.z)];
  const xyz = (a) => ({ x: a[0], y: a[1], z: a[2] });
  const mask = (set) => {
    let m = 0;
    if (set) {
      for (const p of set) {
        m |= 1 << p.id;
      }
    }
    return m;
  };
  const unmask = (m) => new Set(players.filter((p) => (m >> p.id) & 1));
  const TIMERS = [
    't',
    'cdFire',
    'inv',
    'noGrab',
    'slow',
    'stop',
    'limp',
    'kickAnim',
    'aimAnim',
    'stride',
    'call',
    'tell',
    'hp',
    'hurt',
    'combo',
    'comboT',
    'miss',
    'missT',
    'wind',
    'rest',
    'spent',
    'cdDodge',
    'ran',
    'way',
    'roll',
    'prize',
    'gold',
    'flung',
    'thrower',
    'hold',
    'slip',
    'wet',
    'charge',
    'to',
    'pow',
    'off',
    'offX',
    'offZ',
  ];

  function save() {
    const H = sim.hot;
    const Q = sim.prank;
    return [
      sim.tick,
      PHASES.indexOf(sim.phase),
      n2(sim.timer),
      sim.score[0],
      sim.score[1],
      sim.owner ? sim.owner.id : -1,
      sim.lastTouch ? sim.lastTouch.id : -1,
      sim.rng,
      sim.first,
      n2(sim.itemT),
      sim.itemId,
      H ? [H.by.id, n2(H.t), n2(H.age), mask(H.hit), H.toss * 1] : 0,
      sim.shots.map((s) => [n2(s.x), n2(s.z), n3(s.dx), n3(s.dz), n3(s.life), s.by.id]),
      sim.items.map((i) => [
        i.id,
        n2(i.x),
        n2(i.z),
        i.ammo,
        n2(i.t),
        n2(i.sx),
        n2(i.sy),
        n2(i.sz),
        ON_COURT.indexOf(i.kind),
      ]),
      [...v3(ball.translation()), ...v3(ball.linvel()), ...v3(ball.angvel())],
      players.map((p) => {
        const q = p.body.rotation();
        const A = p.act;
        const M = p.aim;
        const L = p.launch;
        const inp = p.input;
        // where they're pointing now. p.to lags behind it while they're frozen by a hit
        return [
          STATES.indexOf(p.state),
          (p.human * 1) |
            (!!p.was.dodge * 2) |
            (!!p.was.kick * 4) |
            (!!p.was.fire * 8) |
            (!!inp.kick * 16) |
            (!!inp.fire * 32) |
            (!!inp.dodge * 64) |
            (!!inp.drop * 128) |
            ((inp.to !== undefined) * 256) |
            ((inp.pow !== undefined) * 512) |
            ((ITEM_IDS.indexOf(p.item) + 1) << 10),
          GAITS.indexOf(p.force),
          p.ammo,
          p.aims,
          n2(inp.x),
          n2(inp.z),
          n3(wrap(p.face)),
          n3(p.sprint),
          v3(at(p)),
          v3(p.body.linvel()),
          TIMERS.map((k) => n3(p[k])),
          p.buf ? [BTN.indexOf(p.buf.b), n2(p.buf.t)] : 0,
          p.state === 'down' ? [n3(q.x), n3(q.y), n3(q.z), n3(q.w), ...v3(p.body.angvel())] : 0,
          A
            ? [
                ACTS.indexOf(A.kind),
                n3(A.t),
                A.dur,
                (!!A.landed * 1) | (!!A.header * 2),
                mask(A.hits),
                n3(A.n),
              ]
            : 0,
          M ? [M.v ? M.v.id : -1, n3(M.t), n3(M.a), n3(M.b), n3(M.u), n3(M.h)] : 0,
          L ? [...v3(L.lin), ...v3(L.ang)] : 0,
          STATS.map((k) => p.stats[k]),
          inp.to === undefined && inp.pow === undefined ? 0 : [n3(inp.to || 0), n3(inp.pow || 0)],
        ];
      }),
      sim.rounds,
      sim.twists.map((t) => [TWIST_IDS.indexOf(t.id), t.team]),
      sim.choices.map((id) => TWIST_IDS.indexOf(id)),
      n2(sim.idle),
      n2(sim.prankT),
      Q ? [Q.kind, n3(Q.x), n3(Q.z), n3(Q.vx), n3(Q.vz), n2(Q.sx), n2(Q.sz), n3(Q.t), Q.by, Q.has] : 0,
      sim.fans.map((f) => [
        f.team,
        f.k,
        f.by,
        f.now,
        n3(f.x),
        n3(f.z),
        n3(f.vx),
        n3(f.vz),
        f.sx,
        n3(f.t),
        n2(f.kick),
        n2(f.bump),
      ]),
      sim.lob ? [n3(sim.lob.x), n3(sim.lob.z), n3(sim.lob.vx), n3(sim.lob.vz), n3(sim.lob.t), sim.lob.by] : 0,
    ];
  }
  function load(a) {
    const by = (i) => players[i] || null;
    sim.tick = a[0];
    sim.phase = PHASES[a[1]];
    sim.timer = a[2];
    sim.score = [a[3], a[4]];
    sim.owner = by(a[5]);
    sim.lastTouch = by(a[6]);
    sim.rng = a[7];
    sim.first = a[8];
    sim.itemT = a[9];
    sim.itemId = a[10];
    sim.rounds = [...a[16]];
    sim.twists = a[17].map(([i, team]) => ({ id: TWIST_IDS[i], team }));
    sim.choices = a[18].map((i) => TWIST_IDS[i]);
    sim.idle = a[19];
    applyTwists();
    const Q = a[21];
    sim.prankT = a[20];
    sim.prank = Q
      ? { kind: Q[0], x: Q[1], z: Q[2], vx: Q[3], vz: Q[4], sx: Q[5], sz: Q[6], t: Q[7], by: Q[8], has: Q[9] }
      : null;
    sim.fans = a[22].map(([team, k, by, now, x, z, vx, vz, sx, t, kick, bump]) => ({
      team,
      k,
      by,
      now,
      x,
      z,
      vx,
      vz,
      sx,
      t,
      kick,
      bump,
    }));
    const O = a[23];
    sim.lob = O ? { x: O[0], z: O[1], vx: O[2], vz: O[3], t: O[4], by: O[5] } : null;
    sim.hot = a[11]
      ? { by: by(a[11][0]), t: a[11][1], age: a[11][2], hit: unmask(a[11][3]), toss: !!a[11][4] }
      : null;
    sim.shots = a[12].map((s) => ({
      x: s[0],
      y: 1.05,
      z: s[1],
      dx: s[2],
      dz: s[3],
      life: s[4],
      by: by(s[5]),
    }));
    sim.items = a[13].map((i) => ({
      id: i[0],
      x: i[1],
      z: i[2],
      ammo: i[3],
      t: i[4],
      sx: i[5],
      sy: i[6],
      sz: i[7],
      kind: ON_COURT[i[8]],
    }));
    const b = a[14];
    ball.setTranslation(xyz(b), true);
    ball.setLinvel(xyz(b.slice(3)), true);
    ball.setAngvel(xyz(b.slice(6)), true);
    players.forEach((p, i) => {
      const d = a[15][i];
      const f = d[1];
      const down = d[0] === 1;
      const q = d[13];
      if (down !== (p.state === 'down')) {
        p.body.lockRotations(!down, true);
        p.col.setFriction(down ? 0.7 : 0);
      }
      p.state = STATES[d[0]];
      p.human = !!(f & 1);
      p.item = ITEM_IDS[(f >> 10) - 1] || null;
      p.was = { kick: !!(f & 4), fire: !!(f & 8), dodge: !!(f & 2) };
      p.force = GAITS[d[2]];
      p.ammo = d[3];
      p.aims = d[4];
      p.input = {
        x: d[5],
        z: d[6],
        kick: !!(f & 16),
        fire: !!(f & 32),
        dodge: !!(f & 64),
        drop: !!(f & 128),
      };
      p.face = d[7];
      p.sprint = d[8];
      p.body.setTranslation(xyz(d[9]), true);
      p.body.setLinvel(xyz(d[10]), true);
      TIMERS.forEach((k, j) => {
        p[k] = d[11][j];
      });
      p.col.setSensor(p.off > 0);
      if (p.input.dodge) {
        p.input.way = p.way;
      }
      if (f & 256) {
        p.input.to = d[18][0];
      }
      if (f & 512) {
        p.input.pow = d[18][1];
      }
      p.buf = d[12] ? { b: BTN[d[12][0]], t: d[12][1] } : null;
      p.body.setRotation(q ? { x: q[0], y: q[1], z: q[2], w: q[3] } : { x: 0, y: 0, z: 0, w: 1 }, true);
      p.body.setAngvel(q ? xyz(q.slice(4)) : { x: 0, y: 0, z: 0 }, true);
      p.act = d[14]
        ? {
            kind: ACTS[d[14][0]],
            t: d[14][1],
            dur: d[14][2],
            landed: !!(d[14][3] & 1),
            header: !!(d[14][3] & 2),
            hits: unmask(d[14][4]),
            n: d[14][5],
          }
        : null;
      const m = d[15];
      p.aim = m ? { v: by(m[0]), t: m[1], a: m[2], b: m[3], u: m[4], h: m[5], zone: 'miss' } : null;
      p.launch = d[16] ? { lin: xyz(d[16]), ang: xyz(d[16].slice(3)) } : null;
      STATS.forEach((k, j) => {
        p.stats[k] = d[17][j];
      });
    });
    for (const p of players) {
      if (p.aim) {
        const A = p.aim;
        A.zone = !A.v || A.v.state === 'down' || A.v.inv > 0 ? 'miss' : zoneAt(A.u, A.h);
      }
    }
  }

  return { save, load };
}
