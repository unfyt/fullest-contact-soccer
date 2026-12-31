// The round buttons: Fire, the ball, and the small one that tosses a character away.
import { KICK } from '../../sim/rules.js';
import { $, app, sim } from '../base/setup.js';
import { RANGE, readFlick, strength } from './flick.js';
import { FLICK, FLICK_MS, askToDodge } from './dodge.js';
import { keepTouch } from './stick.js';

export const BUTTONS = ['kick', 'fire', 'drop'];
const heldBy = { kick: null, fire: null, drop: null }; // the touch on each one
const taps = { kick: 0, fire: 0, drop: 0 }; // ticks left of a quick tap
const letGo = []; // a function for each button

export const isHeld = (name) => heldBy[name] !== null;
export const releaseButtons = () => {
  for (const release of letGo) {
    release();
  }
};

// A tap can be over before the next tick, so it counts for two
export const tap = (name) => {
  taps[name] = 2;
};
export function takeTap(name) {
  if (taps[name] <= 0) {
    return false;
  }
  taps[name]--;
  return true;
}

const wantsFlick = () => sim.wantsFlick(sim.players[app.meId]);

// ---------- Fire and toss ----------
// A touch could be a press or the start of a flick. It counts as a press after DECIDE ms of staying put, or
// straight away if you lift. If the thumb is already moving by then, wait to see whether it becomes a flick.
const DECIDE = 60;
const WOBBLE = 9; // pixels a thumb moves when it's staying put
setUpButton('fire');
setUpButton('drop');

function setUpButton(name) {
  const button = $(name);
  let undecided = null; // a touch that could still be either
  let slide = null; // where a thumb that's holding the button started to move

  const press = (id) => {
    clearTimeout(undecided?.timer);
    undecided = null;
    heldBy[name] = id;
    button.classList.add('down');
    tap(name);
  };
  const release = () => {
    clearTimeout(undecided?.timer);
    undecided = null;
    slide = null;
    heldBy[name] = null;
    button.classList.remove('down');
  };
  letGo.push(release);

  const decideSoon = (event) => {
    const touch = { id: event.pointerId, x: event.clientX, y: event.clientY, furthest: 0 };
    touch.timer = setTimeout(() => {
      if (touch.furthest < WOBBLE) {
        press(touch.id);
      } else {
        touch.timer = setTimeout(() => press(touch.id), FLICK_MS - DECIDE);
      }
    }, DECIDE);
    undecided = touch;
  };

  // Some moves wait for a flick, and the thumb that started them may still be down
  const flickWhileHeld = (event) => {
    const now = performance.now();
    if (!slide || now - slide.at > FLICK_MS) {
      slide = { x: event.clientX, y: event.clientY, at: now };
    }
    flickFrom(slide, event);
  };
  const flickFrom = (start, event) => {
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) >= FLICK) {
      release();
      askToDodge(dx, dy);
    }
  };

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (undecided || isHeld(name)) {
      return;
    }
    keepTouch(button, event);
    if (event.pointerType === 'mouse') {
      press(event.pointerId);
    } else {
      decideSoon(event);
    }
  });
  button.addEventListener('pointermove', (event) => {
    if (heldBy[name] === event.pointerId && wantsFlick()) {
      flickWhileHeld(event);
    } else if (undecided?.id === event.pointerId) {
      const moved = Math.hypot(event.clientX - undecided.x, event.clientY - undecided.y);
      undecided.furthest = Math.max(undecided.furthest, moved);
      flickFrom(undecided, event);
    }
  });
  button.addEventListener('pointerup', (event) => {
    if (undecided?.id === event.pointerId) {
      press(event.pointerId);
    }
    if (heldBy[name] === event.pointerId) {
      release();
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (event) => {
      if (heldBy[name] === event.pointerId || undecided?.id === event.pointerId) {
        release();
      }
    });
  }
}

// ---------- The ball ----------
// It never dodges. Letting go is the kick: flick it, or hold it, drag to aim and let go, or just tap it.
const AIMED = 14; // pixels
const QUICK = 350; // ms. Held for longer, how fast the thumb was going doesn't count
const MOST_POINTS = 80;
const ballButton = $('kick');
let path = []; // where the thumb has been, as { x, y, t }
let kicked = null; // a kick for the next tick: { aim }
let flickSpeed = 0;
export const lastFlick = () => flickSpeed;

function addPoint(event) {
  path.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  if (path.length > MOST_POINTS) {
    path.splice(1, 1); // never the first
  }
}
function releaseBall() {
  heldBy.kick = null;
  path = [];
  ballButton.classList.remove('down');
}
letGo.push(releaseBall);

function kick() {
  const flick = readFlick(path);
  const isQuick = flick.aimed && flick.held < QUICK;
  const power = isQuick && app.power ? strength(flick.speed, app.reach || RANGE) : KICK.tap;
  flickSpeed = isQuick ? flick.speed : 0;
  kicked = { aim: flick.aimed ? { x: flick.x, y: flick.y, power } : null };
  releaseBall();
}

ballButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (isHeld('kick')) {
    return;
  }
  keepTouch(ballButton, event);
  heldBy.kick = event.pointerId;
  path = [];
  addPoint(event);
  ballButton.classList.add('down');
});
ballButton.addEventListener('pointermove', (event) => {
  if (heldBy.kick !== event.pointerId) {
    return;
  }
  addPoint(event);
  if (!wantsFlick()) {
    return;
  }
  // The ball is floating, or on a rope: a flick throws that instead
  const flick = readFlick(path);
  if (flick.speed > 0.12 && Math.hypot(flick.x, flick.y) >= FLICK) {
    releaseBall();
    askToDodge(flick.x, flick.y);
  }
});
ballButton.addEventListener('pointerup', (event) => {
  if (heldBy.kick === event.pointerId) {
    addPoint(event);
    kick();
  }
});
for (const type of ['pointercancel', 'lostpointercapture']) {
  ballButton.addEventListener(type, (event) => {
    if (heldBy.kick === event.pointerId) {
      kick();
    }
  });
}

// Once a tick, after a kick: { aim }, or null if there wasn't one
export function takeKick() {
  const kick = kicked;
  kicked = null;
  return kick;
}

// Where the ball button is being dragged right now, as { x, y, power }, or null for wherever you're facing
export function aiming() {
  if (!isHeld('kick') || !path.length) {
    return null;
  }
  const x = path.at(-1).x - path[0].x;
  const y = path.at(-1).y - path[0].y;
  return Math.hypot(x, y) >= AIMED ? { x, y, power: KICK.tap } : null;
}
