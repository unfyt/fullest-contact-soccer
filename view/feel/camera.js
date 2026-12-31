// Following the action, camera punches, the impact frame, and the close-up while aiming.
import { $, T, app, calm, fx, rand, sim, tune } from '../base/setup.js';
import { baseFov, cam, mesh, renderer, scene, stage, sun } from '../base/scene.js';
import { ballMesh } from '../players/ball.js';
import { STUDIO, chars, eye } from '../players/characters.js';
import { lasers } from '../court/markers.js';
import { flip } from '../controls/input.js';
import { tone } from './sound.js';

const focus = new T.Vector3();
const tv = new T.Vector3();
const v3 = new T.Vector3();
const aimPt = new T.Vector3();
const scopeCam = new T.PerspectiveCamera(34, 1, 0.1, 160);
const sd = { x: 0, z: 1 };
let zoom = 0;
let lastZone = '';
let scopeV = null;
let impactCd = 0;
let shadowBeat = 0;
const impactAt = new T.Vector3();
const pp = new T.Vector3();
const pv = new T.Vector3();
const turn = new T.Quaternion();
export const punch = (dx, dz, k) => {
  if (calm) {
    return;
  }
  pv.x += (dx || 0) * k * 22 * tune.shake;
  pv.z += (dz || 0) * k * 22 * tune.shake;
  fx.fovKick = Math.max(fx.fovKick, k * 7 * tune.shake);
};
// never more than two a second
export const boom = (x, y, z, len) => {
  if (!app.flash || impactCd > 0) {
    return;
  }
  fx.impact = len;
  impactCd = 0.5;
  impactAt.set(x, y, z);
};

// Draw everything once behind the loading screen. The first time a phone sees a material or a picture it has
// to stop and prepare it, and that's a hitch if it happens mid-match. tests/stress.test.js fails if anything
// slips through.
export function warmUp() {
  const hidden = [];
  const culled = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      culled.push(o);
      o.frustumCulled = false;
    }
  });
  cam.position.set(0, 12, 14);
  cam.lookAt(0, 0, 0);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, cam);
  for (const o of hidden) {
    o.visible = false;
  }
  for (const o of culled) {
    o.frustumCulled = true;
  }
  drawImpact();
}
// While you choose how you look: fit them into whatever part of the screen the menu leaves free
let posing = false;
function studio() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const box = $('menu').getBoundingClientRect();
  const beside = box.left > w * 0.2;
  const freeW = beside ? box.left : w;
  const freeH = beside ? h : Math.max(h * 0.2, box.top);
  const crowd = app.lineup;
  cam.fov = 36;
  const tall = ((crowd ? 4.9 : 3) * h) / freeH;
  const wide = ((crowd ? 3.9 : 2) * h) / freeW;
  const dist = Math.max(tall, wide) / 2 / Math.tan((cam.fov * Math.PI) / 360);
  cam.position.set(STUDIO.x, crowd ? 2.7 : 1.5, STUDIO.z - dist);
  cam.lookAt(STUDIO.x, crowd ? 2.2 : 1.15, STUDIO.z);
  cam.setViewOffset(w, h, (w - freeW) / 2, (h - freeH) / 2, w, h);
  sun.position.set(STUDIO.x - 9, 24, STUDIO.z - 12);
  sun.target.position.set(STUDIO.x, 0, STUDIO.z);
  posing = true;
  return { fx: STUDIO.x, fz: STUDIO.z };
}
// returns the spot it looks at
export function moveCamera(raw) {
  if (app.preview || app.lineup) {
    return studio();
  }
  if (posing) {
    posing = false;
    cam.clearViewOffset();
  }
  const me = chars[app.meId];
  const pm = me.player;
  const fl = app.playing ? flip() : 1;
  const soft = Math.min(raw, 0.033);
  // Camera: behind blue, always looking up the pitch, pulled between player and ball (or whatever a lesson is
  // about)
  const other = eye();
  const tall = cam.aspect < 1;
  if (app.playing) {
    focus.x += (me.root.position.x * 0.6 + other.x * 0.4 - focus.x) * Math.min(1, raw * 5);
    focus.z += (me.root.position.z * 0.62 + other.z * 0.38 - focus.z) * Math.min(1, raw * 5);
  } else {
    focus.x += (ballMesh.position.x * 0.6 - focus.x) * Math.min(1, raw * 2);
    focus.z += (ballMesh.position.z * 0.7 + 1 - focus.z) * Math.min(1, raw * 2);
  }
  const side = app.view === 'side';
  const x = T.MathUtils.clamp(focus.x, side ? -3 : -6.5, side ? 3 : 6.5);
  const z = side ? T.MathUtils.clamp(focus.z, -13, 13) : fl * T.MathUtils.clamp(focus.z * fl, -13, 12);
  const sep = app.playing ? me.root.position.distanceTo(other) : 0;
  const show = sim.phase === 'goal' && other !== ballMesh.position;
  // pull back when the ball gets away
  zoom += ((show ? -6 : T.MathUtils.clamp((sep - 7) * 0.55, 0, 7)) - zoom) * Math.min(1, raw * 2.5);
  const dist = (tall ? (side ? 23 : 19) : side ? 18 : 17) + zoom;
  fx.shake = Math.max(0, fx.shake - raw * 2.4);
  fx.fovKick = Math.max(0, fx.fovKick - raw * 34);
  pp.addScaledVector(pv, soft);
  // spring: slams the way the hit went, then snaps back
  pv.addScaledVector(pp, -260 * soft).multiplyScalar(Math.max(0, 1 - 17 * soft));
  const j = calm ? 0 : fx.shake * fx.shake * 0.8 * tune.shake;
  if (side) {
    cam.position.set(x + fl * dist * 0.76, dist * 0.6, z * 0.96);
    cam.lookAt(x + fl * (tall ? 2 : 0.6), 0.3, z * 0.96);
  } else {
    cam.position.set(x * 0.9, dist * (tall ? 0.74 : 0.62), z + fl * dist * 0.7);
    cam.lookAt(x, 0.3, z + fl * (app.playing ? (tall ? 1.6 : -0.6) : tall ? 4.5 : 3));
  }
  cam.position.add(pp);
  cam.position.x += rand(-j, j);
  cam.position.y += rand(-j, j);
  cam.rotateZ(rand(-j, j) * 0.07);
  cam.fov = baseFov - fx.fovKick + (app.playing && !calm ? pm.sprint * 5 : 0);
  cam.updateProjectionMatrix();
  // A match opens with a look at where you are, then comes down behind you in time for the whistle
  const opening =
    app.playing &&
    !calm &&
    !sim.practice &&
    sim.phase === 'ready' &&
    !sim.rounds[0] &&
    !sim.rounds[1] &&
    !sim.score[0] &&
    !sim.score[1]
      ? T.MathUtils.smoothstep(sim.timer, 0, 0.7)
      : 0;
  if (opening) {
    v3.copy(cam.position);
    turn.copy(cam.quaternion);
    cam.position.set(fl * (4 + sim.timer * 2), 7.5, fl * 21);
    cam.lookAt(fl * -1.5, 3.2, fl * -12);
    cam.position.lerpVectors(v3, cam.position, opening);
    cam.quaternion.slerp(turn, 1 - opening);
  }
  sun.position.set(x - 9, 24, z + 9);
  sun.target.position.set(x, 0, z);
  return { fx: x, fz: z };
}
export function draw(raw) {
  impactCd -= raw;
  renderer.info.reset();
  // once a frame at most, and not for an impact frame, which has none
  renderer.shadowMap.needsUpdate = fx.impact <= 0 && !(app.lite && ++shadowBeat % 2);
  if (fx.impact > 0) {
    fx.impact -= raw;
    drawImpact();
  } else {
    renderer.render(scene, cam);
  }
  drawScope(raw, chars[app.meId].player);
}
// Impact frame: for an instant the world drops out, leaving ink silhouettes on a burst
const star = (() => {
  const sh = new T.Shape();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const q = i % 2 ? 0.42 : rand(0.8, 1.25);
    sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  const m = mesh(
    new T.ShapeGeometry(sh),
    new T.MeshBasicMaterial({ color: 0xfff4dc, fog: false }),
    0,
    0,
    0,
    scene,
    false,
  );
  m.visible = false;
  return m;
})();
const ink = new T.MeshBasicMaterial({ color: 0x16204f, fog: false });
const sky = scene.background;
const burstBg = new T.Color(0xffce1f);
function drawImpact() {
  const hidden = scene.children.filter((o) => o.visible && !o.isLight);
  hidden.forEach((o) => {
    o.visible = false;
  });
  star.position.copy(impactAt).addScaledVector(tv.copy(impactAt).sub(cam.position).normalize(), 3);
  star.quaternion.copy(cam.quaternion);
  star.rotateZ(rand(0, 6));
  star.scale.setScalar(6.5);
  star.visible = true;
  scene.background = burstBg;
  renderer.render(scene, cam);
  star.visible = false;
  for (const c of chars) {
    c.root.visible = true;
  }
  for (const c of chars) {
    if (c.hatFly) {
      c.hat.visible = true;
    }
  }
  ballMesh.visible = true;
  scene.background = null;
  scene.overrideMaterial = ink;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, cam);
  renderer.autoClear = true;
  scene.overrideMaterial = null;
  scene.background = sky;
  hidden.forEach((o) => {
    o.visible = true;
  });
}
// Close-up panel while aiming. It stays up briefly after the shot, so you see what you did.
function drawScope(raw, pm) {
  const A = pm.aim;
  const el = $('scope');
  if (A?.v) {
    scopeV = A.v;
    sd.x = Math.sin(pm.face);
    sd.z = Math.cos(pm.face);
    fx.scopeHold = 0.01;
  } else {
    fx.scopeHold -= raw;
  }
  const on = app.playing && scopeV && (A?.v || fx.scopeHold > 0);
  if (!on) {
    if (!el.hidden) {
      el.hidden = true;
      el.classList.remove('zoomed');
      lastZone = '';
    }
    return;
  }
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const S = Math.round(Math.min(210, w * 0.54, h * 0.52));
  if (el.hidden) {
    el.hidden = false;
    el.style.width = el.style.height = S + 'px';
    el.classList.add('zoomed');
  }
  const t = chars[scopeV.id].root.position;
  scopeCam.position.set(t.x - sd.x * 4.6, 1.5, t.z - sd.z * 4.6);
  scopeCam.lookAt(t.x, Math.max(0.85, t.y), t.z);
  scopeCam.updateMatrixWorld();
  $('cross').hidden = !A;
  if (A) {
    v3.copy(aimPt.set(t.x - sd.z * A.u, t.y - 0.9 + A.h, t.z + sd.x * A.u)).project(scopeCam);
    $('cross').style.transform = `translate(${((v3.x + 1) * S) / 2}px,${((1 - v3.y) * S) / 2}px)`;
    if (A.zone !== lastZone) {
      lastZone = A.zone;
      $('zone').textContent = A.zone.toUpperCase();
      $('zone').style.background = A.zone === 'miss' ? '' : A.zone === 'head' ? '#ff2e4d' : '#2748e0';
      $('cross').classList.toggle('on', A.zone !== 'miss');
      if (A.zone !== 'miss') {
        tone(
          A.zone === 'head' ? 1250 : A.zone === 'body' ? 700 : 420,
          A.zone === 'head' ? 1250 : 420,
          0.05,
          0.14,
          'triangle',
        );
      }
    }
  }
  const x = Math.round(w / 2 - S / 2);
  const y = h - 72 - S;
  const lv = lasers.map((m) => m.visible);
  lasers.forEach((m) => {
    m.visible = false;
  });
  const mv = chars[app.meId].root.visible;
  chars[app.meId].root.visible = false;
  renderer.setScissorTest(true);
  renderer.setScissor(x, y, S, S);
  renderer.setViewport(x, y, S, S);
  renderer.render(scene, scopeCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  lasers.forEach((m, i) => {
    m.visible = lv[i];
  });
  chars[app.meId].root.visible = mv;
}
