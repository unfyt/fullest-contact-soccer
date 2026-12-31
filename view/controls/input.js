// What you're pressing, turned into what the sim takes: {x, z, kick, to, pow, fire, drop, dodge, way}. See
// sim.js for what each one means.
//
// stick.js, buttons.js and dodge.js read your thumbs, and keyboard.js the keys. This puts them together.
import { JOG } from '../../sim.js';
import { app, fx, sim } from '../base/setup.js';
import { dropStick, stick, unlockIfSpent } from './stick.js';
import { cancelDodge, forgetFlicks, takeDodge } from './dodge.js';
import { BUTTONS, aiming, isHeld, releaseButtons, takeKick, takeTap } from './buttons.js';
import { isKeyDown, isSprintKeyDown, releaseKeys, runKeys } from './keyboard.js';

// You always attack up your own screen, or right when it's side on. 1 if that's the way blue does
export const flip = () => (sim.players[app.meId].team ? -1 : 1);

// From a direction on your screen to one on the court
function toCourt(x, y) {
  const way = flip();
  return app.view === 'side' ? { x: y * way, z: -x * way } : { x: x * way, z: y * way };
}
const angleOf = ({ x, y }) => {
  const way = toCourt(x, y);
  return Math.atan2(way.x, way.z);
};

// Once a tick
export function readInput() {
  unlockIfSpent();
  const input = readRunning();
  for (const name of BUTTONS) {
    input[name] = isHeld(name) || isKeyDown(name) || takeTap(name);
  }

  // Letting go of the ball gives one last tick with the final aim, and then it's let go
  const kick = takeKick();
  const aim = kick ? kick.aim : aiming();
  if (kick) {
    input.kick = true;
  }
  if (input.kick && aim) {
    input.to = angleOf(aim);
    input.pow = aim.power;
  }

  const dodge = takeDodge();
  input.dodge = !!dodge;
  if (dodge) {
    input.way = angleOf(dodge);
  }
  input.vote = app.vote;
  return input;
}

function readRunning() {
  const keys = runKeys();
  const isRunning = !!(keys.x || keys.y);
  const isSprint = isSprintKeyDown();
  const speed = (isSprint ? 1 : JOG) / (Math.hypot(keys.x, keys.y) || 1);
  fx.push = stick.isFar || (isRunning && isSprint); // asking for a sprint, whether or not you can have one
  return toCourt(stick.x + keys.x * speed, stick.y + keys.y * speed);
}

// Let go of everything
export function release() {
  releaseKeys();
  dropStick();
  forgetFlicks();
  cancelDodge();
  releaseButtons();
}
addEventListener('blur', release);

// ---------- The page itself ----------
// Bigger buttons for thumbs, and none for a mouse
const setTouch = (isTouch) => document.body.classList.toggle('touch', isTouch);
setTouch(matchMedia('(pointer:coarse)').matches);
addEventListener('pointerdown', (event) => setTouch(event.pointerType !== 'mouse'), true);

// No scrolling, zooming or long-press menus while you play
addEventListener(
  'touchmove',
  (event) => {
    const canScroll = event.target.closest('.sheet, #menu');
    if (!canScroll) {
      event.preventDefault();
    }
  },
  { passive: false },
);
for (const type of ['contextmenu', 'gesturestart', 'dblclick']) {
  addEventListener(type, (event) => event.preventDefault());
}
