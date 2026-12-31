// The frame rate, for testing on real phones. The worst frame is what you feel as a stutter.
//
// The last lines remember the best and the slowest half second since it was switched on, so one screenshot says
// what went wrong. "code" is the time spent in our own code: if that's small when it's slow, it's the drawing,
// or the phone holding itself back.
import { $, app, sim } from '../base/setup.js';
import { renderer } from '../base/scene.js';

const EVERY = 500; // ms between updates
const SETTLE = 4; // updates that don't count at the start of a match: two seconds

const EMPTY = { frames: 0, ms: 0, codeMs: 0, worst: 0 };
const recent = { ...EMPTY }; // since the last update
let best = 0;
let slowest = null;
let settling = SETTLE;

// ms: since the last frame. codeMs: how much of it was ours
export function countFrame(ms, codeMs) {
  if ($('fps').hidden === app.fps) {
    $('fps').hidden = !app.fps;
  }
  if (!app.fps) {
    slowest = null;
    best = 0;
    return;
  }
  recent.frames++;
  recent.ms += ms;
  recent.codeMs += codeMs;
  recent.worst = Math.max(recent.worst, ms);
  if (recent.ms >= EVERY) {
    showFrames();
    Object.assign(recent, EMPTY);
  }
}

function showFrames() {
  const fps = Math.round((recent.frames * 1000) / recent.ms);
  const code = `code ${(recent.codeMs / recent.frames).toFixed(1)} ms`;
  const sharpness = `${renderer.getPixelRatio().toFixed(1)}x${app.lite ? ' lite' : ''}`;
  remember(fps, `${fps} fps, ${sim.phase}\n${code}\n${sharpness}`);
  const lines = [
    `${fps} fps`,
    `worst ${Math.round(recent.worst)} ms`,
    `${renderer.info.render.calls} drawn`,
    code,
    sharpness,
  ];
  if (slowest) {
    lines.push('', `best ${best} fps`, 'slowest:', slowest.text);
  }
  $('fps').textContent = lines.join('\n');
}

function remember(fps, text) {
  if (!app.playing || app.paused) {
    settling = SETTLE;
    return;
  }
  if (settling > 0) {
    settling--;
    return;
  }
  best = Math.max(best, fps);
  if (!slowest || fps < slowest.fps) {
    slowest = { fps, text };
  }
}
