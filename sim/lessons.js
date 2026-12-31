// The tutorial: running, kicking, fighting and dodging. Characters aren't in it, because finding out is half
// the fun. Each step sets up a situation and waits for you to actually do the thing, so nobody has to read a
// manual. No browser code, so tests/lessons.test.js can play every step and prove it can be finished.
// view/screens/lessons.js draws the card. A step: say (what to do; [fire], [kick] and [flick] become the
// button or the key), hint (what glows), set (where everyone starts), flick (its kick shows how you flick
// when you mean it softly or hard), foe (what an opponent does, otherwise they stand still) and done (true
// once you've done it). To add one: a step here, then teach tests/lessons.test.js to do it. Keep it to what
// you can't play without.
import { HP, JOG, STEP } from './rules.js';

const mine =
  (type, ok = () => true) =>
  (s, events) =>
    events.some((e) => e.type === type && e.by === 0 && ok(e));
const UP = Math.PI;
const facing = (gap) => (s) => {
  s.put(s.me, 0, 4, UP);
  s.put(s.foe, 0, 4 - gap, 0);
};
const withBall = (s) => {
  s.put(s.me, 0, 4, UP);
  s.ball(0, 3, s.me);
};

// An opponent who keeps tackling you from a run-up, with a clear "!" first
function attacker() {
  let t = 1.8;
  return (s, p, inp) => {
    const a = p.body.translation();
    const b = s.me.body.translation();
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const want = 4.6;
    if (p.state !== 'up' || !['up', 'act'].includes(s.me.state)) {
      t = 1.4;
      p.tell = 0;
      return;
    }
    p.face = Math.atan2(dx, dz);
    // get into position before winding up
    if (t > 0.6 && Math.abs(d - want) > 0.4) {
      const k = (JOG * Math.sign(d - want)) / d;
      inp.x = dx * k;
      inp.z = dz * k;
      if (t < 0.8) {
        return;
      }
    }
    t -= STEP;
    p.tell = t < 0.6 ? Math.max(0, t) : 0;
    if (t <= 0) {
      t = 2;
      inp.fire = true;
      p.force = 'sprint';
    }
  };
}

export const STEPS = [
  {
    say: {
      touch: 'Put your thumb anywhere on the left and run to the ring.',
      keys: 'Run to the ring with W A S D.',
    },
    hint: 'stick',
    set: (s) => {
      s.put(s.me, 0, 6, UP);
      s.spot(-4, 1);
    },
    done: (s) => s.reached(),
  },
  {
    say: {
      touch: "Now push past the edge until it clicks. That's a sprint. The ring at your feet is your breath.",
      keys: 'Hold Shift to sprint. The ring at your feet is your breath.',
    },
    hint: 'stick',
    set: (s) => {
      s.put(s.me, -4, 8, UP);
      s.spot(3, -7);
      s.ran = false;
    },
    done: (s) => (s.ran ||= s.me.sprint > 0.5) && s.reached(),
  },
  {
    say: {
      touch: 'You have the ball. Flick [kick] gently towards your teammate.',
      keys: 'You have the ball. Face your teammate and tap [kick] to pass.',
    },
    hint: 'kick',
    flick: 'soft',
    set: (s) => {
      withBall(s);
      s.put(s.mate, -4, -4, 0);
    },
    done: mine('kick', (e) => e.kind === 'pass'),
  },
  {
    say: { touch: 'Score. Flick [kick] hard at the goal.', keys: 'Score. Run at the goal and tap [kick].' },
    hint: 'kick',
    flick: 'hard',
    set: (s) => {
      s.put(s.me, 0, -5, UP);
      s.ball(0, -6, s.me);
    },
    done: (s, events) => events.some((e) => e.type === 'goal' && e.team === 0),
  },
  {
    say: {
      touch: 'Hold [kick], drag to aim at them, and let go when the arrow turns red. It flattens people.',
      keys: 'Face them, hold [kick], and let go when the arrow turns red. It flattens people.',
    },
    hint: 'kick',
    set: (s) => {
      withBall(s);
      s.put(s.foe, 0, -4, 0);
    },
    done: mine('kick', (e) => e.kind === 'cannon'),
  },
  {
    say: 'Now hurt someone. Get close and keep tapping [fire]. Punch, punch, haymaker.',
    hint: 'fire',
    set: facing(2.6),
    done: mine('hit', (e) => e.kind === 'haymaker'),
  },
  {
    say: 'Sprint at them and tap [fire] just before you get there.',
    hint: 'fire',
    set: facing(11),
    done: mine('hit', (e) => e.kind === 'tackle'),
  },
  {
    say: {
      touch: 'Flick anywhere with your right thumb to dodge. You go the way you flick.',
      keys: 'Tap a direction twice to dodge that way.',
    },
    set: (s) => s.put(s.me, 0, 4, UP),
    done: (s, events) => events.some((e) => ['hop', 'step', 'roll'].includes(e.type) && e.by === 0),
  },
  {
    say: 'Here comes a tackle. [flick] as they leap. Hits go straight through you.',
    set: facing(5),
    foe: attacker,
    done: mine('ole'),
  },
];

// Runs the tutorial on a sim in practice mode. Call tick(events) after every step. won counts down while you
// enjoy it. eye is what to keep on screen besides you: 'ball', 'foe' or nothing.
export function createLesson(sim) {
  const [me, mate, foe, other] = sim.players;
  const steps = STEPS;
  const run = { step: 0, steps, won: 0, done: false, spot: null, eye: '', tick, skip };
  const s = {
    sim,
    me,
    mate,
    foe,
    other,
    put(p, x, z, face) {
      p.body.setTranslation({ x, y: 0.9, z }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      p.face = face;
      if (p === foe && run.eye !== 'ball') {
        run.eye = 'foe';
      }
    },
    ball(x, z, owner = null) {
      sim.ball.setTranslation({ x, y: sim.ballR, z }, true);
      sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
      sim.owner = sim.lastTouch = owner;
      run.eye = 'ball';
    },
    spot(x, z) {
      run.spot = { x, z };
    },
    reached() {
      const q = me.body.translation();
      return Math.hypot(q.x - run.spot.x, q.z - run.spot.z) < 1.4;
    },
  };
  // everyone out of the way, then this step's setup
  function begin() {
    sim.kickoff();
    sim.phase = 'play';
    sim.items = [];
    sim.itemT = sim.prankT = 1e6;
    sim.prank = null;
    run.spot = null;
    for (const p of sim.players) {
      p.hp = HP;
      p.tell = 0;
    }
    s.put(mate, -9, 14, UP);
    s.put(foe, 9, 14, UP);
    s.put(other, 9, -14, 0);
    s.ball(9, 11);
    run.eye = '';
    const step = steps[run.step];
    const act = step.foe?.();
    step.set(s);
    sim.script = act
      ? (p, inp) => {
          if (p === foe) {
            act(s, p, inp);
          }
        }
      : null;
  }
  function next() {
    run.won = 0;
    if (++run.step >= steps.length) {
      run.step = steps.length - 1;
      run.done = true;
      sim.script = null;
    } else {
      begin();
    }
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
      if ((run.won -= STEP) <= 0) {
        next();
      }
      return;
    }
    if (steps[run.step].done(s, events)) {
      run.won = 1.4;
      sim.script = null;
      run.spot = null;
      return;
    }
    // a goal went in that wasn't the point, so start this step again
    if (sim.phase === 'ready') {
      begin();
    }
  }
  begin();
  return run;
}
