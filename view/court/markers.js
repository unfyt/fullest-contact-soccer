// Things on the court that show what's going on: the ring at your feet, where a kick will go, health, the
// reel over your head, ropes, aiming lasers, shots in flight and anything lying around to pick up.
import { HP, KICK, SECOND_WIND } from '../../sim/rules.js';
import { ITEMS, ITEM_IDS, SPIN, eligible } from '../../sim/items.js';
import { T, app, calm, fx, sim } from '../base/setup.js';
import { cam, mesh, onFloor, scene } from '../base/scene.js';
import { CRATE, KIT, cards } from '../players/items.js';
import { tone } from '../feel/sound.js';
import { ballMesh } from '../players/ball.js';
import { chars } from '../players/characters.js';
import { burst, stretch } from './particles.js';

const WHITE = 0xffffff;
const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const YELLOW = 0xffce1f;
const RED = 0xff2e4d;
const GREEN = 0x7fe0a0;

// ---------- Your ring ----------
// It's also your breath: it empties as you sprint
const SEGMENTS = 48;
const INDICES = 6; // for each segment, which is how the graphics chip counts them
const ring = onFloor(new T.RingGeometry(0.62, 0.8, SEGMENTS), WHITE, 0.03, { opacity: 0.9 });
const track = onFloor(new T.RingGeometry(0.62, 0.8, 24), NAVY, 0.025, { opacity: 0.35 }); // the empty part
// The breath you're missing, when you ask for something you can't have. Red alone gets lost on the clay
const lack = onFloor(new T.RingGeometry(0.58, 0.86, SEGMENTS), RED, 0.04);
lack.visible = false;
lack.name = 'lack';
const lackEdge = onFloor(new T.RingGeometry(0.5, 0.94, SEGMENTS), CREAM, 0.035);
lackEdge.visible = false;
// Which way you're facing
const pointer = mesh(new T.CircleGeometry(0.28, 3), ring.material, 0, 0.03, 0, scene, false);

// Where the ring starts to fill, so the part you run short of is in front of your feet, not behind you
const RING_START = 2.8;

function updateRing({ player, face, root }) {
  const isVisible = app.playing && player.state !== 'down';
  ring.visible = isVisible;
  track.visible = isVisible;
  pointer.visible = isVisible;

  // The same way round on your screen from either end
  const screenRight = cam.matrixWorld.elements;
  ring.rotation.z = RING_START + Math.atan2(-screenRight[2], screenRight[0]);
  ring.geometry.setDrawRange(0, Math.ceil(player.wind * SEGMENTS) * INDICES);
  ring.material.color.set(ringColor(player));
  ring.position.set(root.position.x, 0.03, root.position.z);
  ring.scale.setScalar(1 + player.sprint * 0.3);
  track.position.set(ring.position.x, 0.025, ring.position.z);
  track.scale.copy(ring.scale);

  const ahead = 1.15 + player.sprint * 0.8;
  pointer.position.set(
    ring.position.x + Math.sin(face) * ahead,
    0.035,
    ring.position.z + Math.cos(face) * ahead,
  );
  pointer.rotation.set(-Math.PI / 2, 0, face - Math.PI / 2);
}

function ringColor(player) {
  const mustEaseOff = player.spent && player.wind > SECOND_WIND;
  if (mustEaseOff) {
    return RED;
  }
  return player.sprint > 0.5 ? YELLOW : WHITE;
}

// ---------- Not enough breath ----------
// Told no: the breath you're short of turns red and the ring shakes once. Asking again keeps it lit without
// starting it over
const refused = {
  lit: 0, // seconds left
  dodge: 0, // and for how much of that it's about a dodge
  needs: 0, // the breath it would have taken, or 0 to work it out
};
export function refuse(needs) {
  refused.needs = needs;
  refused.dodge = 0.5;
  keepLit(0.35, 0.15);
}

// Lights up for half a second. If it's lit already, for at least this long
function keepLit(atLeast, litAbove = 0) {
  refused.lit = refused.lit > litAbove ? Math.max(refused.lit, atLeast) : 0.5;
}

function updateLack(player, dt) {
  refused.lit = Math.max(0, refused.lit - dt);
  refused.dodge = Math.max(0, refused.dodge - dt);
  const stillPushing = player.spent && fx.push;
  if (stillPushing) {
    keepLit(0.2);
  }

  const forDodge = refused.dodge ? refused.needs || sim.needs(player) : 0;
  const forSprint = player.spent ? SECOND_WIND : 0;
  const from = Math.ceil(player.wind * SEGMENTS);
  const to = Math.ceil(Math.max(forDodge, forSprint) * SEGMENTS);
  const isVisible = ring.visible && refused.lit > 0 && to > from;
  lack.visible = isVisible;
  lackEdge.visible = isVisible;
  if (!isVisible) {
    return;
  }

  const shake = calm ? 0 : Math.sin(refused.lit * 42) * 0.43 * Math.max(0, refused.lit - 0.2);
  for (const part of [ring, track, pointer]) {
    part.position.x += shake;
  }
  for (const part of [lack, lackEdge]) {
    part.geometry.setDrawRange(from * INDICES, (to - from) * INDICES);
    part.material.opacity = Math.min(1, refused.lit * 6);
    part.rotation.z = ring.rotation.z;
    part.position.x = ring.position.x;
    part.position.z = ring.position.z;
    part.scale.copy(ring.scale);
  }
}

// ---------- Where a held kick will go ----------
// White for the way you're pointing, yellow once it has found your teammate or the goal, red for a cannon
const ARROW = [
  [-0.13, 0],
  [0.13, 0],
  [0.13, 0.72],
  [0.36, 0.72],
  [0, 1],
  [-0.36, 0.72],
  [-0.13, 0.72],
];
const arrowShape = new T.Shape(ARROW.map(([x, y]) => new T.Vector2(x, y)));
const arrow = onFloor(new T.ShapeGeometry(arrowShape), WHITE, 0.05, { opacity: 0.95, side: T.DoubleSide });
arrow.rotation.order = 'YXZ';
arrow.visible = false;

function updateArrow(player, at) {
  arrow.visible = app.playing && player.charge > KICK.wait * 0.6;
  if (!arrow.visible) {
    return;
  }
  pointer.visible = false;
  const kick = sim.lineUp(player);
  arrow.position.set(at.x + kick.dx, 0.05, at.z + kick.dz);
  arrow.rotation.set(Math.PI / 2, Math.atan2(kick.dx, kick.dz), 0);
  arrow.scale.set(1.2 + kick.k * 0.5, 2.2 + kick.k * 2.6, 1);
  arrow.material.color.set(arrowColor(kick));
}

function arrowColor(kick) {
  if (kick.full) {
    return RED;
  }
  return kick.mate || kick.goal ? YELLOW : WHITE;
}

// ---------- Things to pick up ----------
// Four places for them, each with every character's things and both bubbles inside, all but one hidden
const drops = Array.from({ length: 4 }, buildDrop);

function buildDrop() {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const top = new T.Group();
  root.add(top);
  top.scale.setScalar(1.35);
  const models = {};
  const addModel = (id) => {
    models[id] = new T.Group();
    top.add(models[id]);
    return models[id];
  };
  for (const [id, kit] of Object.entries(KIT)) {
    const model = addModel(id);
    kit.worn(model);
    const held = kit.held?.(model);
    if (held) {
      held.position.set(0.1, -0.15, 0.2);
      held.rotation.set(0, 0.4, 1.3);
    }
  }
  for (const [id, build] of Object.entries(CRATE)) {
    build(addModel(id));
  }
  const halo = onFloor(new T.RingGeometry(0.75, 1, 20), CREAM, 0.04, { opacity: 0.8, parent: root });
  return { root, top, halo, models };
}

function updateDrops() {
  drops.forEach((drop, i) => {
    const item = sim.items[i];
    drop.root.visible = !!item;
    if (item) {
      showDrop(drop, item, i);
    }
  });
}

function showDrop({ root, top, halo, models }, item, i) {
  for (const [id, model] of Object.entries(models)) {
    model.visible = id === item.kind;
  }
  const isFromSky = item.sy > 5;
  const done = Math.min(1, item.t / (isFromSky ? 0.9 : 0.6));
  const hop = Math.sin(done * Math.PI) * 2.2 + item.sy * (1 - done);
  const height = isFromSky ? 14 * (1 - done * done) : hop;
  const hasLanded = done === 1;
  const bob = hasLanded ? Math.sin(app.time * 4 + i) * 0.12 : 0;
  root.position.set(item.sx + (item.x - item.sx) * done, 0, item.sz + (item.z - item.sz) * done);
  top.position.y = 0.75 + height + bob;
  top.rotation.y = app.time * (hasLanded ? 2 : 9);
  halo.visible = !CRATE[item.kind];
  halo.scale.setScalar(1 + Math.sin(app.time * 6) * 0.12);
  // It blinks when it's about to go
  root.visible = item.t < 12.5 || Math.sin(app.time * 24) > 0;
}

// ---------- Health ----------
// Over anyone who's missing some
const BAR = { width: 1.24, height: 0.14 };
const barPaint = (color) => new T.SpriteMaterial({ color, depthTest: false, transparent: true, fog: false });
const barBack = barPaint(NAVY);
const bars = chars.map(() => {
  const back = new T.Sprite(barBack);
  const fill = new T.Sprite(barPaint(WHITE));
  back.scale.set(1.36, 0.24, 1);
  back.renderOrder = 6;
  fill.renderOrder = 7;
  scene.add(back, fill);
  return { back, fill };
});

function updateBars() {
  chars.forEach(({ player, root }, i) => {
    const { back, fill } = bars[i];
    const health = player.hp / HP;
    const isVisible = health < 0.999 && !player.roll;
    back.visible = isVisible;
    fill.visible = isVisible;
    if (!isVisible) {
      return;
    }
    back.position.set(root.position.x, root.position.y + 1.55, root.position.z);
    fill.position.copy(back.position);
    const width = Math.max(0.001, BAR.width * health);
    fill.scale.set(width, BAR.height, 1);
    fill.center.set(BAR.width / 2 / width, 0.5); // so it empties from the right
    fill.material.color.set(healthColor(health));
  });
}

function healthColor(health) {
  if (health > 0.6) {
    return GREEN;
  }
  return health > 0.3 ? YELLOW : RED;
}

// ---------- The reel over your head ----------
// Everyone the crate could have held slides past, and slows to a stop on the one you got
const CARDS = Object.fromEntries(ITEM_IDS.map((id) => [id, cards[id](ITEMS[id].rare)]));
const PLACES = [-1, 0, 1]; // left, middle and right
const CARDS_PASSED = 14;
const SHOWS_WINNER = 0.35; // seconds at the end
const reels = chars.map((_, i) => {
  const sprites = PLACES.map((_, slot) => {
    const map = CARDS[ITEM_IDS[(i + slot) % ITEM_IDS.length]];
    const material = new T.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false });
    const sprite = new T.Sprite(material);
    sprite.visible = false;
    sprite.renderOrder = 10;
    scene.add(sprite);
    return sprite;
  });
  return { sprites, cardsLeft: 0 };
});
const screenRight = new T.Vector3();

function updateReels() {
  chars.forEach(({ player, root }, i) => {
    const isSpinning = player.roll > 0;
    for (const sprite of reels[i].sprites) {
      sprite.visible = isSpinning;
    }
    if (isSpinning) {
      spinReel(reels[i], player, root.position);
    }
  });
}

function spinReel(reel, player, at) {
  const done = Math.min(1, (SPIN - player.roll) / (SPIN - SHOWS_WINNER));
  const left = CARDS_PASSED * (1 - done) ** 2.4;
  const cardsLeft = Math.round(left);
  const slide = left - cardsLeft;
  if (cardsLeft !== reel.cardsLeft) {
    reel.cardsLeft = cardsLeft;
    if (player.id === app.meId && app.playing) {
      tickReel(cardsLeft);
    }
  }

  const list = eligible(player.gold);
  const winner = list.indexOf(ITEM_IDS[player.prize]);
  const cardAt = (place) => {
    const position = ((winner - cardsLeft + place) % list.length) + list.length * CARDS_PASSED;
    return CARDS[list[position % list.length]];
  };
  screenRight.setFromMatrixColumn(cam.matrixWorld, 0);
  reel.sprites.forEach((sprite, slot) => {
    const place = PLACES[slot];
    const off = place - slide;
    const middle = Math.max(0, 1 - Math.abs(off)); // 1 in the middle, 0 at the sides
    const pulse = left ? 1 : 1 + Math.sin(app.time * 16) * 0.06;
    const size = (0.75 + middle * 0.6) * pulse;
    const settled = place === 0 ? 1 : 0.2;
    sprite.material.map = cardAt(place);
    sprite.material.opacity = left ? 0.35 + middle * 0.65 : settled;
    sprite.scale.set(size, size, 1);
    sprite.position.copy(at).addScaledVector(screenRight, off * 1.15);
    sprite.position.y += 2.1;
  });
}

function tickReel(cardsLeft) {
  if (cardsLeft) {
    tone(700, 600, 0.04, 0.1, 'square');
  } else {
    tone(1300, 1300, 0.15, 0.1, 'square');
  }
}

// ---------- Ropes ----------
// From the cowboy to whoever he's dragging, or to the ball
const from = new T.Vector3(); // scratch
const to = new T.Vector3();
const addBeam = (thick, look) => {
  const beam = mesh(new T.BoxGeometry(thick, thick, 1), look, 0, 0, 0, scene, false);
  beam.visible = false;
  return beam;
};
const ropes = chars.map(() => addBeam(0.07, 0xd9a860));

function updateRopes() {
  chars.forEach(({ player, root }, i) => {
    const rope = ropes[i];
    const { act } = player;
    const at = root.position;
    const dragged = act?.kind === 'drag' && [...act.hits][0];
    const isSwinging = act?.kind === 'rodeo';
    rope.visible = !!dragged || isSwinging;
    if (isSwinging) {
      stretch(rope, from.set(at.x, at.y + 1.35, at.z), to.copy(ballMesh.position));
    } else if (dragged) {
      const end = chars[dragged.id].root.position;
      stretch(rope, from.set(at.x, at.y + 0.35, at.z), to.set(end.x, end.y - 0.1, end.z));
    }
  });
}

// ---------- Aiming ----------
// Everyone can see who's being aimed at
const laserPaint = new T.MeshBasicMaterial({
  color: RED,
  transparent: true,
  opacity: 0.75,
  depthWrite: false,
});
export const lasers = chars.map(() => addBeam(0.05, laserPaint));
const target = onFloor(new T.RingGeometry(0.75, 0.95, 20), RED, 0.04);

function updateAim(me) {
  target.visible = false;
  chars.forEach((char, i) => {
    const { aim } = char.player;
    lasers[i].visible = !!aim?.v;
    if (lasers[i].visible) {
      drawLaser(lasers[i], char, aim);
      markTarget(aim.v, 1 + Math.sin(app.time * 14) * 0.12);
    }
  });
  const tricked = aboutToBeTricked(me);
  if (tricked && !target.visible) {
    markTarget(tricked, 1.6 - Math.sin(app.time * 20) * 0.3);
  }
}

function drawLaser(laser, { player, root }, aim) {
  const victim = chars[aim.v.id].root.position;
  const dx = Math.sin(player.face);
  const dz = Math.cos(player.face);
  // From the gun in the left hand, to where the crosshair is on them
  from.set(root.position.x + dx * 0.9 + dz * -0.4, 1.25, root.position.z + dz * 0.9 + dx * 0.4);
  to.set(victim.x - dz * aim.u, victim.y - 0.9 + aim.h, victim.z + dx * aim.u);
  stretch(laser, from, to);
}

function markTarget(player, size) {
  const at = chars[player.id].root.position;
  target.visible = true;
  target.position.set(at.x, 0.04, at.z);
  target.scale.setScalar(size);
}

// Who a magician's spell is about to land on: yours, or you
function aboutToBeTricked(me) {
  const mine = me.act?.kind === 'cast' && [...me.act.hits][0];
  if (mine) {
    return mine;
  }
  const isOnMe = chars.some(({ player }) => player.act?.kind === 'cast' && player.act.hits.has(me));
  return isOnMe ? me : null;
}

// ---------- Shots in flight ----------
const pellets = Array.from({ length: 14 }, () => {
  const paint = new T.MeshBasicMaterial({ color: 0xffe36b });
  const pellet = mesh(new T.BoxGeometry(0.16, 0.16, 0.8), paint, 0, 0, 0, scene, false);
  pellet.visible = false;
  return pellet;
});

function updatePellets() {
  pellets.forEach((pellet, i) => {
    const shot = sim.shots[i];
    pellet.visible = !!shot;
    if (shot) {
      pellet.position.set(shot.x, shot.y, shot.z);
      pellet.rotation.y = Math.atan2(shot.dx, shot.dz);
    }
  });
}

// Sparks off a ball that will floor whoever it hits
function trailSparks() {
  const { x, y, z } = ballMesh.position;
  burst(x, y, z, 2, [YELLOW, 0xf0653f], 1, 0.26, 0.35);
}

// ---------- Where a lesson wants you to go ----------
const spot = onFloor(new T.RingGeometry(0.95, 1.3, 28), YELLOW, 0.045, { opacity: 0.9 });
spot.visible = false;

function updateSpot() {
  const goal = app.lesson?.spot;
  spot.visible = !!goal;
  if (goal) {
    spot.position.set(goal.x, 0.045, goal.z);
    spot.scale.setScalar(1 + Math.sin(app.time * 6) * 0.1);
  }
}

// ---------- Every frame ----------
export function updateMarkers(dt) {
  const me = chars[app.meId];
  updateSpot();
  updateBars();
  updateReels();
  updateRopes();
  updatePellets();
  updateRing(me);
  updateLack(me.player, dt);
  updateArrow(me.player, me.root.position);
  if (sim.hot && dt) {
    trailSparks();
  }
  updateAim(me.player);
  updateDrops();
}
