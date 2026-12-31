// The coach's things: the fans who play for him, the sign he holds up, the clipboard's swish and the ring
// where a punt will land. sim/characters/fans.js decides what the fans do.
import { PITCH } from '../../sim/rules.js';
import { PUNT, SMACK } from '../../sim/characters/coach.js';
import { FAN, NOW } from '../../sim/characters/fans.js';
import { T, TEAM, app, sim } from '../base/setup.js';
import { canvasTex, fuse, jointed, mesh, onFloor, scene } from '../base/scene.js';
import { burst } from './particles.js';
import { chars } from '../players/characters.js';

const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const PAPER = 0xfffaf0;
const CUP = 0xf0453a;
const COLA = 0x5a3320;
const FULL_TURN = Math.PI * 2;

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const tube = (top, bottom, height, sides = 6) => new T.CylinderGeometry(top, bottom, height, sides);

// ---------- What a fan is made of ----------
// Built like the crowd, not like a player: a cone on two thin legs. A scarf and a foam finger in the team's
// colour, and a drink he won't put down. Each team has two
const LOOKS = [
  { skin: 0xf2c29b, shirt: 0x8fae5a, hair: 0xe8b93a },
  { skin: 0x7a4a30, shirt: 0xb06bff, hair: 0x3a2418 },
];

function buildFan(team, look) {
  const root = new T.Group();
  scene.add(root);
  root.scale.setScalar(1.28);
  root.visible = false;

  const top = addJoint(root, 0, 0);
  addBody(top, look);
  addScarf(top, TEAM[team]);
  const legs = [-1, 1].map((side) => {
    const leg = addJoint(root, side * 0.15, 0.36);
    mesh(tube(0.09, 0.09, 0.34, 5), 0x6a7390, 0, -0.14, 0, leg);
    mesh(box(0.15, 0.1, 0.26), NAVY, 0, -0.31, 0.04, leg);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = addJoint(top, side * 0.27, 1.02);
    mesh(tube(0.1, 0.13, 0.42, 5), look.shirt, 0, -0.18, 0, arm);
    mesh(box(0.13, 0.13, 0.13), look.skin, 0, -0.44, 0, arm);
    if (side > 0) {
      addDrink(arm);
    } else {
      addFoamFinger(arm, TEAM[team]);
    }
    return arm;
  });

  const joints = [top, ...legs, ...arms];
  for (const joint of joints) {
    fuse(joint);
  }
  jointed(root, joints);
  return { root, top, legs, arms, stride: 0, wasHere: false };
}

function addJoint(parent, x, y) {
  const joint = new T.Group();
  joint.position.set(x, y, 0);
  parent.add(joint);
  return joint;
}

function addBody(top, { skin, shirt, hair }) {
  mesh(tube(0.2, 0.47, 0.86), shirt, 0, 0.72, 0, top).scale.z = 0.85;
  mesh(tube(0.23, 0.27, 0.42), skin, 0, 1.36, 0, top);
  for (const side of [-1, 1]) {
    mesh(box(0.08, 0.12, 0.02), NAVY, side * 0.1, 1.36, 0.25, top); // eye
  }
  mesh(tube(0.17, 0.27, 0.14), hair, 0, 1.6, -0.01, top);
  mesh(box(0.42, 0.28, 0.1), hair, 0, 1.44, -0.21, top);
}

// Striped, once round the neck with an end hanging down
function addScarf(top, teamColor) {
  const stripe = (i) => (i % 2 ? teamColor : CREAM);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * FULL_TURN;
    const x = Math.sin(angle) * 0.25;
    const z = Math.cos(angle) * 0.25;
    mesh(box(0.27, 0.16, 0.09), stripe(i), x, 1.1, z, top).rotation.y = angle;
  }
  for (let i = 0; i < 4; i++) {
    const piece = mesh(box(0.16, 0.13, 0.05), stripe(i), -0.14, 1 - i * 0.13, 0.27 + i * 0.045, top);
    piece.rotation.x = -0.3;
  }
}

function addDrink(arm) {
  mesh(tube(0.13, 0.1, 0.3), CUP, 0, -0.46, 0.14, arm);
  mesh(tube(0.135, 0.135, 0.06), PAPER, 0, -0.33, 0.14, arm);
  mesh(box(0.03, 0.24, 0.03), PAPER, 0.02, -0.22, 0.14, arm);
}

function addFoamFinger(arm, teamColor) {
  mesh(box(0.26, 0.3, 0.13), teamColor, 0, -0.55, 0.02, arm);
  mesh(box(0.1, 0.36, 0.13), teamColor, 0.05, -0.84, 0.02, arm);
}

// In the order sim.fans numbers them: team * 2 + k
const fans = [0, 1].flatMap((team) => LOOKS.map((look) => buildFan(team, look)));

// ---------- Marks on the court ----------
const addMark = (shape, color, y, opacity) => {
  const mark = onFloor(shape, color, y, { opacity, side: T.DoubleSide });
  mark.rotation.order = 'YXZ';
  mark.visible = false;
  return mark;
};
// Round each fan's feet: how long he's got left
const CLOCK_STEPS = 24;
const clocks = fans.map((_, i) => {
  const team = Math.floor(i / 2);
  return addMark(new T.RingGeometry(0.62, 0.8, CLOCK_STEPS), TEAM[team], 0.035, 0.85);
});
// Where a punt will land
const puntShadow = addMark(new T.CircleGeometry(PUNT.wide * 0.8, 12), NAVY, 0.03, 0.4);
const puntRing = addMark(new T.RingGeometry(PUNT.wide - 0.22, PUNT.wide, 12), 0xff2e4d, 0.036, 0.9);
// The clipboard going round
const swish = addMark(new T.RingGeometry(1.05, 1.75, 14, 1, 0, 2.2), PAPER, 1.1, 0.7);

// ---------- The sign ----------
// Held up while he calls a fan. One for each player, because anyone can be the coach
const signs = chars.map(() => {
  const sign = new T.Group();
  scene.add(sign);
  sign.visible = false;
  sign.rotation.x = -0.5;
  return sign;
});
const signFace = new T.MeshBasicMaterial({
  map: canvasTex(320, 170, (pen) => {
    pen.fillStyle = '#1f8a4c';
    pen.fillRect(0, 0, 320, 170);
    pen.fillStyle = '#fffaf0';
    pen.font = "118px 'Bowlby One',Impact,sans-serif";
    pen.textAlign = 'center';
    pen.fillText('IN', 160, 128);
  }),
});
for (const sign of signs) {
  mesh(box(1.7, 0.95, 0.1), NAVY, 0, 0, -0.06, sign, false);
  mesh(new T.PlaneGeometry(1.6, 0.85), signFace, 0, 0, 0.01, sign, false);
}

// ---------- Every frame ----------
export function updateFans(dt) {
  fans.forEach((model, i) => {
    const fan = sim.fans.find((each) => each.team * 2 + each.k === i);
    model.root.visible = !!fan;
    clocks[i].visible = false;
    if (fan) {
      glide(model, fan, dt);
      poseFan(model, fan, i, dt);
      updateClock(clocks[i], model, fan);
    }
    model.wasHere = !!fan;
  });
  updatePunt();
  updateSwish();
  updateSigns();
}

// Smooths over the host's corrections, unless he's only just come on or is suddenly somewhere else
function glide({ root, wasHere }, fan, dt) {
  const at = root.position;
  const isFar = Math.abs(fan.x - at.x) + Math.abs(fan.z - at.z) > 4;
  const share = isFar || !wasHere ? 1 : Math.min(1, dt * 20);
  at.x += (fan.x - at.x) * share;
  at.z += (fan.z - at.z) * share;
}

// Each part can change what the ones before it did
function poseFan(model, fan, i, dt) {
  const speed = Math.hypot(fan.vx, fan.vz);
  model.stride += dt * (3 + speed * 2.2);
  const swing = Math.sin(model.stride) * Math.min(1, speed / 3);
  const fromBoards = Math.abs(Math.abs(model.root.position.x) - PITCH.w / 2);
  const over = Math.max(0, 1 - fromBoards / 1.4); // 1 on top of the boards
  const isPlaying = fan.now === NOW.play;

  poseRunning(model, fan, swing, over);
  if (fan.now === NOW.climb || over > 0.2) {
    poseClimbing(model);
  }
  if (isPlaying && sim.phase === 'goal') {
    poseCheering(model, i);
  }
  if (isPlaying && fan.t > FAN.lasts - FAN.tired) {
    poseTired(model);
  }
  if (fan.now === NOW.flat) {
    poseFlat(model, fan, dt);
  }
}

function poseRunning({ root, top, legs, arms, stride }, fan, swing, over) {
  const isClimbing = fan.now === NOW.climb;
  root.position.y = Math.sin((over * Math.PI) / 2) * 1.5 + Math.abs(swing) * 0.08;
  root.rotation.set(0, isClimbing ? (-fan.sx * Math.PI) / 2 : Math.atan2(fan.vx, fan.vz), 0);
  legs[0].rotation.x = swing;
  legs[1].rotation.x = -swing;
  arms[0].rotation.set(-2.7 + swing * 0.4, 0, -0.3);
  arms[1].rotation.set(-0.9 + swing * 0.3, 0, 0.35);
  top.rotation.set(0.1, 0, Math.sin(stride) * 0.14);
}

function poseClimbing({ legs, arms }) {
  arms[1].rotation.x = -2.6;
  legs[0].rotation.x = -1.2;
}

function poseCheering({ root, arms }, i) {
  root.position.y += Math.abs(Math.sin(app.time * 9 + i)) * 0.35;
  arms[0].rotation.x = -2.8;
  arms[1].rotation.x = -2.8;
}

function poseTired({ top, arms }) {
  top.rotation.set(0.75 + Math.sin(app.time * 9) * 0.08, 0, 0);
  arms[0].rotation.set(-0.7, 0, 0);
  arms[1].rotation.set(-0.7, 0, 0);
}

// Over backwards, spilling his drink, then flat out
const LYING = 0.3; // how high he is once he's down
function poseFlat({ root, arms }, { t }, dt) {
  const at = root.position;
  at.y = Math.max(LYING, 0.4 + 8 * t - 11 * t * t);
  const isInAir = at.y > LYING + 0.01;
  root.rotation.x = isInAir ? -t * 9 : -Math.PI / 2;
  arms[0].rotation.x = -2.5;
  arms[1].rotation.x = -2.5;
  if (isInAir && dt && Math.random() < dt * 30) {
    burst(at.x, at.y + 0.8, at.z, 1, [COLA, PAPER], 2, 0.13, 0.4);
  }
}

function updateClock(clock, { root }, fan) {
  if (fan.now !== NOW.play) {
    return;
  }
  const left = 1 - fan.t / FAN.lasts;
  clock.visible = true;
  clock.position.x = root.position.x;
  clock.position.z = root.position.z;
  clock.geometry.setDrawRange(0, Math.max(0, Math.ceil(CLOCK_STEPS * left)) * 6);
}

// The shadow grows and the ring closes in as it comes down
function updatePunt() {
  const { lob } = sim;
  puntShadow.visible = !!lob;
  puntRing.visible = !!lob;
  if (!lob) {
    return;
  }
  for (const mark of [puntShadow, puntRing]) {
    mark.position.x = lob.x;
    mark.position.z = lob.z;
  }
  const done = Math.min(1, lob.t / PUNT.air);
  puntShadow.scale.setScalar(0.35 + done * 0.65);
  puntRing.scale.setScalar(1.6 - done * 0.6);
}

function updateSwish() {
  const swinger = chars.find(({ player }) => player.act?.kind === 'smack' && player.act.header);
  swish.visible = !!swinger;
  if (!swinger) {
    return;
  }
  const { player, root } = swinger;
  const done = 1 - player.act.t / SMACK.swing;
  swish.position.x = root.position.x;
  swish.position.z = root.position.z;
  swish.rotation.y = player.face + Math.PI - 2.37 + done * 2.4;
  swish.material.opacity = 0.75 * (1 - done * 0.7);
}

function updateSigns() {
  chars.forEach(({ player, root }, i) => {
    const sign = signs[i];
    sign.visible = player.act?.kind === 'sub' && player.state === 'act';
    if (sign.visible) {
      sign.position.set(root.position.x, 3, root.position.z);
    }
  });
}
