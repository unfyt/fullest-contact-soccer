// Starts the game and runs the loop. The rules live in sim.js and sim/, online play in net.js, and everything
// you see or hear in view/.
import { STEP } from './sim.js';
import { app, calm, fx, sim } from './view/base/setup.js';
import { cam, easeOff, renderer } from './view/base/scene.js';
import { cheer, dressCourt } from './view/court/arena.js';
import { animateChar, chars, pose } from './view/players/characters.js';
import { updateParticles } from './view/court/particles.js';
import { updateMarkers } from './view/court/markers.js';
import { updateCrowd } from './view/court/crowd.js';
import { updateFans } from './view/court/fans.js';
import { capture, placeBall } from './view/base/motion.js';
import { draw, moveCamera, warmUp } from './view/feel/camera.js';
import { countFrame, updateHud } from './view/screens/hud.js';
import { readInput, release } from './view/controls/input.js';
import { updating } from './view/base/update.js';
import { tickLesson } from './view/screens/lessons.js';
import { poseLineup } from './view/screens/lineup.js';
import { checkRematch, onEvent, openMenu } from './view/screens/menus.js';

let last = performance.now();
let acc = 0;
let codeMs = 0;
let drawn = 0;
let bgLast = 0;
let dressedFor = '';

// Run the sim in fixed steps, however long the frame took
function advance(dt) {
  acc += dt;
  let n = 0;
  while (acc >= STEP) {
    acc -= STEP;
    if (++n > 12) {
      acc = 0;
      break;
    }
    const { net } = app;
    let events;
    if (net && net.st === 'play') {
      events = net.step(app.playing && net.seat >= 0 ? readInput() : { x: 0, z: 0 });
    } else {
      if (app.playing) {
        sim.players[app.meId].input = readInput();
      }
      sim.step();
      events = sim.events.splice(0);
    }
    capture();
    events.forEach(onEvent);
    tickLesson(events);
  }
  checkRematch();
}

function frame(now) {
  requestAnimationFrame(frame);
  countFrame(now - last, codeMs);
  const raw = Math.min(0.1, (now - last) / 1000);
  last = now; // real seconds. dt is game seconds: slower in slow motion, 0 when paused
  if (document.hidden) {
    return;
  }
  if (now - drawn > 250) {
    acc = 0;
  }
  drawn = performance.now();
  easeOff(raw);
  let dt = raw;
  if (app.paused) {
    dt = 0;
  } else if (fx.slowmo > 0) {
    fx.slowmo -= raw;
    dt *= 0.35;
  }
  app.time += dt;
  if (app.preview || (app.lineup && !app.net)) {
    checkRematch();
  } else {
    advance(dt);
  }
  app.net?.pump();

  const rules = sim.twists.map((t) => t.id + t.team).join();
  if (rules !== dressedFor) {
    dressedFor = rules;
    dressCourt(sim);
  }
  const between = acc / STEP;
  placeBall(between, dt);
  for (const c of chars) {
    animateChar(c, between, dt);
  }
  if (app.preview) {
    pose(chars[app.meId]);
  } else if (app.lineup) {
    poseLineup();
  }
  updateMarkers(dt);
  updateCrowd(dt);
  updateFans(dt);
  updateParticles(dt, raw);
  fx.hype = Math.max(0, fx.hype - dt * 0.3);
  if (!calm) {
    cheer(app.time, dt);
  }
  const look = moveCamera(raw);
  if (app.playing) {
    updateHud(look);
  }
  draw(raw);
  codeMs = performance.now() - drawn;
}

// A host whose tab is covered or in the background still has to run everyone's match, and page timers stop
// there. Worker timers don't.
try {
  const w = new Worker(
    URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })),
  );
  w.onmessage = () => {
    const t = performance.now();
    if (!app.net || t - drawn < 250) {
      bgLast = 0;
      return;
    }
    const d = bgLast ? Math.min(0.15, (t - bgLast) / 1000) : 0;
    bgLast = t;
    if (app.net.role === 'host') {
      advance(d);
    }
    app.net?.pump();
  };
} catch {}
document.addEventListener('visibilitychange', () => {
  release();
  bgLast = 0;
  last = performance.now();
});

await new Promise((r) => setTimeout(r, 30)); // let the loading bar move before the phone gets stuck in
warmUp();
last = performance.now();
requestAnimationFrame(frame);
if (!(await updating())) {
  openMenu();
}
// for the browser test, and for poking at in the console
window.__game = {
  sim,
  renderer,
  cam,
  get net() {
    return app.net;
  },
};
