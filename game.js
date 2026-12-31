// Starts the game and runs the loop. The rules live in sim.js and sim/, online play in net.js, and everything
// you see or hear in view/.
import { STEP } from './sim.js';
import { app, calm, fx, sim } from './view/base/setup.js';
import { cam, easeOff, renderer } from './view/base/scene.js';
import { dressCourt } from './view/court/arena.js';
import { cheer } from './view/court/stands.js';
import { animateChar, chars, pose } from './view/players/characters.js';
import { updateParticles } from './view/court/particles.js';
import { updateMarkers } from './view/court/markers.js';
import { updateCrowd } from './view/court/crowd.js';
import { updateFans } from './view/court/fans.js';
import { capture, placeBall } from './view/base/motion.js';
import { moveCamera } from './view/feel/camera.js';
import { draw, warmUp } from './view/feel/draw.js';
import { countFrame } from './view/screens/frames.js';
import { checkRematch } from './view/screens/friends.js';
import { updateHud } from './view/screens/hud.js';
import { readInput, release } from './view/controls/input.js';
import { updating } from './view/base/update.js';
import { tickLesson } from './view/screens/lessons.js';
import { poseLineup } from './view/screens/lineup.js';
import { onEvent } from './view/screens/match.js';
import { openMenu } from './view/screens/menus.js';

const MOST_TICKS = 12; // in one go. Any further behind and we give up on catching up
const HIDDEN_AFTER = 250; // ms without a frame before we're in the background

let lastFrame = performance.now(); // when it started
let lastDrawn = 0; // when the last one was drawn
let lastBackground = 0; // when the background timer last ran the match, or 0 if it isn't
let owed = 0; // seconds of match not played yet
let codeMs = 0; // how long our own code took over the last frame
let dressedFor = ''; // the house rules the court was last painted for

// ---------- The match ----------
// Run the sim in fixed steps, however long the frame took
function advance(seconds) {
  owed += seconds;
  let ticks = 0;
  while (owed >= STEP) {
    owed -= STEP;
    ticks++;
    if (ticks > MOST_TICKS) {
      owed = 0;
      break;
    }
    const events = playTick();
    capture();
    events.forEach(onEvent);
    tickLesson(events);
  }
  checkRematch();
}

// Returns what happened in it
function playTick() {
  const { net } = app;
  if (net && net.st === 'play') {
    const watching = !app.playing || net.seat < 0;
    return net.step(watching ? { x: 0, z: 0 } : readInput());
  }
  if (app.playing) {
    sim.players[app.meId].input = readInput();
  }
  sim.step();
  return sim.events.splice(0);
}

// ---------- A frame ----------
function frame(now) {
  requestAnimationFrame(frame);
  countFrame(now - lastFrame, codeMs);
  const realSeconds = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (document.hidden) {
    return;
  }
  if (now - lastDrawn > HIDDEN_AFTER) {
    owed = 0;
  }
  lastDrawn = performance.now();
  easeOff(realSeconds);

  const seconds = gameTime(realSeconds);
  app.time += seconds;
  const matchIsStill = app.preview || (app.lineup && !app.net);
  if (matchIsStill) {
    checkRematch();
  } else {
    advance(seconds);
  }
  app.net?.pump();
  show(seconds, realSeconds);
  codeMs = performance.now() - lastDrawn;
}

// Slower in slow motion, and stopped when paused
function gameTime(realSeconds) {
  if (app.paused) {
    return 0;
  }
  if (fx.slowmo > 0) {
    fx.slowmo -= realSeconds;
    return realSeconds * 0.35;
  }
  return realSeconds;
}

// Put everything where it is now, and draw it
function show(seconds, realSeconds) {
  dressForRules();
  const between = owed / STEP; // how far we are from the last tick to the next
  placeBall(between, seconds);
  for (const char of chars) {
    animateChar(char, between, seconds);
  }
  if (app.preview) {
    pose(chars[app.meId]);
  } else if (app.lineup) {
    poseLineup();
  }
  updateMarkers(seconds);
  updateCrowd(seconds);
  updateFans(seconds);
  updateParticles(seconds, realSeconds);
  fx.hype = Math.max(0, fx.hype - seconds * 0.3);
  if (!calm) {
    cheer(app.time, seconds);
  }
  const look = moveCamera(realSeconds);
  if (app.playing) {
    updateHud(look);
  }
  draw(realSeconds);
}

// Some house rules change how the court looks
function dressForRules() {
  const rules = sim.twists.map((twist) => twist.id + twist.team).join();
  if (rules !== dressedFor) {
    dressedFor = rules;
    dressCourt(sim);
  }
}

// ---------- In the background ----------
// A host whose tab is covered or in the background still has to run everyone's match, and page timers stop
// there. Worker timers don't.
function runInBackground() {
  const now = performance.now();
  const drawing = now - lastDrawn < HIDDEN_AFTER;
  if (!app.net || drawing) {
    lastBackground = 0;
    return;
  }
  const seconds = lastBackground ? Math.min(0.15, (now - lastBackground) / 1000) : 0;
  lastBackground = now;
  if (app.net.role === 'host') {
    advance(seconds);
  }
  app.net?.pump();
}
try {
  const code = new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' });
  const timer = new Worker(URL.createObjectURL(code));
  timer.onmessage = runInBackground;
} catch {
  // No workers here, so the match waits until the tab is back
}
document.addEventListener('visibilitychange', () => {
  release();
  lastBackground = 0;
  lastFrame = performance.now();
});

// ---------- Starting ----------
await new Promise((resolve) => setTimeout(resolve, 30)); // let the loading bar move before the phone gets stuck in
warmUp();
lastFrame = performance.now();
requestAnimationFrame(frame);
if (!(await updating())) {
  openMenu();
}

// For the browser test, and for poking at in the console
window.__game = {
  sim,
  renderer,
  cam,
  get net() {
    return app.net;
  },
};
