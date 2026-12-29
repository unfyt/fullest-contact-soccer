// Keyboard, touch stick and buttons, turned into the {x, z, kick, fire, dodge} the sim takes.
import { JOG } from '../sim.js';
import { $, app, sim } from './setup.js';
import { stage } from './scene.js';
import { buzz, tone } from './sound.js';

const keys = new Set(), stick = { id: null, x: 0, z: 0, ox: 0, oy: 0, dx: 0, dy: 0, lock: false, down: 0, up: -1e9, flick: false }, BTN = { kick: ['KeyJ', 'Space'], fire: ['KeyK'] }, names = Object.keys(BTN), held = {}, taps = {};
export { names as BUTTONS };
// Dodging is a double tap: a direction key twice, or lift your thumb and flick. dash is that direction, held for a few ticks.
const DOUBLE = 260, FLICK = 16, dash = { x: 0, y: 0, ticks: 0 }, WAYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const dashTo = (x, y) => { const d = Math.hypot(x, y); if (d) { dash.x = x / d; dash.y = y / d; dash.ticks = 3; } }; let lastKey = '', lastKeyAt = 0;
const stickEl = $('stick'), knob = $('knob');
const setTouch = on => document.body.classList.toggle('touch', on);
setTouch(matchMedia('(pointer:coarse)').matches);
addEventListener('pointerdown', e => setTouch(e.pointerType !== 'mouse'), true);
function dropStick() { stick.id = null; stick.x = stick.z = stick.dx = stick.dy = 0; stick.lock = false; stickEl.classList.remove('run'); knob.style.transform = ''; stickEl.style.left = stickEl.style.top = ''; }
stage.addEventListener('pointerdown', e => {
  if (!app.playing || e.pointerType === 'mouse' || stick.id !== null || e.clientX > innerWidth * 0.55) return;
  stick.down = performance.now(); stick.flick = stick.down - stick.up < DOUBLE;      // straight back on the screen: the next movement is a dodge
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
  try { stage.setPointerCapture(e.pointerId); } catch { }
});
// Anywhere in the circle is a jog. Sprinting takes a deliberate push past the rim to the dashed ring, where it clicks and
// locks. It stays locked while you hold the stick out, and lets go when you ease off or run out of breath.
const RIM = 54, LOCK = 88, FULL_JOG = 46, LET_GO = 32, EDGE = 6;
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const d = Math.hypot(dx, dy), spent = sim.players[app.meId].spent;
  const atEdge = d > RIM && (e.clientX < EDGE || e.clientY > innerHeight - EDGE);      // no room left to push
  if (!stick.lock && !spent && (d >= LOCK || atEdge)) { stick.lock = true; buzz(30); tone(520, 880, 0.07, 0.2, 'square'); }
  else if (stick.lock && d < LET_GO) stick.lock = false;
  const most = stick.lock || spent ? RIM : LOCK;
  if (d > most) {                                  // the base trails the thumb, so easing off or reversing is instant
    const k = most / d; stick.ox += dx * (1 - k); stick.oy += dy * (1 - k); dx *= k; dy *= k; stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px';
  }
  if (stick.flick && d > FLICK) { stick.flick = false; if (performance.now() - stick.down < DOUBLE) dashTo(dx, dy); }
  knob.style.transform = `translate(${dx}px,${dy}px)`; stick.dx = dx; stick.dy = dy; readStick();
});
function readStick() {
  const n = Math.hypot(stick.dx, stick.dy), m = n < 10 ? 0 : stick.lock ? 1 : Math.min(JOG, 0.3 + (n - 10) / (FULL_JOG - 10) * (JOG - 0.3)), k = m / (n || 1);
  stick.x = stick.dx * k; stick.z = stick.dy * k; stickEl.classList.toggle('run', stick.lock);
}
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, e => {
  if (e.pointerId !== stick.id) return;
  const t2 = performance.now(); if (t2 - stick.down < 160 && Math.hypot(stick.dx, stick.dy) > 24 && dash.ticks <= 0) dashTo(stick.dx, stick.dy);      // a single quick flick works too
  stick.up = t2; dropStick();
});
for (const n of names) {
  const b = $(n); held[n] = null; taps[n] = 0;
  b.addEventListener('pointerdown', e => { e.preventDefault(); held[n] = e.pointerId; b.classList.add('down'); taps[n] = 2; try { b.setPointerCapture(e.pointerId); } catch { } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (held[n] === e.pointerId) { held[n] = null; b.classList.remove('down'); } });
}
addEventListener('touchmove', e => { if (!e.target.closest('.sheet, #menu')) e.preventDefault(); }, { passive: false });
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(t, e => e.preventDefault());
addEventListener('keydown', e => {
  if (!app.playing || app.paused || e.metaKey || e.ctrlKey || e.target.closest('input')) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (sim.phase === 'pick' && /^Digit[123]$/.test(e.code)) app.vote = +e.code[5];
  if (!e.repeat && WAYS[e.code]) { const t = performance.now(); if (lastKey === e.code && t - lastKeyAt < DOUBLE) { dashTo(...WAYS[e.code]); lastKey = ''; } else { lastKey = e.code; lastKeyAt = t; } }
  if (!e.repeat) for (const n of names) if (BTN[n].includes(e.code)) taps[n] = 2;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
export const release = () => { keys.clear(); dropStick(); for (const n in held) { held[n] = null; $(n).classList.remove('down'); } };
addEventListener('blur', release);
const any = (...k) => k.some(c => keys.has(c));
export const flip = () => (sim.players[app.meId].team ? -1 : 1);
export function readInput() {
  if (stick.lock && sim.players[app.meId].spent) { stick.lock = false; readStick(); }
  const kx = any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft'), ky = any('KeyS', 'ArrowDown') - any('KeyW', 'ArrowUp'), km = (any('ShiftLeft', 'ShiftRight') ? 1 : JOG) / (Math.hypot(kx, ky) || 1), dodge = dash.ticks-- > 0, sx = dodge ? dash.x : stick.x + kx * km, sy = dodge ? dash.y : stick.z + ky * km;
  const f = flip(), inp = app.view === 'side' ? { x: sy * f, z: -sx * f } : { x: sx * f, z: sy * f };      // on your own screen you always attack up, or right when side on
  for (const n of names) inp[n] = held[n] !== null || any(...BTN[n]) || taps[n]-- > 0;   // quick taps shorter than a physics step still count
  inp.dodge = dodge; inp.vote = app.vote; return inp;
}
