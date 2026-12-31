// The touch stick. It starts wherever you touch on the left, and stays there until you lift. It used to trail
// the thumb, and crept to the edge of the screen, where there was no room left to push.
//
// Anywhere in the circle is a jog. Sprinting takes a deliberate push past the rim to the dashed ring, where it
// clicks and locks. It stays locked while you hold the stick out, and lets go when you ease off or run out of
// breath.
import { JOG } from '../../sim.js';
import { $, app, sim } from '../base/setup.js';
import { stage } from '../base/scene.js';
import { buzz, tone } from '../feel/sound.js';

// Pixels from where you touched
const REST = 10; // closer than this is standing still
const LET_GO = 32; // ease off to here and a sprint unlocks
const FULL_JOG = 46;
const RIM = 54;
const LOCK = 88; // the dashed ring
const SLOWEST = 0.3; // the speed just past REST
const EDGE = 6; // kept clear at the edge of the screen

const ring = $('stick');
const knob = $('knob');
const touch = { id: null, startX: 0, startY: 0, x: 0, y: 0 }; // x, y: the knob, from where you touched

// What it's asking for, for input.js
export const stick = {
  x: 0, // which way on your screen, and how fast: JOG is a full jog and 1 is a sprint
  y: 0,
  isLocked: false, // sprinting
  isFar: false, // pushed far enough for a sprint, whether or not you can have one
};
export const isStickTouch = (event) => event.pointerId === touch.id;

stage.addEventListener('pointerdown', (event) => {
  const isOnLeft = event.clientX <= innerWidth * 0.55;
  if (!app.playing || event.pointerType === 'mouse' || touch.id !== null || !isOnLeft) {
    return;
  }
  touch.id = event.pointerId;
  touch.startX = event.clientX;
  touch.startY = event.clientY;
  ring.classList.add('on');
  ring.style.left = event.clientX + 'px';
  ring.style.top = event.clientY + 'px';
  keepTouch(stage, event);
});

stage.addEventListener('pointermove', (event) => {
  if (!isStickTouch(event)) {
    return;
  }
  const dx = event.clientX - touch.startX;
  const dy = event.clientY - touch.startY;
  const pixels = Math.hypot(dx, dy) || 1;
  const push = pixels / roomFor(dx, dy, pixels);
  const isSpent = sim.players[app.meId].spent;
  updateLock(push, isSpent);
  stick.isFar = push >= LOCK;

  const furthest = stick.isLocked || isSpent ? RIM : LOCK;
  const share = Math.min(push, furthest) / pixels;
  touch.x = dx * share;
  touch.y = dy * share;
  knob.style.transform = `translate(${touch.x}px,${touch.y}px)`;
  readStick();
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stage.addEventListener(type, (event) => {
    if (isStickTouch(event)) {
      dropStick();
    }
  });
}

// Start close to an edge and that side needs a shorter push, so a sprint always fits. 1 with room to spare,
// less if the screen ends before a full push would
function roomFor(dx, dy, pixels) {
  const roomLeft = dx < 0 ? (touch.startX * pixels) / -dx : Infinity;
  const roomBelow = dy > 0 ? ((innerHeight - touch.startY) * pixels) / dy : Infinity;
  const room = Math.min(roomLeft, roomBelow);
  return Math.min(1, Math.max(0.3, (room - EDGE) / LOCK));
}

function updateLock(push, isSpent) {
  if (!stick.isLocked && !isSpent && push >= LOCK) {
    stick.isLocked = true;
    buzz(30);
    tone(520, 880, 0.07, 0.2, 'square');
  } else if (stick.isLocked && push < LET_GO) {
    stick.isLocked = false;
  }
}

function readStick() {
  const push = Math.hypot(touch.x, touch.y);
  const share = speedFor(push) / (push || 1);
  stick.x = touch.x * share;
  stick.y = touch.y * share;
  ring.classList.toggle('run', stick.isLocked);
}
function speedFor(push) {
  if (push < REST) {
    return 0;
  }
  if (stick.isLocked) {
    return 1;
  }
  const share = (push - REST) / (FULL_JOG - REST);
  return Math.min(JOG, SLOWEST + share * (JOG - SLOWEST));
}

// Out of breath: back to a jog, with the thumb still out there
export function unlockIfSpent() {
  if (stick.isLocked && sim.players[app.meId].spent) {
    stick.isLocked = false;
    readStick();
  }
}

export function dropStick() {
  Object.assign(touch, { id: null, x: 0, y: 0 });
  Object.assign(stick, { x: 0, y: 0, isLocked: false, isFar: false });
  ring.classList.remove('run', 'on');
  ring.style.left = '';
  ring.style.top = '';
  knob.style.transform = '';
}

// Keep hearing about a touch wherever it goes. Some browsers refuse if it's already over
export function keepTouch(element, event) {
  try {
    element.setPointerCapture(event.pointerId);
  } catch {}
}
