// Plays every tutorial step the way a person would, to prove each one can be finished, and that doing nothing doesn't pass.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { ITEM_IDS } from '../sim/items.js';
import { LESSONS, LESSON_IDS, createLesson } from '../sim/lessons.js';
await RAPIER.init();

const tap = (t, every = 30) => t % every < 3;
// How to do each step. s has the players, t counts ticks. go(): run at something, at a jog (0.7) or a sprint (1)
const go = (s, q, m = 0.7) => { const a = s.me.body.translation(), dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d * m, z: dz / d * m, d }; };
const at = p => p.body.translation();
const near = (range, m) => (s, t) => { const g = go(s, at(s.foe), m); return { ...g, fire: g.d < range && tap(t, 12) }; };
const flickWhen = when => (s, t) => ({ x: 0, z: 0, dodge: when(s) && t % 4 < 2, way: Math.PI / 2 });
const lunging = s => s.foe.act && ['punch', 'dive'].includes(s.foe.act.kind) && Math.hypot(at(s.foe).x - at(s.me).x, at(s.foe).z - at(s.me).z) < 3.2;
const DO = {
  ball: [(s, t, run) => go(s, run.spot ?? at(s.me)), (s, t, run) => go(s, run.spot ?? at(s.me), 1), (s, t) => ({ x: 0, z: -0.6, kick: t > 10 && tap(t) }), (s, t) => ({ x: 0, z: 0, kick: tap(t) }), (s, t) => ({ x: 0, z: -0.7, kick: t > 10 && tap(t) })],
  fight: [near(2.4), near(2.4), near(4, 1), (s, t) => { const b = s.sim.ball.translation(), g = s.sim.owner === s.foe ? go(s, at(s.foe)) : go(s, b); return { ...g, fire: s.sim.owner === s.foe && g.d < 2.4 && tap(t, 12) }; }],
  dodge: [(s, t) => ({ x: 0, z: 0, dodge: t > 20 && t < 23, way: 1 }), (s, t) => ({ x: 0, z: -1, dodge: t % 60 > 40 && t % 60 < 43, way: 1 }), flickWhen(lunging), flickWhen(lunging)],
  luchador: [(s, t) => ({ x: 0, z: 0, fire: s.foe.tell > 0 && s.foe.tell < 0.15 }), near(3.5), (s, t) => { const g = s.me.act?.kind === 'carry' ? { x: 0, z: -0.6, d: 0 } : go(s, at(s.foe)); return { ...g, fire: g.d < 3.5 && tap(t) }; }, near(5.5, 1)],
  gun: [(s, t) => ({ x: 0, z: 0, fire: s.me.state !== 'aim' ? tap(t) : s.me.aim.t < 0.4 || s.me.aim.zone === 'miss' }), near(12), near(4, 1)],
  magician: [(s, t) => ({ x: 0, z: 0, fire: t % 200 < 3, dodge: s.me.act?.kind === 'levitate' && s.me.act.t < 1.8 && t % 4 < 2, way: Math.PI }), near(12), near(4, 1)],
};
assert.deepEqual(Object.keys(DO), LESSON_IDS, 'every lesson needs a way to be played here');

function play(id, input, seconds, stopAt = Infinity) {
  const sim = createSim(RAPIER); sim.players[0].human = true; sim.practice = true; sim.newMatch(); sim.tune.cast = ITEM_IDS.indexOf(LESSONS[id].cast) + 1;
  const [me, mate, foe] = sim.players, s = { sim, me, mate, foe }, run = createLesson(sim, id), log = []; let t = 0, was = 0;
  for (let i = 0; i < seconds * 60 && !run.done && run.step < stopAt; i++) {
    if (run.step !== was) { log.push(+(t / 60).toFixed(1)); was = run.step; t = 0; }
    me.input = run.won > 0 ? { x: 0, z: 0 } : { x: 0, z: 0, ...input(s, t++, run) }; sim.step(); run.tick(sim.events.splice(0));
  }
  return { run, log };
}
for (const id of LESSON_IDS) {
  assert.equal(DO[id].length, LESSONS[id].steps.length, `${id} has a step nobody plays here`);
  const { run, log } = play(id, (s, t, r) => DO[id][r.step](s, t, r), 25 * DO[id].length);
  assert(run.done, `${id}: step ${run.step + 1} can't be finished: "${JSON.stringify(run.steps[run.step].say)}" (earlier steps took ${log.join(', ')} s)`);
  assert.equal(play(id, () => ({}), 6).run.step, 0, `${id}: standing still should not pass the first step`);
}
{ // Skipping goes all the way through
  const sim = createSim(RAPIER); sim.players[0].human = true; sim.practice = true; sim.newMatch(); const run = createLesson(sim, 'ball'); for (let i = 0; i < 9; i++) run.skip(); assert(run.done);
}
console.log(`lessons ok: ${LESSON_IDS.length} lessons, ${Object.values(LESSONS).reduce((n, l) => n + l.steps.length, 0)} steps, all doable`);
