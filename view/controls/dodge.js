// Flicking: usually a dodge, but a move can claim it (flick in MOVES, in sim/player.js). Flick anywhere with
// the thumb that isn't on the stick, Fire included, and you go the way you flicked while the stick keeps you
// running. On a keyboard, tap a direction twice.
import { app } from '../base/setup.js';
import { stage } from '../base/scene.js';
import { isStickTouch } from './stick.js'; // loaded first, so it has claimed its touch before we look

// A flick is this many pixels, within this many milliseconds
export const FLICK = 24;
export const FLICK_MS = 200;
const HOLD = 3; // ticks to keep asking for, in case the first is too soon

const asked = { x: 0, y: 0, ticks: 0 };

// x, y: which way on your screen
export function askToDodge(x, y) {
  asked.x = x;
  asked.y = y;
  asked.ticks = HOLD;
}
export const cancelDodge = () => {
  asked.ticks = 0;
};
// Once a tick: { x, y }, or null if you're not asking
export function takeDodge() {
  if (asked.ticks <= 0) {
    return null;
  }
  asked.ticks--;
  return { x: asked.x, y: asked.y };
}

// ---------- Anywhere but a button ----------
const touches = new Map(); // where each one started, by its id
stage.addEventListener('pointerdown', (event) => {
  if (app.playing && event.pointerType !== 'mouse' && !isStickTouch(event)) {
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY, at: performance.now() });
  }
});
stage.addEventListener('pointermove', (event) => {
  const start = touches.get(event.pointerId);
  if (!start) {
    return;
  }
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  if (Math.hypot(dx, dy) < FLICK) {
    return;
  }
  touches.delete(event.pointerId);
  if (performance.now() - start.at < FLICK_MS) {
    askToDodge(dx, dy);
  }
});
for (const type of ['pointerup', 'pointercancel']) {
  stage.addEventListener(type, (event) => touches.delete(event.pointerId));
}
export const forgetFlicks = () => touches.clear();
