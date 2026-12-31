// Who's watching. Folded card, like the players: bodies face the court and heads follow the ball. There's one
// set of people, handed to whichever place you're in. And the judges.
import { PITCH } from '../../sim.js';
import { T, app, calm, fx, sim } from '../base/setup.js';
import { canvasTex, dummy, fuse, mesh, scene, tint } from '../base/scene.js';
import { PLACES, SHIRTS } from './places.js';

const BOTH = [-1, 1];
const WHITE = 0xffffff; // gets each person's own colour on top
const SHADED = 0xdedede; // the same, a bit darker
const NAVY = 0x16204f;
const SKINS = [0xf2c29b, 0x8d5a3b, 0xd99b6c, 0x5b3a29];
const HAIRS = [0x3a2418, 0xc4482a, NAVY, 0xe8c860];
const COATS = [0xb0703f, 0xfff4dc, 0x6b4630, 0xe0b070]; // the dogs'

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const tube = (top, bottom, height, sides, open) =>
  new T.CylinderGeometry(top, bottom, height, sides, 1, open);

// ---------- Every place, built and hidden ----------
// Each is { group, people, dogs }. people and dogs are where they sit
const built = {};
for (const [id, place] of Object.entries(PLACES)) {
  const group = new T.Group();
  const people = [];
  const dogs = [];
  const sit = (x, y, z) => people.push({ x, y, z, offBeat: Math.random() * 6 });
  const dog = (x, z) => dogs.push({ x, z });
  place.build(group, sit, dog);
  scene.add(fuse(group));
  group.visible = false;
  built[id] = { group, people, dogs };
}
let here = built.street;

// ---------- The people and the dogs ----------
// Everyone's the same shape in a different colour, so all the bodies are one thing to draw, and all the heads
const card = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const mostOf = (kind) => Math.max(...Object.values(built).map((place) => place[kind].length));

function copies(count, colorOf, build) {
  const one = new T.Group();
  build(one);
  const all = new T.InstancedMesh(fuse(one).children[0].geometry, card, count);
  for (let i = 0; i < count; i++) {
    all.setColorAt(i, tint.set(colorOf(i)));
  }
  all.frustumCulled = false;
  scene.add(all);
  return all;
}

const bodies = copies(
  mostOf('people'),
  (i) => SHIRTS[(i * 7) % 4],
  (group) => {
    mesh(tube(0.2, 0.46, 0.86, 6, true), WHITE, 0, 0.58, 0, group).scale.z = 0.8;
    for (const side of BOTH) {
      const arm = mesh(tube(0.1, 0.19, 0.6, 4, true), SHADED, side * 0.4, 0.62, 0.05, group);
      arm.rotation.z = side * 0.5;
    }
    mesh(box(0.46, 0.2, 0.24), NAVY, 0, 0.1, 0.03, group);
  },
);
const heads = copies(
  mostOf('people'),
  (i) => SKINS[(i * 5) % 4],
  (group) => {
    mesh(tube(0.23, 0.27, 0.42, 6, true), WHITE, 0, 0.21, 0, group);
    for (const side of BOTH) {
      mesh(new T.PlaneGeometry(0.085, 0.12), NAVY, side * 0.1, 0.2, 0.255, group);
    }
  },
);
const hair = copies(
  mostOf('people'),
  (i) => HAIRS[(i * 3) % 4],
  (group) => {
    mesh(tube(0.17, 0.26, 0.14, 6), WHITE, 0, 0.46, -0.01, group);
    mesh(box(0.42, 0.26, 0.1), WHITE, 0, 0.3, -0.21, group);
  },
);
const pack = copies(
  mostOf('dogs'),
  (i) => COATS[i % 4],
  (group) => {
    mesh(box(0.3, 0.32, 0.72), WHITE, 0, 0.44, 0, group);
    mesh(box(0.3, 0.32, 0.34), WHITE, 0, 0.78, 0.42, group);
    mesh(box(0.16, 0.14, 0.2), NAVY, 0, 0.72, 0.66, group);
    mesh(box(0.07, 0.36, 0.07), WHITE, 0, 0.72, -0.38, group).rotation.x = -0.5;
    for (const side of BOTH) {
      const ear = mesh(box(0.1, 0.24, 0.06), 0x9a9a9a, side * 0.15, 0.95, 0.34, group);
      ear.rotation.z = -side * 0.3;
      for (const end of BOTH) {
        mesh(box(0.09, 0.3, 0.09), SHADED, side * 0.1, 0.15, end * 0.27, group);
      }
    }
  },
);

const watched = { x: 0, z: 0 }; // what they're all looking at: the ball, a little late

function put(copy, i, x, y, z, turn) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, turn, 0);
  dummy.updateMatrix();
  copy.setMatrixAt(i, dummy.matrix);
}

function watch(time) {
  const ball = sim.ball.translation();
  watched.x += (ball.x - watched.x) * 0.12;
  watched.z += (ball.z - watched.z) * 0.12;
  const towardsBall = (x, z) => Math.atan2(watched.x - x, watched.z - z);

  here.people.forEach(({ x, y, z, offBeat }, i) => {
    const bounce = Math.abs(Math.sin(time * (3 + fx.hype * 6) + offBeat)) * (0.03 + fx.hype * 0.7);
    const isAtSide = Math.abs(x) > PITCH.w / 2;
    const look = towardsBall(x, z);
    put(bodies, i, x, y + bounce, z, isAtSide ? Math.atan2(-x, 0) : Math.atan2(0, -z));
    put(heads, i, x, y + bounce + 1, z, look);
    put(hair, i, x, y + bounce + 1, z, look);
  });
  here.dogs.forEach(({ x, z }, i) => {
    const jump = fx.hype * Math.abs(Math.sin(time * 9 + i)) * 0.5;
    put(pack, i, x, jump, z, towardsBall(x, z));
  });
  dummy.rotation.set(0, 0, 0);
  for (const copy of [bodies, heads, hair, pack]) {
    copy.instanceMatrix.needsUpdate = true;
  }
}

// Everyone moves to another place. False if they're there already
export function moveTo(id) {
  const next = built[id];
  if (next.group.visible) {
    return false;
  }
  here.group.visible = false;
  here = next;
  here.group.visible = true;
  for (const copy of [bodies, heads, hair]) {
    copy.count = here.people.length;
  }
  pack.count = here.dogs.length;
  pack.visible = here.dogs.length > 0;
  return true;
}
export const settle = () => watch(0);

// ---------- The judges ----------
// Three beside each goal, for the big hits. The third is never impressed
const SCORES = ['9', '9', '2'];
const HELD_UP = 1.6; // seconds
const REST = 6; // and until they'll do it again
const cards = new T.MeshLambertMaterial({
  transparent: true,
  map: canvasTex(704, 160, (pen) => {
    SCORES.forEach((score, i) => {
      pen.fillStyle = '#fffaf0';
      pen.fillRect(20 + i * 250, 6, 164, 148);
      pen.fillStyle = score === '9' ? '#2748e0' : '#e0482a';
      pen.font = "116px 'Bowlby One',Impact,sans-serif";
      pen.textAlign = 'center';
      pen.fillText(score, 102 + i * 250, 122);
    });
  }),
});
const judges = new T.Group();
for (const end of BOTH) {
  const z = end * (PITCH.l / 2 + 0.6);
  const row = mesh(new T.PlaneGeometry(5.4, 1.23), cards, end * 7, 0, z, judges, false);
  row.rotation.y = end < 0 ? 0 : Math.PI;
}
scene.add(fuse(judges));
judges.visible = false;

let heldUp = 0; // seconds left
let resting = 0;
export function judge() {
  if (calm || resting > 0) {
    return;
  }
  heldUp = HELD_UP;
  resting = REST;
}

function updateJudges(dt) {
  heldUp = Math.max(0, heldUp - dt);
  resting -= dt;
  judges.visible = heldUp > 0;
  const goingUp = (HELD_UP - heldUp) * 6;
  const goingDown = heldUp * 5;
  judges.position.y = 1.1 + Math.min(1, goingDown, goingUp) * 1.1;
}

// ---------- Every frame ----------
let frames = 0;
export function cheer(time, dt) {
  updateJudges(dt);
  // Every other frame is plenty for a crowd, and only for goals on a slow device
  frames++;
  const isBored = app.lite && fx.hype < 0.05;
  if (frames % 2 || isBored) {
    return;
  }
  watch(time);
}
