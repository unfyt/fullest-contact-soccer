// Plays every step of the tutorial the way a person would, to prove each one can be finished, and that doing
// nothing doesn't pass.
import assert from 'node:assert/strict';
import { STEPS, createLesson } from '../sim/lessons.js';
import { JOG, SPRINT, UP, newSim, positionOf } from './duel.js';
import { test } from './test.js';

const SECONDS_EACH = 25; // plenty for any step

// ---------- How to do each step ----------
const tapEvery = (ticks, tick) => tick % ticks < 3;
const distanceBetween = (a, b) =>
  Math.hypot(positionOf(a).x - positionOf(b).x, positionOf(a).z - positionOf(b).z);

function runTo(me, spot, speed) {
  const at = positionOf(me);
  const distance = Math.hypot(spot.x - at.x, spot.z - at.z) || 1;
  return { x: ((spot.x - at.x) / distance) * speed, z: ((spot.z - at.z) / distance) * speed };
}
// Run at them, and mash Fire once they're close enough
const attackFrom =
  (range, speed) =>
  ({ me, foe, tick }) => ({
    ...runTo(me, positionOf(foe), speed),
    fire: distanceBetween(me, foe) < range && tapEvery(12, tick),
  });
const isComingAtYou = ({ me, foe }) =>
  ['punch', 'dive'].includes(foe.act?.kind) && distanceBetween(me, foe) < 3.2;

// In the order they're taught. tick: counted from the start of the step
const HOW = [
  ({ me, lesson }) => runTo(me, lesson.spot ?? positionOf(me), JOG),
  ({ me, lesson }) => runTo(me, lesson.spot ?? positionOf(me), SPRINT),
  ({ tick }) => ({ kick: tick > 10 && tapEvery(30, tick), to: Math.atan2(-4, -8), pow: 0.1 }),
  ({ tick }) => ({ z: -JOG, kick: tick > 10 && tapEvery(30, tick), to: UP, pow: 1 }),
  ({ tick }) => ({ kick: tick % 80 < 60, to: UP }),
  attackFrom(2.4, JOG),
  attackFrom(4, SPRINT),
  ({ tick }) => ({ dodge: tick > 20 && tick < 23, way: 1 }),
  (state) => ({ dodge: isComingAtYou(state) && state.tick % 4 < 2, way: Math.PI / 2 }),
];

// ---------- Playing it ----------
function startLesson() {
  const sim = newSim();
  sim.players[0].human = true;
  sim.practice = true;
  sim.newMatch();
  return { sim, lesson: createLesson(sim) };
}

// choose: what to press, from what's going on. Also says how long each finished step took
function play(choose, seconds) {
  const { sim, lesson } = startLesson();
  const [me, , foe] = sim.players;
  const took = [];
  let step = 0;
  let tick = 0;
  for (let i = 0; i < seconds * 60 && !lesson.done; i++) {
    if (lesson.step !== step) {
      took.push((tick / 60).toFixed(1));
      step = lesson.step;
      tick = 0;
    }
    me.input = { x: 0, z: 0 };
    const isCelebrating = lesson.won > 0;
    if (!isCelebrating) {
      Object.assign(me.input, choose({ me, foe, lesson, tick }));
      tick++;
    }
    sim.step();
    lesson.tick(sim.events.splice(0));
  }
  return { lesson, took };
}

test('this file knows how to do every step', () => {
  assert.equal(HOW.length, STEPS.length);
});

test('every step can be finished', () => {
  const { lesson, took } = play((state) => HOW[state.lesson.step](state), SECONDS_EACH * STEPS.length);
  const stuckOn = JSON.stringify(STEPS[lesson.step]?.say);
  assert(
    lesson.done,
    `stuck on step ${lesson.step + 1}, ${stuckOn}. The ones before took ${took.join(', ')} s`,
  );
});

test('standing still does not pass the first one', () => {
  const { lesson } = play(() => ({}), 6);
  assert.equal(lesson.step, 0);
});

test('you can skip all the way through', () => {
  const { lesson } = startLesson();
  for (let i = 0; i < 20; i++) {
    lesson.skip();
  }
  assert(lesson.done);
});
