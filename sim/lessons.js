// Tutorials. Each step sets up a situation and waits for you to actually do the thing, so nobody has to read a manual.
// No browser code, so tests/lessons.test.js can play every step and prove it can be finished. view/lessons.js draws the card.
// A step: say (what to do; [fire], [kick] and [flick] become the button or the key), hint (what glows), set (where everyone
// starts), foe (what an opponent does, otherwise they stand still) and done (true once you've done it).
// To add one: a step here, then teach tests/lessons.test.js to do it. A character's lesson has cast, so you are them throughout.
import { HP, JOG, STEP } from './rules.js';

const mine = (type, ok = () => true) => (s, events) => events.some(e => e.type === type && e.by === 0 && ok(e));
const UP = Math.PI, facing = gap => s => { s.put(s.me, 0, 4, UP); s.put(s.foe, 0, 4 - gap, 0); };
const withBall = s => { s.put(s.me, 0, 4, UP); s.ball(0, 3, s.me); };

// An opponent who keeps attacking, with a clear "!" first. Punches from close up, tackles from a run-up
function attacker(kind) {
  let t = 1.8;
  return (s, p, inp) => {
    const a = p.body.translation(), b = s.me.body.translation(), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, want = kind === 'tackle' ? 4.6 : 1.9;
    if (p.state !== 'up' || !['up', 'act'].includes(s.me.state)) { t = 1.4; p.tell = 0; return; }
    p.face = Math.atan2(dx, dz);
    if (t > 0.6 && Math.abs(d - want) > 0.4) { const k = JOG * Math.sign(d - want) / d; inp.x = dx * k; inp.z = dz * k; if (t < 0.8) return; }      // get into position before winding up
    t -= STEP; p.tell = t < 0.6 ? Math.max(0, t) : 0;
    if (t <= 0) { t = 2; inp.fire = true; p.force = kind === 'tackle' ? 'sprint' : 'jog'; }
  };
}

export const LESSONS = {
  ball: { name: 'Run and kick', text: 'Moving, passing, shooting', steps: [
    { say: { touch: 'Put your thumb anywhere on the left and run to the ring.', keys: 'Run to the ring with W A S D.' }, hint: 'stick', set: s => { s.put(s.me, 0, 6, UP); s.spot(-4, 1); }, done: s => s.reached() },
    { say: { touch: 'Now push past the edge until it clicks. That\'s a sprint. The ring at your feet is your breath.', keys: 'Hold Shift to sprint. The ring at your feet is your breath.' }, hint: 'stick', set: s => { s.put(s.me, -4, 8, UP); s.spot(3, -7); s.ran = false; }, done: s => (s.ran ||= s.me.sprint > 0.5) && s.reached() },
    { say: 'You have the ball. Jog, and tap [kick] to pass to your teammate.', hint: 'kick', set: s => { withBall(s); s.put(s.mate, -4, -4, 0); }, done: mine('kick', e => e.kind === 'pass') },
    { say: 'Now stand still and tap [kick]. It\'s slow, and it flattens people.', hint: 'kick', set: s => { withBall(s); s.put(s.foe, 0, -4, 0); }, done: mine('kick', e => e.kind === 'cannon') },
    { say: 'Score. Run at the goal and tap [kick].', hint: 'kick', set: s => { s.put(s.me, 0, -5, UP); s.ball(0, -6, s.me); }, done: (s, events) => events.some(e => e.type === 'goal' && e.team === 0) },
  ] },
  fight: { name: 'Fight', text: 'Punches, combos, tackles', steps: [
    { say: 'Get close and tap [fire].', hint: 'fire', set: facing(2.6), done: mine('stun', e => e.n >= 0) },
    { say: 'Keep tapping [fire] when it lands. Punch, punch, haymaker. Miss three times and you fall over.', hint: 'fire', set: facing(2), done: mine('hit', e => e.kind === 'haymaker') },
    { say: 'Sprint at them and tap [fire] just before you get there.', hint: 'fire', set: facing(11), done: mine('hit', e => e.kind === 'tackle') },
    { say: 'They have the ball. Take it. There are no refs.', hint: 'fire', set: s => { s.put(s.me, 0, 6, UP); s.put(s.foe, 0, 0, 0); s.ball(0, 1, s.foe); }, done: s => s.sim.owner === s.me },
  ] },
  dodge: { name: 'Dodge', text: 'Not getting flattened', steps: [
    { say: { touch: 'Flick anywhere with your right thumb. You go the way you flick.', keys: 'Tap a direction twice to dodge that way.' }, set: s => s.put(s.me, 0, 4, UP), done: (s, events) => events.some(e => ['hop', 'step', 'roll'].includes(e.type) && e.by === 0) },
    { say: 'Now [flick] while you\'re sprinting. You roll, and keep running.', hint: 'stick', set: s => s.put(s.me, 0, 10, UP), done: mine('roll') },
    { say: 'Here comes a tackle. [flick] as they leap. Hits go straight through you.', set: facing(5), foe: () => attacker('tackle'), done: mine('ole') },
    { say: 'The ! means a punch is coming. [flick] the moment it goes.', set: facing(2.2), foe: () => attacker('punch'), done: mine('ole') },
  ] },
  luchador: { name: 'Luchador', text: 'Slam, scoop, throw', cast: 'luchador', steps: [
    { say: 'Stand still and tap [fire] just as they swing. They go over your shoulder instead.', hint: 'fire', set: facing(2.2), foe: () => attacker('punch'), done: mine('reverse') },
    { say: 'Jog at them and tap [fire] to scoop them up.', hint: 'fire', set: facing(4.5), done: mine('lift') },
    { say: 'Scoop them up again, point the stick, and tap [fire] to throw them.', hint: 'fire', set: facing(4), done: mine('hit', e => e.kind === 'throw' || e.kind === 'ko') },
    { say: 'Sprint and tap [fire] for an elbow drop. It shakes everyone near where you land.', hint: 'fire', set: facing(9), done: mine('quake') },
  ] },
  gun: { name: 'Cowboy', text: 'Aim, shoot, lasso', cast: 'gun', steps: [
    { say: 'Stand still and hold [fire]. Let go when the crosshair is on them. The head is best.', hint: 'fire', set: facing(9), done: mine('aimshot', e => e.zone !== 'miss') },
    { say: 'Jog and tap [fire] to shoot from the hip.', hint: 'fire', set: facing(8), done: mine('stun', e => e.n < 0) },
    { say: 'Sprint at them and tap [fire] to lasso them. Then steer.', hint: 'fire', set: facing(11), done: mine('hit', e => e.kind === 'dragged' || e.kind === 'ko') },
  ] },
  magician: { name: 'Magician', text: 'Float it, flick it, swap', cast: 'magician', steps: [
    { say: 'Stand still and tap [fire] to lift the ball. Then [flick] to send it any way you like.', hint: 'fire', set: s => { s.put(s.me, 0, 5, UP); s.ball(3, 0); s.put(s.foe, -3, -3, 0); }, done: mine('fling') },
    { say: 'They have the ball. Jog and tap [fire] to swap places and take it.', hint: 'fire', set: s => { s.put(s.me, 0, 7, UP); s.put(s.foe, 0, -2, 0); s.ball(0, -1, s.foe); }, done: mine('swap') },
    { say: 'Sprint at them and tap [fire]. You come out the other side.', hint: 'fire', set: s => { s.put(s.me, 0, 9, UP); s.put(s.foe, 0, -2, 0); s.ball(0, -1, s.foe); }, done: mine('blink') },
  ] },
};
export const LESSON_IDS = Object.keys(LESSONS);

// Runs one lesson on a sim in practice mode. Call tick(events) after every step. won counts down while you enjoy it.
// eye is what to keep on screen besides you: 'ball', 'foe' or nothing.
export function createLesson(sim, id) {
  const [me, mate, foe, other] = sim.players, { steps } = LESSONS[id], run = { id, step: 0, steps, won: 0, done: false, spot: null, eye: '', tick, skip };
  const s = {
    sim, me, mate, foe, other,
    put(p, x, z, face) { p.body.setTranslation({ x, y: 0.9, z }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.face = face; if (p === foe && run.eye !== 'ball') run.eye = 'foe'; },
    ball(x, z, owner = null) { sim.ball.setTranslation({ x, y: sim.ballR, z }, true); sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); sim.owner = sim.lastTouch = owner; run.eye = 'ball'; },
    spot(x, z) { run.spot = { x, z }; },
    reached() { const q = me.body.translation(); return Math.hypot(q.x - run.spot.x, q.z - run.spot.z) < 1.4; },
  };
  function begin() {                                   // everyone out of the way, then this step's setup
    sim.kickoff(); sim.phase = 'play'; sim.items = []; sim.itemT = 1e6; run.spot = null; for (const p of sim.players) { p.hp = HP; p.tell = 0; }
    s.put(mate, -9, 14, UP); s.put(foe, 9, 14, UP); s.put(other, 9, -14, 0); s.ball(9, 11); run.eye = '';
    const step = steps[run.step], act = step.foe?.(); step.set(s); sim.script = act ? (p, inp) => { if (p === foe) act(s, p, inp); } : null;
  }
  function next() { run.won = 0; if (++run.step >= steps.length) { run.step = steps.length - 1; run.done = true; sim.script = null; } else begin(); }
  function skip() { if (!run.done) next(); }
  function tick(events) {
    if (run.done) return;
    if (run.won > 0) { if ((run.won -= STEP) <= 0) next(); return; }
    if (steps[run.step].done(s, events)) { run.won = 1.4; sim.script = null; run.spot = null; return; }
    if (sim.phase === 'ready') begin();                // a goal went in that wasn't the point, so start this step again
  }
  begin(); return run;
}
