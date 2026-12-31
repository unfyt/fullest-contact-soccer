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
//
// Every player, person or bot, is driven by the same input:
//   x, z    the stick. Its length sets the gait
//   kick    held or not. The kick goes off when it's let go
//   to      where that's aimed. Without it, the way the stick points
//   pow     how hard, 0 to 1
//   fire    held or not
//   dodge   held or not, and way is its direction
//   drop    holding their character's icon, to throw it away
//   vote    which twist they picked, 1 to 3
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
    remote: false, // someone else is the host, so decisions that must happen once aren't made here
    practice: false,
    script: null, // in practice, what the others do. They stand still without one
    tick: 0,
    rng: 1, // where rnd has got to
    events: [], // what just happened, for the view
    shots: [], // the cowboy's bullets
    lob: null, // the coach's punt, while it's in the air
    fans: [], // the coach's fans
    prank: null, // what the crowd has sent, and how long until the next one
    prankT: PRANK.first,
  };

  // ---------- Small things every file needs ----------
  // Seeded, and part of the saved state, so a guest replaying the same moment gets the same bounce
  function rnd() {
    sim.rng = (sim.rng + 0x6d2b79f5) | 0;
    let t = sim.rng;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Tell the view something happened, and where
  const emit = (type, { x, y, z }, extra) => sim.events.push({ type, x, y, z, ...extra });
  const at = (player) => player.body.translation();
  // Move at this speed along the floor, still falling or rising as before
  const go = (player, x, z) => player.body.setLinvel({ x, y: player.body.linvel().y, z }, true);
  // How far apart two things are along the floor
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const attack = (team) => (team === 0 ? -1 : 1); // team 0 attacks toward -z
  const mateOf = (player) => players.find((other) => other.team === player.team && other !== player);
  // Is a house rule on for this team? Without a team: is it on for everyone?
  const on = (id, team = -1) =>
    sim.twists.some((twist) => twist.id === id && (twist.team === team || twist.team < 0));

  // What the files lend each other. Each adds its own, so one made earlier has to ask for a later one's as
  // kit.name() when it needs it. Walls, ball, then players: the physics depends on the order they're made in
  const kit = { rnd, emit, at, go, flat, attack, mateOf, on };
  Object.assign(kit, createArena(sim, R, kit));
  Object.assign(kit, createBall(sim, R, kit));
  Object.assign(kit, createItems(sim, kit));
  Object.assign(kit, createPlayers(sim, R, kit));
  Object.assign(kit, createCrowd(sim, kit));
  Object.assign(kit, createMatch(sim, kit));
  const think = createBots(sim, kit);
  const { ball } = sim;
  const reversed = players.slice().reverse();

  // ---------- One tick ----------
  function step() {
    kit.setBounce();
    castPeople();
    if (!sim.remote) {
      kit.updateMatch();
    }
    const live = sim.phase === 'play' || sim.phase === 'goal';
    movePlayers(live);
    if (live) {
      moveEverythingElse();
    }
    moveBall();
    world.step();
    checkBall();
  }

  // In free play and lessons, people are always one character
  function castPeople() {
    for (const player of players) {
      const character = kit.cast(player);
      if (character) {
        player.item = character;
        player.ammo = ITEMS[character].ammo;
        player.roll = 0;
      }
    }
  }

  function movePlayers(live) {
    // Swap who goes first each tick, so neither team gets to react to fresher information
    const order = sim.tick % 2 ? players : reversed;
    sim.tick++;
    for (const player of order) {
      if (player.human) {
        player.force = null;
      } else if (live && !sim.remote) {
        think(player);
      }
      if (!live) {
        player.input = { x: 0, z: 0 };
      }
      kit.updatePlayer(player);
    }
  }

  function moveEverythingElse() {
    kit.updateShots();
    if (sim.remote) {
      // The host says who picks things up. Here they only get older, which is what lands them
      for (const item of sim.items) {
        item.t += STEP;
      }
    } else {
      kit.updateItems();
    }
    kit.updateCrowd();
    kit.updateFans();
  }

  function moveBall() {
    if (sim.phase !== 'play') {
      sim.hot = null;
      return;
    }
    kit.updateBall();
    if (!sim.remote) {
      kit.unstick();
    }
  }

  // Back to the middle if it got out, and is it a goal?
  function checkBall() {
    const position = ball.translation();
    if (kit.outside(position)) {
      kit.spot(2, 0);
    }
    if (!sim.remote && sim.phase === 'play' && kit.inGoal(position)) {
      kit.goal(position);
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
