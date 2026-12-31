// Putting it on the screen: the usual picture or an impact frame, then the close-up over the top.
import { app, fx } from '../base/setup.js';
import { cam, renderer, scene } from '../base/scene.js';
import { coolDown, drawImpact } from './impact.js';
import { drawCloseup } from './closeup.js';

let frames = 0;

// dt is real seconds
export function draw(dt) {
  coolDown(dt);
  renderer.info.reset();
  if (fx.impact > 0) {
    fx.impact -= dt;
    renderer.shadowMap.needsUpdate = false; // an impact frame has no shadows
    drawImpact();
  } else {
    renderer.shadowMap.needsUpdate = shadowsAreDue();
    renderer.render(scene, cam);
  }
  drawCloseup(dt);
}

// Once a frame, or every other frame on a slow device
function shadowsAreDue() {
  if (!app.lite) {
    return true;
  }
  frames++;
  return frames % 2 === 0;
}

// Draw everything once behind the loading screen. The first time a phone sees a material or a picture it has
// to stop and prepare it, and that's a hitch if it happens mid-match. tests/stress.test.js fails if anything
// slips through.
export function warmUp() {
  const hidden = [];
  const skipped = []; // things that aren't drawn when they're off screen
  scene.traverse((thing) => {
    if (!thing.visible) {
      hidden.push(thing);
      thing.visible = true;
    }
    if (thing.frustumCulled) {
      skipped.push(thing);
      thing.frustumCulled = false;
    }
  });
  cam.position.set(0, 12, 14);
  cam.lookAt(0, 0, 0);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, cam);
  for (const thing of hidden) {
    thing.visible = false;
  }
  for (const thing of skipped) {
    thing.frustumCulled = true;
  }
  drawImpact();
}
