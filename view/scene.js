// The renderer, the court and the crowd, plus helpers for building low-poly things.
import { PITCH } from '../sim.js';
import { $, T, app, fail, fx, rand } from './setup.js';

export let renderer;
try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { fail('This browser has 3D graphics turned off.'); throw e; }
export const stage = $('game');
let ratio = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;      // camera.js asks for shadows once a frame
stage.append(renderer.domElement);
export const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, 0.1, 160);
scene.background = new T.Color(0x8fd6ea); scene.fog = new T.Fog(0x8fd6ea, 45, 105);
scene.add(new T.HemisphereLight(0xffffff, 0xd98a6a, 1.9));
export const sun = new T.DirectionalLight(0xfff0d0, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 60 });
scene.add(sun, sun.target);

const mats = {}, mat = c => mats[c] ??= new T.MeshLambertMaterial({ color: c, flatShading: true });
export const mesh = (geo, c, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
  const m = new T.Mesh(geo, typeof c === 'number' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = shadow; parent.add(m); return m;
};
export // Turn a group's meshes into as few as possible: plain colours become one mesh with the colours painted on, and anything
// else is joined with whatever shares its material. Each mesh is a separate instruction to the graphics chip, and those are
// what slow phones down. Call it once the group is built. Child groups are left alone, so joints still move.
const painted = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export function fuse(group) {
  const piles = new Map(), v = new T.Vector3(), isPlain = m => Object.values(mats).includes(m);
  for (const o of [...group.children]) if (o.isMesh && !o.isInstancedMesh && !o.children.length) { const k = isPlain(o.material) ? painted : o.material; if (!piles.has(k)) piles.set(k, []); piles.get(k).push(o); }
  for (const [material, list] of piles) {
    const data = { position: [], normal: [], [material === painted ? 'color' : 'uv']: [] };
    for (const o of list) {
      o.updateMatrix(); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix), { position: p, normal: n, uv } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        data.position.push(...v.fromBufferAttribute(p, i).toArray()); data.normal.push(...v.fromBufferAttribute(n, i).toArray());
        if (data.color) data.color.push(o.material.color.r, o.material.color.g, o.material.color.b); else data.uv.push(uv.getX(i), uv.getY(i));
      }
      group.remove(o);
    }
    const g = new T.BufferGeometry(); for (const [k, a] of Object.entries(data)) g.setAttribute(k, new T.Float32BufferAttribute(a, k === 'uv' ? 2 : 3));
    const m = mesh(g, material, 0, 0, 0, group, list.some(o => o.castShadow)); m.receiveShadow = list.some(o => o.receiveShadow);
  }
  return group;
}
export const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
};
const { w: W, l: L, goalW, goalH, goalD } = PITCH;

let buildEnds;
{ // Court
  const S = 48, court = canvasTex(W * S, L * S, g => {
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#f0653f' : '#f47650'; g.fillRect(0, i * L * S / 10, W * S, L * S / 10 + 1); }
    g.strokeStyle = '#fff4dc'; g.lineWidth = 8; g.translate(W * S / 2, L * S / 2);
    g.beginPath(); g.moveTo(-W * S / 2, 0); g.lineTo(W * S / 2, 0); g.moveTo(3.4 * S, 0); g.arc(0, 0, 3.4 * S, 0, 7); g.stroke();
    for (const s of [-1, 1]) {
      g.fillStyle = s < 0 ? '#ffce1f' : '#2748e0';
      g.beginPath(); g.arc(0, s * L * S / 2, 6 * S, 0, 7); g.fill(); g.stroke();
    }
    g.strokeRect(-W * S / 2 + 4, -L * S / 2 + 4, W * S - 8, L * S - 8);
  });
  const m = new T.Mesh(new T.PlaneGeometry(W, L), new T.MeshLambertMaterial({ map: court }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m);
  const out = mesh(new T.PlaneGeometry(200, 200), 0x3aa7a0, 0, -0.03, 0, scene, false); out.rotation.x = -Math.PI / 2; out.receiveShadow = true;

  // Boards with adverts
  const ads = ['NO REFS', 'PLAY ON', 'SHOVE FIRST', 'WALK IT OFF'];
  const ad = canvasTex(2048, 64, g => {
    ads.forEach((t, i) => { g.fillStyle = i % 2 ? '#16204f' : '#fff4dc'; g.fillRect(i * 512, 0, 512, 64); g.fillStyle = i % 2 ? '#fff4dc' : '#16204f'; g.font = "42px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.fillText(t, i * 512 + 256, 48); });
  });
  const adMat = new T.MeshLambertMaterial({ map: ad }), cream = 0xfff4dc, bh = 0.95;
  const board = (x, z, len, yaw, parent = scene) => {
    mesh(new T.BoxGeometry(len, bh, 0.24), cream, x, bh / 2, z, parent).rotation.y = yaw;
    const geo = new T.PlaneGeometry(len, bh - 0.12); const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(len / 7)) / 4);
    const p = mesh(geo, adMat, x + Math.sin(yaw) * 0.13, bh / 2, z + Math.cos(yaw) * 0.13, parent, false); p.rotation.y = yaw;
  };
  const fixed = new T.Group(); scene.add(fixed); board(-W / 2 - 0.12, 0, L, Math.PI / 2, fixed); board(W / 2 + 0.12, 0, L, -Math.PI / 2, fixed);
  for (const s of [-1, 1]) for (const t of [-1, 1]) mesh(new T.BoxGeometry(4.1, bh, 1), 0x16204f, t * W / 2, bh / 2, s * L / 2, fixed).rotation.y = t * s * Math.PI / 4;
  fuse(fixed);
  // Both ends: the goals, and the boards beside them. Built again if the goals change size.
  buildEnds = (gw, gh) => {
    const g = new T.Group(), side = (W - gw) / 2; scene.add(g);
    for (const s of [-1, 1]) {
      const post = new T.CylinderGeometry(0.14, 0.14, gh, 6), z = s * L / 2;
      for (const t of [-1, 1]) { board(t * (gw / 2 + side / 2), s * (L / 2 + 0.12), side, s < 0 ? 0 : Math.PI, g); mesh(post, 0xffffff, t * gw / 2, gh / 2, z, g); }
      const bar = mesh(new T.CylinderGeometry(0.14, 0.14, gw + 0.28, 6), 0xffffff, 0, gh, z, g); bar.rotation.z = Math.PI / 2;
      const pts = [], N = 10, x0 = -gw / 2, b = z + s * goalD;
      for (let i = 0; i <= N; i++) { const x = x0 + gw * i / N; pts.push(x, 0, b, x, gh, b, x, gh, b, x, gh, z); }
      for (let i = 0; i <= 5; i++) { const y = gh * i / 5, d = z + s * goalD * i / 5; pts.push(x0, y, b, -x0, y, b, x0, gh, d, -x0, gh, d); for (const x of [x0, -x0]) pts.push(x, y, z, x, y, b, x, 0, d, x, gh, d); }
      const net = new T.BufferGeometry(); net.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.add(new T.LineSegments(net, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })));
    }
    return fuse(g);
  };
}
const ice = mesh(new T.PlaneGeometry(W, L), new T.MeshLambertMaterial({ color: 0x86d4ff, transparent: true, opacity: 0.86 }), 0, 0.012, 0, scene, false); ice.rotation.x = -Math.PI / 2; ice.receiveShadow = true; ice.visible = false;

// Make the place match the house rules
let ends = null, endsW = 0;
export function dressCourt({ twists, goal }) {
  ice.visible = twists.includes('ice');
  scene.background.set(twists.includes('moon') ? 0x3a3f8f : 0x8fd6ea); scene.fog.color.copy(scene.background);
  if (goal.w === endsW) return;
  if (ends) { scene.remove(ends); ends.traverse(o => o.geometry?.dispose()); }
  ends = buildEnds(goal.w, goal.h); endsW = goal.w;
}
dressCourt({ twists: [], goal: { w: goalW, h: goalH } });

// Stands, crowd and skyline
export const dummy = new T.Object3D(), tint = new T.Color();
const crowd = [];
{
  const stands = new T.Group(), step = (x, y, z, w, d) => mesh(new T.BoxGeometry(w, 0.9, d), 0x2c8f8a, x, y, z, stands, false); scene.add(stands);
  for (let r = 0; r < 3; r++) {
    for (const s of [-1, 1]) { step(s * (W / 2 + 2.6 + r * 1.5), 0.45 + r * 0.9, 0, 1.5, L); for (let i = 0; i < 24; i++) if (Math.random() < 0.75) crowd.push([s * (W / 2 + 2.6 + r * 1.5), 0.9 + r * 0.9, -L / 2 + 1 + i * 1.38]); }
    for (const s of [-1, 1]) { step(0, 0.45 + r * 0.9, s * (L / 2 + 4.6 + r * 1.5), W, 1.5); for (let i = 0; i < 16; i++) if (Math.random() < 0.8) crowd.push([-W / 2 + 1 + i * 1.33, 0.9 + r * 0.9, s * (L / 2 + 4.6 + r * 1.5)]); }
  }
  fuse(stands);
}
const fans = new T.InstancedMesh(new T.CylinderGeometry(0.26, 0.38, 1.1, 5), new T.MeshLambertMaterial({ flatShading: true }), crowd.length);
const heads = new T.InstancedMesh(new T.IcosahedronGeometry(0.27, 0), new T.MeshLambertMaterial({ flatShading: true }), crowd.length);
crowd.forEach((c, i) => {
  fans.setColorAt(i, tint.set([0x2748e0, 0xffce1f, 0xfff4dc, 0xf0653f][i * 7 % 4])); heads.setColorAt(i, tint.set([0xf2c29b, 0x8d5a3b, 0xd99b6c, 0x5b3a29][i * 5 % 4])); c.push(Math.random() * 6);
});
fans.frustumCulled = heads.frustumCulled = false; scene.add(fans, heads);
let beat = 0;
export function cheer(t) {                       // every other frame is plenty for a crowd, and only for goals on a slow device
  if (++beat % 2 || (app.lite && fx.hype < 0.05)) return;
  crowd.forEach(([x, y, z, o], i) => {
    const j = Math.abs(Math.sin(t * (3 + fx.hype * 6) + o)) * (0.06 + fx.hype * 0.7);
    dummy.position.set(x, y + 0.55 + j, z); dummy.updateMatrix(); fans.setMatrixAt(i, dummy.matrix);
    dummy.position.y += 0.78; dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
  });
  fans.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
}
cheer(0); cheer(0);
{
  const n = 100, city = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = rand(42, 64), h = rand(5, 20);
    dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); dummy.scale.set(rand(5, 9), h, rand(5, 9)); dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix); city.setColorAt(i, tint.set([0xfff4dc, 0xf7b59a, 0x5f8fd8, 0xffdf7a][i % 4]));
  }
  dummy.scale.set(1, 1, 1); city.frustumCulled = false; scene.add(city);
}

// ---------- Fitting the screen ----------
export let baseFov = 50;
export function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h;
  baseFov = cam.aspect < 1 ? 58 : 46;
}
new ResizeObserver(resize).observe(stage); resize();

// A device that can't keep up loses the extras first, then sharpness in steps. If less sharpness didn't help, pixels weren't
// the problem (or the phone is saving power and only allows 30 frames a second), so it gets that back.
const SHARP = ratio; let slowFrames = 0, frames = 0, settled = false;
export function easeOff(raw) {
  if (++frames <= 60 || settled) return;
  slowFrames = raw > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5); if (slowFrames <= 45) return;
  slowFrames = 0; frames = 0;
  if (!app.lite) { app.lite = true; return; }
  if (ratio > 1) ratio = Math.max(1, ratio - 0.35); else { ratio = SHARP; settled = true; }
  renderer.setPixelRatio(ratio); resize();
}
