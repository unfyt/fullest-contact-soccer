// Keyboard, touch stick and buttons, turned into the {x, z, kick, fire} the sim takes.
import { JOG } from '../sim.js';
import { $, app, sim } from './setup.js';
import { stage } from './scene.js';

const keys = new Set(), stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 }, BTN = { kick: ['KeyJ', 'Space'], fire: ['KeyK'] }, names = Object.keys(BTN), held = {}, taps = {};
export { names as BUTTONS };
const stickEl = $('stick'), knob = $('knob');
const setTouch = on => document.body.classList.toggle('touch', on);
setTouch(matchMedia('(pointer:coarse)').matches);
addEventListener('pointerdown', e => setTouch(e.pointerType !== 'mouse'), true);
function dropStick() { stick.id = null; stick.x = stick.z = 0; knob.style.transform = ''; stickEl.style.left = stickEl.style.top = ''; }
stage.addEventListener('pointerdown', e => {
  if (!app.playing || e.pointerType === 'mouse' || stick.id !== null || e.clientX > innerWidth * 0.55) return;
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
  try { stage.setPointerCapture(e.pointerId); } catch { }
});
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const d = Math.hypot(dx, dy), M = 62;
  if (d > M) { // the base trails the thumb, so easing off or reversing is instant
    stick.ox += dx * (1 - M / d); stick.oy += dy * (1 - M / d); dx *= M / d; dy *= M / d; stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px';
  }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  // Dead zone, then jogging up to the dashed ring, then sprint at the rim
  const n = Math.min(d, M), m = n < 10 ? 0 : n > 54 ? 1 : Math.min(JOG, 0.3 + (n - 10) / 34 * (JOG - 0.3)), k = m / (n || 1); stick.x = dx * k; stick.z = dy * k;
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, e => e.pointerId === stick.id && dropStick());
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
  if (!e.repeat) for (const n of names) if (BTN[n].includes(e.code)) taps[n] = 2;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
export const release = () => { keys.clear(); dropStick(); for (const n in held) { held[n] = null; $(n).classList.remove('down'); } };
addEventListener('blur', release);
const any = (...k) => k.some(c => keys.has(c));
export const flip = () => (sim.players[app.meId].team ? -1 : 1);
export function readInput() {
  const kx = any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft'), ky = any('KeyS', 'ArrowDown') - any('KeyW', 'ArrowUp'), km = (any('ShiftLeft', 'ShiftRight') ? 1 : JOG) / (Math.hypot(kx, ky) || 1), sx = stick.x + kx * km, sy = stick.z + ky * km;
  const f = flip(), inp = app.view === 'side' ? { x: sy * f, z: -sx * f } : { x: sx * f, z: sy * f };      // on your own screen you always attack up, or right when side on
  for (const n of names) inp[n] = held[n] !== null || any(...BTN[n]) || taps[n]-- > 0;   // quick taps shorter than a physics step still count
  inp.vote = app.vote; return inp;
}
