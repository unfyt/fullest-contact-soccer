// The renderer and the light, plus helpers for building low-poly things out of flat pieces. The court and the
// stands are in view/court/.
import { $, T, app } from './setup.js';
import { createEaser } from './ease.js';

// ---------- The renderer ----------
export const stage = $('game'); // the part of the page we draw in
export const renderer = startRenderer();
let ratio = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // feel/camera.js asks for shadows once a frame
renderer.info.autoReset = false;
stage.append(renderer.domElement);

function startRenderer() {
  try {
    return new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    window.loading.fail('This browser has 3D graphics turned off.');
    throw error;
  }
}

// ---------- The scene and the light ----------
const SKY = 0x8fd6ea;
export const scene = new T.Scene();
export const cam = new T.PerspectiveCamera(50, 1, 0.1, 160);
scene.background = new T.Color(SKY);
scene.fog = new T.Fog(SKY, 45, 105);
scene.add(new T.HemisphereLight(0xffffff, 0xd98a6a, 1.9));
export const sun = new T.DirectionalLight(0xfff0d0, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.002;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 60 });
scene.add(sun, sun.target);

// ---------- Fitting the screen ----------
export let baseFov = 50;
export function resize() {
  const width = stage.clientWidth || 1;
  const height = stage.clientHeight || 1;
  renderer.setSize(width, height, false);
  cam.aspect = width / height;
  baseFov = cam.aspect < 1 ? 58 : 46;
}
new ResizeObserver(resize).observe(stage);
resize();

// A device that can't keep up loses the extras first, then sharpness. Call it with each frame's length
const ease = createEaser(ratio);
export function easeOff(seconds) {
  const change = ease(seconds);
  if (!change) {
    return;
  }
  app.lite = change.lite;
  if (change.ratio !== ratio) {
    ratio = change.ratio;
    renderer.setPixelRatio(ratio);
    resize();
  }
}

// ---------- Making things ----------
// One material for each plain colour, shared by everything that colour
const plain = {};
const plainMaterial = (color) => (plain[color] ??= new T.MeshLambertMaterial({ color, flatShading: true }));
const isPlain = (material) => Object.values(plain).includes(material);
// And one for shapes with their colours painted on
const painted = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// look: a colour, or a material
export const mesh = (shape, look, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
  const made = new T.Mesh(shape, typeof look === 'number' ? plainMaterial(look) : look);
  made.position.set(x, y, z);
  made.castShadow = shadow;
  parent.add(made);
  return made;
};

// A shape with its own colours painted on, like the ones cloth, folds and decal make
export const addPainted = (shape, parent) => mesh(shape, painted, 0, 0, 0, parent);

// A see-through shape lying on the court: rings, shadows, arrows. Give each a y of its own, or they flicker
// through each other
export function onFloor(shape, color, y, { opacity = 1, side = T.FrontSide, parent = scene } = {}) {
  const look = new T.MeshBasicMaterial({ color, transparent: true, opacity, side, depthWrite: false });
  const made = mesh(shape, look, 0, y, 0, parent, false);
  made.rotation.x = -Math.PI / 2;
  return made;
}

// A picture drawn in code. draw gets the canvas to draw on
export const canvasTex = (width, height, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

// Scratch, for placing and colouring copies
export const dummy = new T.Object3D();
export const tint = new T.Color();

// A shape from lists of numbers: { position, normal, and color or uv }
function shapeFrom(lists) {
  const shape = new T.BufferGeometry();
  for (const [name, list] of Object.entries(lists)) {
    shape.setAttribute(name, new T.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
  }
  return shape;
}

// ---------- Fewer things to draw ----------
// Turn a group's meshes into as few as possible: plain colours become one mesh with the colours painted on,
// and anything else is joined with whatever shares its material. Each mesh is a separate instruction to the
// graphics chip, and those are what slow phones down. Call it once the group is built. Child groups are left
// alone, so joints still move.
export function fuse(group) {
  for (const [material, pieces] of sortByMaterial(group)) {
    const lists = { position: [], normal: [], [material === painted ? 'color' : 'uv']: [] };
    for (const piece of pieces) {
      addPiece(lists, piece);
      group.remove(piece);
    }
    const shadow = pieces.some((piece) => piece.castShadow);
    const joined = mesh(shapeFrom(lists), material, 0, 0, 0, group, shadow);
    joined.receiveShadow = pieces.some((piece) => piece.receiveShadow);
  }
  return group;
}

function sortByMaterial(group) {
  const piles = new Map();
  for (const child of group.children) {
    const canJoin = child.isMesh && !child.isInstancedMesh && !child.children.length;
    if (!canJoin) {
      continue;
    }
    const material = isPlain(child.material) ? painted : child.material;
    if (!piles.has(material)) {
      piles.set(material, []);
    }
    piles.get(material).push(child);
  }
  return piles;
}

const corner = new T.Vector3(); // scratch
function addPiece(lists, piece) {
  piece.updateMatrix();
  const { geometry, material } = piece;
  const shape = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  shape.applyMatrix4(piece.matrix);
  const { position, normal, uv, color } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    lists.position.push(...corner.fromBufferAttribute(position, i).toArray());
    lists.normal.push(...corner.fromBufferAttribute(normal, i).toArray());
    if (lists.uv) {
      lists.uv.push(uv.getX(i), uv.getY(i));
    } else if (color) {
      lists.color.push(color.getX(i), color.getY(i), color.getZ(i));
    } else {
      lists.color.push(material.color.r, material.color.g, material.color.b);
    }
  }
}

// ---------- One mesh per player ----------
// Joins the fused meshes sitting directly in these joint groups into one jointed (skinned) mesh, so a whole
// body is one instruction to the graphics chip instead of one per limb. The groups are the bones: keep
// rotating them as usual. Hiding a group does nothing to its part, so anything that's hidden or flies off
// (hats, hair, costumes) stays out of this.
//
// Returns the mesh, already added to root. To rebuild: dispose its geometry, remove it, fill the groups again
// and call this again.
//
// joints: Map of group to { to, at, part }. Points in that group partly follow the joint `to`, which rests at
// `at` inside the group. part(x, y, z) says how much, 0 to 1. That's how sleeves bend and the hem swings.
export function jointed(root, groups, joints = new Map()) {
  const lists = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [] };
  groups.forEach((group, bone) => {
    const joint = joints.get(group);
    const nextBone = joint ? groups.indexOf(joint.to) : 0;
    const parts = group.children.filter((child) => child.isMesh && child.geometry.attributes.color);
    for (const part of parts) {
      addLimb(lists, part.geometry.attributes, bone, joint, nextBone);
      part.geometry.dispose();
      group.remove(part);
    }
  });
  const { skinIndex, skinWeight, ...shape } = lists;
  const body = new T.SkinnedMesh(shapeFrom(shape), painted);
  body.geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeight, 4));
  body.geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndex, 4));
  body.frustumCulled = false;
  body.castShadow = true;
  body.bind(new T.Skeleton(groups, restingPlaces(groups, joints)), new T.Matrix4());
  root.add(body);
  return body;
}

// Each point follows up to four bones, and we use two: its own, and the next one along
function addLimb(lists, { position, normal, color }, bone, joint, nextBone) {
  const points = position.array;
  for (const [list, numbers] of [
    [lists.position, points],
    [lists.normal, normal.array],
    [lists.color, color.array],
  ]) {
    // One at a time, because there can be too many to pass to push at once
    for (const number of numbers) {
      list.push(number);
    }
  }
  for (let i = 0; i < points.length; i += 3) {
    const share = joint ? joint.part(points[i], points[i + 1], points[i + 2]) : 0;
    lists.skinIndex.push(bone, share ? nextBone : 0, 0, 0);
    lists.skinWeight.push(1 - share, share, 0, 0);
  }
}

// Only the bending part of a mesh is stored in the parent's space, so a joint can't hold meshes of its own
function restingPlaces(groups, joints) {
  const places = new Map([...joints.values()].map((joint) => [joint.to, joint.at]));
  return groups.map((group) => {
    const at = places.get(group);
    return at ? new T.Matrix4().makeTranslation(-at.x, -at.y, -at.z) : new T.Matrix4();
  });
}

// ---------- Cloth ----------
// A grid wrapped round the body.
//   at(col, row)      where a corner goes, [x, y, z]
//   paint(col, row)   a square's colour, or [upper, lower, flip] to split it corner to corner
//   closed            joins the last column to the first
//   both              shows the back too, darker
export function cloth(cols, rows, at, paint, { closed = false, both = false } = {}) {
  const across = closed ? cols : cols + 1; // corners in a row
  const points = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < across; col++) {
      points.push(...at(col, row));
    }
  }

  const triangles = []; // three corners each
  const tones = []; // and a colour
  const cornerAt = (col, row) => row * across + (col % across);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const corners = [
        cornerAt(col, row),
        cornerAt(col + 1, row),
        cornerAt(col, row + 1),
        cornerAt(col + 1, row + 1),
      ];
      for (const [triangle, tone] of cutSquare(corners, paint(col, row))) {
        if (!isFlat(triangle, points)) {
          triangles.push(...triangle);
          tones.push(tone);
        }
      }
    }
  }
  return sew(points, triangles, tones, both);
}

// Into two triangles, along one diagonal or the other
function cutSquare([topLeft, topRight, bottomLeft, bottomRight], colours) {
  const [upper, lower, flip] = Array.isArray(colours) ? colours : [colours, colours, false];
  if (flip) {
    return [
      [[topLeft, bottomLeft, bottomRight], upper],
      [[topLeft, bottomRight, topRight], lower],
    ];
  }
  return [
    [[topLeft, bottomLeft, topRight], upper],
    [[bottomLeft, bottomRight, topRight], lower],
  ];
}

// Two of its corners are in the same place, which is half of them where a row closes to a point
function isFlat(triangle, points) {
  const samePlace = (a, b) => [0, 1, 2].every((axis) => points[a * 3 + axis] === points[b * 3 + axis]);
  return triangle.some((point, i) => samePlace(point, triangle[(i + 1) % 3]));
}

const BACK = { shade: 0.6, gap: 0.02 }; // how much darker it is, and how far behind the front
function sew(points, triangles, tones, both) {
  // Only to work out which way each corner faces
  const grid = new T.BufferGeometry();
  grid.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  grid.setIndex(triangles);
  grid.computeVertexNormals();
  const facing = grid.attributes.normal.array;

  const lists = { position: [], normal: [], color: [] };
  const color = new T.Color();
  for (const side of both ? [1, -1] : [1]) {
    const isBack = side < 0;
    const order = isBack ? [0, 2, 1] : [0, 1, 2]; // the other way round, or it can't be seen from behind
    tones.forEach((tone, i) => {
      color.set(tone);
      if (isBack) {
        color.multiplyScalar(BACK.shade);
      }
      for (const n of order) {
        const start = triangles[i * 3 + n] * 3;
        for (let axis = start; axis < start + 3; axis++) {
          lists.position.push(points[axis] - (isBack ? facing[axis] * BACK.gap : 0));
          lists.normal.push(facing[axis] * side);
        }
        lists.color.push(color.r, color.g, color.b);
      }
    });
  }
  grid.dispose();
  return shapeFrom(lists);
}

// Hats: a strip of card folded into a tube with n sides. rings go from the top down and outwards: [height,
// radius, sideways, forwards], with a colour for each strip between two. at can move any point.
export const folds = (rings, tones, { n = 6, both = false, at = (point) => point } = {}) =>
  cloth(
    n,
    rings.length - 1,
    (col, row) => {
      const [height, radius, sideways = 0, forwards = 0] = rings[row];
      const turn = ((col + 0.5) / n) * Math.PI * 2;
      const point = [Math.sin(turn) * radius + sideways, height, Math.cos(turn) * radius + forwards];
      return at(point, col, row);
    },
    (col, row) => tones[row],
    { closed: true, both },
  );

// A flat shape laid on a ball-shaped head, so faces sit in the skin instead of standing off it.
//   x, y   where its middle is
//   lift   how far above the skin, for one shape over another
//   tilt   turns it first
//   r      the head's radius
//   from   a group's own place on the head, which the points are measured from
export function decal(tone, width, height, x, y, lift, { tilt = 0, r = 0.36, from = [0, 0, 0] } = {}) {
  const radius = r + lift;
  const at = (col, row) => {
    const across = (col / 2 - 0.5) * width;
    const up = (0.5 - row / 2) * height;
    const px = x + across * Math.cos(tilt) - up * Math.sin(tilt);
    const py = y + across * Math.sin(tilt) + up * Math.cos(tilt);
    const pz = Math.sqrt(Math.max(0, radius * radius - px * px - py * py));
    return [px - from[0], py - from[1], pz - from[2]];
  };
  return cloth(2, 2, at, () => tone);
}

// ---------- The shirt ----------
// The one everyone is lost in, measured from the waist joint: [height, half width, half depth]. The first is
// the collar, and it widens from there down.
const COLLAR = [0.76, 0.41, 0.4];
const BELOW = [0.69, 0.58, 0.475, 0.37, 0.265, 0.16, 0.065, 0];
export const SHIRT = [COLLAR, ...BELOW.map((y) => [y, 0.575 - y * 0.17, 0.52 - y * 0.13])];

// Its outline from above, as [sideways, forwards]. As if it were made from one stiff sheet: everything
// between two folds is flat.
const FOLDS = [
  [0, 1.02],
  [0.74, 0.8],
  [1.04, 0],
  [0.76, -0.88],
  [-0.76, -0.88],
  [-1.04, 0],
  [-0.74, 0.8],
];

// Where the outline is in this direction. Looks for the flat side that a line from the middle goes through.
export function folded(turn) {
  const x = Math.sin(turn);
  const z = Math.cos(turn);
  const nearly = 1e-6; // so a line through a fold can't slip between two sides
  for (let i = 0; i < FOLDS.length; i++) {
    const [startX, startZ] = FOLDS[i];
    const [endX, endZ] = FOLDS[(i + 1) % FOLDS.length];
    const sideX = endX - startX;
    const sideZ = endZ - startZ;
    const cross = x * sideZ - z * sideX;
    const distance = (startX * sideZ - startZ * sideX) / cross;
    const along = (startX * z - startZ * x) / cross; // 0 at one fold, 1 at the next
    if (distance > 0 && along > -nearly && along < 1 + nearly) {
      return [x * distance, z * distance];
    }
  }
  return [x, z];
}

// A point on the shirt. turn is 0 at the front, half a circle at the back. off lifts it clear, for garments
// worn over the top
export function onShirt(turn, y, off = 0) {
  let i = 0;
  while (i < SHIRT.length - 2 && y < SHIRT[i + 1][0]) {
    i++;
  }
  const [topY, topWidth, topDepth] = SHIRT[i];
  const [bottomY, bottomWidth, bottomDepth] = SHIRT[i + 1];
  const down = (topY - y) / (topY - bottomY);
  const [x, z] = folded(turn);
  const width = topWidth + (bottomWidth - topWidth) * down + off;
  const depth = topDepth + (bottomDepth - topDepth) * down + off;
  return [x * width, y, z * depth];
}
