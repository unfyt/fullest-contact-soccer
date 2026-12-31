// For refactoring: prints a hash of how some seeded matches play out, and one of every character's moves. Run
// it before and after. If a change wasn't meant to affect play, the hashes must not move. If it was, they
// will, and that's fine.
import { createHash } from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { ITEMS, ITEM_IDS } from '../sim/items.js';
import { playMoves, seeded } from './script.js';
await RAPIER.init();

const recorder = () => {
  const hash = createHash('sha256');
  const add = (v) => hash.update(JSON.stringify(v));
  return {
    end: () => hash.digest('hex').slice(0, 16),
    see(s) {
      add([
        s.phase,
        s.score,
        s.rng,
        s.owner?.id,
        s.ball.translation(),
        s.ball.linvel(),
        s.items.map((o) => [o.x, o.z, o.t, o.ammo]),
      ]);
      for (const p of s.players) {
        add([p.state, p.ammo, p.face, p.sprint, p.cdFire, p.body.translation(), p.body.linvel()]);
      }
      for (const e of s.events) {
        add([e.type, e.x, e.z, e.by, e.victim, e.kind, e.power]);
      }
    },
    more(s) {
      // the rest of what a move can change
      add([s.fans, s.lob, s.prank, s.lastTouch?.id, s.hot && [s.hot.by.id, s.hot.t, s.hot.toss]]);
      for (const p of s.players) {
        add([
          p.item,
          p.act && [p.act.kind, p.act.n, p.act.t, !!p.act.landed],
          p.slow,
          p.noGrab,
          p.inv,
          p.miss,
          p.wind,
          p.hp,
          p.stats,
          p.force,
          s.label(p, 'fire'),
          s.label(p, 'kick'),
          s.wantsFlick(p),
          p.buf,
        ]);
      }
    },
  };
};
// 4 is played by four characters who never run out for long, so bots use everything they know
for (const seed of [1, 2, 3, 4]) {
  Math.random = seeded(seed);
  const s = createSim(RAPIER);
  const r = recorder();
  const goals = [0, 0];
  s.newMatch();
  for (let i = 0; i < 60 * 180; i++) {
    if (seed === 4 && i % 240 === 0) {
      s.players.forEach((p, k) => {
        if (!p.item && p.state === 'up') {
          p.item = ITEM_IDS[(k + i / 240) % ITEM_IDS.length];
          p.ammo = ITEMS[p.item].ammo;
        }
      });
    }
    s.step();
    r.see(s);
    if (seed === 4) {
      r.more(s);
    }
    for (const e of s.events.splice(0)) {
      if (e.type === 'goal') {
        goals[e.team]++;
      }
    }
    if (s.phase === 'over') {
      s.newMatch();
    }
  }
  console.log(`match ${seed}: ${r.end()}, goals ${goals.join('-')}`);
}
Math.random = seeded(9);
const r = recorder();
const used = new Set();
playMoves(
  () => createSim(RAPIER),
  (s) => {
    r.see(s);
    r.more(s);
    for (const p of s.players) {
      if (p.act) {
        used.add(p.act.kind);
      }
    }
  },
);
console.log(`moves: ${r.end()}, ${used.size} kinds: ${[...used].sort().join(' ')}`);
