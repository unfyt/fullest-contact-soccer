// The tutorial: running, kicking, fighting and dodging. Characters aren't in it, because finding out is half
// the fun. Each step sets up a situation and waits for you to actually do the thing, so nobody has to read a
// manual. No browser code, so tests/lessons.test.js can play every step and prove it can be finished.
// view/screens/lessons.js draws the card.
//
// A step:
//   say     what to do. [fire], [kick] and [flick] become the button or the key
//   hint    what glows
//   set     where everyone starts, given the stage (below)
//   flick   its kick shows how you flick when you mean it softly or hard
//   foe     makes what an opponent does. Without it they stand still
//   done    true once you've done it, given the stage and what just happened
//
// To add one: a step here, then teach tests/lessons.test.js to do it. Keep it to what you can't play without.
import { HP, JOG, STAND_Y, STEP, ZERO } from './rules.js';

const UP = Math.PI; // facing the goal you attack
const DOWN = 0;
const PRAISE = 1.4; // seconds to enjoy having done a step
const NEVER = 1e6;

// ---------- What the steps are made of ----------
// You're always player 0
const youDid =
  (type, matches = () => true) =>
  (stage, events) =>
    events.some((event) => event.type === type && event.by === 0 && matches(event));

const faceFoe = (gap) => (stage) => {
  stage.put(stage.me, 0, 4, UP);
  stage.put(stage.foe, 0, 4 - gap, DOWN);
};

function withBall(stage) {
  stage.put(stage.me, 0, 4, UP);
  stage.putBall(0, 3, stage.me);
}

// An opponent who keeps tackling you from a run-up, with a clear "!" first
const ATTACK = { runUp: 4.6, warning: 0.6 };
function attacker() {
  let wait = 1.8; // seconds until the next one
  return (stage, foe, input) => {
    const from = foe.body.translation();
    const to = stage.me.body.translation();
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const distance = Math.hypot(dx, dz) || 1;
    const bothReady = foe.state === 'up' && ['up', 'act'].includes(stage.me.state);
    if (!bothReady) {
      wait = 1.4;
      foe.tell = 0;
      return;
    }
    foe.face = Math.atan2(dx, dz);

    // Get into position before winding up
    const tooFar = distance - ATTACK.runUp;
    if (wait > ATTACK.warning && Math.abs(tooFar) > 0.4) {
      const scale = (JOG * Math.sign(tooFar)) / distance;
      input.x = dx * scale;
      input.z = dz * scale;
      if (wait < 0.8) {
        return;
      }
    }
    wait -= STEP;
    foe.tell = wait < ATTACK.warning ? Math.max(0, wait) : 0;
    if (wait <= 0) {
      wait = 2;
      input.fire = true;
      foe.force = 'sprint';
    }
  };
}

// ---------- The steps ----------
export const STEPS = [
  {
    say: {
      touch: 'Put your thumb anywhere on the left and run to the ring.',
      keys: 'Run to the ring with W A S D.',
    },
    hint: 'stick',
    set: (stage) => {
      stage.put(stage.me, 0, 6, UP);
      stage.putRing(-4, 1);
    },
    done: (stage) => stage.reachedRing(),
  },
  {
    say: {
      touch: "Now push past the edge until it clicks. That's a sprint. The ring at your feet is your breath.",
      keys: 'Hold Shift to sprint. The ring at your feet is your breath.',
    },
    hint: 'stick',
    set: (stage) => {
      stage.put(stage.me, -4, 8, UP);
      stage.putRing(3, -7);
      stage.sprinted = false;
    },
    done: (stage) => {
      stage.sprinted ||= stage.me.sprint > 0.5;
      return stage.sprinted && stage.reachedRing();
    },
  },
  {
    say: {
      touch: 'You have the ball. Flick [kick] gently towards your teammate.',
      keys: 'You have the ball. Face your teammate and tap [kick] to pass.',
    },
    hint: 'kick',
    flick: 'soft',
    set: (stage) => {
      withBall(stage);
      stage.put(stage.mate, -4, -4, 0);
    },
    done: youDid('kick', (event) => event.kind === 'pass'),
  },
  {
    say: { touch: 'Score. Flick [kick] hard at the goal.', keys: 'Score. Run at the goal and tap [kick].' },
    hint: 'kick',
    flick: 'hard',
    set: (stage) => {
      stage.put(stage.me, 0, -5, UP);
      stage.putBall(0, -6, stage.me);
    },
    done: (stage, events) => events.some((event) => event.type === 'goal' && event.team === 0),
  },
  {
    say: {
      touch: 'Hold [kick], drag to aim at them, and let go when the arrow turns red. It flattens people.',
      keys: 'Face them, hold [kick], and let go when the arrow turns red. It flattens people.',
    },
    hint: 'kick',
    set: (stage) => {
      withBall(stage);
      stage.put(stage.foe, 0, -4, 0);
    },
    done: youDid('kick', (event) => event.kind === 'cannon'),
  },
  {
    say: 'Now hurt someone. Get close and keep tapping [fire]. Punch, punch, haymaker.',
    hint: 'fire',
    set: faceFoe(2.6),
    done: youDid('hit', (event) => event.kind === 'haymaker'),
  },
  {
    say: 'Sprint at them and tap [fire] just before you get there.',
    hint: 'fire',
    set: faceFoe(11),
    done: youDid('hit', (event) => event.kind === 'tackle'),
  },
  {
    say: {
      touch: 'Flick anywhere with your right thumb to dodge. You go the way you flick.',
      keys: 'Tap a direction twice to dodge that way.',
    },
    set: (stage) => stage.put(stage.me, 0, 4, UP),
    done: (stage, events) =>
      events.some((event) => ['hop', 'step', 'roll'].includes(event.type) && event.by === 0),
  },
  {
    say: 'Here comes a tackle. [flick] as they leap. Hits go straight through you.',
    set: faceFoe(5),
    foe: attacker,
    done: youDid('ole'),
  },
];

// ---------- Running it ----------
// Plays the tutorial on a sim in practice mode. Call tick(events) after every step of the sim. What it gives
// back:
//   step, steps   which one you're on, and all of them
//   won           seconds left to enjoy having done it
//   done          you've finished
//   spot          where the ring is, or null
//   eye           what to keep on screen besides you: 'ball', 'foe' or nothing
export function createLesson(sim) {
  const [me, mate, foe, other] = sim.players;
  const steps = STEPS;
  const run = { step: 0, steps, won: 0, done: false, spot: null, eye: '', tick, skip };

  // What a step can use to set things up
  const stage = {
    sim,
    me,
    mate,
    foe,
    other,
    put(player, x, z, face) {
      player.body.setTranslation({ x, y: STAND_Y, z }, true);
      player.body.setLinvel(ZERO, true);
      player.face = face;
      if (player === foe && run.eye !== 'ball') {
        run.eye = 'foe';
      }
    },
    putBall(x, z, owner = null) {
      sim.ball.setTranslation({ x, y: sim.ballR, z }, true);
      sim.ball.setLinvel(ZERO, true);
      sim.owner = owner;
      sim.lastTouch = owner;
      run.eye = 'ball';
    },
    putRing(x, z) {
      run.spot = { x, z };
    },
    reachedRing() {
      const { x, z } = me.body.translation();
      return Math.hypot(x - run.spot.x, z - run.spot.z) < 1.4;
    },
  };

  function begin() {
    clearTheCourt();
    const step = steps[run.step];
    const foeMove = step.foe?.();
    step.set(stage);
    sim.script = null;
    if (foeMove) {
      sim.script = (player, input) => {
        if (player === foe) {
          foeMove(stage, player, input);
        }
      };
    }
  }

  // Everyone out of the way, and nothing else turning up
  function clearTheCourt() {
    sim.kickoff();
    sim.phase = 'play';
    sim.items = [];
    sim.itemT = NEVER;
    sim.prank = null;
    sim.prankT = NEVER;
    run.spot = null;
    for (const player of sim.players) {
      player.hp = HP;
      player.tell = 0;
    }
    stage.put(mate, -9, 14, UP);
    stage.put(foe, 9, 14, UP);
    stage.put(other, 9, -14, DOWN);
    stage.putBall(9, 11);
    run.eye = '';
  }

  function next() {
    run.won = 0;
    const wasLast = run.step === steps.length - 1;
    if (wasLast) {
      run.done = true;
      sim.script = null;
      return;
    }
    run.step++;
    begin();
  }

  function skip() {
    if (!run.done) {
      next();
    }
  }

  function tick(events) {
    if (run.done) {
      return;
    }
    if (run.won > 0) {
      run.won -= STEP;
      if (run.won <= 0) {
        next();
      }
      return;
    }
    if (steps[run.step].done(stage, events)) {
      run.won = PRAISE;
      sim.script = null;
      run.spot = null;
      return;
    }
    // A goal went in that wasn't the point, so start this step again
    if (sim.phase === 'ready') {
      begin();
    }
  }

  begin();
  return run;
}
