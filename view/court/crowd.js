// What the crowd joins in with, drawn: the banana peel, the spilled drink and the dog. sim/crowd.js decides
// what they do.
import { PITCH } from '../../sim/rules.js';
import { PRANK, PRANKS, lasting } from '../../sim/crowd.js';
import { T, app, sim } from '../base/setup.js';
import { fuse, mesh, onFloor, scene } from '../base/scene.js';
import { burst } from './particles.js';
import { chars } from '../players/characters.js';
import { hiss, tone } from '../feel/sound.js';

const BANANA = 0xffce1f;
const PITH = 0xfff0b0;
const COLA = 0x5a3320;
const ICE = 0x9be8ff;
const CUP = 0xf0453a;
const PAPER = 0xfffaf0;
const FUR = 0xb0703f;
const NAVY = 0x16204f;

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const tube = (top, bottom, height) => new T.CylinderGeometry(top, bottom, height, 6);
const addGroup = (parent = scene) => {
  const group = new T.Group();
  parent.add(group);
  return group;
};

// ---------- The peel ----------
// Four strips, each bent in the middle
const move = new T.Matrix4(); // scratch
function addStrip(group, turn, color, { width, length, y, z, tilt }) {
  const strip = mesh(box(width, 0.07, length), color, 0, 0, 0, group);
  strip.geometry.applyMatrix4(move.makeRotationX(tilt)).applyMatrix4(move.makeTranslation(0, y, z));
  strip.rotation.y = turn;
}
const peel = addGroup();
for (let i = 0; i < 4; i++) {
  const turn = (i * Math.PI) / 2 + 0.3;
  const tip = i % 2 ? BANANA : PITH;
  addStrip(peel, turn, BANANA, { width: 0.32, length: 0.52, y: 0.42, z: 0.25, tilt: 0.75 });
  addStrip(peel, turn, tip, { width: 0.27, length: 0.57, y: 0.12, z: 0.65, tilt: 0.25 });
}
mesh(box(0.16, 0.32, 0.16), 0x8a5a2b, 0, 0.72, 0, peel).rotation.z = 0.2;
fuse(peel);

// ---------- The drink ----------
const drink = addGroup();
mesh(tube(0.3, 0.22, 0.8), CUP, 0, 0, 0, drink);
mesh(tube(0.31, 0.29, 0.16), PAPER, 0, 0.1, 0, drink);
mesh(box(0.06, 0.5, 0.06), PAPER, 0, 0.6, 0, drink); // the straw
fuse(drink);
const puddle = onFloor(new T.CircleGeometry(1, 7), COLA, 0.02, { opacity: 0.85 });

// Under anything in the air
const shadow = onFloor(new T.CircleGeometry(1, 12), NAVY, 0.028, { opacity: 0.4 });

// ---------- The dog ----------
const dog = addGroup();
const trunk = addGroup(dog);
const legs = [addGroup(dog), addGroup(dog)]; // front pair, back pair
mesh(box(0.46, 0.48, 1.04), FUR, 0, 0.66, 0, trunk);
mesh(box(0.46, 0.48, 0.5), FUR, 0, 1.15, 0.63, trunk); // head
mesh(box(0.24, 0.2, 0.3), NAVY, 0, 1.06, 0.98, trunk); // nose
mesh(box(0.11, 0.55, 0.11), FUR, 0, 1.08, -0.55, trunk).rotation.x = -0.5; // tail
for (const side of [-1, 1]) {
  mesh(box(0.15, 0.36, 0.09), 0x6b4630, side * 0.22, 1.4, 0.5, trunk).rotation.z = -side * 0.3; // ear
  mesh(box(0.07, 0.1, 0.02), NAVY, side * 0.12, 1.24, 0.89, trunk); // eye
  for (const pair of legs) {
    mesh(box(0.14, 0.46, 0.14), FUR, side * 0.15, -0.2, 0, pair);
  }
}
fuse(trunk);
legs.forEach((pair, i) => {
  fuse(pair);
  pair.position.set(0, 0.46, i ? -0.38 : 0.38);
});

const everything = [peel, drink, puddle, shadow, dog];
const hideAll = () => {
  for (const thing of everything) {
    thing.visible = false;
  }
};
hideAll();

// ---------- Every frame ----------
let last = null; // what was here a frame ago
let landed = false;
const at = new T.Vector3(); // where it's drawn, which glides over the host's corrections

export function updateCrowd(dt) {
  dripAll(dt);
  hideAll();
  const { prank } = sim;
  if (!prank) {
    last = null;
    return;
  }
  if (isNew(prank)) {
    at.set(prank.x, 0, prank.z);
    landed = prank.t > PRANK.fly;
  }
  last = { kind: prank.kind, sx: prank.sx, sz: prank.sz };
  const catchUp = Math.min(1, dt * 25);
  at.x += (prank.x - at.x) * catchUp;
  at.z += (prank.z - at.z) * catchUp;

  if (PRANKS[prank.kind] === 'dog') {
    drawDog(prank, dt);
  } else if (prank.t < PRANK.fly) {
    drawThrown(prank);
  } else {
    drawLanded(prank, dt);
  }
}

// It was thrown from somewhere else, or it's something else
const isNew = (prank) => !last || last.kind !== prank.kind || last.sx !== prank.sx || last.sz !== prank.sz;

// Anyone who's run through the drink
function dripAll(dt) {
  for (const { player, root } of chars) {
    if (player.wet > 0 && player.state === 'up' && dt && Math.random() < dt * 20) {
      burst(root.position.x, 0.1, root.position.z, 1, [COLA, ICE], 1.5, 0.13, 0.35);
    }
  }
}

let stride = 0;
function drawDog({ vx, vz }, dt) {
  const speed = Math.hypot(vx, vz);
  stride += speed * dt * 1.9;
  const fromBoards = Math.abs(Math.abs(at.x) - PITCH.w / 2 - 0.2);
  const over = Math.max(0, 1 - fromBoards / 2); // 1 on top of the boards
  const bounce = Math.abs(Math.sin(stride)) * 0.14;
  dog.visible = true;
  dog.position.set(at.x, Math.sin((over * Math.PI) / 2) * 1.5 + bounce, at.z);
  if (speed > 0.5) {
    dog.rotation.y = Math.atan2(vx, vz);
  }
  legs.forEach((pair, i) => {
    pair.rotation.x = Math.sin(stride + i * 2.2) * 0.9;
  });
  trunk.rotation.x = Math.sin(stride) * 0.1;
  drawShadow(at, 0.6);
}

function drawShadow({ x, z }, size) {
  shadow.visible = true;
  shadow.position.x = x;
  shadow.position.z = z;
  shadow.scale.setScalar(size);
}

const isDrink = (prank) => PRANKS[prank.kind] === 'drink';

// Out of the stands, with a shadow growing where it will land
function drawThrown(prank) {
  const thing = isDrink(prank) ? drink : peel;
  const done = prank.t / PRANK.fly;
  thing.visible = true;
  thing.position.set(
    prank.sx + (prank.x - prank.sx) * done,
    2 * (1 - done) + Math.sin(done * Math.PI) * 5,
    prank.sz + (prank.z - prank.sz) * done,
  );
  thing.rotation.set(app.time * 9, app.time * 4, 0);
  drawShadow(prank, 0.35 + done * (isDrink(prank) ? 1 : 0.6));
}

function drawLanded(prank, dt) {
  if (!landed) {
    landed = true;
    splat(prank);
  }
  // It blinks when it's about to go
  const left = PRANK.fly + lasting(prank.kind, sim.tune) - prank.t;
  const isBlinkedOff = left < 2.5 && Math.sin(app.time * 24) < 0;
  if (isBlinkedOff) {
    return;
  }
  if (isDrink(prank)) {
    drawPuddle(prank);
  } else {
    drawPeel(prank, dt);
  }
}

function splat(prank) {
  const wet = isDrink(prank);
  burst(prank.x, 0.2, prank.z, 10, wet ? [COLA, ICE, CUP] : [BANANA, PITH], 4, 0.18, 0.4);
  if (app.playing) {
    hiss(wet ? 900 : 500, 0.18, 0.3);
    tone(wet ? 240 : 170, 70, 0.12, 0.25, 'triangle');
  }
}

function drawPuddle({ kind, x, z, t }) {
  puddle.visible = true;
  puddle.position.x = x;
  puddle.position.z = z;
  puddle.scale.setScalar(PRANK.reach[kind] * Math.min(1, 0.3 + (t - PRANK.fly) * 3));
  drink.visible = true;
  drink.position.set(x + 0.9, 0.28, z - 0.5);
  drink.rotation.set(0, 0.4, 1.5);
}

function drawPeel({ vx, vz }, dt) {
  const isSliding = Math.hypot(vx, vz) > 0;
  peel.visible = true;
  peel.position.set(at.x, 0, at.z);
  peel.rotation.set(0, isSliding ? app.time * 16 : 0.5, 0);
  if (isSliding && dt) {
    burst(at.x, 0.1, at.z, 1, [BANANA], 1, 0.12, 0.3);
  }
}
