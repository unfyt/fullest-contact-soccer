// The ball's model: twelve navy panels and twenty cream ones, each a single flat piece of card.
//
// It's an icosahedron, a solid with twenty triangles and twelve corners, with its corners cut off. What's left
// of each triangle is a six-sided cream panel, and each cut leaves a five-sided navy one.
import { BALL_R } from '../../sim.js';
import { T } from '../base/setup.js';
import { mesh, tint } from '../base/scene.js';

const CREAM = 0xfff8e8;
const NAVY = 0x16204f;

export const ballMesh = buildBall();

function buildBall() {
  const { corners, triangles } = icosahedron();
  // A third of the way along an edge is where its corner is cut off
  const cut = (from, to) => corners[from].clone().lerp(corners[to], 1 / 3);
  const size = BALL_R / cut(triangles[0][0], triangles[0][1]).length();
  const lists = { position: [], color: [] };

  for (const [a, b, c] of triangles) {
    const outline = [cut(a, b), cut(b, a), cut(b, c), cut(c, b), cut(c, a), cut(a, c)];
    addPanel(lists, outline, CREAM, size);
  }
  corners.forEach((corner, i) => {
    const outline = neighbours(corners, i).map((other) => cut(i, other));
    addPanel(lists, sortAround(corner, outline), NAVY, size);
  });

  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(lists.position, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(lists.color, 3));
  shape.computeVertexNormals();
  return mesh(shape, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

// Three.js gives each triangle its own copy of every corner, so find the twelve that are really there
function icosahedron() {
  const { position } = new T.IcosahedronGeometry(1, 0).attributes;
  const corners = [];
  const triangles = [];
  for (let i = 0; i < position.count; i++) {
    const point = new T.Vector3().fromBufferAttribute(position, i);
    let index = corners.findIndex((corner) => corner.distanceTo(point) < 0.01);
    if (index < 0) {
      index = corners.push(point) - 1;
    }
    if (i % 3 === 0) {
      triangles.push([]);
    }
    triangles.at(-1).push(index);
  }
  return { corners, triangles };
}

function neighbours(corners, index) {
  const all = corners.map((corner, i) => i);
  return all.filter((i) => i !== index && corners[i].distanceTo(corners[index]) < 1.1);
}

// In order round a corner, so they make an outline and not a star
function sortAround(corner, points) {
  const side = new T.Vector3(corner.y, corner.z, corner.x).cross(corner).normalize();
  const up = corner.clone().cross(side);
  const angle = (point) => Math.atan2(point.dot(side), point.dot(up));
  return points.sort((a, b) => angle(a) - angle(b));
}

// One triangle from the middle to each side
function addPanel(lists, outline, tone, size) {
  const middle = outline.reduce((sum, point) => sum.add(point), new T.Vector3()).divideScalar(outline.length);
  const [first, second, third] = outline;
  const facing = new T.Vector3().crossVectors(second.clone().sub(first), third.clone().sub(first));
  if (middle.dot(facing) < 0) {
    outline.reverse(); // it was facing inwards
  }
  tint.set(tone);
  outline.forEach((point, i) => {
    const next = outline[(i + 1) % outline.length];
    for (const { x, y, z } of [middle, point, next]) {
      lists.position.push(x * size, y * size, z * size);
      lists.color.push(tint.r, tint.g, tint.b);
    }
  });
}
