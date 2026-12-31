// The tutorial card at the top of the screen. The steps themselves are in sim/lessons.js.
import { createLesson } from '../../sim/lessons.js';
import { $, app, sim, store } from '../base/setup.js';
import { tone } from '../feel/sound.js';
import { fitRange } from '../controls/flick.js';
import { lastFlick } from '../controls/buttons.js';

export const isLearned = () => store.get('fcs-learned') === true;
let finish = () => {};
let drawn = '';
let speeds = {};
export const onFinish = (fn) => {
  finish = fn;
};
export function beginLesson() {
  app.lesson = createLesson(sim);
  $('lesson').hidden = false;
  document.body.classList.add('learning');
  drawn = '';
  draw();
}
export function endLesson() {
  app.lesson = null;
  sim.script = null;
  $('lesson').hidden = true;
  document.body.classList.remove('learning');
  glow(null);
}
export function tickLesson(events) {
  const run = app.lesson;
  if (!run) {
    return;
  }
  const was = run.won;
  const { flick } = run.steps[run.step];
  if (flick && events.some((e) => e.type === 'kick' && e.by === 0 && e.kind !== 'cannon')) {
    speeds[flick] = lastFlick();
  }
  run.tick(events);
  // fit the kick to your thumb. Never while you play, or the same flick would slowly change
  if (run.won > 0 && !was && flick === 'hard') {
    const mine = fitRange(speeds.soft, speeds.hard);
    if (mine) {
      app.reach = mine;
      store.set('fcs-flick', mine);
    }
    speeds = {};
  }
  if (run.won > 0 && !was) {
    [523, 659, 880].forEach((f, k) => tone(f, f, 0.1, 0.15, 'square', k * 0.08));
  }
  draw();
  if (run.done) {
    store.set('fcs-learned', true);
    finish(true);
  }
}
const glow = (id) => {
  for (const k of ['stick', 'kick', 'fire']) {
    $(k).classList.toggle('hint', k === id);
  }
};
const NICE = ['Nice.', "That's it.", 'Lovely.', 'No refs saw that.', 'They felt that.'];
function draw() {
  const { step, steps, won } = app.lesson;
  const touch = document.body.classList.contains('touch');
  const key = [step, won > 0, touch].join();
  if (key === drawn) {
    return;
  }
  drawn = key;
  const { say, hint } = steps[step];
  const text = $('lessonText');
  $('lessonAt').textContent = `${step + 1} of ${steps.length}`;
  $('lesson').classList.toggle('won', won > 0);
  glow(won > 0 ? null : hint);
  text.textContent = '';
  if (won > 0) {
    text.textContent = NICE[step % NICE.length];
    return;
  }
  for (const bit of (say[touch ? 'touch' : 'keys'] ?? say).split(/(\[\w+\])/)) {
    // the button's own picture on a phone, its key on a keyboard
    const name = /^\[(\w+)\]$/.exec(bit)?.[1];
    if (!name) {
      text.append(bit);
      continue;
    }
    if (name === 'flick') {
      const start = !text.textContent || /\. $/.test(text.textContent);
      const t = touch ? 'flick' : 'double-tap a direction';
      text.append(start ? t[0].toUpperCase() + t.slice(1) : t);
      continue;
    }
    const b = document.createElement('b');
    b.className = name;
    if (touch) {
      b.append($(name).querySelector('svg').cloneNode(true));
    } else {
      b.textContent = name === 'fire' ? 'K' : 'J';
    }
    b.setAttribute('aria-label', name);
    text.append(b);
  }
}
$('lessonSkip').onclick = () => {
  app.lesson?.skip();
  if (app.lesson) {
    draw();
    if (app.lesson.done) {
      finish(false);
    }
  }
};
