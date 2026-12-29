// For refactoring: prints a hash of how three seeded bot matches play out. Run it before and after. If a change wasn't
// meant to affect play, the hashes must not move. If it was, they will, and that's fine.
import { createHash } from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
await RAPIER.init();

for (const seed of [1, 2, 3]) {
  let t = seed;
  Math.random = () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  const s = createSim(RAPIER), hash = createHash('sha256'), goals = [0, 0], add = v => hash.update(JSON.stringify(v)); s.newMatch();
  for (let i = 0; i < 60 * 180; i++) {
    s.step();
    add([s.phase, s.score, s.rng, s.owner?.id, s.ball.translation(), s.ball.linvel(), s.items.map(o => [o.x, o.z, o.t, o.ammo])]);
    for (const p of s.players) add([p.state, p.ammo, p.face, p.sprint, p.cdFire, p.body.translation(), p.body.linvel()]);
    for (const e of s.events.splice(0)) { add([e.type, e.x, e.z, e.by, e.victim, e.kind, e.power]); if (e.type === 'goal') goals[e.team]++; }
    if (s.phase === 'over') s.newMatch();
  }
  console.log(`match ${seed}: ${hash.digest('hex').slice(0, 16)}, goals ${goals.join('-')}`);
}
