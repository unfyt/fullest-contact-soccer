// The four players: putting them together, and moving them every frame. Around this:
//   body.js      what they're made of and how they're painted
//   poses.js     where the arms and legs go in each move and celebration
//   loose.js     sleeves, hem, eyes, and the head ducking into the collar
//   ragdoll.js   going limp, and hats flying off
//   items.js     what each character wears
//   looks.js     hats you win
import { ITEMS } from '../../sim/items.js';
import { DIVE, KICK, partyOf } from '../../sim/rules.js';
import { T, TEAM, app, rand, sim } from '../base/setup.js';
import { canvasTex, mesh, scene } from '../base/scene.js';
import { burst } from '../court/particles.js';
import { ballMesh } from './ball.js';
import { EYES, REST, baseFace, restyle } from './body.js';
import { KIT } from './items.js';
import { hangStill, stare, updateLoose } from './loose.js';
import { DIVES, PARTIES, POSES, PROPS } from './poses.js';
import { flop, flyHat, returnHat } from './ragdoll.js';

const FULL_TURN = Math.PI * 2;

// ---------- Signs over their heads ----------
const OUTLINE = '#16204f';
function writeOutlined(pen, text, x, y, { size, outline, color, widest }) {
  pen.font = `${size}px 'Bowlby One',Impact,sans-serif`;
  pen.textAlign = 'center';
  pen.lineWidth = outline;
  pen.lineJoin = 'round';
  pen.strokeStyle = OUTLINE;
  pen.strokeText(text, x, y, widest);
  pen.fillStyle = color;
  pen.fillText(text, x, y, widest);
}

// Drawn on top of everything
function addSign(material, width, height, order) {
  const sign = new T.Sprite(material);
  sign.scale.set(width, height, 1);
  sign.renderOrder = order;
  sign.visible = false;
  scene.add(sign);
  return sign;
}

// The "!" before someone swings
const bang = new T.SpriteMaterial({
  depthTest: false,
  transparent: true,
  map: canvasTex(128, 192, (pen) => {
    writeOutlined(pen, '!', 64, 150, { size: 150, outline: 22, color: '#ffce1f' });
  }),
});

// Their name, which you only see online
export const setTag = (char, name) => {
  if (char.name === name) {
    return;
  }
  char.name = name;
  const { material } = char.tag;
  material.map?.dispose();
  if (!name) {
    return;
  }
  const color = char.player.team ? '#ffce1f' : '#a9c1ff';
  material.map = canvasTex(256, 64, (pen) => {
    writeOutlined(pen, name, 128, 46, { size: 38, outline: 10, color, widest: 240 });
  });
  material.needsUpdate = true;
};

// ---------- Putting them together ----------
export const chars = sim.players.map(buildCharacter);

// Joints inside joints, so turning one turns everything on it:
//   root                where they are, and how they're lying
//     body              which way they face
//       legs
//       top             everything from the waist up
//         hem
//         arms > cuffs > fists
//         head          turns with the neck
//           skull       slides into the collar
//             brows, looks
//             hat > hair
function buildCharacter(player) {
  const joint = (parent, x, y, z = 0, name = '') => {
    const group = new T.Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };
  const root = joint(scene, 0, 0);
  const body = joint(root, 0, 0);
  body.rotation.order = 'YXZ';
  const top = joint(body, 0, -0.25);
  const head = joint(top, 0, REST.head);
  const skull = joint(head, 0, 0);
  skull.scale.setScalar(REST.skull);
  const hat = joint(skull, 0, 0, 0, 'hat');
  const hair = joint(hat, 0, 0);
  // Left, then right
  const arms = [-1, 1].map((side) => joint(top, side * 0.41, 0.6, 0, 'arm' + side));
  const legs = [-1, 1].map((side) => joint(body, side * 0.17, REST.hip, 0, 'leg' + side));
  const cuffs = arms.map((arm) => joint(arm, 0, REST.elbow, 0, 'cuff'));
  const fists = cuffs.map((cuff) => joint(cuff, 0, REST.fist, 0, 'fist'));
  const hem = joint(top, 0, REST.hem, 0, 'hem');
  const brows = joint(skull, ...REST.brows, 'face');
  const looks = Object.fromEntries(EYES.map((name) => [name, joint(skull, ...REST.eyes, 'face')]));

  const char = {
    player,
    // The joints
    root,
    body,
    top,
    head,
    skull,
    hat,
    hair,
    arms,
    cuffs,
    fists,
    legs,
    hem,
    brows,
    looks, // the pairs of eyes, by name
    // What they're wearing
    skin: null, // the whole body as one mesh. See restyle in body.js
    painted: '', // the look it was painted with
    kit: Object.keys(KIT).map((id) => buildCostume(id, { skull, top, fists, team: player.team })),
    wearing: '', // the hat they've won, and its model. See dress in looks.js
    extra: null,
    // Signs
    tell: addSign(bang, 0.9, 1.35, 9),
    tag: addSign(new T.SpriteMaterial({ depthTest: false, transparent: true }), 3.6, 0.9, 8),
    name: '',
    // Where they are, for blending between ticks. See base/motion.js
    prev: new T.Vector3(),
    cur: new T.Vector3(),
    q0: new T.Quaternion(),
    q1: new T.Quaternion(),
    err: new T.Vector3(),
    // Partway through moving
    face: player.face, // the way they're drawn facing, which catches up with the real one
    phase: 0, // where they are in a stride
    up: 1, // 0 on the floor, back to 1 as they get up
    downT: 0, // seconds on the floor
    tuck: 0, // how far the head is in the collar, and how fast it's going
    tuckV: 0,
    dust: 0, // seconds until the next puff off a sprint
    rag: null, // the limbs while they're limp
    hatFly: null, // the hat while it's in the air
  };
  restyle(char, baseFace(player.id));
  return char;
}

function buildCostume(id, { skull, top, fists, team }) {
  const costume = KIT[id];
  const worn = costume.worn(skull);
  const belt = costume.belt?.(top, team);
  const held = costume.held?.(fists[0]);
  const parts = [worn, belt, held].filter(Boolean);
  for (const part of parts) {
    part.name = 'kit-' + id;
  }
  return { id, worn, belt, held, parts };
}

// ---------- What to look at ----------
// What the camera and the arrow care about besides you: the ball, or whatever a lesson has put in front of you
const spot = new T.Vector3();
export function eye() {
  const isScorer = ({ player }) => player.act?.kind === 'party' && player.act.n < 30;
  const star = sim.phase === 'goal' && chars.find(isScorer);
  if (star) {
    return star.root.position;
  }
  const { lesson } = app;
  if (!lesson || lesson.eye === 'ball') {
    return ballMesh.position;
  }
  if (lesson.spot) {
    return spot.set(lesson.spot.x, 0.5, lesson.spot.z);
  }
  return chars[lesson.eye === 'foe' ? 2 : app.meId].root.position;
}

// ---------- Posing, while you choose how you look ----------
// Far from the court, with only sky behind. It used to be just behind the stands, and on short screens the
// camera backed into them
export const STUDIO = { x: 0, z: 150 };
const stand = mesh(new T.CylinderGeometry(1.5, 1.6, 0.24, 14), 0xff8f6b, STUDIO.x, -0.12, STUDIO.z);
stand.receiveShadow = true;
mesh(new T.CylinderGeometry(1.75, 1.75, 0.2, 14), 0xfff4dc, STUDIO.x, -0.2, STUDIO.z);

export function pose(char, look = 'eyes') {
  const time = performance.now() / 1000;
  const breath = Math.sin(time * 2.2) * 0.03;
  returnHat(char);
  hangStill(char);
  char.rag = null;
  char.root.visible = true;
  char.hat.visible = true;
  char.tag.visible = false;
  char.tell.visible = false;
  for (const { parts } of char.kit) {
    for (const part of parts) {
      part.visible = false;
    }
  }
  char.root.scale.setScalar(1);
  char.root.quaternion.identity();
  char.root.position.set(STUDIO.x, 0.9, STUDIO.z);
  char.body.rotation.set(0, Math.PI + Math.sin(time * 0.7) * 0.7, 0);
  char.top.rotation.set(breath, 0, 0);
  char.head.position.set(0, REST.head, 0);
  char.head.quaternion.identity();
  const [leftArm, rightArm] = char.arms;
  leftArm.rotation.set(breath * 2, 0, -0.32);
  rightArm.rotation.set(breath * 2, 0, 0.32);
  for (const leg of char.legs) {
    leg.rotation.set(0, 0, 0);
  }

  const blinking = (time + char.player.id) % 3.7 < 0.13;
  if (char.wearing === 'blindfold') {
    stare(char, 'none', 0);
  } else if (look === 'eyes' && blinking) {
    stare(char, 'blink', 0);
  } else {
    stare(char, look, 0);
  }
}

// ---------- Animation ----------
const target = new T.Vector3(); // scratch
const straight = new T.Quaternion();

// One frame of one player. between: how far we are from the last tick to the next, 0 to 1
export function animateChar(char, between, seconds) {
  const { player } = char;
  const kind = player.act?.kind;
  const speed = player.body.linvel();
  const pace = Math.hypot(speed.x, speed.z);
  const down = player.state === 'down';
  const hit = player.stop > 0; // frozen on impact
  const ready = kind === 'dive' && player.act.t > DIVE.dur; // the crouch
  const run = Math.min(1, pace / 6);
  const party = kind === 'party' ? PARTIES[partyOf(player.act.n)](player.act.dur - player.act.t) : null;

  place(char, between, seconds);
  turnBody(char, party, seconds);
  showCostume(char);
  char.phase += pace * seconds * 1.7;
  const kit = poseKit(char, seconds, { ready, party, run });
  squash(char, hit && down);
  tipBody(char, kit);
  unwind(char.arms);
  if (down) {
    flop(char, hit ? 0 : seconds);
    flyHat(char, seconds);
  } else {
    char.rag = null;
    flyHat(char, seconds);
    moveLimbs(char, kit);
  }
  shedBits(char, run, seconds);
  if (POSES[kind]?.over) {
    POSES[kind].pose(kit);
  }
  if (kind === 'dive') {
    DIVES[player.item]?.(kit);
  }
  for (const costume of char.kit) {
    PROPS[costume.id]?.(costume, kit);
  }
  updateLoose(char, seconds, { down, ready, scared: !down && isThreatened(char), hit, run });
  placeSigns(char, ready);
  const blinkedOut = player.inv > 0 && !down && Math.sin(app.time * 38) > 0.35;
  char.root.visible = !blinkedOut; // blinking means you can't be hit
}

// ---------- The whole body ----------
function place(char, between, seconds) {
  char.root.position.lerpVectors(char.prev, char.cur, between);
  if (char.player.state === 'down') {
    char.root.quaternion.slerpQuaternions(char.q0, char.q1, between);
    char.up = 0;
  } else {
    char.up = Math.min(1, char.up + seconds * 5);
    char.root.quaternion.slerp(char.q1, char.up * char.up);
  }
  // Online: glide out any correction from the host
  char.err.multiplyScalar(Math.exp(-seconds * 11));
  char.root.position.add(char.err);
}

function turnBody(char, party, seconds) {
  const { player } = char;
  const { act } = player;
  // Tumble the way you're going, then turn back to your run
  const wanted = act?.kind === 'roll' ? act.n : player.face;
  const toGo = Math.atan2(Math.sin(wanted - char.face), Math.cos(wanted - char.face));
  char.face += toGo * Math.min(1, seconds * 18);

  let turn = char.face + (party?.y || 0);
  if (player.state === 'held' && !isRoped(player)) {
    turn += Math.PI / 2; // sideways over their head
  }
  const isStep = act?.kind === 'step' || act?.kind === 'hop';
  if (isStep && sim.owner === player) {
    turn += (1 - act.t / act.dur) * FULL_TURN; // with the ball, a step is a full spin
  }
  char.body.rotation.y = turn;
}

const isRoped = (player) =>
  sim.players.some((other) => other.act?.kind === 'drag' && other.act.hits.has(player));

function showCostume(char) {
  for (const { id, parts } of char.kit) {
    for (const part of parts) {
      part.visible = char.player.item === id;
    }
  }
  if (!char.hatFly) {
    char.hat.visible = !char.player.item;
  }
}

// Whoever's hit squashes and rattles
function squash(char, squashed) {
  if (!squashed) {
    char.root.scale.setScalar(1);
    return;
  }
  char.root.scale.set(1.22, 0.8, 1.22);
  char.root.position.x += rand(-0.1, 0.1);
  char.root.position.z += rand(-0.1, 0.1);
}

// Forwards, backwards and off the ground
function tipBody(char, { player, act, kind, bend, party, ready }) {
  const { body, root } = char;
  if (player.state === 'held') {
    bend(body, { x: -1.45 });
    root.position.y -= isRoped(player) ? 0.6 : 0.2;
  } else if (kind === 'roll') {
    body.rotation.x = (1 - act.t / act.dur) * FULL_TURN;
  } else {
    if (body.rotation.x > Math.PI) {
      body.rotation.x -= FULL_TURN;
    }
    const lying = kind === 'dive' && !ready ? 1.45 : 0;
    bend(body, { x: party ? party.x : lying });
  }
  bend(body, { z: party ? party.z : 0 });
  if (party) {
    const out = party.out || 0;
    root.position.y += party.lift;
    root.position.x += Math.sin(char.face) * out;
    root.position.z += Math.cos(char.face) * out;
  }
}

// Sprinting winds the arms round and round, so take whole turns back off
function unwind(arms) {
  for (const arm of arms) {
    while (arm.rotation.x > 1.9) {
      arm.rotation.x -= FULL_TURN;
    }
  }
}

// ---------- Arms and legs ----------
// What a pose gets to work with
function poseKit(char, seconds, { ready, party, run }) {
  const { player } = char;
  const quickness = Math.min(1, seconds * 22);
  const [leftArm, rightArm] = char.arms;
  const [leftLeg, rightLeg] = char.legs;
  return {
    player,
    act: player.act,
    kind: player.act?.kind,
    // Ease a joint toward these angles
    bend(joint, angles) {
      for (const axis in angles) {
        joint.rotation[axis] += (angles[axis] - joint.rotation[axis]) * quickness;
      }
    },
    root: char.root.position,
    top: char.top,
    arms: char.arms,
    legs: char.legs,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    run, // how fast they're going, 0 to 1
    swing: Math.sin(char.phase) * run,
    ready, // in the crouch before a dive
    party, // the celebration they're doing. See PARTIES
    quickness,
    seconds,
    time: app.time,
    team: TEAM[player.team],
    ball: ballMesh.position,
    burst,
  };
}

function moveLimbs(char, kit) {
  const { player, kind, bend } = kit;
  const move = POSES[kind];
  char.head.position.lerp(target.set(0, REST.head, 0), kit.quickness);
  char.head.quaternion.slerp(straight, kit.quickness);
  for (const limb of [...char.arms, ...char.legs]) {
    bend(limb, { y: 0 });
  }
  if (!move?.turns) {
    bend(char.top, { y: 0 });
  }

  if (kit.party) {
    move.pose(kit);
  } else if (player.state === 'stun') {
    staggering(kit);
  } else if (player.state === 'aim') {
    aiming(kit);
  } else if (player.state === 'held') {
    kicking(kit);
  } else if (move && !move.over) {
    move.pose(kit);
  } else if (player.state === 'up' && player.charge > KICK.wait) {
    chargingKick(kit);
  } else if (player.tell > 0 && player.sprint < 0.5) {
    aboutToSwing(kit);
  } else {
    running(char, kit);
  }
}

function staggering({ bend, top, leftArm, rightArm, time }) {
  bend(top, { x: -0.4, z: Math.sin(time * 26) * 0.4 });
  bend(leftArm, { x: 0.6, z: -1.1 });
  bend(rightArm, { x: 0.6, z: 1.1 });
}

function aiming({ bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
  bend(leftArm, { x: -1.57, z: 0.1 });
  bend(rightArm, { x: -1.2, z: -0.5 });
  bend(leftLeg, { x: -0.45 });
  bend(rightLeg, { x: 0.45 });
  bend(top, { x: 0.08, z: 0 });
}

// Held up in the air, and not happy about it
function kicking({ bend, top, arms, legs, time }) {
  const beat = time * 22;
  bend(top, { x: Math.sin(beat) * 0.25 });
  [...arms, ...legs].forEach((limb, i) => {
    bend(limb, { x: Math.sin(beat + i * 2) * 1.2, z: i % 2 ? 0.5 : -0.5 });
  });
}

function chargingKick({ bend, root, top, leftArm, rightArm, leftLeg, rightLeg }) {
  bend(rightLeg, { x: 1.7 });
  bend(leftLeg, { x: -0.3 });
  bend(leftArm, { x: -1.4 });
  bend(rightArm, { x: 1.3 });
  bend(top, { x: -0.55 });
  root.x += rand(-0.03, 0.03);
}

function aboutToSwing({ player, bend, top, leftArm, rightArm }) {
  const hasGun = ITEMS[player.item]?.ranged;
  bend(leftArm, { x: hasGun ? -1.57 : 1.1 });
  bend(rightArm, { x: 1.1 });
  bend(top, { x: -0.35 });
}

// Standing, jogging, sprinting, and kicking the ball on the way
function running(char, kit) {
  const { player, bend, root, top, leftArm, rightArm, leftLeg, rightLeg, swing, run } = kit;
  const { sprint } = player;
  const sprinting = sprint > 0.5;
  const cheering = sim.phase === 'goal' && app.lastGoal === player.team;
  const limping = player.limp > 0;
  const justKicked = player.kickAnim > 0;

  if (sprinting && !cheering) {
    windmill(char, kit);
  } else {
    bend(leftArm, { x: cheering ? -2.8 : swing * 1.15, z: -0.34 - run * 0.2 });
    bend(rightArm, { x: cheering ? -2.8 : -swing * 1.15, z: 0.34 + run * 0.2 });
  }
  const stride = swing * (1 + sprint * 0.35);
  bend(leftLeg, { x: limping ? 0.35 : -stride, z: 0 });
  bend(rightLeg, { x: justKicked ? -1.9 : stride, z: 0 });
  bend(top, {
    x: justKicked ? 0.35 : run * 0.14 + sprint * 0.42,
    z: limping ? Math.sin(char.phase) * 0.35 : 0,
  });
  if (player.aimAnim > 0) {
    // The gun kicks up, then comes level
    bend(leftArm, { x: player.aimAnim > 0.3 ? -2.3 : -1.57 });
    bend(leftArm, { z: 0.1 });
  }

  const bounce = limping ? 0.14 : 0.07 + sprint * 0.06;
  root.y += Math.abs(Math.sin(char.phase)) * bounce * run;
  if (isCursed(player, 'moon')) {
    root.y += Math.abs(Math.sin(char.phase * 0.5)) * 0.35 * run;
  }
  if (sprinting) {
    kickUpDust(char, kit.seconds);
  }
}

// A sprint swings the arms all the way round
function windmill(char, { arms, bend, quickness }) {
  arms.forEach((arm, i) => {
    const toGo = char.phase + i * Math.PI - arm.rotation.x;
    arm.rotation.x += Math.atan2(Math.sin(toGo), Math.cos(toGo)) * quickness;
    bend(arm, { z: i ? 0.75 : -0.75 });
  });
}

// ---------- Bits that come off them ----------
function kickUpDust(char, seconds) {
  char.dust -= seconds;
  if (char.dust < 0) {
    char.dust = 0.09;
    const { x, z } = char.root.position;
    burst(x, 0.08, z, 2, [0xfff4dc], 1.6, 0.14, 0.4);
  }
}

// Is a house rule on for their team alone? Shared ones show on the court instead
const isCursed = (player, id) => sim.twists.some((twist) => twist.id === id && twist.team === player.team);

// A hint of what's wrong with them: frost at the feet, chips off a glass jaw
function shedBits({ player, root }, run, seconds) {
  const now = seconds && player.state !== 'down' && Math.random() < seconds * 9;
  if (!now) {
    return;
  }
  const { x, z } = root.position;
  if (run > 0.3 && isCursed(player, 'ice')) {
    burst(x, 0.1, z, 1, [0x9be8ff, 0xffffff], 1, 0.17, 0.5);
  }
  if (isCursed(player, 'fists') && Math.random() < 0.4) {
    burst(x, 1.9, z, 1, [0xffffff, 0xc9f1ff], 1.6, 0.11, 0.5);
  }
}

// ---------- Around them ----------
// Someone on the other team is aiming at them, or diving nearby
function isThreatened({ player, cur }) {
  return sim.players.some((other) => {
    if (other.team === player.team) {
      return false;
    }
    if (other.aim?.v === player) {
      return true;
    }
    const from = chars[other.id].cur;
    return other.act?.kind === 'dive' && Math.hypot(from.x - cur.x, from.z - cur.z) < 3.5;
  });
}

function placeSigns({ player, root, name, tag, tell }, ready) {
  const { x, z } = root.position;
  tag.visible = !!name && !!app.net;
  if (tag.visible) {
    tag.position.set(x, 2.85, z);
  }
  tell.visible = player.tell > 0 || ready;
  if (tell.visible) {
    tell.position.set(x, 2.9, z);
  }
}
