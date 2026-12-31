// What the crowd joins in with, drawn: the banana peel, the spilled drink and the dog. sim/crowd.js decides
// what they do.
import { PITCH } from '../../sim/rules.js';
import { PRANK, lasting } from '../../sim/crowd.js';
import { T, app, sim } from '../base/setup.js';
import { fuse, mesh, scene } from '../base/scene.js';
import { burst } from './particles.js';
import { chars } from '../players/characters.js';
import { hiss, tone } from '../feel/sound.js';

const box = (x, y, z) => new T.BoxGeometry(x, y, z);
const cup = (a, b, h) => new T.CylinderGeometry(a, b, h, 6);
const group = (parent = scene) => {
  const g = new T.Group();
  parent.add(g);
  return g;
};
const lift = new T.Matrix4();
const strip = (g, turn, tone, w, d, y, z, tilt) => {
  const m = mesh(box(w, 0.07, d), tone, 0, 0, 0, g);
  m.geometry.applyMatrix4(lift.makeRotationX(tilt)).applyMatrix4(lift.makeTranslation(0, y, z));
  m.rotation.y = turn;
};

const peel = group();
for (let i = 0; i < 4; i++) {
  const a = (i * Math.PI) / 2 + 0.3;
  strip(peel, a, 0xffce1f, 0.32, 0.52, 0.42, 0.25, 0.75);
  strip(peel, a, i % 2 ? 0xffce1f : 0xfff0b0, 0.27, 0.57, 0.12, 0.65, 0.25);
}
mesh(box(0.16, 0.32, 0.16), 0x8a5a2b, 0, 0.72, 0, peel).rotation.z = 0.2;
fuse(peel);
const soda = group();
{
  mesh(cup(0.3, 0.22, 0.8), 0xf0453a, 0, 0, 0, soda);
  mesh(cup(0.31, 0.29, 0.16), 0xfffaf0, 0, 0.1, 0, soda);
  mesh(box(0.06, 0.5, 0.06), 0xfffaf0, 0, 0.6, 0, soda);
}
fuse(soda);
const flat = (r, n, color, opacity, y) => {
  const m = mesh(
    new T.CircleGeometry(r, n),
    new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
    0,
    y,
    0,
    scene,
    false,
  );
  m.rotation.x = -Math.PI / 2;
  return m;
};
const puddle = flat(1, 7, 0x5a3320, 0.85, 0.02);
const shade = flat(1, 12, 0x16204f, 0.4, 0.028);
const dog = group();
const trunk = group(dog);
const legs = [0, 1].map(() => group(dog));
{
  const C = 0xb0703f;
  mesh(box(0.46, 0.48, 1.04), C, 0, 0.66, 0, trunk);
  mesh(box(0.46, 0.48, 0.5), C, 0, 1.15, 0.63, trunk);
  mesh(box(0.24, 0.2, 0.3), 0x16204f, 0, 1.06, 0.98, trunk);
  mesh(box(0.11, 0.55, 0.11), C, 0, 1.08, -0.55, trunk).rotation.x = -0.5;
  for (const s of [-1, 1]) {
    mesh(box(0.15, 0.36, 0.09), 0x6b4630, s * 0.22, 1.4, 0.5, trunk).rotation.z = -s * 0.3;
    mesh(box(0.07, 0.1, 0.02), 0x16204f, s * 0.12, 1.24, 0.89, trunk);
    for (const [i, t] of [
      [0, 1],
      [1, -1],
    ]) {
      mesh(box(0.14, 0.46, 0.14), C, s * 0.15, -0.2, 0, legs[i]).name = 'leg' + t;
    }
  }
  fuse(trunk);
  legs.forEach((g, i) => {
    fuse(g);
    g.position.set(0, 0.46, i ? -0.38 : 0.38);
  });
}
const all = [peel, soda, puddle, shade, dog];
for (const o of all) {
  o.visible = false;
}

let was = null;
let stride = 0;
let landed = false;
const at = new T.Vector3();
export function updateCrowd(dt) {
  for (const c of chars) {
    if (c.player.wet > 0 && c.player.state === 'up' && dt && Math.random() < dt * 20) {
      burst(c.root.position.x, 0.1, c.root.position.z, 1, [0x5a3320, 0x9be8ff], 1.5, 0.13, 0.35);
    }
  }
  const P = sim.prank;
  const fresh = P && (!was || was.kind !== P.kind || was.sx !== P.sx || was.sz !== P.sz);
  for (const o of all) {
    o.visible = false;
  }
  if (!P) {
    was = null;
    return;
  }
  if (fresh) {
    at.set(P.x, 0, P.z);
    landed = P.t > PRANK.fly;
  }
  was = { kind: P.kind, sx: P.sx, sz: P.sz };
  at.x += (P.x - at.x) * Math.min(1, dt * 25);
  at.z += (P.z - at.z) * Math.min(1, dt * 25); // glides over the host's corrections
  if (P.kind === 2) {
    const over = Math.max(0, 1 - Math.abs(Math.abs(at.x) - PITCH.w / 2 - 0.2) / 2);
    const s = Math.hypot(P.vx, P.vz);
    stride += s * dt * 1.9; // up and over the boards
    dog.visible = shade.visible = true;
    dog.position.set(at.x, Math.sin((over * Math.PI) / 2) * 1.5 + Math.abs(Math.sin(stride)) * 0.14, at.z);
    if (s > 0.5) {
      dog.rotation.y = Math.atan2(P.vx, P.vz);
    }
    legs.forEach((g, i) => {
      g.rotation.x = Math.sin(stride + i * 2.2) * 0.9;
    });
    trunk.rotation.x = Math.sin(stride) * 0.1;
    shade.position.x = at.x;
    shade.position.z = at.z;
    shade.scale.setScalar(0.6);
    return;
  }
  const k = Math.min(1, P.t / PRANK.fly);
  const thing = P.kind ? soda : peel;
  const left = PRANK.fly + lasting(P.kind, sim.tune) - P.t;
  const slide = Math.hypot(P.vx, P.vz);
  if (k < 1) {
    // out of the stands, with a shadow growing where it will land
    thing.visible = shade.visible = true;
    thing.position.set(
      P.sx + (P.x - P.sx) * k,
      2 * (1 - k) + Math.sin(k * Math.PI) * 5,
      P.sz + (P.z - P.sz) * k,
    );
    thing.rotation.set(app.time * 9, app.time * 4, 0);
    shade.position.x = P.x;
    shade.position.z = P.z;
    shade.scale.setScalar(0.35 + k * (P.kind ? 1 : 0.6));
    return;
  }
  if (!landed) {
    landed = true;
    burst(P.x, 0.2, P.z, 10, P.kind ? [0x5a3320, 0x9be8ff, 0xf0453a] : [0xffce1f, 0xfff0b0], 4, 0.18, 0.4);
    if (app.playing) {
      hiss(P.kind ? 900 : 500, 0.18, 0.3);
      tone(P.kind ? 240 : 170, 70, 0.12, 0.25, 'triangle');
    }
  }
  if (left < 2.5 && Math.sin(app.time * 24) < 0) {
    return;
  }
  thing.visible = true;
  if (P.kind) {
    puddle.visible = true;
    puddle.position.x = P.x;
    puddle.position.z = P.z;
    puddle.scale.setScalar(PRANK.reach[1] * Math.min(1, 0.3 + (P.t - PRANK.fly) * 3));
    soda.position.set(P.x + 0.9, 0.28, P.z - 0.5);
    soda.rotation.set(0, 0.4, 1.5);
  } else {
    peel.position.set(at.x, 0, at.z);
    peel.rotation.set(0, slide ? app.time * 16 : 0.5, 0);
    if (slide && dt) {
      burst(at.x, 0.1, at.z, 1, [0xffce1f], 1, 0.12, 0.3);
    }
  }
}
