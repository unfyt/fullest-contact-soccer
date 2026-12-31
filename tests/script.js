// Plays every character's moves from set positions, against someone who stands there, hits back, dodges or
// mashes. Bot matches don't get round to all of them. Used by the fingerprint (did anything change?) and
// moves.test.js (does everything work?).
import { ITEM_IDS } from '../sim/items.js';

// How you're moving when you press Fire
const WAYS = {
  still: { x: 0, z: 0 },
  jog: { x: 0, z: -0.7 },
  sprint: { x: 0, z: -1 },
  ball: { x: 0, z: -0.7 }, // jogging with the ball
};
// What they do about it, on each tick
const REPLIES = {
  stands: () => ({}),
  hits: (tick) => ({ z: 0.7, fire: tick % 30 > 4 && tick % 30 < 8 }),
  dodges: (tick) => ({ dodge: tick > 13 && tick < 17, way: Math.PI / 2 }),
  mashes: (tick) => ({ kick: tick % 6 < 3 }),
};
const LENGTH = 150; // ticks

// Every character, and nobody, in every way, against every reply
const CASES = [null, ...ITEM_IDS].flatMap((item) =>
  Object.keys(WAYS).flatMap((way) => Object.keys(REPLIES).map((reply) => ({ item, way, reply }))),
);

// watch(sim, case, tick) is called after every tick. Seed Math.random first, if the result has to repeat
export function playMoves(newSim, watch) {
  for (const each of CASES) {
    const sim = newSim();
    setUp(sim, each);
    for (let tick = 0; tick < LENGTH; tick++) {
      pressButtons(sim, each, tick);
      sim.step();
      watch(sim, each, tick);
      sim.events.length = 0;
    }
  }
}

function setUp(sim, { item, way }) {
  sim.newMatch();
  sim.rng = 7;
  for (const player of sim.players) {
    player.human = true;
  }
  while (sim.phase !== 'play') {
    sim.step();
  }
  const [me, mate, foe, foesMate] = sim.players;
  const place = (player, x, z) => player.body.setTranslation({ x, y: 0.9, z }, true);
  place(me, 0, 4);
  place(foe, 0, way === 'sprint' ? 0.8 : 1.6);
  place(mate, -3, -3);
  place(foesMate, 9, -14);
  sim.itemT = 999; // no crates, and nothing from the crowd
  sim.prankT = 999;
  sim.events.length = 0;

  me.item = item;
  me.ammo = item ? 3 : 0;
  me.face = Math.PI;
  foe.face = 0;
  if (way === 'sprint') {
    me.sprint = 1;
  }
  if (way === 'ball') {
    sim.owner = me;
  }
  const ballSpot = way === 'ball' ? { x: 0, y: 0.42, z: 3 } : { x: 0.3, y: 0.42, z: -1 };
  sim.ball.setTranslation(ballSpot, true);
  sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
}

// Fire, then flick, then Fire again, for the moves that need a second press
function pressButtons(sim, { way, reply }, tick) {
  for (const player of sim.players) {
    player.input = { x: 0, z: 0 };
  }
  const [me, , foe] = sim.players;
  const fire = tick < 3 || (tick > 90 && tick < 93);
  const dodge = tick > 60 && tick < 63;
  me.input = { ...WAYS[way], fire, dodge, way: Math.PI };
  foe.input = { x: 0, z: 0, ...REPLIES[reply](tick) };
}
