// Things that pop up and fade: bits, comic words, your combo's tally marks, shockwaves and the shot trail.
//
// Times here run down in seconds. Bits stop when the game's frozen for a big hit; everything else carries on.
import { T, app, rand } from '../base/setup.js';
import { cam, canvasTex, dummy, mesh, onFloor, scene, tint } from '../base/scene.js';
import { KIT } from '../players/items.js';

// ---------- Bits ----------
// One thing to draw, however many there are. Each new one takes the place of the oldest
const MOST_BITS = 170;
const GRAVITY = 16;
const FLOOR = 0.06;
const bits = Array.from({ length: MOST_BITS }, () => ({
  life: 0,
  at: new T.Vector3(),
  speed: new T.Vector3(),
  size: 0,
}));
let nextBit = 0;
const bitMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), MOST_BITS);
bitMesh.frustumCulled = false;
for (let i = 0; i < MOST_BITS; i++) {
  bitMesh.setColorAt(i, tint.set(0xffffff));
}
scene.add(bitMesh);

export function burst(x, y, z, count, colors, speed, size, life = 0.7) {
  const howMany = app.lite ? Math.ceil(count / 2) : count;
  for (let i = 0; i < howMany; i++) {
    const slot = nextBit % MOST_BITS;
    nextBit++;
    const bit = bits[slot];
    bit.life = life * rand(0.6, 1.2);
    bit.size = size * rand(0.6, 1.3);
    bit.at.set(x, y, z);
    bit.speed.set(rand(-1, 1) * speed, rand(0.3, 1.2) * speed, rand(-1, 1) * speed);
    bitMesh.setColorAt(slot, tint.set(colors[i % colors.length]));
  }
  bitMesh.instanceColor.needsUpdate = true;
}

function updateBits(dt) {
  const inUse = bits.findLastIndex((bit) => bit.life > 0) + 1;
  bitMesh.count = inUse;
  bitMesh.visible = inUse > 0;
  for (let i = 0; i < inUse; i++) {
    const bit = bits[i];
    if (bit.life > 0) {
      moveBit(bit, dt);
    }
    placeBit(bit, i);
  }
  if (inUse) {
    bitMesh.instanceMatrix.needsUpdate = true;
  }
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
}

function moveBit(bit, dt) {
  bit.life -= dt;
  bit.speed.y -= GRAVITY * dt;
  bit.at.addScaledVector(bit.speed, dt);
  if (bit.at.y < FLOOR) {
    bit.at.y = FLOOR;
    bit.speed.multiplyScalar(0.7);
    bit.speed.y = 0;
  }
}

function placeBit(bit, i) {
  const shrinking = Math.min(1, bit.life * 4);
  dummy.position.copy(bit.at);
  dummy.rotation.set(bit.life * 9, i, bit.life * 7);
  dummy.scale.setScalar(bit.life > 0 ? bit.size * shrinking : 0.0001);
  dummy.updateMatrix();
  bitMesh.setMatrixAt(i, dummy.matrix);
}

// ---------- Comic words ----------
const YELLOW = '#ffce1f';
const CREAM = '#fff4dc';
const RED = '#ff5c74';
const ORANGE = '#ff8f6b';
const TEAL = '#7fe0d2';
const PURPLE = '#d5a8ff';
const BLUE = '#8fb0ff';
const WORD_LASTS = 0.75;

function word(text, color) {
  const map = canvasTex(384, 192, (pen) => {
    pen.font = "84px 'Bowlby One',Impact,sans-serif";
    pen.textAlign = 'center';
    pen.translate(192, 120);
    pen.rotate(-0.1);
    pen.lineWidth = 20;
    pen.lineJoin = 'round';
    pen.strokeStyle = '#16204f';
    pen.strokeText(text, 0, 0, 340);
    pen.fillStyle = color;
    pen.fillText(text, 0, 0, 340);
  });
  const sprite = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true, map }));
  sprite.visible = false;
  sprite.life = 0;
  sprite.renderOrder = 9;
  scene.add(sprite);
  return sprite;
}

// For any hit without one of its own, in turn
export const words = [word('BONK', YELLOW), word('OOF', CREAM), word('WHAM', YELLOW), word('SPLAT', CREAM)];
export const special = {
  head: word('HEADSHOT', RED),
  body: word('GUT SHOT', YELLOW),
  leg: word('MY LEG', TEAL),
  empty: word('EMPTY', CREAM),
  tackle: word('WIPEOUT', YELLOW),
  ko: word('K.O.', RED),
  throw: word('YEETED', ORANGE),
  lariat: word('LARIAT', YELLOW),
  reversal: word('SLAMMED', RED),
  reverse: word('REVERSED', TEAL),
  dodgeball: word('DODGEBALL', ORANGE),
  block: word('CLANG', CREAM),
  bowled: word('STRIKE', YELLOW),
  dragged: word('DRAGGED', ORANGE),
  lasso: word('HOWDY', YELLOW),
  blink: word('BEHIND YOU', PURPLE),
  quake: word('ELBOW', RED),
  escape: word('NOPE', TEAL),
  slap: word('TOO HARD', ORANGE),
  swap: word('SWITCH', PURPLE),
  fling: word('ALAKAZAM', PURPLE),
  fizzle: word('PFFT', CREAM),
  delivered: word('DELIVERED', YELLOW),
  trip: word('WHOOPS', TEAL),
  slip: word('PEELED', YELLOW),
  wet: word('WET FLOOR', TEAL),
  woof: word('WOOF', CREAM),
  fetch: word('FETCH', CREAM),
  barge: word('EXCUSE ME', YELLOW),
  lap: word('TAKE A LAP', RED),
  bonk: word('BONK', YELLOW),
  smack: word('SMACK', YELLOW),
  sorry: word('SORRY', CREAM),
  punt: word('PUNT', YELLOW),
  dizzy: word('DIZZY', TEAL),
  yeehaw: word('YEEHAW', YELLOW),
  fumble: word('BUTTERFINGERS', TEAL),
  ole: word('OLÉ', TEAL),
  cannon: word('FLATTENED', ORANGE),
  haymaker: word('HAYMAKER', YELLOW),
  miss: word('MISS', CREAM),
  call: word('HEY', BLUE),
  header: word('HEADER', BLUE),
};
// By character, for when you become them
export const pickupWords = Object.fromEntries(
  Object.entries(KIT).map(([id, kit]) => [id, word(kit.word, YELLOW)]),
);
const allWords = [...words, ...Object.values(special), ...Object.values(pickupWords)];

export function say(sprite, x, z) {
  sprite.position.set(x, 2.6, z);
  sprite.life = WORD_LASTS;
  sprite.visible = true;
}

function updateWords(dt) {
  for (const sprite of allWords) {
    if (!sprite.visible) {
      continue;
    }
    sprite.life -= dt;
    const size = Math.min(1, (WORD_LASTS - sprite.life) * 9);
    sprite.scale.set(3.6 * size, 1.8 * size, 1);
    sprite.position.y += dt * 1.2;
    sprite.material.opacity = Math.min(1, sprite.life * 5);
    sprite.visible = sprite.life > 0;
  }
}

// ---------- Tally marks ----------
// Your combo, in crayon beside the fight: one, two, and a red line through them for the finisher
const WOBBLES = 7;
function crayonLine(width, height, color) {
  const isWide = width > height;
  const length = Math.max(width, height);
  return canvasTex(width, height, (pen) => {
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    const layers = [
      { tone: '#16204f', thick: 34 },
      { tone: color, thick: 17 },
    ];
    for (const { tone, thick } of layers) {
      pen.strokeStyle = tone;
      pen.lineWidth = thick;
      pen.beginPath();
      for (let i = 0; i <= WOBBLES; i++) {
        const along = 20 + ((length - 40) * i) / WOBBLES;
        const across = 24 + Math.sin(i * 2.4) * 3.5;
        pen.lineTo(isWide ? along : across, isWide ? across : along);
      }
      pen.stroke();
    }
  });
}

const TALLY_LASTS = 0.75;
const FINISHED_LASTS = 1;
const DRAWN_IN = 0.07; // how long the newest one takes to draw
const upright = crayonLine(48, 192, CREAM);
const slash = crayonLine(320, 48, RED);
//   right, up   from the fight, in metres on your screen
//   from        which part of it stays put as it's drawn
const MARKS = [
  { map: upright, tilt: -0.06, right: -0.25, up: 1.25, from: [0.5, 1] },
  { map: upright, tilt: 0.05, right: 0.3, up: 1.2, from: [0.5, 1] },
  { map: slash, tilt: 0.42, right: -0.85, up: 0.2, from: [0, 0.5] },
];
const marks = MARKS.map(({ map, tilt, from }, i) => {
  const material = new T.SpriteMaterial({ depthTest: false, transparent: true, map, rotation: tilt });
  const sprite = new T.Sprite(material);
  sprite.center.set(...from);
  sprite.visible = false;
  sprite.renderOrder = 9 + i;
  scene.add(sprite);
  return sprite;
});
const combo = { hits: 0, life: 0, age: 0, at: new T.Vector3(), side: 1 };
const screenRight = new T.Vector3();
const screenUp = new T.Vector3();
const onScreen = new T.Vector3(); // scratch

export const counting = () => combo.life > 0;

// hits: how many have landed so far
export function tally(hits, x, z) {
  if (hits === 1 || !counting()) {
    combo.at.set(x, 1.9, z);
    onScreen.copy(combo.at).project(cam);
    const noRoom = onScreen.x > 0.4;
    combo.side = noRoom ? -1 : 1;
  }
  combo.hits = hits;
  combo.age = 0;
  combo.life = hits > 2 ? FINISHED_LASTS : TALLY_LASTS;
}

function updateTally(dt) {
  const isOn = counting();
  if (isOn) {
    combo.life -= dt;
    combo.age += dt;
    screenRight.setFromMatrixColumn(cam.matrixWorld, 0);
    screenUp.setFromMatrixColumn(cam.matrixWorld, 1);
  }
  marks.forEach((sprite, i) => {
    sprite.visible = isOn && i < combo.hits;
    if (sprite.visible) {
      placeMark(sprite, i);
    }
  });
}

function placeMark(sprite, i) {
  const { map, right, up } = MARKS[i];
  const isNewest = i === combo.hits - 1;
  const drawn = isNewest ? Math.min(1, 0.15 + combo.age / DRAWN_IN) : 1;
  sprite.position
    .copy(combo.at)
    .addScaledVector(screenRight, combo.side * 1.65 + right)
    .addScaledVector(screenUp, up);
  if (map === slash) {
    sprite.scale.set(1.9 * drawn, 0.33, 1);
  } else {
    sprite.scale.set(0.33, 1.3 * drawn, 1);
  }
  sprite.material.opacity = Math.min(1, combo.life * 6);
}

// ---------- The shot trail ----------
const TRAIL_LASTS = 0.16;
const beamPaint = new T.MeshBasicMaterial({ color: 0xfff1a0, transparent: true });
const beam = mesh(new T.BoxGeometry(0.16, 0.16, 1), beamPaint, 0, 0, 0, scene, false);
beam.life = 0;
beam.visible = false;

// Stretch something one metre long from one point to another
export function stretch(piece, from, to) {
  piece.position.copy(from).lerp(to, 0.5);
  piece.lookAt(to);
  piece.scale.z = from.distanceTo(to);
}

export function trail(from, to) {
  stretch(beam, from, to);
  beam.life = TRAIL_LASTS;
}

function updateTrail(dt) {
  beam.visible = beam.life > 0;
  if (beam.visible) {
    beam.life -= dt;
    beam.material.opacity = beam.life / TRAIL_LASTS;
  }
}

// ---------- Shockwaves ----------
const WAVE_LASTS = 0.35;
const waves = Array.from({ length: 5 }, () => {
  const ring = onFloor(new T.RingGeometry(0.72, 1, 28), 0xfff4dc, 0.05);
  ring.life = 0;
  ring.visible = false;
  return ring;
});
let nextWave = 0;
export function wave(x, z, size) {
  const ring = waves[nextWave % waves.length];
  nextWave++;
  ring.position.set(x, 0.05, z);
  ring.life = WAVE_LASTS;
  ring.size = size;
  ring.visible = true;
}

function updateWaves(dt) {
  for (const ring of waves) {
    if (!ring.visible) {
      continue;
    }
    ring.life -= dt;
    const done = 1 - ring.life / WAVE_LASTS;
    const slowing = 1 - (1 - done) * (1 - done);
    ring.scale.setScalar(0.4 + ring.size * slowing);
    ring.material.opacity = 1 - done;
    ring.visible = ring.life > 0;
  }
}

// ---------- Every frame ----------
// dt: time passed in the game, which is 0 while it's frozen. realDt: time passed for you
export function updateParticles(dt, realDt) {
  updateTally(realDt);
  updateTrail(realDt);
  updateWaves(realDt);
  updateBits(dt);
  updateWords(realDt);
}
