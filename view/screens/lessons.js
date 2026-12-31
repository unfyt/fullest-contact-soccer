// The tutorial card at the top of the screen. The steps themselves are in sim/lessons.js.
import { createLesson } from '../../sim/lessons.js';
import { $, app, sim, store } from '../base/setup.js';
import { lastFlick } from '../controls/buttons.js';
import { fitRange } from '../controls/flick.js';
import { tone } from '../feel/sound.js';

export const isLearned = () => store.get('fcs-learned') === true;

// Told when it's over, and whether you got through it or skipped to the end
let finish = () => {};
export const onFinish = (listener) => {
  finish = listener;
};

// ---------- Starting, running and stopping ----------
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

// Every tick, with what just happened
export function tickLesson(events) {
  const { lesson } = app;
  if (!lesson) {
    return;
  }
  const wasWon = lesson.won > 0;
  const { flick } = lesson.steps[lesson.step];
  measureFlick(flick, events);
  lesson.tick(events);
  if (lesson.won > 0 && !wasWon) {
    if (flick === 'hard') {
      fitToThumb();
    }
    playWon();
  }
  draw();
  if (lesson.done) {
    store.set('fcs-learned', true);
    finish(true);
  }
}
function playWon() {
  const notes = [523, 659, 880];
  notes.forEach((note, i) => tone(note, note, 0.1, 0.15, 'square', i * 0.08));
}

$('lessonSkip').onclick = () => {
  const { lesson } = app;
  if (!lesson) {
    return;
  }
  lesson.skip();
  draw();
  if (lesson.done) {
    finish(false);
  }
};

// ---------- Fitting the kick to your thumb, from one gentle flick and one hard one ----------
let speeds = {};
// flick: soft or hard, if this step is about one
function measureFlick(flick, events) {
  const isMyKick = (event) => event.type === 'kick' && event.by === 0 && event.kind !== 'cannon';
  if (flick && events.some(isMyKick)) {
    speeds[flick] = lastFlick();
  }
}
// Never while you play, or the same flick would slowly change
function fitToThumb() {
  const range = fitRange(speeds.soft, speeds.hard);
  if (range) {
    app.reach = range;
    store.set('fcs-flick', range);
  }
  speeds = {};
}

// ---------- The card ----------
const PRAISE = ['Nice.', "That's it.", 'Lovely.', 'No refs saw that.', 'They felt that.'];
let drawn = ''; // what the card says now

function draw() {
  const { step, steps, won } = app.lesson;
  const isWon = won > 0;
  const isTouch = document.body.classList.contains('touch');
  const key = [step, isWon, isTouch].join();
  if (key === drawn) {
    return;
  }
  drawn = key;
  const { say, hint } = steps[step];
  $('lessonAt').textContent = `${step + 1} of ${steps.length}`;
  $('lesson').classList.toggle('won', isWon);
  glow(isWon ? null : hint);
  if (isWon) {
    $('lessonText').textContent = PRAISE[step % PRAISE.length];
  } else {
    writeStep(say[isTouch ? 'touch' : 'keys'] ?? say, isTouch);
  }
}

// Light up the control this step is about
function glow(id) {
  for (const control of ['stick', 'kick', 'fire']) {
    $(control).classList.toggle('hint', control === id);
  }
}

// [fire] and [kick] in the text become the button, and [flick] becomes how you do one
function writeStep(say, isTouch) {
  const text = $('lessonText');
  text.textContent = '';
  for (const part of say.split(/(\[\w+\])/)) {
    const name = /^\[(\w+)\]$/.exec(part)?.[1];
    if (!name) {
      text.append(part);
    } else if (name === 'flick') {
      text.append(flickWords(text.textContent, isTouch));
    } else {
      text.append(buttonPicture(name, isTouch));
    }
  }
}
function flickWords(before, isTouch) {
  const words = isTouch ? 'flick' : 'double-tap a direction';
  const startsSentence = !before || before.endsWith('. ');
  return startsSentence ? words[0].toUpperCase() + words.slice(1) : words;
}
// The button's own picture on a phone, its key on a keyboard
function buttonPicture(name, isTouch) {
  const picture = document.createElement('b');
  picture.className = name;
  if (isTouch) {
    picture.append($(name).querySelector('svg').cloneNode(true));
  } else {
    picture.textContent = name === 'fire' ? 'K' : 'J';
  }
  picture.setAttribute('aria-label', name);
  return picture;
}
