// Plays every character's moves from set positions, against someone who stands there, hits back, dodges or
// mashes. Bot matches don't get round to all of them. Used by the fingerprint (did anything change?) and
// moves.test.js (does everything work?).
import { ITEM_IDS } from '../sim/items.js';

// The same "random" numbers every time
export const seeded = (t) => () => {
  t = (t + 0x6d2b79f5) | 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};

const WAYS = {
  still: { x: 0, z: 0 },
  jog: { x: 0, z: -0.7 },
  sprint: { x: 0, z: -1 },
  ball: { x: 0, z: -0.7 },
};
const THEM = {
  stands: () => ({}),
  hits: (i) => ({ z: 0.7, fire: i % 30 > 4 && i % 30 < 8 }),
  dodges: (i) => ({ dodge: i > 13 && i < 17, way: Math.PI / 2 }),
  mashes: (i) => ({ kick: i % 6 < 3 }),
};
export const CASES = [null, ...ITEM_IDS].flatMap((item) =>
  Object.keys(WAYS).flatMap((way) => Object.keys(THEM).map((them) => ({ item, way, them }))),
);

// see(sim, case, tick) is called after every tick. Math.random should be seeded first, if the result has to
// repeat
export function playMoves(newSim, see, cases = CASES) {
  for (const c of cases) {
    const s = newSim();
    s.newMatch();
    s.rng = 7;
    for (const p of s.players) {
      p.human = true;
    }
    while (s.phase !== 'play') {
      s.step();
    }
    const [me, , foe] = s.players;
    const put = (i, x, z) => s.players[i].body.setTranslation({ x, y: 0.9, z }, true);
    put(0, 0, 4);
    put(2, 0, c.way === 'sprint' ? 0.8 : 1.6);
    put(1, -3, -3);
    put(3, 9, -14);
    s.itemT = s.prankT = 999;
    s.events.length = 0;
    me.item = c.item;
    me.ammo = c.item ? 3 : 0;
    me.face = Math.PI;
    foe.face = 0;
    if (c.way === 'sprint') {
      me.sprint = 1;
    }
    if (c.way === 'ball') {
      s.owner = me;
    }
    s.ball.setTranslation(c.way === 'ball' ? { x: 0, y: 0.42, z: 3 } : { x: 0.3, y: 0.42, z: -1 }, true);
    s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 150; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      // Fire, then flick, then Fire again, for the moves that need a second press
      me.input = { ...WAYS[c.way], fire: i < 3 || (i > 90 && i < 93), dodge: i > 60 && i < 63, way: Math.PI };
      foe.input = { x: 0, z: 0, ...THEM[c.them](i) };
      s.step();
      see(s, c, i);
      s.events.length = 0;
    }
  }
}
