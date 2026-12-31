// The whole match as plain numbers: sent to guests about 28 times a second, and enough for any of them to
// take over. Every field that affects play must be in both save() and load(). tests/save.test.js fails if you
// forget one.
//
// A save is lists of numbers without names, because it has to be small. So below, whatever packs something is
// right above what unpacks it, and both have to agree on the order. When that changes, so does ROOM in net.js.
import { STATS, ZERO, wrap, zoneAt } from './rules.js';
import { ITEM_IDS, ON_COURT } from './items.js';
import { TWIST_IDS } from './twists.js';

// Names are sent as their position in these
const STATES = ['up', 'down', 'stun', 'aim', 'act', 'held'];
const PHASES = ['ready', 'play', 'goal', 'over', 'pick'];
const GAITS = [null, 'still', 'jog', 'sprint'];
const BUTTONS = ['kick', 'fire', 'dodge', 'boot'];

// Yes or no answers about a player, packed into one number: each has a bit of its own. Which character they
// are goes above them
const FLAG = {
  human: 1,
  wasDodge: 2, // held down last tick
  wasKick: 4,
  wasFire: 8,
  kick: 16, // held down now
  fire: 32,
  dodge: 64,
  drop: 128,
  aimed: 256, // the kick has a direction
  measured: 512, // and a strength
};
const ITEM_SHIFT = 10;

// Fields on a player that are only a number. What each one means is in FRESH, in sim/player.js
const NUMBERS = [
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

// ---------- Rounding, and directions ----------
const round2 = (value) => Math.round(value * 100) / 100;
const round3 = (value) => Math.round(value * 1000) / 1000;
const packVector = ({ x, y, z }) => [round3(x), round3(y), round3(z)];
const unpackVector = ([x, y, z]) => ({ x, y, z });
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

export function createSnapshot(sim, kit) {
  const { players, ball } = sim;
  const { at, applyTwists } = kit;
  const MOVES = Object.keys(sim.moves);

  const packPlayer = (player) => (player ? player.id : -1);
  const unpackPlayer = (id) => players[id] || null;

  // A set of players as one number, with a bit for each
  function packPlayers(set) {
    let bits = 0;
    for (const player of set || []) {
      bits |= 1 << player.id;
    }
    return bits;
  }
  const unpackPlayers = (bits) => new Set(players.filter((player) => (bits >> player.id) & 1));

  // ---------- The ball ----------
  function packBall() {
    return [...packVector(ball.translation()), ...packVector(ball.linvel()), ...packVector(ball.angvel())];
  }
  function loadBall(packed) {
    ball.setTranslation(unpackVector(packed), true);
    ball.setLinvel(unpackVector(packed.slice(3)), true);
    ball.setAngvel(unpackVector(packed.slice(6)), true);
  }

  // Set while it's dangerous
  function packHot(hot) {
    if (!hot) {
      return 0;
    }
    return [hot.by.id, round2(hot.t), round2(hot.age), packPlayers(hot.hit), hot.toss ? 1 : 0];
  }
  function unpackHot(packed) {
    if (!packed) {
      return null;
    }
    const [by, t, age, hit, toss] = packed;
    return { by: unpackPlayer(by), t, age, hit: unpackPlayers(hit), toss: !!toss };
  }

  // The coach's punt
  function packLob(lob) {
    if (!lob) {
      return 0;
    }
    return [round3(lob.x), round3(lob.z), round3(lob.vx), round3(lob.vz), round3(lob.t), lob.by];
  }
  function unpackLob(packed) {
    if (!packed) {
      return null;
    }
    const [x, z, vx, vz, t, by] = packed;
    return { x, z, vx, vz, t, by };
  }

  // ---------- Other things on the court ----------
  const packShot = (shot) => [
    round2(shot.x),
    round2(shot.z),
    round3(shot.dx),
    round3(shot.dz),
    round3(shot.life),
    shot.by.id,
  ];
  const unpackShot = ([x, z, dx, dz, life, by]) => ({
    x,
    y: 1.05,
    z,
    dx,
    dz,
    life,
    by: unpackPlayer(by),
  });

  const packItem = (item) => [
    item.id,
    round2(item.x),
    round2(item.z),
    item.ammo,
    round2(item.t),
    round2(item.sx),
    round2(item.sy),
    round2(item.sz),
    ON_COURT.indexOf(item.kind),
  ];
  const unpackItem = ([id, x, z, ammo, t, sx, sy, sz, kind]) => ({
    id,
    x,
    z,
    ammo,
    t,
    sx,
    sy,
    sz,
    kind: ON_COURT[kind],
  });

  function packPrank(prank) {
    if (!prank) {
      return 0;
    }
    return [
      prank.kind,
      round3(prank.x),
      round3(prank.z),
      round3(prank.vx),
      round3(prank.vz),
      round2(prank.sx),
      round2(prank.sz),
      round3(prank.t),
      prank.by,
      prank.has,
    ];
  }
  function unpackPrank(packed) {
    if (!packed) {
      return null;
    }
    const [kind, x, z, vx, vz, sx, sz, t, by, has] = packed;
    return { kind, x, z, vx, vz, sx, sz, t, by, has };
  }

  const packFan = (fan) => [
    fan.team,
    fan.k,
    fan.by,
    fan.now,
    round3(fan.x),
    round3(fan.z),
    round3(fan.vx),
    round3(fan.vz),
    fan.sx,
    round3(fan.t),
    round2(fan.kick),
    round2(fan.bump),
  ];
  const unpackFan = ([team, k, by, now, x, z, vx, vz, sx, t, kick, bump]) => ({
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
  });

  const packTwist = (twist) => [TWIST_IDS.indexOf(twist.id), twist.team];
  const unpackTwist = ([id, team]) => ({ id: TWIST_IDS[id], team });

  // ---------- Parts of a player ----------
  function packFlags(player) {
    const { input, was } = player;
    const answers = {
      human: player.human,
      wasDodge: was.dodge,
      wasKick: was.kick,
      wasFire: was.fire,
      kick: input.kick,
      fire: input.fire,
      dodge: input.dodge,
      drop: input.drop,
      aimed: input.to !== undefined,
      measured: input.pow !== undefined,
    };
    let bits = (ITEM_IDS.indexOf(player.item) + 1) << ITEM_SHIFT;
    for (const name in FLAG) {
      if (answers[name]) {
        bits |= FLAG[name];
      }
    }
    return bits;
  }
  // aim is where they're pointing now. player.to lags behind it while they're frozen by a hit
  function loadFlags(player, bits, stickX, stickZ, aim) {
    const has = (flag) => !!(bits & flag);
    player.human = has(FLAG.human);
    player.item = ITEM_IDS[(bits >> ITEM_SHIFT) - 1] || null;
    player.was = {
      kick: has(FLAG.wasKick),
      fire: has(FLAG.wasFire),
      dodge: has(FLAG.wasDodge),
    };
    player.input = {
      x: stickX,
      z: stickZ,
      kick: has(FLAG.kick),
      fire: has(FLAG.fire),
      dodge: has(FLAG.dodge),
      drop: has(FLAG.drop),
    };
    if (player.input.dodge) {
      player.input.way = player.way;
    }
    if (has(FLAG.aimed)) {
      player.input.to = aim[0];
    }
    if (has(FLAG.measured)) {
      player.input.pow = aim[1];
    }
  }
  function packKickAim({ to, pow }) {
    if (to === undefined && pow === undefined) {
      return 0;
    }
    return [round3(to || 0), round3(pow || 0)];
  }

  // Only someone on the floor can be at an angle, or spinning
  function packTumble(player) {
    if (player.state !== 'down') {
      return 0;
    }
    const { x, y, z, w } = player.body.rotation();
    return [round3(x), round3(y), round3(z), round3(w), ...packVector(player.body.angvel())];
  }
  function loadTumble(player, packed) {
    if (!packed) {
      player.body.setRotation(UPRIGHT, true);
      player.body.setAngvel(ZERO, true);
      return;
    }
    const [x, y, z, w, ...spin] = packed;
    player.body.setRotation({ x, y, z, w }, true);
    player.body.setAngvel(unpackVector(spin), true);
  }

  // The move they're in the middle of
  function packMove(move) {
    if (!move) {
      return 0;
    }
    return [
      MOVES.indexOf(move.kind),
      round3(move.t),
      move.dur,
      (move.landed ? 1 : 0) | (move.header ? 2 : 0),
      packPlayers(move.hits),
      round3(move.n),
    ];
  }
  function unpackMove(packed) {
    if (!packed) {
      return null;
    }
    const [kind, t, dur, bits, hits, n] = packed;
    return {
      kind: MOVES[kind],
      t,
      dur,
      landed: !!(bits & 1),
      header: !!(bits & 2),
      hits: unpackPlayers(hits),
      n,
    };
  }

  // The cowboy's aimed shot
  function packAim(aim) {
    if (!aim) {
      return 0;
    }
    return [packPlayer(aim.v), round3(aim.t), round3(aim.a), round3(aim.b), round3(aim.u), round3(aim.h)];
  }
  function unpackAim(packed) {
    if (!packed) {
      return null;
    }
    const [victim, t, a, b, u, h] = packed;
    return { v: unpackPlayer(victim), t, a, b, u, h, zone: 'miss' };
  }
  // Worked out again instead of sent, once everyone is loaded
  function findZone(aim) {
    const cantBeHit = !aim.v || aim.v.state === 'down' || aim.v.inv > 0;
    aim.zone = cantBeHit ? 'miss' : zoneAt(aim.u, aim.h);
  }

  // Where they'll fly when a hit lets go of them
  const packLaunch = (launch) => (launch ? [...packVector(launch.lin), ...packVector(launch.ang)] : 0);
  const unpackLaunch = (packed) =>
    packed ? { lin: unpackVector(packed), ang: unpackVector(packed.slice(3)) } : null;

  const packPress = (press) => (press ? [BUTTONS.indexOf(press.b), round2(press.t)] : 0);
  const unpackPress = (packed) => (packed ? { b: BUTTONS[packed[0]], t: packed[1] } : null);

  // ---------- A player ----------
  const savePlayer = (player) => [
    STATES.indexOf(player.state),
    packFlags(player),
    GAITS.indexOf(player.force),
    player.ammo,
    player.aims,
    round2(player.input.x),
    round2(player.input.z),
    round3(wrap(player.face)),
    round3(player.sprint),
    packVector(at(player)),
    packVector(player.body.linvel()),
    NUMBERS.map((name) => round3(player[name])),
    packPress(player.buf),
    packTumble(player),
    packMove(player.act),
    packAim(player.aim),
    packLaunch(player.launch),
    STATS.map((name) => player.stats[name]),
    packKickAim(player.input),
  ];

  function loadPlayer(player, packed) {
    const [state, flags, force, ammo, aims, stickX, stickZ, face, sprint, ...rest] = packed;
    const [position, velocity, numbers, press, tumble, move, aim, launch, stats, kickAim] = rest;
    const isDown = STATES[state] === 'down';
    if (isDown !== (player.state === 'down')) {
      player.body.lockRotations(!isDown, true);
      player.col.setFriction(isDown ? 0.7 : 0);
    }
    player.state = STATES[state];
    player.force = GAITS[force];
    player.ammo = ammo;
    player.aims = aims;
    player.face = face;
    player.sprint = sprint;
    player.body.setTranslation(unpackVector(position), true);
    player.body.setLinvel(unpackVector(velocity), true);
    NUMBERS.forEach((name, i) => {
      player[name] = numbers[i];
    });
    STATS.forEach((name, i) => {
      player.stats[name] = stats[i];
    });
    player.col.setSensor(player.off > 0);
    loadFlags(player, flags, stickX, stickZ, kickAim);
    loadTumble(player, tumble);
    player.buf = unpackPress(press);
    player.act = unpackMove(move);
    player.aim = unpackAim(aim);
    player.launch = unpackLaunch(launch);
  }

  // ---------- Everything ----------
  // The numbers are positions in the list, which load reads
  function save() {
    return [
      /*  0 */ sim.tick,
      /*  1 */ PHASES.indexOf(sim.phase),
      /*  2 */ round2(sim.timer),
      /*  3 */ sim.score[0],
      /*  4 */ sim.score[1],
      /*  5 */ packPlayer(sim.owner),
      /*  6 */ packPlayer(sim.lastTouch),
      /*  7 */ sim.rng,
      /*  8 */ sim.first,
      /*  9 */ round2(sim.itemT),
      /* 10 */ sim.itemId,
      /* 11 */ packHot(sim.hot),
      /* 12 */ sim.shots.map(packShot),
      /* 13 */ sim.items.map(packItem),
      /* 14 */ packBall(),
      /* 15 */ players.map(savePlayer),
      /* 16 */ sim.rounds,
      /* 17 */ sim.twists.map(packTwist),
      /* 18 */ sim.choices.map((id) => TWIST_IDS.indexOf(id)),
      /* 19 */ round2(sim.idle),
      /* 20 */ round2(sim.prankT),
      /* 21 */ packPrank(sim.prank),
      /* 22 */ sim.fans.map(packFan),
      /* 23 */ packLob(sim.lob),
    ];
  }

  function load(saved) {
    sim.tick = saved[0];
    sim.phase = PHASES[saved[1]];
    sim.timer = saved[2];
    sim.score = [saved[3], saved[4]];
    sim.owner = unpackPlayer(saved[5]);
    sim.lastTouch = unpackPlayer(saved[6]);
    sim.rng = saved[7];
    sim.first = saved[8];
    sim.itemT = saved[9];
    sim.itemId = saved[10];
    sim.hot = unpackHot(saved[11]);
    sim.shots = saved[12].map(unpackShot);
    sim.items = saved[13].map(unpackItem);
    sim.rounds = [...saved[16]];
    sim.twists = saved[17].map(unpackTwist);
    sim.choices = saved[18].map((id) => TWIST_IDS[id]);
    sim.idle = saved[19];
    sim.prankT = saved[20];
    sim.prank = unpackPrank(saved[21]);
    sim.fans = saved[22].map(unpackFan);
    sim.lob = unpackLob(saved[23]);

    applyTwists(); // they change the size of the ball and the goals
    loadBall(saved[14]);
    players.forEach((player, i) => loadPlayer(player, saved[15][i]));
    for (const { aim } of players) {
      if (aim) {
        findZone(aim);
      }
    }
  }

  return { save, load };
}
