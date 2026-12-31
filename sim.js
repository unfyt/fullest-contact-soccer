// Puts the game together and runs it, one tick at a time. It holds what's true right now (sim) and calls the
// files that know the rules:
//   sim/arena.js       the walls and goals
//   sim/ball.js        the ball
//   sim/player.js      what everyone can do
//   sim/characters/    what each character changes
//   sim/items.js       crates, and picking characters up
//   sim/crowd.js       what the crowd throws in
//   sim/match.js       kickoffs, goals and rounds
//   sim/bots.js        what bots press
//   sim/snapshot.js    save and load
// No rendering, no DOM: the same files run in Node for tests.
// Every player, human or bot, is driven by the same input: {x, z, kick, to, pow, fire, dodge, way}. Stick
// length sets the gait. way is the direction of a dodge.
// Kick goes off when it's let go: to is where it's aimed (without it, the way the stick points) and pow how
// hard, 0 to 1.
import { DEFAULTS, G, STEP } from './sim/rules.js';
import { createArena } from './sim/arena.js';
import { createBall } from './sim/ball.js';
import { ITEMS, createItems } from './sim/items.js';
import { createPlayers } from './sim/player.js';
import { PRANK, createCrowd } from './sim/crowd.js';
import { createMatch } from './sim/match.js';
import { createBots } from './sim/bots.js';
import { createSnapshot } from './sim/snapshot.js';
export { PITCH, DEFAULTS, BALL_R, STEP, JOG } from './sim/rules.js';

export function createSim(R, tune = { ...DEFAULTS }) {
  const world = new R.World({ x: 0, y: -G, z: 0 });
  const players = [];
  world.timestep = STEP;
  // Everything true right now. The files below add the parts they look after, and all of it that matters is
  // in sim/snapshot.js
  const sim = {
    world,
    players,
    tune,
    remote: false,
    practice: false,
    script: null, // script: in practice, what the others do. They stand still without one
    tick: 0,
    rng: 1,
    events: [],
    shots: [],
    lob: null,
    fans: [],
    prank: null,
    prankT: PRANK.first,
  };
  // Seeded, and part of the saved state, so a guest replaying the same moment gets the same bounce
  const rnd = () => {
    let t = (sim.rng = (sim.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const emit = (type, p, extra) => sim.events.push({ type, x: p.x, y: p.y, z: p.z, ...extra });
  const attack = (team) => (team === 0 ? -1 : 1); // team 0 attacks toward -z
  const at = (p) => p.body.translation();
  const mateOf = (p) => players.find((v) => v.team === p.team && v !== p);
  // does it affect this team? Without one: is it shared?
  const on = (id, team = -1) => sim.twists.some((t) => t.id === id && (t.team === team || t.team < 0));
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const go = (p, x, z) => p.body.setLinvel({ x, y: p.body.linvel().y, z }, true);
  // What the files lend each other. Each adds its own, so one made earlier has to ask for a later one's as
  // kit.name() when it needs it
  const kit = { rnd, emit, attack, at, mateOf, on, flat, go };
  // Walls, ball, then players: the physics depends on the order they're made in
  Object.assign(kit, createArena(sim, R, kit));
  Object.assign(kit, createBall(sim, R, kit));
  Object.assign(kit, createItems(sim, kit));
  Object.assign(kit, createPlayers(sim, R, kit));
  Object.assign(kit, createCrowd(sim, kit));
  Object.assign(kit, createMatch(sim, kit));
  const { ball } = sim;
  const {
    cast,
    setBounce,
    inGoal,
    outside,
    spot,
    updateBall,
    unstick,
    updateItems,
    updatePlayer,
    updateShots,
    updateFans,
    updateCrowd,
    updateMatch,
    goal,
  } = kit;
  const think = createBots(sim, kit);
  const reversed = players.slice().reverse();

  function step() {
    setBounce();
    for (const p of players) {
      const c = cast(p);
      if (c) {
        p.item = c;
        p.ammo = ITEMS[c].ammo;
        p.roll = 0;
      }
    }
    if (!sim.remote) {
      updateMatch();
    }
    const live = sim.phase === 'play' || sim.phase === 'goal';
    // Swap who goes first each tick, so neither team gets to react to fresher information
    for (const p of sim.tick++ % 2 ? players : reversed) {
      if (p.human) {
        p.force = null;
      } else if (live && !sim.remote) {
        think(p);
      }
      if (!live) {
        p.input = { x: 0, z: 0 };
      }
      updatePlayer(p);
    }
    if (live) {
      updateShots();
      if (sim.remote) {
        for (const i of sim.items) {
          i.t += STEP;
        }
      } else {
        updateItems();
      }
      updateCrowd();
      updateFans();
    }
    if (sim.phase === 'play') {
      updateBall();
      if (!sim.remote) {
        unstick();
      }
    } else {
      sim.hot = null;
    }
    world.step();

    const b = ball.translation();
    if (outside(b)) {
      spot(2, 0);
    }
    if (!sim.remote && sim.phase === 'play' && inGoal(b)) {
      goal(b);
    }
  }

  Object.assign(sim, createSnapshot(sim, kit), {
    step,
    kickoff: kit.kickoff,
    newMatch: kit.newMatch,
    send: kit.send,
  });
  kit.applyTwists();
  kit.kickoff();
  return sim;
}
