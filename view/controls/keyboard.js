// The keys: WASD or arrows to run, Shift to sprint, J or Space for the ball, K to fire, L to toss a character
// away, and 1 to 3 to pick a house rule.
import { app, sim } from '../base/setup.js';
import { BUTTONS, tap } from './buttons.js';
import { askToDodge } from './dodge.js';

const KEYS = { kick: ['KeyJ', 'Space'], fire: ['KeyK'], drop: ['KeyL'] };
const WAYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const DOUBLE_TAP = 260; // ms

const down = new Set();
const isAnyDown = (...codes) => codes.some((code) => down.has(code));
export const isKeyDown = (button) => isAnyDown(...KEYS[button]);
export const isSprintKeyDown = () => isAnyDown('ShiftLeft', 'ShiftRight');
// Which way on your screen, as { x, y }, each -1, 0 or 1
export const runKeys = () => ({
  x: isAnyDown('KeyD', 'ArrowRight') - isAnyDown('KeyA', 'ArrowLeft'),
  y: isAnyDown('KeyS', 'ArrowDown') - isAnyDown('KeyW', 'ArrowUp'),
});
export const releaseKeys = () => down.clear();

addEventListener('keydown', (event) => {
  const { code } = event;
  if (!app.playing || app.paused || event.metaKey || event.ctrlKey || event.target.closest('input')) {
    return;
  }
  const scrollsThePage = /^(Arrow|Space)/.test(code);
  if (scrollsThePage) {
    event.preventDefault();
  }
  if (sim.phase === 'pick' && /^Digit[123]$/.test(code)) {
    app.vote = Number(code.at(-1));
  }
  if (!event.repeat) {
    if (WAYS[code]) {
      checkDoubleTap(code);
    }
    for (const name of BUTTONS) {
      if (KEYS[name].includes(code)) {
        tap(name);
      }
    }
  }
  down.add(code);
});
addEventListener('keyup', (event) => down.delete(event.code));

const last = { code: '', at: 0 };
function checkDoubleTap(code) {
  const now = performance.now();
  if (code === last.code && now - last.at < DOUBLE_TAP) {
    askToDodge(...WAYS[code]);
    last.code = ''; // a third tap starts again
  } else {
    last.code = code;
    last.at = now;
  }
}
