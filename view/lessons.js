// The tutorial card at the top of the screen. The steps themselves are in sim/lessons.js.
import { ITEM_IDS } from '../sim/items.js';
import { LESSONS, LESSON_IDS, createLesson } from '../sim/lessons.js';
import { $, app, sim, store } from './setup.js';
import { tone } from './sound.js';

const learned = new Set((store.get('fcs-learned') || []).filter?.(id => LESSON_IDS.includes(id)));
export const isLearned = id => learned.has(id), nextLesson = () => LESSON_IDS.find(id => !learned.has(id));
export const castOf = id => ITEM_IDS.indexOf(LESSONS[id].cast) + 1;      // the character you are throughout, or 0
let finish = () => { }, drawn = '';
export const onFinish = fn => { finish = fn; };
export function beginLesson(id) { app.lesson = createLesson(sim, id); $('lesson').hidden = false; document.body.classList.add('learning'); drawn = ''; draw(); }
export function endLesson() { app.lesson = null; sim.script = null; $('lesson').hidden = true; document.body.classList.remove('learning'); glow(null); }
export function tickLesson(events) {
  const run = app.lesson; if (!run) return; const was = run.won; run.tick(events);
  if (run.won > 0 && !was) [523, 659, 880].forEach((f, k) => tone(f, f, 0.1, 0.15, 'square', k * 0.08));
  draw(); if (run.done) { learned.add(run.id); store.set('fcs-learned', [...learned]); finish(run.id); }
}
const glow = id => { for (const k of ['stick', 'kick', 'fire']) $(k).classList.toggle('hint', k === id); };
const NICE = ['Nice.', 'That\'s it.', 'Lovely.', 'No refs saw that.', 'They felt that.'];
function draw() {
  const { step, steps, won, id } = app.lesson, touch = document.body.classList.contains('touch'), key = [id, step, won > 0, touch].join(); if (key === drawn) return; drawn = key;
  const { say, hint } = steps[step], text = $('lessonText'); $('lessonAt').textContent = `${LESSONS[id].name}: ${step + 1} of ${steps.length}`; $('lesson').classList.toggle('won', won > 0); glow(won > 0 ? null : hint); text.textContent = '';
  if (won > 0) { text.textContent = NICE[step % NICE.length]; return; }
  for (const bit of (say[touch ? 'touch' : 'keys'] ?? say).split(/(\[\w+\])/)) {      // the button's own picture on a phone, its key on a keyboard
    const name = /^\[(\w+)\]$/.exec(bit)?.[1]; if (!name) { text.append(bit); continue; }
    if (name === 'flick') { const start = !text.textContent || /\. $/.test(text.textContent), t = touch ? 'flick' : 'double-tap a direction'; text.append(start ? t[0].toUpperCase() + t.slice(1) : t); continue; }
    const b = document.createElement('b'); b.className = name; if (touch) b.append($(name).querySelector('svg').cloneNode(true)); else b.textContent = name === 'fire' ? 'K' : 'J'; b.setAttribute('aria-label', name); text.append(b);
  }
}
$('lessonSkip').onclick = () => { app.lesson?.skip(); if (app.lesson) { draw(); if (app.lesson.done) finish(null); } };
