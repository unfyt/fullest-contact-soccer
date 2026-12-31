// Plays every step of the tutorial the way a person would, to prove each one can be finished, and that doing
// nothing doesn't pass.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { STEPS, createLesson } from '../sim/lessons.js';
await RAPIER.init();

const tap = (t, every = 30) => t % every < 3;
// How to do each step. s has the players, t counts ticks. go(): run at something, at a jog (0.7) or a sprint
// (1)
const go = (s, q, m = 0.7) => {
  const a = s.me.body.translation();
  const dx = q.x - a.x;
  const dz = q.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: (dx / d) * m, z: (dz / d) * m, d };
};
const at = (p) => p.body.translation();
const near = (range, m) => (s, t) => {
  const g = go(s, at(s.foe), m);
  return { ...g, fire: g.d < range && tap(t, 12) };
};
const flickWhen = (when) => (s, t) => ({ x: 0, z: 0, dodge: when(s) && t % 4 < 2, way: Math.PI / 2 });
const lunging = (s) =>
  s.foe.act &&
  ['punch', 'dive'].includes(s.foe.act.kind) &&
  Math.hypot(at(s.foe).x - at(s.me).x, at(s.foe).z - at(s.me).z) < 3.2;
const DO = [
  (s, t, run) => go(s, run.spot ?? at(s.me)),
  (s, t, run) => go(s, run.spot ?? at(s.me), 1),
  (s, t) => ({ x: 0, z: 0, kick: t > 10 && tap(t), to: Math.atan2(-4, -8), pow: 0.1 }),
  (s, t) => ({ x: 0, z: -0.7, kick: t > 10 && tap(t), to: Math.PI, pow: 1 }),
  (s, t) => ({ x: 0, z: 0, kick: t % 80 < 60, to: Math.PI }),
  near(2.4),
  near(4, 1),
  (s, t) => ({ x: 0, z: 0, dodge: t > 20 && t < 23, way: 1 }),
  flickWhen(lunging),
];
assert.equal(DO.length, STEPS.length, 'every step needs a way to be played here');

function play(input, seconds) {
  const sim = createSim(RAPIER);
  sim.players[0].human = true;
  sim.practice = true;
  sim.newMatch();
  const [me, mate, foe] = sim.players;
  const s = { sim, me, mate, foe };
  const run = createLesson(sim);
  const log = [];
  let t = 0;
  let was = 0;
  for (let i = 0; i < seconds * 60 && !run.done; i++) {
    if (run.step !== was) {
      log.push(+(t / 60).toFixed(1));
      was = run.step;
      t = 0;
    }
    me.input = run.won > 0 ? { x: 0, z: 0 } : { x: 0, z: 0, ...input(s, t++, run) };
    sim.step();
    run.tick(sim.events.splice(0));
  }
  return { run, log };
}
const { run, log } = play((s, t, r) => DO[r.step](s, t, r), 25 * STEPS.length);
assert(
  run.done,
  `step ${run.step + 1} can't be finished: "${JSON.stringify(STEPS[run.step].say)}" (earlier steps took ${log.join(', ')} s)`,
);
assert.equal(play(() => ({}), 6).run.step, 0, 'standing still should not pass the first step');
{
  // Skipping goes all the way through
  const sim = createSim(RAPIER);
  sim.players[0].human = true;
  sim.practice = true;
  sim.newMatch();
  const r = createLesson(sim);
  for (let i = 0; i < 20; i++) {
    r.skip();
  }
  assert(r.done);
}
console.log(`tutorial ok: ${STEPS.length} steps, all doable`);
