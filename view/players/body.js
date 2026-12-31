// What people are made of, and what they can look like: skin, hair, the shirt, and the rest of the kit. It
// builds the parts and paints them. Moving them is in characters.js.
import { T, TEAM } from '../base/setup.js';
import { SHIRT, addPainted, cloth, decal, folded, fuse, jointed, mesh } from '../base/scene.js';

const NAVY = 0x16204f;
const CREAM = 0xfff4dc;

// Where everything sits when nothing's moving it. Heights are from the joint above: the head from the waist,
// a fist from the elbow
export const REST = {
  head: 0.98,
  skull: 1.14, // how big the head is
  elbow: -0.34,
  fist: -0.38,
  hip: -0.29,
  hem: 0.1,
  eyes: [0, 0.04, 0.35],
  brows: [0, 0.19, 0.35],
};
// The eyes someone can have, one pair at a time. See stare in loose.js
export const EYES = ['eyes', 'wide', 'shut', 'cross'];

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const lump = (radius, detail = 1) => new T.IcosahedronGeometry(radius, detail);
const spike = (radius, height) => new T.ConeGeometry(radius, height, 4);
const tube = (top, bottom, height, sides) => new T.CylinderGeometry(top, bottom, height, sides);
const openTube = (top, bottom, height, sides) => new T.CylinderGeometry(top, bottom, height, sides, 1, true);

// ---------- What you can choose ----------
// Saved as a position in each list, so add to the end. A style builds onto the head, centred on it.
export const SKINS = [0xd99b6c, 0x7a4a30, 0xf2c29b, 0xb87a50, 0x4f3020, 0xffdcc0];
export const TINTS = [0x3a2418, 0xfff4dc, 0xc4482a, 0x16204f, 0xe8b93a, 0xb06bff, 0x3fb6a8, 0xff6fa8];
export const STYLES = {
  band: {
    name: 'Headband',
    build(hair, color) {
      mesh(lump(0.34), color, 0, 0.1, -0.07, hair);
      mesh(tube(0.405, 0.415, 0.1, 10), 0xf0653f, 0, 0.185, -0.025, hair);
    },
  },
  mohawk: {
    name: 'Mohawk',
    build(hair, color) {
      for (let i = 0; i < 4; i++) {
        mesh(spike(0.1, 0.32), color, 0, 0.42 - Math.abs(i - 1) * 0.06, 0.2 - i * 0.14, hair);
      }
    },
  },
  bun: {
    name: 'Bun',
    build(hair, color) {
      mesh(lump(0.35), color, 0, 0.09, -0.08, hair);
      mesh(lump(0.17, 0), color, 0, 0.45, -0.12, hair);
    },
  },
  cap: {
    name: 'Cap',
    build(hair, color) {
      mesh(tube(0.33, 0.375, 0.16, 8), color, 0, 0.24, -0.02, hair);
      mesh(tube(0.16, 0.33, 0.12, 8), color, 0, 0.38, -0.02, hair);
      mesh(box(0.44, 0.045, 0.3), color, 0, 0.2, 0.42, hair).rotation.x = 0.16;
    },
  },
  afro: {
    name: 'Afro',
    build(hair, color) {
      mesh(lump(0.52), color, 0, 0.26, -0.2, hair);
    },
  },
  long: {
    name: 'Long',
    build(hair, color) {
      mesh(lump(0.37), color, 0, 0.09, -0.08, hair);
      mesh(box(0.58, 0.34, 0.15), color, 0, -0.03, -0.38, hair).rotation.x = 0.2;
    },
  },
  spikes: {
    name: 'Spikes',
    build(hair, color) {
      mesh(lump(0.34), color, 0, 0.1, -0.07, hair);
      // One in the middle, and six round it leaning out
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        const out = i ? 0.22 : 0;
        const x = Math.sin(angle) * out;
        const z = Math.cos(angle) * out;
        mesh(spike(0.11, 0.34), color, x, 0.44, z - 0.05, hair).rotation.set(z * 2, 0, -x * 2);
      }
    },
  },
  buzz: {
    name: 'Buzz cut',
    build(hair, color) {
      mesh(lump(0.355), color, 0, 0.055, -0.045, hair);
    },
  },
  bald: { name: 'Bald', build() {} },
};
const STYLE_IDS = Object.keys(STYLES);

// How someone looks: { skin, hair, tint }, each a position in its list. It can come from someone else's
// browser, so anything could be in it
export function faceOk(face) {
  const isIn = (list, position) => Number.isInteger(position) && position >= 0 && position < list.length;
  return !!face && isIn(SKINS, face.skin) && isIn(STYLE_IDS, face.hair) && isIn(TINTS, face.tint);
}
// The bots, and anyone who hasn't chosen
const DEFAULT_FACES = [0, 1, 2, 3].map((i) => ({ skin: i, hair: i, tint: i }));
export const baseFace = (id) => DEFAULT_FACES[id];

// ---------- Painting someone ----------
// Replaces whatever they looked like. Only the plain meshes go: costumes and hats are groups, so they stay on
export function restyle(char, wanted) {
  const face = faceOk(wanted) ? wanted : baseFace(char.player.id);
  const painted = [face.skin, face.hair, face.tint].join();
  if (char.painted === painted) {
    return;
  }
  char.painted = painted;
  strip(char);

  const skin = SKINS[face.skin];
  const tint = TINTS[face.tint];
  const style = STYLE_IDS[face.hair];
  const browColor = tint === CREAM || style === 'bald' ? 0x2a1a12 : tint;
  addShirt(char);
  // No mouth: the eyes, the brows and the collar do the acting
  mesh(lump(0.36), skin, 0, 0, 0, char.skull);
  addEyes(char, browColor);
  STYLES[style].build(char.hair, tint);
  fuse(char.hair);
  addSleeves(char);
  for (const fist of char.fists) {
    addFist(fist, skin);
  }
  addShorts(char);
  for (const leg of char.legs) {
    addLeg(leg, char.player.team, skin);
  }
  joinUp(char);
}

function strip(char) {
  if (char.skin) {
    char.skin.geometry.dispose();
    char.root.remove(char.skin);
  }
  for (const piece of [...char.hair.children]) {
    if (piece.isMesh) {
      piece.geometry.dispose();
      char.hair.remove(piece);
    }
  }
}

// The whole person in one mesh, so there's less to draw. Hair, hats and costumes come and go, so they're
// separate
function joinUp(char) {
  const eyes = EYES.map((name) => char.looks[name]);
  const parts = [char.top, char.skull, ...char.arms, ...char.legs, ...char.fists, char.brows, ...eyes];
  parts.forEach(fuse);
  const joints = new Map();
  char.arms.forEach((arm, i) => {
    const cuff = char.cuffs[i];
    joints.set(arm, { to: cuff, at: cuff.position, part: (x, y) => smooth(-0.18, -0.48, y) });
  });
  const hem = new T.Vector3(0, REST.hem, 0);
  joints.set(char.top, { to: char.hem, at: hem, part: (x, y) => smooth(0.45, 0, y) });
  char.skin = jointed(char.root, [...parts, ...char.cuffs, char.hem], joints);
}

// 0 at one end, 1 at the other, easing in and out
function smooth(from, to, value) {
  const part = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
}

// ---------- The shirt ----------
// Cream on blue, navy on yellow, so the teams differ by more than colour
const TRIM = [CREAM, NAVY];
const INSIDE = [0x142a86, 0xa8780c];

// Its columns of squares land exactly on the folds: ten across the front, five across the back and two round
// each side. Column 0 starts at the middle of the front
const COLUMNS = 19;
const FRONT = [0, 1.02]; // three of the folds, as [sideways, forwards]
const FRONT_CORNER = [0.74, 0.8];
const BACK_CORNER = [0.76, -0.88];
const OTHER_BACK_CORNER = [-0.76, -0.88];
function turnOf(column) {
  const wrapped = (column + COLUMNS) % COLUMNS;
  if (wrapped > 9) {
    return Math.PI * 2 - turnOf(COLUMNS - wrapped); // the other side is a mirror image
  }
  if (wrapped <= 5) {
    return between(FRONT, FRONT_CORNER, wrapped / 5);
  }
  if (wrapped === 6) {
    return Math.PI / 2;
  }
  return between(BACK_CORNER, OTHER_BACK_CORNER, (wrapped - 7) / 5);
}
// The angle to a point part of the way from one fold to another
const between = (from, to, part) =>
  Math.atan2(from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part);

// From the hole for the neck, over the collar, down the outside and back up underneath: [height, half width,
// half depth]
const RINGS = [[0.6, 0, 0], [0.9, 0.46, 0.46], [0.95, 0.5, 0.5], [0.79, 0.44, 0.43], ...SHIRT, [0.1, 0, 0]];
const TOP_ROW = 4; // where the outside starts
const HEM_ROW = TOP_ROW + SHIRT.length - 1;
// The collar is lower at the front, by this much on each ring
const DIP = [0, 0.15, 0.15, 0.07, 0.07];

// Numbers are painted straight onto the squares of the back. q w a s: a square with its top left, top right,
// bottom left or bottom right corner cut off
const DIGITS = [
  ['q#w', '#.#', 'a##', '..#', 'a#s'],
  ['q#w', '#.#', '#.#', '#.#', 'a#s'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['##w', '..#', '.##', '..#', '##s'],
];
const DIGIT_COLUMN = 8;

function addShirt(char) {
  const { id, team } = char.player;
  const at = (column, ring) => {
    const [y, width, depth] = RINGS[ring];
    const turn = turnOf(column);
    const [x, z] = folded(turn);
    const front = Math.max(0, Math.cos(turn)) ** 2;
    return [x * width, y - front * (DIP[ring] || 0), z * depth];
  };
  const paint = (column, ring) => paintShirt(column, ring, team, DIGITS[id]);
  addPainted(cloth(COLUMNS, RINGS.length - 1, at, paint, { closed: true }), char.top);
  fuse(char.top);
}

// One square's colour, or [upper, lower, flip] for two. See cloth in base/scene.js
function paintShirt(column, ring, team, digit) {
  const color = TEAM[team];
  const trim = TRIM[team];
  if (ring < 1) {
    return NAVY; // down the neck
  }
  if (ring < TOP_ROW) {
    return trim; // the collar
  }
  if (ring === HEM_ROW - 1 && team) {
    return trim;
  }
  if (ring >= HEM_ROW) {
    return INSIDE[team];
  }

  const row = ring - TOP_ROW;
  const across = (column > 9 ? column - COLUMNS : column) + 0.5; // from the middle of the front
  if (team && row === 2 && Math.abs(across) < 6) {
    return trim; // yellow's hoop
  }
  if (!team && Math.abs(across) < 5) {
    // blue's sash, three squares wide with its edges cut off at an angle
    const intoSash = across + 4.5 - row;
    if (intoSash === 0) {
      return [color, trim, true];
    }
    if (intoSash === 1) {
      return trim;
    }
    if (intoSash === 2) {
      return [trim, color, true];
    }
  }
  return paintDigit(digit[row - 1]?.[column - DIGIT_COLUMN], color, trim);
}

function paintDigit(square, color, trim) {
  switch (square) {
    case '#':
      return trim;
    case 'q':
      return [color, trim, false];
    case 's':
      return [trim, color, false];
    case 'w':
      return [trim, color, true];
    case 'a':
      return [color, trim, true];
    default:
      return color;
  }
}

// ---------- The face ----------
function addEyes(char, browColor) {
  const { eyes, wide, shut, cross } = char.looks;
  for (const side of [-1, 1]) {
    const x = side * 0.135;
    const y = 0.04;
    const stick = (group, tone, width, height, atX, atY, lift, tilt) => {
      const from = group === char.brows ? REST.brows : REST.eyes;
      addPainted(decal(tone, width, height, atX, atY, lift, { tilt, from }), group);
    };
    // Level and heavy: not worried, not angry, just here
    stick(char.brows, browColor, 0.21, 0.065, side * 0.14, 0.175, 0.02, side * 0.14);
    stick(eyes, CREAM, 0.17, 0.17, x, y - 0.01, 0.007);
    stick(eyes, NAVY, 0.11, 0.17, x - side * 0.03, y - 0.01, 0.014);
    stick(wide, CREAM, 0.21, 0.23, x * 1.06, y, 0.007);
    stick(wide, NAVY, 0.07, 0.09, x, y, 0.014);
    stick(shut, CREAM, 0.19, 0.19, x, y, 0.007);
    stick(cross, CREAM, 0.19, 0.19, x, y, 0.007);
    // Two strokes each: > < for shut, and a cross for knocked out
    for (const stroke of [-1, 1]) {
      stick(shut, NAVY, 0.16, 0.045, x, y + stroke * 0.036, 0.014, side * stroke * 0.5);
      stick(cross, NAVY, 0.2, 0.05, x, y, 0.014, stroke * 0.785);
    }
  }
}

// ---------- Arms and legs ----------
// From the shoulder to the cuff and back up inside: [height, radius]
const SLEEVE = [
  [0.13, 0],
  [0.06, 0.14],
  [-0.18, 0.162],
  [-0.34, 0.177],
  [-0.5, 0.192],
  [-0.6, 0.201],
  [-0.7, 0.21],
  [-0.5, 0],
];
const SLEEVE_SIDES = 5;

function addSleeves(char) {
  const { team } = char.player;
  const at = (column, ring) => {
    const [y, radius] = SLEEVE[ring];
    const turn = (column / SLEEVE_SIDES) * Math.PI * 2;
    return [Math.sin(turn) * radius, y, Math.cos(turn) * radius];
  };
  const paint = (column, ring) => {
    if (ring < 5) {
      return TEAM[team];
    }
    return ring === 5 ? TRIM[team] : NAVY;
  };
  for (const arm of char.arms) {
    addPainted(cloth(SLEEVE_SIDES, SLEEVE.length - 1, at, paint, { closed: true }), arm);
  }
}

// A rounded block with a thumb across it, and a wrist
function addFist(fist, skin) {
  const block = new T.BoxGeometry(2, 2, 2, 2, 2, 2);
  const { position } = block.attributes;
  for (let i = 0; i < position.count; i++) {
    const corner = [position.getX(i), position.getY(i), position.getZ(i)];
    const length = Math.hypot(...corner);
    // Part cube, part ball
    position.setXYZ(i, ...corner.map((value) => value * 0.054 + (value / length) * 0.102));
  }
  block.computeVertexNormals();
  mesh(block, skin, 0, 0, 0, fist);
  mesh(new T.SphereGeometry(0.05, 5, 3), skin, 0, 0.05, 0.14, fist).scale.set(2.1, 0.9, 0.9);
  mesh(openTube(0.04, 0.04, 0.3, 4), skin, 0, 0.2, 0, fist);
}

// Football shorts: square on purpose, because anything round up there looks like a bare bottom. A block fills
// the shirt, with a seam, and each thigh has a wide leg. Yellow plays in navy ones, so the teams differ from
// the waist down too
const SHORTS = [CREAM, NAVY];
function addShorts(char) {
  const { team } = char.player;
  const seam = team ? TEAM[team] : NAVY;
  mesh(box(0.72, 0.3, 0.56), SHORTS[team], 0, -0.03, 0, char.top);
  mesh(box(0.035, 0.29, 0.58), seam, 0, -0.045, 0, char.top);
  fuse(char.top);
}

function addLeg(leg, team, skin) {
  const color = TEAM[team];
  mesh(box(0.33, 0.13, 0.44), SHORTS[team], 0, -0.1, 0, leg);
  mesh(box(0.34, 0.05, 0.45), color, 0, -0.18, 0, leg);
  mesh(openTube(0.095, 0.09, 0.26, 6), skin, 0, -0.24, 0, leg);
  mesh(tube(0.12, 0.11, 0.15, 6), color, 0, -0.39, 0, leg); // sock
  mesh(box(0.25, 0.17, 0.42), NAVY, 0, -0.52, 0.08, leg); // boot
  mesh(box(0.27, 0.05, 0.44), CREAM, 0, -0.59, 0.08, leg);
}
