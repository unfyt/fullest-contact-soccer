// The combat and house rules, one at a time, from set positions.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { DAMAGE, HP, PICK_TIME, ROUND } from '../sim/rules.js';
import { TWIST_IDS } from '../sim/twists.js';
await RAPIER.init();

// Two people facing each other, everyone else far away and still
function duel(gap = 1.6) {
  const s = createSim(RAPIER); s.newMatch(); for (const p of s.players) p.human = true;
  while (s.phase !== 'play') s.step();
  const put = (i, x, z) => s.players[i].body.setTranslation({ x, y: 0.9, z }, true);
  put(0, 0, 4); put(2, 0, 4 - gap); put(1, -9, 14); put(3, 9, -14); s.ball.setTranslation({ x: 9, y: 1, z: 13 }, true); s.itemT = 999;
  const [me, , foe] = s.players; me.face = Math.PI; const seen = [];
  const run = (ticks, fire = () => false) => { for (let i = 0; i < ticks; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.fire = fire(i); s.step(); seen.push(...s.events.splice(0)); } };
  return { s, me, foe, seen, run };
}
const mash = i => i % 8 < 3;

{ // Punch, punch, haymaker
  const { foe, me, seen, run } = duel(); run(60, mash);
  assert.deepEqual(seen.filter(e => e.type === 'stun').map(e => e.n), [0, 1], 'two punches should stagger');
  assert.equal(seen.find(e => e.type === 'hit')?.kind, 'haymaker', 'the third should floor them'); assert.equal(foe.state, 'down');
  assert(Math.abs(foe.hp - (HP - DAMAGE.punch.reduce((a, b) => a + b))) < 0.01, `a full combo left ${foe.hp}`); assert.equal(me.stats.hits, 3);
}
{ // One punch alone doesn't floor anyone, and health comes back
  const { foe, seen, run } = duel(); run(30, i => i < 3); assert(!seen.some(e => e.type === 'hit'), 'one punch should only stagger'); const hurt = foe.hp; assert(hurt < HP);
  run(120); assert.equal(foe.hp, hurt, 'health should wait before coming back'); run(240); assert.equal(foe.hp, HP, 'then it should come back');
}
{ // Out of health: the long way down, then back at full
  const { foe, seen, run } = duel(); foe.hp = 5; run(20, i => i < 3); const hit = seen.find(e => e.type === 'hit');
  assert.equal(hit?.kind, 'ko'); assert(foe.t > 2, 'a knockout should last'); run(400); assert.equal(foe.state, 'up'); assert.equal(foe.hp, HP);
}
{ // Swinging at nothing
  const { me, foe, seen, run } = duel(); foe.body.setTranslation({ x: -9, y: 0.9, z: 10 }, true); run(20, i => i < 3); assert(me.slow > 0.2 && me.missT > 0, 'a miss should slow you'); run(200, mash);
  assert(seen.some(e => e.type === 'hit' && e.kind === 'trip' && e.victim === 0), 'three misses in a row should trip you'); assert(me.stats.tripped > 0);
}
{ // The losers pick a twist, it sticks, and the round starts again
  const { s, run } = duel(); s.score = [ROUND, 0]; s.first = 1; s.phase = 'goal'; s.timer = 0; run(2); assert.equal(s.phase, 'pick'); assert.equal(new Set(s.choices).size, 3); const want = s.choices[1];
  for (let i = 0; i < 60; i++) { for (const p of s.players) p.input = { x: 0, z: 0, vote: p.team === 0 ? 1 : 0 }; s.step(); } assert.equal(s.phase, 'pick', "the winners shouldn't get a say");
  s.players[3].input = { x: 0, z: 0, vote: 2 }; s.step(); assert.deepEqual(s.twists, [want]); assert.deepEqual([s.score, s.rounds], [[0, 0], [1, 0]]);
  s.score = [0, ROUND]; s.first = 0; s.phase = 'goal'; s.timer = 0; run(PICK_TIME * 60 + 5); assert.equal(s.twists.length, 2, 'if nobody picks, one is picked for them');
}
{ // All the twists at once, for five minutes
  const s = createSim(RAPIER); s.newMatch(); s.twists = [...TWIST_IDS]; s.load(JSON.parse(JSON.stringify(s.save()))); assert.equal(s.goal.w, 12); let still = 0, worst = 0;
  for (let i = 0; i < 60 * 300; i++) {
    s.step(); s.events.length = 0; if (s.phase === 'over' || s.phase === 'pick') { s.newMatch(); s.twists = [...TWIST_IDS]; s.load(s.save()); }
    for (const p of s.players) { const q = p.body.translation(); assert(Math.abs(q.x) < 12 && Math.abs(q.z) < 21 && q.y > 0 && q.y < 14, `player ${p.id} left the arena`); }
    const v = s.ball.linvel(); still = s.phase === 'play' && Math.hypot(v.x, v.z) < 0.3 ? still + 1 : 0; worst = Math.max(worst, still);
  }
  assert(worst < 600, 'the ball should not get stuck');
}
console.log('combat ok: combo, healing, knockout, whiffs, twists');
