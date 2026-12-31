// Where the camera is: following the action, getting knocked by big hits, the look round as a match opens, and
// posing with the players in the menus.
import { $, T, app, calm, fx, rand, sim, tune } from '../base/setup.js';
import { baseFov, cam, stage, sun } from '../base/scene.js';
import { ballMesh } from '../players/ball.js';
import { STUDIO, chars, eye } from '../players/characters.js';
import { flip } from '../controls/input.js';

const { clamp, smoothstep } = T.MathUtils;
const isSideOn = () => app.view === 'side';
const isUpright = () => cam.aspect < 1; // a phone held upright

// Move it, once a frame. Returns the spot on the court it looks at, as { fx, fz }. dt is real seconds
export function moveCamera(dt) {
  if (app.preview || app.lineup) {
    return moveToStudio();
  }
  leaveStudio();
  const { player } = chars[app.meId];
  const way = app.playing ? flip() : 1; // which way you're attacking: 1 is the way blue does
  const subject = eye(); // the ball, or whatever a lesson or a celebration is about

  follow(subject, dt);
  const spot = lookSpot(way);
  aimAt(spot, way, distanceTo(subject, dt));
  shakeAbout(dt);
  cam.fov = baseFov - fx.fovKick + (app.playing && !calm ? player.sprint * 5 : 0);
  cam.updateProjectionMatrix();
  lookRound(way);
  moveSun(spot.x - 9, spot.z + 9, spot);
  return { fx: spot.x, fz: spot.z };
}

// ---------- Following ----------
const focus = new T.Vector3(); // glides after the action
let zoom = 0; // metres further back than usual

// Between you and the ball. Behind the menus, just the ball
function follow(subject, dt) {
  if (app.playing) {
    const you = chars[app.meId].root.position;
    const share = Math.min(1, dt * 5);
    focus.x += (you.x * 0.6 + subject.x * 0.4 - focus.x) * share;
    focus.z += (you.z * 0.62 + subject.z * 0.38 - focus.z) * share;
  } else {
    const share = Math.min(1, dt * 2);
    focus.x += (ballMesh.position.x * 0.6 - focus.x) * share;
    focus.z += (ballMesh.position.z * 0.7 + 1 - focus.z) * share;
  }
}

// Kept away from the edges, so you mostly see the court
function lookSpot(way) {
  if (isSideOn()) {
    return { x: clamp(focus.x, -3, 3), z: clamp(focus.z, -13, 13) };
  }
  return { x: clamp(focus.x, -6.5, 6.5), z: way * clamp(focus.z * way, -13, 12) };
}

// Pulls back when the ball gets away from you, and in close on a celebration
function distanceTo(subject, dt) {
  const apart = app.playing ? chars[app.meId].root.position.distanceTo(subject) : 0;
  const isCelebration = sim.phase === 'goal' && subject !== ballMesh.position;
  const wanted = isCelebration ? -6 : clamp((apart - 7) * 0.55, 0, 7);
  zoom += (wanted - zoom) * Math.min(1, dt * 2.5);
  return usualDistance() + zoom;
}
function usualDistance() {
  if (isSideOn()) {
    return isUpright() ? 23 : 18;
  }
  return isUpright() ? 19 : 17;
}

// Behind you looking up the pitch, or from the side
function aimAt({ x, z }, way, distance) {
  if (isSideOn()) {
    cam.position.set(x + way * distance * 0.76, distance * 0.6, z * 0.96);
    cam.lookAt(x + way * (isUpright() ? 2 : 0.6), 0.3, z * 0.96);
  } else {
    cam.position.set(x * 0.9, distance * (isUpright() ? 0.74 : 0.62), z + way * distance * 0.7);
    cam.lookAt(x, 0.3, z + way * lookAhead());
  }
}
// How far in front of the action it looks, so your thumbs and the menus don't cover it
function lookAhead() {
  if (app.playing) {
    return isUpright() ? 1.6 : -0.6;
  }
  return isUpright() ? 4.5 : 3;
}

function moveSun(x, z, at) {
  sun.position.set(x, 24, z);
  sun.target.position.set(at.x, 0, at.z);
}

// ---------- Big hits ----------
// It's on a spring: it slams the way the hit went, then snaps back
const SPRING = 260;
const DAMPING = 17;
const knock = new T.Vector3(); // how far it's been knocked
const knockSpeed = new T.Vector3();

export function punch(dx, dz, strength) {
  if (calm) {
    return;
  }
  knockSpeed.x += (dx || 0) * strength * 22 * tune.shake;
  knockSpeed.z += (dz || 0) * strength * 22 * tune.shake;
  fx.fovKick = Math.max(fx.fovKick, strength * 7 * tune.shake);
}

function shakeAbout(dt) {
  fx.shake = Math.max(0, fx.shake - dt * 2.4);
  fx.fovKick = Math.max(0, fx.fovKick - dt * 34);
  const step = Math.min(dt, 0.033); // the spring flies apart if a slow frame goes in all at once
  knock.addScaledVector(knockSpeed, step);
  knockSpeed.addScaledVector(knock, -SPRING * step).multiplyScalar(Math.max(0, 1 - DAMPING * step));

  const jitter = calm ? 0 : fx.shake * fx.shake * 0.8 * tune.shake;
  cam.position.add(knock);
  cam.position.x += rand(-jitter, jitter);
  cam.position.y += rand(-jitter, jitter);
  cam.rotateZ(rand(-jitter, jitter) * 0.07);
}

// ---------- As a match opens ----------
// A look at where you are, then it comes down behind you in time for the whistle
const usualPlace = new T.Vector3();
const usualTurn = new T.Quaternion();

function lookRound(way) {
  const share = isOpening() ? smoothstep(sim.timer, 0, 0.7) : 0; // 1 for the look round, 0 for behind you
  if (!share) {
    return;
  }
  usualPlace.copy(cam.position);
  usualTurn.copy(cam.quaternion);
  cam.position.set(way * (4 + sim.timer * 2), 7.5, way * 21);
  cam.lookAt(way * -1.5, 3.2, way * -12);
  cam.position.lerpVectors(usualPlace, cam.position, share);
  cam.quaternion.slerp(usualTurn, 1 - share);
}

function isOpening() {
  const nothingYet = [...sim.rounds, ...sim.score].every((count) => !count);
  return app.playing && !calm && !sim.practice && sim.phase === 'ready' && nothingYet;
}

// ---------- In the menus ----------
// While you choose how you look, or everyone's lined up: fit them into whatever part of the screen the menu
// leaves free
const LINEUP = { height: 4.9, width: 3.9, y: 2.7, lookY: 2.2 }; // metres
const ALONE = { height: 3, width: 2, y: 1.5, lookY: 1.15 };
let inStudio = false;

function moveToStudio() {
  inStudio = true;
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const menu = $('menu').getBoundingClientRect();
  const isBeside = menu.left > width * 0.2; // or it's underneath
  const freeWidth = isBeside ? menu.left : width;
  const freeHeight = isBeside ? height : Math.max(height * 0.2, menu.top);

  const shot = app.lineup ? LINEUP : ALONE;
  cam.fov = 36;
  const metres = Math.max((shot.height * height) / freeHeight, (shot.width * height) / freeWidth); // top to bottom
  const distance = metres / 2 / Math.tan((cam.fov * Math.PI) / 360);
  cam.position.set(STUDIO.x, shot.y, STUDIO.z - distance);
  cam.lookAt(STUDIO.x, shot.lookY, STUDIO.z);
  cam.setViewOffset(width, height, (width - freeWidth) / 2, (height - freeHeight) / 2, width, height);
  moveSun(STUDIO.x - 9, STUDIO.z - 12, STUDIO);
  return { fx: STUDIO.x, fz: STUDIO.z };
}

function leaveStudio() {
  if (inStudio) {
    inStudio = false;
    cam.clearViewOffset();
  }
}
