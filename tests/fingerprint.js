// For refactoring: prints a hash of how some seeded matches play out, and one of every character's moves. Run
// it before and after. If a change wasn't meant to affect play, the hashes must not move. If it was, they
// will, and that's fine.
import { createHash } from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { ITEMS, ITEM_IDS } from '../sim/items.js';
import { seeded } from './random.js';
import { playMoves } from './script.js';
await RAPIER.init();

const newSim = () => createSim(RAPIER);
const MATCH = 3 * 60 * 60; // ticks

for (const seed of [1, 2, 3]) {
  printMatch(seed, { hasEveryone: false });
}
printMatch(4, { hasEveryone: true });
printMoves();

// ---------- What gets hashed ----------
function createRecorder() {
  const hash = createHash('sha256');
  const add = (value) => hash.update(JSON.stringify(value));
  return {
    result: () => hash.digest('hex').slice(0, 16),
    addBasics(sim) {
      const loot = sim.items.map((item) => [item.x, item.z, item.t, item.ammo]);
      const { ball } = sim;
      add([sim.phase, sim.score, sim.rng, sim.owner?.id, ball.translation(), ball.linvel(), loot]);
      for (const player of sim.players) {
        const { state, ammo, face, sprint, cdFire, body } = player;
        add([state, ammo, face, sprint, cdFire, body.translation(), body.linvel()]);
      }
      for (const { type, x, z, by, victim, kind, power } of sim.events) {
        add([type, x, z, by, victim, kind, power]);
      }
    },
    // The rest of what a move can change
    addDetails(sim) {
      const hot = sim.hot && [sim.hot.by.id, sim.hot.t, sim.hot.toss];
      add([sim.fans, sim.lob, sim.prank, sim.lastTouch?.id, hot]);
      for (const player of sim.players) {
        const { act } = player;
        add([
          player.item,
          act && [act.kind, act.n, act.t, !!act.landed],
          player.slow,
          player.noGrab,
          player.inv,
          player.miss,
          player.wind,
          player.hp,
          player.stats,
          player.force,
          sim.label(player, 'fire'),
          sim.label(player, 'kick'),
          sim.wantsFlick(player),
          player.buf,
        ]);
      }
    },
  };
}

// ---------- Bots against bots ----------
// hasEveryone: all four are always some character, so bots use everything they know
function printMatch(seed, { hasEveryone }) {
  Math.random = seeded(seed);
  const sim = newSim();
  const recorder = createRecorder();
  const goals = [0, 0];
  sim.newMatch();
  for (let tick = 0; tick < MATCH; tick++) {
    if (hasEveryone && tick % 240 === 0) {
      giveCharacters(sim, tick / 240);
    }
    sim.step();
    recorder.addBasics(sim);
    if (hasEveryone) {
      recorder.addDetails(sim);
    }
    for (const event of sim.events.splice(0)) {
      if (event.type === 'goal') {
        goals[event.team]++;
      }
    }
    if (sim.phase === 'over') {
      sim.newMatch();
    }
  }
  console.log(`match ${seed}: ${recorder.result()}, goals ${goals.join('-')}`);
}

function giveCharacters(sim, turn) {
  sim.players.forEach((player, i) => {
    if (!player.item && player.state === 'up') {
      player.item = ITEM_IDS[(i + turn) % ITEM_IDS.length];
      player.ammo = ITEMS[player.item].ammo;
    }
  });
}

// ---------- Every move ----------
function printMoves() {
  Math.random = seeded(9);
  const recorder = createRecorder();
  const kinds = new Set();
  playMoves(newSim, (sim) => {
    recorder.addBasics(sim);
    recorder.addDetails(sim);
    for (const { act } of sim.players) {
      if (act) {
        kinds.add(act.kind);
      }
    }
  });
  const names = [...kinds].sort().join(' ');
  console.log(`moves: ${recorder.result()}, ${kinds.size} kinds: ${names}`);
}
