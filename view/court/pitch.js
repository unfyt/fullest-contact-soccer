// The court itself: the floor, the boards, the goals and the ice.
import { PITCH } from '../../sim.js';
import { T } from '../base/setup.js';
import { canvasTex, fuse, mesh, scene } from '../base/scene.js';

const { w: WIDTH, l: LENGTH, goalD: GOAL_DEPTH } = PITCH;
const BOTH = [-1, 1];
const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const WHITE = 0xffffff;

// ---------- Its pictures ----------
// One for the floor and one for the boards, painted again when the place changes
const SCALE = 48; // pixels to a metre
const AD = { width: 512, height: 64 };
const floorPicture = canvasTex(WIDTH * SCALE, LENGTH * SCALE, () => {});
const boardPicture = canvasTex(AD.width * 4, AD.height, () => {});
const ground = new T.MeshLambertMaterial({ flatShading: true });

// place: an entry in PLACES, in places.js
export function paintPitch(place) {
  ground.color.set(place.ground);
  paintFloor(floorPicture.image.getContext('2d'), place);
  paintBoards(boardPicture.image.getContext('2d'), place.ads);
  floorPicture.needsUpdate = true;
  boardPicture.needsUpdate = true;
}

function paintFloor(pen, { court, floor }) {
  const width = WIDTH * SCALE;
  const length = LENGTH * SCALE;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 10; i++) {
    pen.fillStyle = court[i % 2];
    pen.fillRect(0, (i * length) / 10, width, length / 10 + 1);
  }
  pen.translate(width / 2, length / 2);
  pen.save();
  pen.scale(SCALE, SCALE);
  floor(pen);
  pen.restore();
  paintLines(pen, width, length);
}

function paintLines(pen, width, length) {
  const circle = 3.4 * SCALE;
  pen.strokeStyle = '#fff4dc';
  pen.lineWidth = 8;
  pen.beginPath();
  pen.moveTo(-width / 2, 0);
  pen.lineTo(width / 2, 0);
  pen.moveTo(circle, 0);
  pen.arc(0, 0, circle, 0, 7);
  pen.stroke();
  for (const end of BOTH) {
    pen.fillStyle = end < 0 ? '#ffce1f' : '#2748e0';
    pen.beginPath();
    pen.arc(0, (end * length) / 2, 6 * SCALE, 0, 7);
    pen.fill();
    pen.stroke();
  }
  pen.strokeRect(-width / 2 + 4, -length / 2 + 4, width - 8, length - 8);
}

function paintBoards(pen, ads) {
  pen.font = "42px 'Bowlby One',Impact,sans-serif";
  pen.textAlign = 'center';
  ads.forEach((text, i) => {
    const isDark = i % 2;
    pen.fillStyle = isDark ? '#16204f' : '#fff4dc';
    pen.fillRect(i * AD.width, 0, AD.width, AD.height);
    pen.fillStyle = isDark ? '#fff4dc' : '#16204f';
    pen.fillText(text, (i + 0.5) * AD.width, 48, 480);
  });
}

// ---------- Laid flat ----------
const layFlat = (piece) => {
  piece.rotation.x = -Math.PI / 2;
  piece.receiveShadow = true;
  return piece;
};
const court = new T.Mesh(
  new T.PlaneGeometry(WIDTH, LENGTH),
  new T.MeshLambertMaterial({ map: floorPicture }),
);
scene.add(layFlat(court));
layFlat(mesh(new T.PlaneGeometry(200, 200), ground, 0, -0.03, 0, scene, false)); // past the boards

// ---------- The boards ----------
const BOARD = { height: 0.95, thick: 0.24 };
const boardFace = new T.MeshLambertMaterial({ map: boardPicture });
function addBoard(group, x, z, length, turn) {
  const { height, thick } = BOARD;
  mesh(new T.BoxGeometry(length, height, thick), CREAM, x, height / 2, z, group).rotation.y = turn;

  // The adverts, just in front. There are four in the picture, and a short board only shows some of it
  const face = new T.PlaneGeometry(length, height - 0.12);
  const uv = face.attributes.uv;
  const adverts = Math.max(1, Math.round(length / 7));
  for (let i = 0; i < 4; i++) {
    uv.setX(i, (uv.getX(i) * adverts) / 4);
  }
  const faceX = x + Math.sin(turn) * 0.13;
  const faceZ = z + Math.cos(turn) * 0.13;
  mesh(face, boardFace, faceX, height / 2, faceZ, group, false).rotation.y = turn;
}

const sides = new T.Group();
scene.add(sides);
addBoard(sides, -WIDTH / 2 - 0.12, 0, LENGTH, Math.PI / 2);
addBoard(sides, WIDTH / 2 + 0.12, 0, LENGTH, -Math.PI / 2);
// Corners. Taller than the boards: tops at the same height flicker
for (const end of BOTH) {
  for (const side of BOTH) {
    const shape = new T.BoxGeometry(4.1, BOARD.height + 0.1, 1);
    const x = (side * WIDTH) / 2;
    const z = (end * LENGTH) / 2;
    mesh(shape, NAVY, x, BOARD.height / 2 + 0.05, z, sides).rotation.y = (side * end * Math.PI) / 4;
  }
}
fuse(sides);

// ---------- The goals ----------
// Each end by the team defending it: the goal, and the boards beside it
const ends = [null, null];

// Built again only if the goal has changed size
export function sizeGoal(team, width, height) {
  const old = ends[team];
  if (old?.width === width) {
    return;
  }
  if (old) {
    scene.remove(old.group);
    old.group.traverse((piece) => piece.geometry?.dispose());
  }
  ends[team] = { width, group: buildEnd(team ? -1 : 1, width, height) };
}

// end: 1 or -1, which end of the court
function buildEnd(end, width, height) {
  const group = new T.Group();
  scene.add(group);
  const z = (end * LENGTH) / 2;
  const boardLength = (WIDTH - width) / 2;
  const post = new T.CylinderGeometry(0.14, 0.14, height, 6);
  for (const side of BOTH) {
    const boardX = side * (width / 2 + boardLength / 2);
    addBoard(group, boardX, end * (LENGTH / 2 + 0.12), boardLength, end < 0 ? 0 : Math.PI);
    mesh(post, WHITE, (side * width) / 2, height / 2, z, group);
  }
  const bar = mesh(new T.CylinderGeometry(0.14, 0.14, width + 0.28, 6), WHITE, 0, height, z, group);
  bar.rotation.z = Math.PI / 2;
  group.add(buildNet(z, end, width, height));
  return fuse(group);
}

function buildNet(front, end, width, height) {
  const left = -width / 2;
  const back = front + end * GOAL_DEPTH;
  const points = []; // two for each string
  // Up the back and over the top
  for (let i = 0; i <= 10; i++) {
    const x = left + (width * i) / 10;
    points.push(x, 0, back, x, height, back);
    points.push(x, height, back, x, height, front);
  }
  // Across, and the two sides
  for (let i = 0; i <= 5; i++) {
    const y = (height * i) / 5;
    const z = front + (end * GOAL_DEPTH * i) / 5;
    points.push(left, y, back, -left, y, back);
    points.push(left, height, z, -left, height, z);
    for (const x of [left, -left]) {
      points.push(x, y, front, x, y, back);
      points.push(x, 0, z, x, height, z);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const string = new T.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.75 });
  return new T.LineSegments(shape, string);
}

// ---------- Ice ----------
// Over the whole court, when that house rule is on
const iceSheet = new T.MeshLambertMaterial({ color: 0x86d4ff, transparent: true, opacity: 0.86 });
export const ice = layFlat(mesh(new T.PlaneGeometry(WIDTH, LENGTH), iceSheet, 0, 0.012, 0, scene, false));
ice.visible = false;
