// The impact frame: for an instant the world drops out, leaving ink silhouettes on a burst.
import { T, app, fx, rand } from '../base/setup.js';
import { cam, mesh, renderer, scene } from '../base/scene.js';
import { ballMesh } from '../players/ball.js';
import { chars } from '../players/characters.js';

const APART = 0.5; // seconds, so never more than two a second
let wait = 0; // until there can be another
const at = new T.Vector3();

// seconds: how long it stays
export function flash(x, y, z, seconds) {
  if (!app.flash || wait > 0) {
    return;
  }
  fx.impact = seconds;
  wait = APART;
  at.set(x, y, z);
}
export const coolDown = (dt) => {
  wait -= dt;
};

const POINTS = 18;
function starShape() {
  const shape = new T.Shape();
  for (let i = 0; i < POINTS * 2; i++) {
    const angle = (i / (POINTS * 2)) * Math.PI * 2;
    const isInner = i % 2;
    const radius = isInner ? 0.42 : rand(0.8, 1.25);
    const corner = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (i === 0) {
      shape.moveTo(...corner);
    } else {
      shape.lineTo(...corner);
    }
  }
  return new T.ShapeGeometry(shape);
}
const card = new T.MeshBasicMaterial({ color: 0xfff4dc, fog: false });
const star = mesh(starShape(), card, 0, 0, 0, scene, false);
star.visible = false;
const ink = new T.MeshBasicMaterial({ color: 0x16204f, fog: false });
const yellow = new T.Color(0xffce1f);
const sky = scene.background;

// Instead of the usual picture
export function drawImpact() {
  const hidden = scene.children.filter((thing) => thing.visible && !thing.isLight);
  show(hidden, false);
  drawStar();
  drawSilhouettes();
  show(hidden, true);
}

const towards = new T.Vector3(); // scratch
function drawStar() {
  towards.copy(at).sub(cam.position).normalize();
  star.position.copy(at).addScaledVector(towards, 3); // behind them
  star.quaternion.copy(cam.quaternion);
  star.rotateZ(rand(0, 6));
  star.scale.setScalar(6.5);
  star.visible = true;
  scene.background = yellow;
  renderer.render(scene, cam);
  star.visible = false;
}

// The players and the ball, over the top of the star
function drawSilhouettes() {
  show([...chars.map((char) => char.root), ballMesh], true);
  show(
    chars.filter((char) => char.hatFly).map((char) => char.hat),
    true,
  );
  scene.background = null;
  scene.overrideMaterial = ink;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, cam);
  renderer.autoClear = true;
  scene.overrideMaterial = null;
  scene.background = sky;
}

function show(things, isVisible) {
  for (const thing of things) {
    thing.visible = isVisible;
  }
}
