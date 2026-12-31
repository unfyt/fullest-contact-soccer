// The renderer and the light, plus helpers for building low-poly things. The court and the stands are in
// arena.js.
import { $, T, app } from './setup.js';
import { createEaser } from './ease.js';

export let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  window.loading.fail('This browser has 3D graphics turned off.');
  throw e;
}
export const stage = $('game');
let ratio = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false; // camera.js asks for shadows once a frame
stage.append(renderer.domElement);
export const scene = new T.Scene();
export const cam = new T.PerspectiveCamera(50, 1, 0.1, 160);
scene.background = new T.Color(0x8fd6ea);
scene.fog = new T.Fog(0x8fd6ea, 45, 105);
scene.add(new T.HemisphereLight(0xffffff, 0xd98a6a, 1.9));
export const sun = new T.DirectionalLight(0xfff0d0, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.002;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 60 });
scene.add(sun, sun.target);

const mats = {};
const mat = (c) => (mats[c] ??= new T.MeshLambertMaterial({ color: c, flatShading: true }));
export const mesh = (geo, c, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
  const m = new T.Mesh(geo, typeof c === 'number' ? mat(c) : c);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  parent.add(m);
  return m;
};
// Turn a group's meshes into as few as possible: plain colours become one mesh with the colours painted on,
// and anything else is joined with whatever shares its material. Each mesh is a separate instruction to the
// graphics chip, and those are what slow phones down. Call it once the group is built. Child groups are left
// alone, so joints still move.
const painted = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export function fuse(group) {
  const piles = new Map();
  const v = new T.Vector3();
  const isPlain = (m) => Object.values(mats).includes(m);
  for (const o of [...group.children]) {
    if (o.isMesh && !o.isInstancedMesh && !o.children.length) {
      const k = isPlain(o.material) ? painted : o.material;
      if (!piles.has(k)) {
        piles.set(k, []);
      }
      piles.get(k).push(o);
    }
  }
  for (const [material, list] of piles) {
    const data = { position: [], normal: [], [material === painted ? 'color' : 'uv']: [] };
    for (const o of list) {
      o.updateMatrix();
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
      const { position: p, normal: n, uv } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        data.position.push(...v.fromBufferAttribute(p, i).toArray());
        data.normal.push(...v.fromBufferAttribute(n, i).toArray());
        if (data.color) {
          const own = g.attributes.color;
          if (own) {
            data.color.push(own.getX(i), own.getY(i), own.getZ(i));
          } else {
            data.color.push(o.material.color.r, o.material.color.g, o.material.color.b);
          }
        } else {
          data.uv.push(uv.getX(i), uv.getY(i));
        }
      }
      group.remove(o);
    }
    const g = new T.BufferGeometry();
    for (const [k, a] of Object.entries(data)) {
      g.setAttribute(k, new T.Float32BufferAttribute(a, k === 'uv' ? 2 : 3));
    }
    const m = mesh(
      g,
      material,
      0,
      0,
      0,
      group,
      list.some((o) => o.castShadow),
    );
    m.receiveShadow = list.some((o) => o.receiveShadow);
  }
  return group;
}
export const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
// scratch, for placing and colouring copies
export const dummy = new T.Object3D();
export const tint = new T.Color();

// ---------- Fitting the screen ----------
export let baseFov = 50;
export function resize() {
  const w = stage.clientWidth || 1;
  const h = stage.clientHeight || 1;
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  baseFov = cam.aspect < 1 ? 58 : 46;
}
new ResizeObserver(resize).observe(stage);
resize();

// A device that can't keep up loses the extras first, then sharpness
const ease = createEaser(ratio);
export function easeOff(raw) {
  const r = ease(raw);
  if (!r) {
    return;
  }
  app.lite = r.lite;
  if (r.ratio !== ratio) {
    ratio = r.ratio;
    renderer.setPixelRatio(ratio);
    resize();
  }
}

// ---------- One mesh per player ----------
// Joins the fused meshes sitting directly in these joint groups into one jointed (skinned) mesh, so a whole
// body is one
// instruction to the graphics chip instead of one per limb. The groups are the bones: keep rotating them as
// usual.
// Hiding a group does nothing to its part, so anything that's hidden or flies off (hats, hair, costumes)
// stays out of this.
// Returns the mesh, already added to root. To rebuild: dispose its geometry, remove it, fill the groups again
// and call this again.
// joints: Map of group to { to, at, part }. Vertices in that group partly follow the joint `to`, which rests
// at `at` inside the
// group; part(x, y, z) says how much, 0 to 1. That's how sleeves bend and the hem swings.
export function jointed(root, groups, joints = new Map()) {
  const position = [];
  const normal = [];
  const color = [];
  const skinIndex = [];
  const skinWeight = [];
  groups.forEach((g, b) => {
    const J = joints.get(g);
    const to = J && groups.indexOf(J.to);
    for (const o of [...g.children]) {
      if (o.isMesh && o.geometry.attributes.color) {
        const a = o.geometry.attributes;
        const p = a.position.array;
        for (const [list, more] of [
          [position, p],
          [normal, a.normal.array],
          [color, a.color.array],
        ]) {
          for (const q of more) {
            list.push(q);
          }
        }
        for (let i = 0; i < p.length; i += 3) {
          const w = J ? J.part(p[i], p[i + 1], p[i + 2]) : 0;
          skinIndex.push(b, w ? to : 0, 0, 0);
          skinWeight.push(1 - w, w, 0, 0);
        }
        o.geometry.dispose();
        g.remove(o);
      }
    }
  });
  const geo = new T.BufferGeometry();
  const set = (k, v, n) => geo.setAttribute(k, new T.Float32BufferAttribute(v, n));
  set('position', position, 3);
  set('normal', normal, 3);
  set('color', color, 3);
  set('skinWeight', skinWeight, 4);
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndex, 4));
  // only the bending part of a mesh is stored in the parent's space, so a joint can't hold meshes of its own
  const rest = new Map([...joints.values()].map((j) => [j.to, j.at]));
  const bones = new T.Skeleton(
    groups,
    groups.map((g) => {
      const at = rest.get(g);
      return at ? new T.Matrix4().makeTranslation(-at.x, -at.y, -at.z) : new T.Matrix4();
    }),
  );
  const m = new T.SkinnedMesh(geo, painted);
  m.frustumCulled = false;
  m.castShadow = true;
  m.bind(bones, new T.Matrix4());
  root.add(m);
  return m;
}

// ---------- Cloth ----------
// A grid wrapped round the body. at(col, row) gives a corner, paint(col, row) a colour, or [upper, lower,
// flip] to split a
// square corner to corner. closed joins the last column to the first. both shows the back too, darker.
export function cloth(cols, rows, at, paint, { closed = false, both = false } = {}) {
  const wide = closed ? cols : cols + 1;
  const pts = [];
  const idx = [];
  const tones = [];
  const c = new T.Color();
  const id = (i, j) => j * wide + (i % wide);
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < wide; i++) {
      pts.push(...at(i, j));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const A = id(i, j);
      const B = id(i + 1, j);
      const C = id(i, j + 1);
      const D = id(i + 1, j + 1);
      const k = paint(i, j);
      const [a, b, flip] = Array.isArray(k) ? k : [k, k, false];
      // where a row closes to a point, half of them are nothing
      for (const [t, tone] of flip
        ? [
            [[A, C, D], a],
            [[A, D, B], b],
          ]
        : [
            [[A, C, B], a],
            [[C, D, B], b],
          ]) {
        if (!t.some((q, n) => [0, 1, 2].every((e) => pts[q * 3 + e] === pts[t[(n + 1) % 3] * 3 + e]))) {
          idx.push(...t);
          tones.push(tone);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal.array;
  const out = { position: [], normal: [], color: [] };
  for (const side of both ? [1, -1] : [1]) {
    for (let t = 0; t < tones.length; t++) {
      c.set(tones[t]);
      if (side < 0) {
        c.multiplyScalar(0.6);
      }
      for (const k of side > 0 ? [0, 1, 2] : [0, 2, 1]) {
        const v = idx[t * 3 + k] * 3;
        for (let q = 0; q < 3; q++) {
          out.position.push(pts[v + q] - (side < 0 ? n[v + q] * 0.02 : 0));
          out.normal.push(n[v + q] * side);
        }
        out.color.push(c.r, c.g, c.b);
      }
    }
  }
  g.dispose();
  const f = new T.BufferGeometry();
  for (const [k, v] of Object.entries(out)) {
    f.setAttribute(k, new T.Float32BufferAttribute(v, 3));
  }
  return f;
}
// Hats: a strip of card folded into a tube. rings go from the top down and outwards: [height, radius,
// sideways, forwards], with a colour for each strip
export const folds = (rings, tones, { n = 6, both = false, at = (p) => p } = {}) =>
  cloth(
    n,
    rings.length - 1,
    (i, j) => {
      const [y, r, x = 0, z = 0] = rings[j];
      const t = ((i + 0.5) / n) * Math.PI * 2;
      return at([Math.sin(t) * r + x, y, Math.cos(t) * r + z], i, j);
    },
    (i, j) => tones[j],
    { closed: true, both },
  );
// A flat shape laid on a ball-shaped head, so faces sit in the skin instead of standing off it. lift is how
// far above the skin, for one shape over another. tilt turns it first. The points are measured from `from`, a
// group's own place on the head.
export function decal(tone, w, h, x, y, lift, { tilt = 0, r = 0.36, from = [0, 0, 0] } = {}) {
  return cloth(
    2,
    2,
    (i, j) => {
      const a = (i / 2 - 0.5) * w;
      const b = (0.5 - j / 2) * h;
      const X = x + a * Math.cos(tilt) - b * Math.sin(tilt);
      const Y = y + a * Math.sin(tilt) + b * Math.cos(tilt);
      const R = r + lift;
      return [X - from[0], Y - from[1], Math.sqrt(Math.max(0, R * R - X * X - Y * Y)) - from[2]];
    },
    () => tone,
  );
}
// The shirt everyone is lost in, measured from the waist joint: [height, half width, half depth]
export const SHIRT = [0.76, 0.69, 0.58, 0.475, 0.37, 0.265, 0.16, 0.065, 0].map((y, i) =>
  i ? [y, 0.575 - y * 0.17, 0.52 - y * 0.13] : [y, 0.41, 0.4],
);
// Its outline from above: six folds, as if it were made from one stiff sheet. Everything between two folds is
// flat.
const FOLDS = [
  [0, 1.02],
  [0.74, 0.8],
  [1.04, 0],
  [0.76, -0.88],
  [-0.76, -0.88],
  [-1.04, 0],
  [-0.74, 0.8],
];
export function folded(turn) {
  const x = Math.sin(turn);
  const z = Math.cos(turn);
  for (let i = 0; i < FOLDS.length; i++) {
    const [ax, az] = FOLDS[i];
    const [bx, bz] = FOLDS[(i + 1) % FOLDS.length];
    const ex = bx - ax;
    const ez = bz - az;
    const d = x * ez - z * ex;
    const r = (ax * ez - az * ex) / d;
    const k = (ax * z - az * x) / d;
    if (r > 0 && k > -1e-6 && k < 1 + 1e-6) {
      return [x * r, z * r];
    }
  }
  return [x, z];
}
// A point on it. turn is 0 at the front, half a circle at the back. off lifts it clear, for garments worn
// over the top
export function onShirt(turn, y, off = 0) {
  let i = 0;
  while (i < SHIRT.length - 2 && y < SHIRT[i + 1][0]) {
    i++;
  }
  const [y0, x0, z0] = SHIRT[i];
  const [y1, x1, z1] = SHIRT[i + 1];
  const k = (y0 - y) / (y0 - y1);
  const [u, v] = folded(turn);
  return [u * (x0 + (x1 - x0) * k + off), y, v * (z0 + (z1 - z0) * k + off)];
}
