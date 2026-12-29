// Rendering, input, sound and menus. All rules live in sim.js.
import { createSim, PITCH, DEFAULTS, BALL_R, STEP, JOG } from './sim.js';
import { createSession, newCode, cleanCode } from './net.js';

const $ = id => document.getElementById(id), go = $('go');
const fail = msg => { go.textContent = msg; go.disabled = $('practice').disabled = $('friends').disabled = true; };
let T, R;
try {
  T = await import('three'); go.textContent = 'Loading physics';
  R = (await import('rapier')).default; await R.init();
} catch (e) { console.error(e); fail("Couldn't load. Check your connection and reopen."); throw e; }
await Promise.race([document.fonts.load("40px 'Bowlby One'"), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const tune = { ...DEFAULTS, shake: 1, ...store.get('fcs-tune2') };
const RULES = ['speed', 'sprint', 'shove', 'down', 'sway', 'bots', 'bounce'];
const sim = createSim(R, { ...tune });        // in someone else's match, sim.tune follows their settings instead of yours
let meId = 0, net = null;                       // which player you are, and the online match you're in, if any
const TEAM = [0x2748e0, 0xffce1f], CSS = ['#2748e0', '#ffce1f'];
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- Scene ----------
let renderer;
try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { fail('This browser has 3D graphics turned off.'); throw e; }
let ratio = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
$('game').append(renderer.domElement);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, 0.1, 160);
scene.background = new T.Color(0x8fd6ea); scene.fog = new T.Fog(0x8fd6ea, 45, 105);
scene.add(new T.HemisphereLight(0xffffff, 0xd98a6a, 1.9));
const sun = new T.DirectionalLight(0xfff0d0, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 60 });
scene.add(sun, sun.target);

const mats = {}, mat = c => mats[c] ??= new T.MeshLambertMaterial({ color: c, flatShading: true });
const mesh = (geo, c, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
  const m = new T.Mesh(geo, typeof c === 'number' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = shadow; parent.add(m); return m;
};
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
};
const { w: W, l: L, goalW, goalH, goalD } = PITCH;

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
  const board = (x, z, len, yaw) => {
    mesh(new T.BoxGeometry(len, bh, 0.24), cream, x, bh / 2, z).rotation.y = yaw;
    const geo = new T.PlaneGeometry(len, bh - 0.12); const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(len / 7)) / 4);
    const p = mesh(geo, adMat, x + Math.sin(yaw) * 0.13, bh / 2, z + Math.cos(yaw) * 0.13, scene, false); p.rotation.y = yaw;
  };
  board(-W / 2 - 0.12, 0, L, Math.PI / 2); board(W / 2 + 0.12, 0, L, -Math.PI / 2);
  const side = (W - goalW) / 2;
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    board(t * (goalW / 2 + side / 2), s * (L / 2 + 0.12), side, s < 0 ? 0 : Math.PI);
    mesh(new T.BoxGeometry(4.1, bh, 1), 0x16204f, t * W / 2, bh / 2, s * L / 2).rotation.y = t * s * Math.PI / 4;
  }
  // Goals
  for (const s of [-1, 1]) {
    const post = new T.CylinderGeometry(0.14, 0.14, goalH, 6), z = s * L / 2;
    for (const t of [-1, 1]) mesh(post, 0xffffff, t * goalW / 2, goalH / 2, z);
    const bar = mesh(new T.CylinderGeometry(0.14, 0.14, goalW + 0.28, 6), 0xffffff, 0, goalH, z); bar.rotation.z = Math.PI / 2;
    const pts = [], N = 10, x0 = -goalW / 2, b = z + s * goalD;
    for (let i = 0; i <= N; i++) { const x = x0 + goalW * i / N; pts.push(x, 0, b, x, goalH, b, x, goalH, b, x, goalH, z); }
    for (let i = 0; i <= 5; i++) { const y = goalH * i / 5, d = z + s * goalD * i / 5; pts.push(x0, y, b, -x0, y, b, x0, goalH, d, -x0, goalH, d); for (const x of [x0, -x0]) pts.push(x, y, z, x, y, b, x, 0, d, x, goalH, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })));
  }
}

// Stands, crowd and skyline
const dummy = new T.Object3D(), tint = new T.Color();
const crowd = [];
{
  const step = (x, y, z, w, d) => mesh(new T.BoxGeometry(w, 0.9, d), 0x2c8f8a, x, y, z, scene, false);
  for (let r = 0; r < 3; r++) {
    for (const s of [-1, 1]) { step(s * (W / 2 + 2.6 + r * 1.5), 0.45 + r * 0.9, 0, 1.5, L); for (let i = 0; i < 24; i++) if (Math.random() < 0.75) crowd.push([s * (W / 2 + 2.6 + r * 1.5), 0.9 + r * 0.9, -L / 2 + 1 + i * 1.38]); }
    for (const s of [-1, 1]) { step(0, 0.45 + r * 0.9, s * (L / 2 + 4.6 + r * 1.5), W, 1.5); for (let i = 0; i < 16; i++) if (Math.random() < 0.8) crowd.push([-W / 2 + 1 + i * 1.33, 0.9 + r * 0.9, s * (L / 2 + 4.6 + r * 1.5)]); }
  }
}
const fans = new T.InstancedMesh(new T.CylinderGeometry(0.26, 0.38, 1.1, 5), new T.MeshLambertMaterial({ flatShading: true }), crowd.length);
const heads = new T.InstancedMesh(new T.IcosahedronGeometry(0.27, 0), new T.MeshLambertMaterial({ flatShading: true }), crowd.length);
crowd.forEach((c, i) => {
  fans.setColorAt(i, tint.set([0x2748e0, 0xffce1f, 0xfff4dc, 0xf0653f][i * 7 % 4])); heads.setColorAt(i, tint.set([0xf2c29b, 0x8d5a3b, 0xd99b6c, 0x5b3a29][i * 5 % 4])); c.push(Math.random() * 6);
});
fans.frustumCulled = heads.frustumCulled = false; scene.add(fans, heads);
let hype = 0;
function cheer(t) {
  crowd.forEach(([x, y, z, o], i) => {
    const j = Math.abs(Math.sin(t * (3 + hype * 6) + o)) * (0.06 + hype * 0.7);
    dummy.position.set(x, y + 0.55 + j, z); dummy.updateMatrix(); fans.setMatrixAt(i, dummy.matrix);
    dummy.position.y += 0.78; dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
  });
  fans.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
}
cheer(0);
{
  const n = 100, city = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = rand(42, 64), h = rand(5, 20);
    dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); dummy.scale.set(rand(5, 9), h, rand(5, 9)); dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix); city.setColorAt(i, tint.set([0xfff4dc, 0xf7b59a, 0x5f8fd8, 0xffdf7a][i % 4]));
  }
  dummy.scale.set(1, 1, 1); city.frustumCulled = false; scene.add(city);
}

// ---------- Ball and characters ----------
const ballMesh = (() => {
  const g = new T.IcosahedronGeometry(BALL_R, 2), p = g.attributes.position, col = [], v = new T.Vector3();
  const corners = []; { const q = new T.IcosahedronGeometry(1, 0).attributes.position; for (let i = 0; i < q.count; i++) corners.push(new T.Vector3().fromBufferAttribute(q, i)); }
  for (let i = 0; i < p.count; i += 3) {
    let dark = false;
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, i + k).normalize(); if (corners.some(c => c.distanceTo(v) < 0.02)) dark = true; }
    tint.set(dark ? 0x16204f : 0xffffff); for (let k = 0; k < 3; k++) col.push(tint.r, tint.g, tint.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return mesh(g, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
})();

const LOOKS = [{ skin: 0xd99b6c, hair: 0x3a2418, style: 'band' }, { skin: 0x7a4a30, hair: 0xfff4dc, style: 'mohawk' }, { skin: 0xf2c29b, hair: 0xc4482a, style: 'bun' }, { skin: 0xb87a50, hair: 0x16204f, style: 'cap' }];
const cowboy = parent => {                       // whoever holds the gun wears the hat
  const g = new T.Group(); parent.add(g);
  mesh(new T.CylinderGeometry(0.62, 0.66, 0.06, 9), 0x3a2418, 0, 0.2, 0, g); mesh(new T.CylinderGeometry(0.24, 0.35, 0.3, 7), 0x3a2418, 0, 0.36, 0, g); mesh(new T.CylinderGeometry(0.355, 0.365, 0.08, 7), 0xf0653f, 0, 0.26, 0, g); return g;
};
const pistol = parent => { const g = new T.Group(); parent.add(g); mesh(new T.BoxGeometry(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.3, 0.06, g); mesh(new T.BoxGeometry(0.11, 0.14, 0.26), 0x8a5a34, 0, 0, -0.06, g); return g; };
const tagFor = () => { const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true })); s.scale.set(3.6, 0.9, 1); s.renderOrder = 8; s.visible = false; scene.add(s); return s; };
const setTag = (c, name) => {
  if (c.name === name) return; c.name = name; c.tag.material.map?.dispose(); if (!name) return;
  c.tag.material.map = canvasTex(256, 64, g => { g.font = "38px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText(name, 128, 46, 240); g.fillStyle = c.p.team ? '#ffce1f' : '#a9c1ff'; g.fillText(name, 128, 46, 240); }); c.tag.material.needsUpdate = true;
};
const bangMat = new T.SpriteMaterial({ depthTest: false, transparent: true, map: canvasTex(128, 192, g => { g.font = "150px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText('!', 64, 150); g.fillStyle = '#ffce1f'; g.fillText('!', 64, 150); }) });
const chars = sim.players.map((p, i) => {
  const look = LOOKS[i], c = TEAM[p.team], root = new T.Group(), body = new T.Group(); scene.add(root); root.add(body); body.rotation.order = 'YXZ';
  const top = new T.Group(); top.position.y = -0.25; body.add(top);
  mesh(new T.CylinderGeometry(0.36, 0.27, 0.68, 6), c, 0, 0.36, 0, top);
  mesh(new T.BoxGeometry(0.5, 0.24, 0.36), 0xfff4dc, 0, -0.02, 0, top);
  const head = new T.Group(), hat = new T.Group(); head.position.y = 0.98; top.add(head); head.add(hat);
  mesh(new T.IcosahedronGeometry(0.36, 1), look.skin, 0, 0, 0, head);
  for (const s of [-1, 1]) { mesh(new T.BoxGeometry(0.09, 0.14, 0.06), 0x16204f, s * 0.13, 0.02, 0.32, head, false); mesh(new T.BoxGeometry(0.15, 0.045, 0.06), look.hair === 0xfff4dc ? 0x2a1a12 : look.hair, s * 0.14, 0.15, 0.32, head, false).rotation.z = s * 0.3; }
  if (look.style === 'band') { mesh(new T.IcosahedronGeometry(0.34, 1), look.hair, 0, 0.1, -0.07, hat); mesh(new T.CylinderGeometry(0.375, 0.385, 0.1, 8), 0xf0653f, 0, 0.17, 0, hat); }
  if (look.style === 'mohawk') for (let k = 0; k < 4; k++) mesh(new T.ConeGeometry(0.1, 0.32, 4), look.hair, 0, 0.42 - Math.abs(k - 1) * 0.06, 0.2 - k * 0.14, hat);
  if (look.style === 'bun') { mesh(new T.IcosahedronGeometry(0.35, 1), look.hair, 0, 0.09, -0.08, hat); mesh(new T.IcosahedronGeometry(0.17, 0), look.hair, 0, 0.45, -0.12, hat); }
  if (look.style === 'cap') { mesh(new T.CylinderGeometry(0.28, 0.37, 0.22, 7), look.hair, 0, 0.27, 0, hat); mesh(new T.BoxGeometry(0.42, 0.05, 0.28), look.hair, 0, 0.2, 0.42, hat); }
  const limb = (x, y, parent, geo, col, end, endC, len) => { const g = new T.Group(); g.position.set(x, y, 0); parent.add(g); mesh(geo, col, 0, -len / 2, 0, g); mesh(end, endC, 0, -len, endC === 0x16204f ? 0.06 : 0, g); return g; };
  const armG = new T.CylinderGeometry(0.1, 0.08, 0.5, 5), legG = new T.CylinderGeometry(0.12, 0.1, 0.52, 5), hand = new T.IcosahedronGeometry(0.13, 0), boot = new T.BoxGeometry(0.2, 0.16, 0.34);
  const arms = [-1, 1].map(s => limb(s * 0.42, 0.62, top, armG, look.skin, hand, look.skin, 0.52));
  const gun = pistol(arms[0]), cow = cowboy(head); gun.position.set(0, -0.58, 0.02);
  const tell = new T.Sprite(bangMat); tell.scale.set(0.9, 1.35, 1); tell.renderOrder = 9; tell.visible = false; scene.add(tell);
  const legs = [-1, 1].map(s => limb(s * 0.15, -0.3, body, legG, look.skin, boot, 0x16204f, 0.52));
  return { p, root, body, top, head, hat, cow, arms, legs, gun, tell, tag: tagFor(), name: '', err: new T.Vector3(), rag: null, hatFly: null, dust: 0, phase: 0, prev: new T.Vector3(), cur: new T.Vector3(), q0: new T.Quaternion(), q1: new T.Quaternion(), face: p.face, up: 1 };
});
const ring = mesh(new T.RingGeometry(0.62, 0.8, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), 0, 0.03, 0, scene, false);
ring.rotation.x = -Math.PI / 2;
const pointer = mesh(new T.CircleGeometry(0.28, 3), ring.material, 0, 0.03, 0, scene, false);

// ---------- Particles and comic words ----------
const MAXP = 170, parts = Array.from({ length: MAXP }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3(), s: 0 })); let pi = 0;
const partMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), MAXP);
partMesh.frustumCulled = false; for (let i = 0; i < MAXP; i++) partMesh.setColorAt(i, tint.set(0xffffff)); scene.add(partMesh);
function burst(x, y, z, n, colors, sp, size, life = 0.7) {
  for (let i = 0; i < n; i++) {
    const k = pi++ % MAXP, o = parts[k]; o.life = life * rand(0.6, 1.2); o.s = size * rand(0.6, 1.3); o.p.set(x, y, z); o.v.set(rand(-1, 1) * sp, rand(0.3, 1.2) * sp, rand(-1, 1) * sp);
    partMesh.setColorAt(k, tint.set(colors[i % colors.length]));
  }
  partMesh.instanceColor.needsUpdate = true;
}
const word = (t, col) => {
  const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true, map: canvasTex(384, 192, g => { g.font = "84px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.translate(192, 120); g.rotate(-0.1); g.lineWidth = 20; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText(t, 0, 0, 340); g.fillStyle = col; g.fillText(t, 0, 0, 340); }) }));
  s.visible = false; s.life = 0; s.renderOrder = 9; scene.add(s); return s;
};
const words = ['BONK', 'OOF', 'WHAM', 'SPLAT'].map((t, i) => word(t, i % 2 ? '#fff4dc' : '#ffce1f'));
const special = { head: word('HEADSHOT', '#ff5c74'), body: word('GUT SHOT', '#ffce1f'), leg: word('MY LEG', '#7fe0d2'), gun: word('YEEHAW', '#ffce1f'), empty: word('EMPTY', '#fff4dc'), tackle: word('WIPEOUT', '#ffce1f'), cannon: word('FLATTENED', '#ff8f6b'), miss: word('MISS', '#fff4dc'), call: word('HEY', '#8fb0ff'), header: word('HEADER', '#8fb0ff') };
const say = (s, x, z) => { s.position.set(x, 2.6, z); s.life = 0.75; s.visible = true; };
const drops = Array.from({ length: 4 }, () => {
  const g = new T.Group(); scene.add(g); g.visible = false; const top = new T.Group(); g.add(top); cowboy(top); const p = pistol(top); p.position.set(0.1, -0.15, 0.2); p.rotation.set(0, 0.4, 1.3); top.scale.setScalar(1.35);
  const halo = mesh(new T.RingGeometry(0.75, 1, 20), new T.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.8, depthWrite: false }), 0, 0.04, 0, g, false); halo.rotation.x = -Math.PI / 2; return { g, top, halo };
});
const RED = new T.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, opacity: 0.75, depthWrite: false });
const lasers = chars.map(() => { const m = mesh(new T.BoxGeometry(0.05, 0.05, 1), RED, 0, 0, 0, scene, false); m.visible = false; return m; });
const mark = mesh(new T.RingGeometry(0.75, 0.95, 20), new T.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, depthWrite: false }), 0, 0.04, 0, scene, false); mark.rotation.x = -Math.PI / 2;
const beam = mesh(new T.BoxGeometry(0.16, 0.16, 1), new T.MeshBasicMaterial({ color: 0xfff1a0, transparent: true }), 0, 0, 0, scene, false); beam.life = 0; beam.visible = false;
const line = (m, a, b) => { m.position.copy(a).lerp(b, 0.5); m.lookAt(b); m.scale.z = a.distanceTo(b); };
const waves = Array.from({ length: 5 }, () => { const m = mesh(new T.RingGeometry(0.72, 1, 28), new T.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, depthWrite: false }), 0, 0.05, 0, scene, false); m.rotation.x = -Math.PI / 2; m.life = 0; m.visible = false; return m; }); let wv = 0;
const wave = (x, z, size) => { const m = waves[wv++ % 5]; m.position.set(x, 0.05, z); m.life = 0.35; m.size = size; m.visible = true; };
// Impact frame: for an instant the world drops out, leaving ink silhouettes on a burst
const star = (() => { const sh = new T.Shape(); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, q = i % 2 ? 0.42 : rand(0.8, 1.25); sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } const m = mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: 0xfff4dc, fog: false }), 0, 0, 0, scene, false); m.visible = false; return m; })();
const ink = new T.MeshBasicMaterial({ color: 0x16204f, fog: false }), sky = scene.background, burstBg = new T.Color(0xffce1f);
const pellets = Array.from({ length: 14 }, () => { const m = mesh(new T.BoxGeometry(0.16, 0.16, 0.8), new T.MeshBasicMaterial({ color: 0xffe36b }), 0, 0, 0, scene, false); m.visible = false; return m; });
let wi = 0;

// ---------- Sound ----------
let ac, noise, muted = !!store.get('fcs-mute');
function wake() {
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  } catch { }
}
function tone(f0, f1, dur, vol, type = 'sine', at = 0) {
  if (!ac || muted) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
function hiss(freq, dur, vol, attack = 0.005) {
  if (!ac || muted) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + dur);
}
const buzz = ms => { try { if (!muted) navigator.vibrate?.(ms); } catch { } };

// ---------- Input ----------
const keys = new Set(), stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 }, BTN = { kick: ['KeyJ', 'Space'], fire: ['KeyK'] }, names = Object.keys(BTN), held = {}, taps = {};
const stickEl = $('stick'), knob = $('knob'), stage = $('game');
const ammoEl = $('ammo');
let playing = false, paused = false, view = store.get('fcs-view') === 'side' ? 'side' : 'top';
const setTouch = on => document.body.classList.toggle('touch', on);
setTouch(matchMedia('(pointer:coarse)').matches);
addEventListener('pointerdown', e => setTouch(e.pointerType !== 'mouse'), true);
function dropStick() { stick.id = null; stick.x = stick.z = 0; knob.style.transform = ''; stickEl.style.left = stickEl.style.top = ''; }
stage.addEventListener('pointerdown', e => {
  if (!playing || e.pointerType === 'mouse' || stick.id !== null || e.clientX > innerWidth * 0.55) return;
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
  try { stage.setPointerCapture(e.pointerId); } catch { }
});
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const d = Math.hypot(dx, dy), M = 62;
  if (d > M) { // the base trails the thumb, so easing off or reversing is instant
    stick.ox += dx * (1 - M / d); stick.oy += dy * (1 - M / d); dx *= M / d; dy *= M / d; stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px';
  }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  // Dead zone, then jogging up to the dashed ring, then sprint at the rim
  const n = Math.min(d, M), m = n < 10 ? 0 : n > 54 ? 1 : Math.min(JOG, 0.3 + (n - 10) / 34 * (JOG - 0.3)), k = m / (n || 1); stick.x = dx * k; stick.z = dy * k;
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, e => e.pointerId === stick.id && dropStick());
for (const n of names) {
  const b = $(n); held[n] = null; taps[n] = 0;
  b.addEventListener('pointerdown', e => { e.preventDefault(); held[n] = e.pointerId; b.classList.add('down'); taps[n] = 2; try { b.setPointerCapture(e.pointerId); } catch { } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (held[n] === e.pointerId) { held[n] = null; b.classList.remove('down'); } });
}
addEventListener('touchmove', e => { if (!e.target.closest('.sheet, #menu')) e.preventDefault(); }, { passive: false });
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(t, e => e.preventDefault());
addEventListener('keydown', e => {
  if (!playing || paused || e.metaKey || e.ctrlKey || e.target.closest('input')) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (!e.repeat) for (const n of names) if (BTN[n].includes(e.code)) taps[n] = 2;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
const release = () => { keys.clear(); dropStick(); for (const n in held) { held[n] = null; $(n).classList.remove('down'); } };
addEventListener('blur', release);
const any = (...k) => k.some(c => keys.has(c));
const flip = () => (sim.players[meId].team ? -1 : 1);
function readInput() {
  const kx = any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft'), ky = any('KeyS', 'ArrowDown') - any('KeyW', 'ArrowUp'), km = (any('ShiftLeft', 'ShiftRight') ? 1 : JOG) / (Math.hypot(kx, ky) || 1), sx = stick.x + kx * km, sy = stick.z + ky * km;
  const f = flip(), inp = view === 'side' ? { x: sy * f, z: -sx * f } : { x: sx * f, z: sy * f };      // on your own screen you always attack up, or right when side on
  for (const n of names) inp[n] = held[n] !== null || any(...BTN[n]) || taps[n]-- > 0;   // quick taps shorter than a physics step still count
  return inp;
}

// ---------- Menus ----------
const DEFS = [['speed', 'Run speed', 5, 13, 0.5], ['sprint', 'Sprint boost', 1.1, 2.2, 0.05], ['shove', 'Hit power', 6, 30, 1], ['down', 'Time on the floor', 0.4, 3, 0.1], ['sway', 'Crosshair speed', 0.4, 2, 0.1], ['shake', 'Camera shake', 0, 2, 0.1], ['bots', 'Bot skill', 0.4, 2, 0.1]];
$('sliders').innerHTML = DEFS.map(([k, n, a, b, s]) => `<label for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
const syncTune = () => { if (net?.role !== 'guest') for (const k of RULES) sim.tune[k] = tune[k]; };
const showTune = () => DEFS.forEach(([k]) => { $('t-' + k).value = tune[k]; $('o-' + k).textContent = +(+tune[k]).toFixed(2); });
DEFS.forEach(([k]) => $('t-' + k).addEventListener('input', e => { tune[k] = +e.target.value; syncTune(); showTune(); store.set('fcs-tune2', tune); }));
showTune();
$('reset').onclick = () => { Object.assign(tune, DEFAULTS, { shake: 1 }); syncTune(); showTune(); showOpts(); store.set('fcs-tune2', tune); };
let flash = store.get('fcs-flash') ?? !calm;
const sheet = id => { $('tune').hidden = id !== 'tune'; $('moves').hidden = id !== 'moves'; paused = !!id && !net; document.body.classList.toggle('guest', net?.role === 'guest'); $('quit').hidden = !playing; for (const b of document.querySelectorAll('.shut')) b.textContent = playing ? 'Back to game' : 'Close'; release(); };
$('tuneBtn').onclick = () => sheet('tune'); $('movesBtn').onclick = $('menuMoves').onclick = () => sheet('moves');
for (const b of document.querySelectorAll('.shut')) b.onclick = () => sheet(null);
const showOpts = () => { $('snd').textContent = muted ? 'Off' : 'On'; $('view').textContent = view === 'side' ? 'Side on' : 'Top down'; $('flash').textContent = flash ? 'On' : 'Off'; }; showOpts();
$('snd').onclick = () => { muted = !muted; store.set('fcs-mute', muted); wake(); showOpts(); };
$('flash').onclick = () => { flash = !flash; store.set('fcs-flash', flash); showOpts(); };
$('view').onclick = () => { view = view === 'side' ? 'top' : 'side'; store.set('fcs-view', view); showOpts(); };
const GUIDE = [
  ['Standing', 'Stick at rest', 'Cannon. A slow wind-up, then a shot that flattens anyone in its way.', 'Shove. With the gun: hold to aim, let go to shoot. You can\'t move while aiming.'],
  ['Jogging', 'Stick inside the dashed ring', 'Pass. Close to goal and facing it, you shoot instead.', 'Shove. With the gun: a hip shot that staggers them and knocks the ball loose.'],
  ['Sprinting', 'Stick at the rim, or Shift', 'Strike. A hard shot on the run.', 'Flying tackle. Miss and you\'re on your face. Near a loose ball, it\'s a diving header.'],
];
const HITS = [['Head', 'Hat gone, spinning, longest time on the floor'], ['Body', 'Sent flying, ball pops loose'], ['Leg', 'Faceplant, then a limp and no sprinting for five seconds']];
$('list').innerHTML = GUIDE.map(([h, w, k, f]) => `<section><h3>${h}</h3><p>${w}</p><dl><dt>Kick</dt><dd>${k}</dd><dt>Fire</dt><dd>${f}</dd></dl></section>`).join('')
  + `<section><h3>The gun</h3><p>A hat and pistol drop onto the court every so often. Run over it to pick it up. You get six shots, and any hit that floors you knocks it loose for someone else.</p></section>`
  + `<section><h3>Where you hit them</h3><dl>${HITS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section><section><h3>Sprinting costs you</h3><p>You turn wide, your touches run loose enough to steal, and hits land harder. Without the ball, tap Kick to call for a pass.</p></section><br>`;
const showScore = () => { $('s0').textContent = sim.score[0]; $('s1').textContent = sim.score[1]; };
let bannerT = 0;
const banner = (text, color, ms) => { const b = $('banner'); b.classList.remove('on'); b.textContent = text; b.style.color = color; void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); };
let resume = null;
const show = id => { for (const k of ['home', 'party', 'lobby']) $(k).hidden = k !== id; $('menu').hidden = !id; };
function enter() { wake(); show(null); $('hud').hidden = false; playing = true; showScore(); banner('', '', 0); document.activeElement?.blur(); }
function start(practice) {
  syncTune(); meId = 0; sim.players.forEach((p, i) => { p.human = i === 0; }); sim.practice = practice === true; sim.newMatch(); sim.events.length = 0;
  if (resume) { sim.score = resume; resume = null; } enter();
}
function idle() { playing = false; $('hud').hidden = true; release(); }
function attract() { idle(); meId = 0; sim.remote = sim.practice = false; for (const p of sim.players) p.human = false; syncTune(); sim.newMatch(); sim.events.length = 0; }
let overAt = 0;
function matchOver() {
  const mine = sim.players[meId].team, a = sim.score[mine], b = sim.score[1 - mine], won = a > b, watching = net && net.seat < 0; idle(); overAt = performance.now();
  const title = watching ? (sim.score[0] > sim.score[1] ? 'Blue won' : 'Yellow won') : won ? 'You won' : 'You lost', text = `${Math.max(a, b)} to ${Math.min(a, b)}. ${won ? 'Nobody saw most of that.' : 'When you see the !, get moving or hit first.'}`;
  if (net) { show('lobby'); drawLobby(title); } else { sim.players[0].human = false; $('title').textContent = title; $('blurb').textContent = text; go.textContent = 'Rematch'; show('home'); }
}
go.onclick = () => start(false); $('practice').onclick = () => start(true);
const homeText = $('blurb').textContent;
function goHome() { sheet(null); if (net) { net.leave(); net = null; } for (const c of chars) setTag(c, ''); attract(); $('title').textContent = 'Full contact soccer'; $('blurb').textContent = homeText; go.textContent = 'Play bots'; show('home'); if (location.hash) history.replaceState(null, '', ' '); }
$('quit').onclick = goHome;

// ---------- Playing with friends ----------
const PAGE = window.claude?.use ? 'https://claude.ai/artifact/3kpDFX8Vxhr5saXdVuWeDu' : location.origin + location.pathname;
const nick = () => $('nick').value.trim().slice(0, 12) || 'Player';
$('nick').value = store.get('fcs-nick') || ''; $('nick').addEventListener('input', () => { store.set('fcs-nick', $('nick').value); if (net) drawLobby(); });
const say2 = t => { $('partyMsg').textContent = t; };
let joining = 0;
async function connect(code, hosting) {
  wake(); const mineJoin = ++joining; show('party'); say2(hosting ? 'Setting up your match.' : 'Looking for match ' + code + '.'); $('make').disabled = $('join').disabled = true;
  try {
    const s = await createSession({ sim, code, hosting, nick, tune: RULES, hooks: {
      play: () => { overAt = 0; sheet(null); if (net.seat >= 0) { meId = net.seat; enter(); } else { meId = 0; attractWatch(); } },
      event: e => { if (e.type === 'goal') lastGoal = e.team; handle(e); },
      lobby: () => drawLobby(), lost: () => { goHome(); show('party'); say2('The connection dropped. Try joining again.'); },
      host: () => { if (playing) toast("The host left. You're running the match now."); },
      before: () => { for (const c of chars) c.old = c.cur.clone(); bOld.copy(bCur); },
      after: () => { for (const c of chars) shift(c, c.p.body.translation(), c.p.body.rotation()); shiftBall(); },
    } });
    if (mineJoin !== joining) { s.leave(); return; }
    net = s; sim.practice = false; syncTune(); try { history.replaceState(null, '', '#play-' + code); } catch { } show('lobby'); drawLobby();
  } catch (e) {
    console.error(e); if (mineJoin !== joining) return;
    say2(e.message === 'no-room' ? "Can't connect here. You need to be signed in to Claude and invited to this page." : "Couldn't connect. Check your internet and try again.");
  } finally { $('make').disabled = $('join').disabled = false; }
}
function attractWatch() { show(null); $('hud').hidden = true; playing = false; toast('This match is full, so you are watching.'); }
const toast = t => { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { b.hidden = true; }, 3500); };
const SPOTS = ['Blue', 'Blue', 'Yellow', 'Yellow'];
$('seats').innerHTML = [0, 2, 1, 3].map(i => `<button data-i="${i}" class="${i < 2 ? 'b' : 'y'}"><b></b><small>${SPOTS[i]}</small></button>`).join('');
$('seats').onclick = e => { const b = e.target.closest('button'); if (b && net) net.pick(+b.dataset.i); };
function drawLobby(title) {
  if (!net) return; const host = net.role === 'host', over = !!overAt;
  for (const b of $('seats').children) {
    const i = +b.dataset.i, id = net.seats[i], you = id && id === net.me; b.firstChild.textContent = id ? (you ? nick() + ' (you)' : net.names[i] || 'Player') : 'Bot'; b.classList.toggle('you', !!you); b.classList.toggle('bot', !id); b.disabled = !!id || over;
  }
  chars.forEach((c, i) => setTag(c, net.seats[i] && i !== net.seat ? net.names[i] || 'Player' : ''));
  if (typeof title === 'string') $('lobbyTitle').textContent = title; else if (!over) $('lobbyTitle').textContent = 'Match ' + net.code;
  $('lobbyMsg').textContent = net.waiting ? 'Waiting for the host. Check the code if this takes a while.' : over ? `${Math.max(...sim.score)} to ${Math.min(...sim.score)}.` : host ? "Send friends the link. Tap an empty spot to switch. Bots fill the rest, and friends can join mid-match." : 'Tap an empty spot to switch. The host starts the match.';
  $('startNet').disabled = !host; $('startNet').textContent = host ? (over ? 'Rematch' : 'Kick off') : over ? 'Waiting for a rematch' : 'Waiting for the host';
}
$('friends').onclick = () => { show('party'); say2('One person starts a match, and everyone else joins with the link or code.'); };
$('make').onclick = () => connect(newCode(), true);
$('join').onclick = () => { const c = cleanCode($('code').value); if (c.length < 4) { say2('Codes are four letters or numbers.'); return; } connect(c, false); };
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('join').click(); });
$('partyBack').onclick = () => { joining++; $('make').disabled = $('join').disabled = false; show('home'); }; $('leave').onclick = goHome;
$('startNet').onclick = () => { if (net?.role !== 'host') return; syncTune(); overAt = 0; net.start(); meId = Math.max(0, net.seat); enter(); };
$('copy').onclick = async () => { const link = PAGE + '#play-' + net.code; try { await navigator.clipboard.writeText(link); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = link; } setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2500); };
// Keep the score if the page updates mid-match
const boot = d => { if (d?.score && Math.max(...d.score) > 0) { resume = d.score; $('blurb').textContent = `The game was updated. You were at ${d.score[0]} to ${d.score[1]}.`; go.textContent = 'Keep playing'; } };
const invited = () => /^#play-[a-z0-9]{4,8}$/.test(location.hash) && cleanCode(location.hash);
addEventListener('hashchange', () => { const c = invited(); if (c && c !== net?.code) { if (net) goHome(); connect(c, false); } });
const hot = window.claude?.hot; try { hot?.snapshot?.(() => (playing && !net ? { score: sim.score } : {})); hot?.ready ? hot.ready(boot) : boot(hot?.data); } catch { }

// ---------- Events from the sim ----------
let shake = 0, slowmo = 0, impact = 0, impactCd = 0, fovKick = 0, scopeHold = 0;
const impactAt = new T.Vector3(), pp = new T.Vector3(), pv = new T.Vector3();
const punch = (dx, dz, k) => { if (calm) return; pv.x += (dx || 0) * k * 22 * tune.shake; pv.z += (dz || 0) * k * 22 * tune.shake; fovKick = Math.max(fovKick, k * 7 * tune.shake); };
const boom = (x, y, z, len) => { if (!flash || impactCd > 0) return; impact = len; impactCd = 0.5; impactAt.set(x, y, z); };   // never more than two a second
const thump = k => { tone(150, 30, 0.35, 0.8 * k); tone(75, 28, 0.45, 0.6 * k); hiss(1500, 0.07, 0.7 * k); hiss(420, 0.28, 0.45 * k); };
const HEAVY = { head: 1, cannon: 1, body: 0.9, tackle: 0.85, leg: 0.6, shove: 0.55, goal: 0.4 };
function handle(e) {
  const me = playing && (e.by === meId || e.victim === meId), near = playing ? 1 : 0;
  if (e.type === 'hit') {
    const h = HEAVY[e.kind], c = chars[e.victim];
    burst(e.x, 0.9, e.z, 8 + h * 18 | 0, [0xfff4dc, 0xffce1f, 0xf7a184], 4 + h * 6, 0.16 + h * 0.12); wave(e.x, e.z, 2 + h * 3.5);
    say(special[e.kind] || words[wi++ % words.length], e.x, e.z);
    if (near) thump((me ? 1 : 0.35) * (0.5 + h * 0.5));
    if (e.kind === 'head') knockHat(c, e.dx, e.dz);
    if (me) { shake = Math.max(shake, 0.45 + h * 0.55); punch(e.dx, e.dz, 0.4 + h * 0.8); buzz(e.victim === meId ? 80 : 30 + h * 30); if (h > 0.5 || e.victim === meId) boom(e.x, 1, e.z, 0.06 + h * 0.05); }
  }
  if (e.type === 'kick') {
    const can = e.kind === 'cannon'; burst(e.x, 0.3, e.z, can ? 22 : 6, [0xfff4dc, can ? 0xffce1f : 0xfff4dc], can ? 7 : 2.5, can ? 0.24 : 0.14, 0.45);
    if (can) wave(e.x, e.z, 4);
    if (near) { tone(can ? 200 : 260 + e.c * 80, can ? 35 : 70, can ? 0.32 : 0.12, 0.3 + e.c * 0.5, can ? 'sine' : 'triangle'); hiss(1800, can ? 0.16 : 0.05, 0.2 + e.c * 0.3); }
    if (me && e.kind !== 'pass') { shake = Math.max(shake, e.c * 0.7); punch(e.dx, e.dz, e.c * 0.8); buzz(20 + e.c * 30); }
    if (e.kind === 'header') say(special.header, e.x, e.z);
  }
  if (e.type === 'call' && me) say(special.call, e.x, e.z);
  if (e.type === 'item' && near) { tone(1400, 500, 0.6, 0.12, 'triangle'); }
  if (e.type === 'pickup') { burst(e.x, 1.4, e.z, 14, [0xffce1f, 0xfff4dc], 4, 0.18, 0.5); wave(e.x, e.z, 2.5); if (me || !playing) say(special.gun, e.x, e.z); if (near) for (const [k, f] of [523, 659, 784].entries()) tone(f, f, 0.09, me ? 0.2 : 0.07, 'square', k * 0.07); if (me) buzz(30); }
  if (e.type === 'empty' && me) say(special.empty, e.x, e.z);
  if (e.type === 'windup' && near) tone(90, 260, 0.42, 0.25, 'sawtooth');
  if (e.type === 'lunge' && near) hiss(1100, 0.16, e.by === meId ? 0.2 : 0.07, 0.05);
  if (e.type === 'dive') { burst(e.x, 0.1, e.z, 10, [0xfff4dc], 3, 0.18, 0.5); if (near) hiss(800, 0.35, me ? 0.35 : 0.1, 0.08); }
  if (e.type === 'flop') { burst(e.x, 0.1, e.z, 8, [0xfff4dc], 3, 0.16, 0.45); if (near) tone(120, 50, 0.12, me ? 0.4 : 0.12); if (me) shake = Math.max(shake, 0.3); }
  if (e.type === 'sprint' && me) { buzz(12); hiss(600, 0.25, 0.14, 0.1); }
  if (e.type === 'skid') { burst(e.x, 0.1, e.z, 9, [0xfff4dc], 3, 0.15, 0.45); if (near) hiss(2600, 0.16, me ? 0.18 : 0.05); }
  if (e.type === 'aim' && me) tone(500, 900, 0.09, 0.12, 'triangle');
  if (e.type === 'shot' || e.type === 'aimshot') {
    const big = e.type === 'aimshot'; burst(e.x, e.y, e.z, big ? 14 : 6, [0xffe36b, 0xffffff], big ? 6 : 3, 0.15, 0.22);
    if (near) { tone(big ? 300 : 420, 40, big ? 0.24 : 0.15, 0.5, 'square'); hiss(2600, big ? 0.22 : 0.12, 0.5); }
    if (me || (big && near)) { shake = Math.max(shake, big ? 0.6 : 0.3); punch(-e.dx, -e.dz, big ? 0.6 : 0.3); buzz(20); }
    if (big) { line(beam, v3.set(e.x, e.y, e.z), new T.Vector3(e.tx, Math.max(0.1, e.ty), e.tz)); beam.life = 0.16; if (e.zone === 'miss' && me) say(special.miss, e.tx - e.dx * 11, e.tz - e.dz * 11); if (e.by === meId) scopeHold = 0.7; }
  }
  if (e.type === 'stun') { burst(e.x, 1.2, e.z, 12, [0xffe36b, 0xffffff], 5, 0.17, 0.45); if (near) { tone(320, 90, 0.16, 0.45, 'triangle'); hiss(1200, 0.08, 0.3); } if (me) { shake = Math.max(shake, 0.45); punch(e.dx, e.dz, 0.45); } }
  if (e.type === 'ping' || e.type === 'spark') { burst(e.x, e.y, e.z, 6, [0xffe36b, 0xffffff], 4, 0.12, 0.3); if (near && e.type === 'ping') tone(1300, 700, 0.12, 0.3, 'triangle'); }
  if (e.type === 'whistle' && near) for (const f of [2050, 2140]) tone(f, f, 0.22, 0.05, 'square');
  if (e.type === 'goal') {
    hype = 1; burst(e.x, 1.2, e.z, 90, [TEAM[e.team], 0xfff4dc, 0xffffff], 12, 0.3, 1.6); slowmo = net ? 0 : 0.7; wave(e.x, e.z, 9);
    if (near) { shake = 1.1; punch(0, Math.sign(e.z), 1); showScore(); banner(e.own ? 'OWN GOAL' : 'GOAL', e.team ? CSS[1] : '#8fb0ff', 1900); thump(1); hiss(900, 2.2, 0.35, 0.25); buzz([40, 40, 120]); }
  }
  if (e.type === 'over') { if (playing || net) matchOver(); else sim.newMatch(); }
}

// ---------- Ragdolls (looks only: the body tumbles in the sim, the limbs just hang off it) ----------
const UP = new T.Vector3(0, 1, 0), DOWN = new T.Vector3(0, -1, 0), tv = new T.Vector3(), tw = new T.Vector3(), tq = new T.Quaternion();
const NECK = new T.Vector3(0, 0.66, 0);
const ropes = c => [...c.arms.map(g => ({ g, par: c.top, at: g.position, len: 0.52, rest: DOWN })), ...c.legs.map(g => ({ g, par: c.body, at: g.position, len: 0.52, rest: DOWN })), { g: c.head, par: c.top, at: NECK, len: 0.4, rest: UP, neck: true }];
function flop(c, dt) {
  c.root.updateMatrixWorld(true);
  if (!c.rag) c.rag = ropes(c).map(o => { const p = o.par.localToWorld(tv.copy(o.rest).applyQuaternion(o.g.quaternion).multiplyScalar(o.len).add(o.at)).clone(); return { ...o, p, old: p.clone() }; });
  const n = Math.max(dt > 0 ? 1 : 0, Math.round(dt * 120));
  for (const o of c.rag) {
    const root = o.par.localToWorld(tw.copy(o.at));
    for (let i = 0; i < n; i++) {
      tv.copy(o.p).sub(o.old).multiplyScalar(0.985); o.old.copy(o.p); o.p.add(tv); o.p.y -= 22 / 14400;
      o.p.sub(root).setLength(o.len).add(root); if (o.p.y < 0.1) { o.p.y = 0.1; o.old.lerp(o.p, 0.4); }
    }
    o.par.worldToLocal(tv.copy(o.p)).sub(o.at).normalize(); if (o.neck) tv.lerp(UP, 0.45).normalize();
    o.g.quaternion.setFromUnitVectors(o.rest, tv); if (o.neck) o.g.position.copy(NECK).addScaledVector(tv, 0.32);
  }
}
function knockHat(c, dx, dz) { if (c.hatFly) return; c.hat.visible = true; scene.attach(c.hat); c.hatFly = { v: new T.Vector3(dx * 5 + rand(-2, 2), 10, dz * 5 + rand(-2, 2)), s: rand(8, 14) }; }
function hatStep(c, dt) {
  const h = c.hatFly; if (!h) return;
  if (c.p.state !== 'down') { c.head.add(c.hat); c.hat.position.set(0, 0, 0); c.hat.quaternion.identity(); c.hat.scale.setScalar(1); c.hatFly = null; return; }
  h.v.y -= 18 * dt; c.hat.position.addScaledVector(h.v, dt); c.hat.rotation.x += h.s * dt; c.hat.rotation.z += h.s * 0.6 * dt;
  if (c.hat.position.y < 0.05) { c.hat.position.y = 0.05; h.v.multiplyScalar(0.5); h.v.y = Math.abs(h.v.y) * 0.6; h.s *= 0.5; }
}

// ---------- Loop ----------
const bPrev = new T.Vector3(0, 1.5, 0), bCur = bPrev.clone(), bq0 = new T.Quaternion(), bq1 = new T.Quaternion(), focus = new T.Vector3(0, 0, 0), v3 = new T.Vector3();
function capture() {
  bPrev.copy(bCur); bCur.copy(sim.ball.translation()); bq0.copy(bq1); bq1.copy(sim.ball.rotation());
  if (bPrev.distanceTo(bCur) > 3) bPrev.copy(bCur);
  for (const c of chars) { c.prev.copy(c.cur); c.cur.copy(c.p.body.translation()); if (c.prev.distanceTo(c.cur) > 3) c.prev.copy(c.cur); c.q0.copy(c.q1); c.q1.copy(c.p.body.rotation()); }
}
capture(); capture();
const bOld = new T.Vector3(), bErr = new T.Vector3(), glide = (err, old, cur) => { err.add(old).sub(cur); if (err.length() > 5) err.set(0, 0, 0); };
function shift(c, p, q) { c.prev.add(tv.copy(p).sub(c.old)); c.cur.copy(p); glide(c.err, c.old, c.cur); if (!c.err.lengthSq()) c.prev.copy(c.cur); c.q0.copy(q); c.q1.copy(q); }
function shiftBall() { const p = sim.ball.translation(); bPrev.add(tv.copy(p).sub(bOld)); bCur.copy(p); glide(bErr, bOld, bCur); if (!bErr.lengthSq()) bPrev.copy(bCur); }
let baseFov = 50;
function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h;
  baseFov = cam.aspect < 1 ? 58 : 46;
}
new ResizeObserver(resize).observe(stage); resize();

let last = performance.now(), acc = 0, time = 0, slowFrames = 0, frames = 0;
function animateChar(c, a, dt) {
  const p = c.p, v = p.body.linvel(), sp = Math.hypot(v.x, v.z), down = p.state === 'down', A = p.act?.kind, S = p.sprint;
  c.root.position.lerpVectors(c.prev, c.cur, a);
  if (down) { c.root.quaternion.slerpQuaternions(c.q0, c.q1, a); c.up = 0; }
  else { c.up = Math.min(1, c.up + dt * 5); c.root.quaternion.slerp(c.q1, c.up * c.up); }
  c.face += Math.atan2(Math.sin(p.face - c.face), Math.cos(p.face - c.face)) * Math.min(1, dt * 18);
  c.body.rotation.y = c.face;
  c.gun.visible = c.cow.visible = p.gun; if (!c.hatFly) c.hat.visible = !p.gun;
  c.err.multiplyScalar(Math.exp(-dt * 11)); c.root.position.add(c.err);      // online: glide out any correction from the host
  c.phase += sp * dt * 1.7;
  const run = Math.min(1, sp / 6), sw = Math.sin(c.phase) * run, [aL, aR] = c.arms, [lL, lR] = c.legs, k = Math.min(1, dt * 22);
  const ease = (o, ax, t) => { o.rotation[ax] += (t - o.rotation[ax]) * k; };
  const hit = p.stop > 0;                              // frozen on impact: the victim squashes and rattles
  c.root.scale.set(1 + (hit && down ? 0.22 : 0), 1 - (hit && down ? 0.2 : 0), 1 + (hit && down ? 0.22 : 0));
  if (hit && down) { c.root.position.x += rand(-0.1, 0.1); c.root.position.z += rand(-0.1, 0.1); }
  ease(c.body, 'x', A === 'dive' ? 1.45 : 0);
  if (down) { flop(c, hit ? 0 : dt); hatStep(c, dt); }
  else {
    if (c.rag) c.rag = null;
    hatStep(c, dt); c.head.position.lerp(tv.set(0, 0.98, 0), k); c.head.quaternion.slerp(tq.identity(), k);
    for (const m of [...c.arms, ...c.legs]) ease(m, 'y', 0);
    if (p.state === 'stun') { ease(c.top, 'x', -0.4); ease(c.top, 'z', Math.sin(time * 26) * 0.4); [aL, aR].forEach((m, i) => { ease(m, 'x', 0.6); ease(m, 'z', i ? 1.1 : -1.1); }); }
    else if (p.state === 'aim') { ease(aL, 'x', -1.57); ease(aL, 'z', 0.1); ease(aR, 'x', -1.2); ease(aR, 'z', -0.5); ease(lL, 'x', -0.45); ease(lR, 'x', 0.45); ease(c.top, 'x', 0.08); ease(c.top, 'z', 0); }
    else if (A === 'dive') { ease(aL, 'x', -2.9); ease(aR, 'x', -2.9); ease(aL, 'z', 0); ease(aR, 'z', 0); ease(lL, 'x', 0.3); ease(lR, 'x', 0.1); ease(c.top, 'x', 0); }
    else if (A === 'shove') { ease(aL, 'x', -1.7); ease(aR, 'x', -1.7); ease(aL, 'z', 0.15); ease(aR, 'z', -0.15); ease(lL, 'x', 0.9); ease(lR, 'x', -0.6); ease(c.top, 'x', 0.55); }
    else if (A === 'windup') { ease(lR, 'x', 1.7); ease(lL, 'x', -0.3); ease(aL, 'x', -1.4); ease(aR, 'x', 1.3); ease(c.top, 'x', -0.55); c.root.position.x += rand(-0.03, 0.03); }
    else if (p.tell > 0 && S < 0.5) { ease(aL, 'x', p.gun ? -1.57 : 1.1); ease(aR, 'x', 1.1); ease(c.top, 'x', -0.35); }
    else {
      const party = sim.phase === 'goal' && lastGoal === p.team, limp = p.limp > 0;
      ease(aL, 'x', party ? -2.8 : sw * (0.9 + S * 0.7)); ease(aR, 'x', party ? -2.8 : -sw * (0.9 + S * 0.7)); ease(aL, 'z', -0.25); ease(aR, 'z', 0.25);
      ease(lL, 'x', limp ? 0.35 : -sw * (1 + S * 0.35)); ease(lR, 'x', p.kickAnim > 0 ? -1.9 : sw * (1 + S * 0.35)); ease(lL, 'z', 0); ease(lR, 'z', 0);
      ease(c.top, 'x', p.kickAnim > 0 ? 0.35 : run * 0.14 + S * 0.42); ease(c.top, 'z', limp ? Math.sin(c.phase) * 0.35 : 0);
      if (p.aimAnim > 0) { ease(aL, 'x', p.aimAnim > 0.3 ? -2.3 : -1.57); ease(aL, 'z', 0.1); }
      c.root.position.y += Math.abs(Math.sin(c.phase)) * (limp ? 0.14 : 0.07 + S * 0.06) * run;
      if (S > 0.5 && (c.dust -= dt) < 0) { c.dust = 0.09; burst(c.root.position.x, 0.08, c.root.position.z, 2, [0xfff4dc], 1.6, 0.14, 0.4); }
    }
  }
  c.tag.visible = !!c.name && !!net; if (c.tag.visible) c.tag.position.set(c.root.position.x, 2.85, c.root.position.z);
  c.tell.visible = p.tell > 0; if (c.tell.visible) c.tell.position.set(c.root.position.x, 2.9, c.root.position.z);
  c.root.visible = !(p.inv > 0 && !down && Math.sin(time * 38) > 0.35);   // blinking means you can't be hit
}
let lastGoal = -1, zoom = 0, lastZone = '', scopeV = null, lastScore = '';
const aimPt = new T.Vector3(), scopeCam = new T.PerspectiveCamera(34, 1, 0.1, 160), sd = { x: 0, z: 1 };

function drawImpact() {
  const hidden = scene.children.filter(o => o.visible && !o.isLight); hidden.forEach(o => { o.visible = false; });
  star.position.copy(impactAt).addScaledVector(tv.copy(impactAt).sub(cam.position).normalize(), 3); star.quaternion.copy(cam.quaternion); star.rotateZ(rand(0, 6)); star.scale.setScalar(6.5); star.visible = true;
  scene.background = burstBg; renderer.render(scene, cam); star.visible = false;
  for (const c of chars) c.root.visible = true; for (const c of chars) if (c.hatFly) c.hat.visible = true;
  ballMesh.visible = true; scene.background = null; scene.overrideMaterial = ink; renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, cam);
  renderer.autoClear = true; scene.overrideMaterial = null; scene.background = sky; hidden.forEach(o => { o.visible = true; });
}
// Close-up panel while aiming. It stays up briefly after the shot, so you see what you did.
function drawScope(raw, pm) {
  const A = pm.aim, el = $('scope'); if (A?.v) { scopeV = A.v; sd.x = Math.sin(pm.face); sd.z = Math.cos(pm.face); scopeHold = 0.01; } else scopeHold -= raw;
  const on = playing && scopeV && (A?.v || scopeHold > 0);
  if (!on) { if (!el.hidden) { el.hidden = true; el.classList.remove('zoomed'); lastZone = ''; } return; }
  const w = stage.clientWidth, h = stage.clientHeight, S = Math.round(Math.min(210, w * 0.54, h * 0.52));
  if (el.hidden) { el.hidden = false; el.style.width = el.style.height = S + 'px'; el.classList.add('zoomed'); }
  const t = chars[scopeV.id].root.position; scopeCam.position.set(t.x - sd.x * 4.6 , 1.5, t.z - sd.z * 4.6); scopeCam.lookAt(t.x, Math.max(0.85, t.y), t.z); scopeCam.updateMatrixWorld();
  $('cross').hidden = !A;
  if (A) {
    v3.copy(aimPt.set(t.x - sd.z * A.u, t.y - 0.9 + A.h, t.z + sd.x * A.u)).project(scopeCam); $('cross').style.transform = `translate(${(v3.x + 1) * S / 2}px,${(1 - v3.y) * S / 2}px)`;
    if (A.zone !== lastZone) { lastZone = A.zone; $('zone').textContent = A.zone.toUpperCase(); $('zone').style.background = A.zone === 'miss' ? '' : A.zone === 'head' ? '#ff2e4d' : '#2748e0'; $('cross').classList.toggle('on', A.zone !== 'miss'); if (A.zone !== 'miss') tone(A.zone === 'head' ? 1250 : A.zone === 'body' ? 700 : 420, A.zone === 'head' ? 1250 : 420, 0.05, 0.14, 'triangle'); }
  }
  const x = Math.round(w / 2 - S / 2), y = h - 72 - S, lv = lasers.map(m => m.visible); lasers.forEach(m => { m.visible = false; }); const mv = chars[meId].root.visible; chars[meId].root.visible = false;
  renderer.setScissorTest(true); renderer.setScissor(x, y, S, S); renderer.setViewport(x, y, S, S); renderer.shadowMap.autoUpdate = false;
  renderer.render(scene, scopeCam);
  renderer.shadowMap.autoUpdate = true; renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); lasers.forEach((m, i) => { m.visible = lv[i]; }); chars[meId].root.visible = mv;
}
function advance(dt) {
  acc += dt; let n = 0;
  while (acc >= STEP) {
    acc -= STEP; if (++n > 12) { acc = 0; break; }
    let evs;
    if (net && net.st === 'play') evs = net.step(playing && net.seat >= 0 ? readInput() : { x: 0, z: 0 });
    else { if (playing) sim.players[meId].input = readInput(); sim.step(); evs = sim.events.splice(0); }
    capture(); for (const e of evs) { if (e.type === 'goal') lastGoal = e.team; handle(e); }
  }
  if (net && net.st === 'play' && overAt && sim.phase !== 'over' && performance.now() - overAt > 400) { overAt = 0; if (net.seat >= 0) { meId = net.seat; enter(); } else attractWatch(); }   // the host started a rematch
}
// A host whose tab is covered or in the background still has to run everyone's match, and page timers stop there. Worker timers don't.
let bgLast = 0, drawn = 0;
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' }))); w.onmessage = () => { const t = performance.now(); if (!net || t - drawn < 250) { bgLast = 0; return; } const d = bgLast ? Math.min(0.15, (t - bgLast) / 1000) : 0; bgLast = t; if (net.role === 'host') advance(d); net?.pump(); }; } catch { }
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.1, (now - last) / 1000); last = now;
  if (document.hidden) return;
  if (now - drawn > 250) acc = 0;
  drawn = performance.now();
  if (++frames > 60 && ratio > 1) { slowFrames = raw > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5); if (slowFrames > 45) { ratio = Math.max(1, ratio - 0.35); renderer.setPixelRatio(ratio); resize(); slowFrames = 0; } }
  let dt = raw;
  if (paused) dt = 0; else if (slowmo > 0) { slowmo -= raw; dt *= 0.35; }
  time += dt; advance(dt); net?.pump();
  if (net && playing) { const s = sim.score.join(); if (s !== lastScore) { lastScore = s; showScore(); } }
  const a = acc / STEP;
  bErr.multiplyScalar(Math.exp(-dt * 11)); ballMesh.position.lerpVectors(bPrev, bCur, a).add(bErr); ballMesh.quaternion.slerpQuaternions(bq0, bq1, a);
  for (const c of chars) animateChar(c, a, dt);

  const me = chars[meId], pm = me.p, fl = playing ? flip() : 1, soft = Math.min(raw, 0.033);
  pellets.forEach((m, i) => { const s = sim.shots[i]; m.visible = !!s; if (s) { m.position.set(s.x, s.y, s.z); m.rotation.y = Math.atan2(s.dx, s.dz); } });
  ring.visible = playing && pm.state !== 'down'; pointer.visible = ring.visible; ring.material.color.set(pm.sprint > 0.5 ? 0xffce1f : 0xffffff);
  ring.position.set(me.root.position.x, 0.03, me.root.position.z); ring.scale.setScalar(1 + pm.sprint * 0.3);
  pointer.position.set(ring.position.x + Math.sin(me.face) * (1.15 + pm.sprint * 0.8), 0.035, ring.position.z + Math.cos(me.face) * (1.15 + pm.sprint * 0.8)); pointer.rotation.set(-Math.PI / 2, 0, me.face - Math.PI / 2);
  if (sim.hot && dt) burst(ballMesh.position.x, ballMesh.position.y, ballMesh.position.z, 2, [0xffce1f, 0xf0653f], 1, 0.26, 0.35);
  mark.visible = false;
  chars.forEach((c, i) => {                            // everyone can see who is being aimed at
    const A = c.p.aim, m = lasers[i]; m.visible = !!A?.v; if (!m.visible) return;
    const t = chars[A.v.id].root.position, dx = Math.sin(c.p.face), dz = Math.cos(c.p.face);
    line(m, tv.set(c.root.position.x + dx * 0.9 + dz * -0.4, 1.25, c.root.position.z + dz * 0.9 + dx * 0.4), aimPt.set(t.x - dz * A.u, t.y - 0.9 + A.h, t.z + dx * A.u));
    mark.visible = true; mark.position.set(t.x, 0.04, t.z); mark.scale.setScalar(1 + Math.sin(time * 14) * 0.12);
  });
  drops.forEach((d, i) => {
    const o = sim.items[i]; d.g.visible = !!o; if (!o) return;
    const sky = o.sy > 5, k = Math.min(1, o.t / (sky ? 0.9 : 0.6)), y = sky ? 14 * (1 - k * k) : Math.sin(k * Math.PI) * 2.2 + o.sy * (1 - k); d.g.position.set(o.sx + (o.x - o.sx) * k, 0, o.sz + (o.z - o.sz) * k);
    d.top.position.y = 0.75 + y + (k === 1 ? Math.sin(time * 4 + i) * 0.12 : 0); d.top.rotation.y = time * (k < 1 ? 9 : 2); d.halo.scale.setScalar(1 + Math.sin(time * 6) * 0.12); d.g.visible = o.t < 12.5 || Math.sin(time * 24) > 0;
  });
  beam.visible = beam.life > 0; if (beam.visible) { beam.life -= raw; beam.material.opacity = beam.life / 0.16; }
  for (const m of waves) if (m.visible) { m.life -= raw; const q = 1 - m.life / 0.35; m.scale.setScalar(0.4 + m.size * (1 - (1 - q) * (1 - q))); m.material.opacity = 1 - q; m.visible = m.life > 0; }

  for (let i = 0; i < MAXP; i++) {
    const o = parts[i]; if (o.life > 0) { o.life -= dt; o.v.y -= 16 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.06) { o.p.y = 0.06; o.v.multiplyScalar(0.7); o.v.y = 0; } }
    dummy.position.copy(o.p); dummy.rotation.set(o.life * 9, i, o.life * 7); dummy.scale.setScalar(o.life > 0 ? o.s * Math.min(1, o.life * 4) : 0.0001); dummy.updateMatrix(); partMesh.setMatrixAt(i, dummy.matrix);
  }
  partMesh.instanceMatrix.needsUpdate = true; dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
  for (const s of [...words, ...Object.values(special)]) if (s.visible) { s.life -= raw; const k = Math.min(1, (0.75 - s.life) * 9); s.scale.set(3.6 * k, 1.8 * k, 1); s.position.y += raw * 1.2; s.material.opacity = Math.min(1, s.life * 5); s.visible = s.life > 0; }
  hype = Math.max(0, hype - dt * 0.3); if (!calm) cheer(time);

  // Camera: behind blue, always looking up the pitch, pulled between player and ball
  const tall = cam.aspect < 1;
  if (playing) { focus.x += (me.root.position.x * 0.6 + ballMesh.position.x * 0.4 - focus.x) * Math.min(1, raw * 5); focus.z += (me.root.position.z * 0.62 + ballMesh.position.z * 0.38 - focus.z) * Math.min(1, raw * 5); }
  else { focus.x += (ballMesh.position.x * 0.6 - focus.x) * Math.min(1, raw * 2); focus.z += (ballMesh.position.z * 0.7 + 1 - focus.z) * Math.min(1, raw * 2); }
  const side = view === 'side', fx = T.MathUtils.clamp(focus.x, side ? -3 : -6.5, side ? 3 : 6.5), fz = side ? T.MathUtils.clamp(focus.z, -13, 13) : fl * T.MathUtils.clamp(focus.z * fl, -13, 12), sep = playing ? me.root.position.distanceTo(ballMesh.position) : 0;
  zoom += (T.MathUtils.clamp((sep - 7) * 0.55, 0, 7) - zoom) * Math.min(1, raw * 2.5);   // pull back when the ball gets away
  const dist = (tall ? (side ? 23 : 19) : side ? 18 : 17) + zoom;
  shake = Math.max(0, shake - raw * 2.4); fovKick = Math.max(0, fovKick - raw * 34);
  pp.addScaledVector(pv, soft); pv.addScaledVector(pp, -260 * soft).multiplyScalar(Math.max(0, 1 - 17 * soft));      // spring: slams the way the hit went, then snaps back
  const j = calm ? 0 : shake * shake * 0.8 * tune.shake;
  if (side) { cam.position.set(fx + fl * dist * 0.76, dist * 0.6, fz * 0.96); cam.lookAt(fx + fl * (tall ? 2 : 0.6), 0.3, fz * 0.96); }
  else { cam.position.set(fx * 0.9, dist * (tall ? 0.74 : 0.62), fz + fl * dist * 0.7); cam.lookAt(fx, 0.3, fz + fl * (playing ? (tall ? 1.6 : -0.6) : (tall ? 4.5 : 3))); }
  cam.position.add(pp); cam.position.x += rand(-j, j); cam.position.y += rand(-j, j); cam.rotateZ(rand(-j, j) * 0.07);
  cam.fov = baseFov - fovKick + (playing && !calm ? pm.sprint * 5 : 0); cam.updateProjectionMatrix();
  sun.position.set(fx - 9, 24, fz + 9); sun.target.position.set(fx, 0, fz);

  if (playing) {
    for (const n of names) { const el = $(n), t = sim.label(pm, n); if (el.dataset.t !== t) { el.dataset.t = t; el.querySelector('span').textContent = t; } }
    const shots = pm.gun && !sim.practice ? pm.ammo : ''; if (ammoEl.textContent !== String(shots)) ammoEl.textContent = shots;
    $('fire').style.setProperty('--c', Math.max(0, 1 - pm.cdFire).toFixed(2)); $('fire').classList.toggle('aim', pm.state === 'aim'); stickEl.classList.toggle('run', pm.sprint > 0.5);
    v3.copy(ballMesh.position).project(cam); const w = stage.clientWidth, h = stage.clientHeight, el = $('ballArrow'), off = Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1 || v3.z > 1;
    el.hidden = !off; if (off) { const bx = ballMesh.position.x - fx, bz = ballMesh.position.z - fz, X = fl * (side ? -bz : bx), Y = fl * (side ? bx : bz), k = Math.min((w / 2 - 26) / Math.max(0.01, Math.abs(X)), (h / 2 - 76) / Math.max(0.01, Math.abs(Y))); el.style.transform = `translate(${w / 2 + X * k}px,${h / 2 + Y * k}px) rotate(${Math.atan2(Y, X)}rad)`; }
  }
  impactCd -= raw;
  if (impact > 0) { impact -= raw; drawImpact(); } else renderer.render(scene, cam);
  drawScope(raw, pm);
}
document.addEventListener('visibilitychange', () => { release(); bgLast = 0; last = performance.now(); });
requestAnimationFrame(frame);
if (!resume) go.textContent = 'Play bots';
go.disabled = $('practice').disabled = $('friends').disabled = false;
if (invited()) connect(invited(), false);
window.__game = { sim, renderer, cam, get net() { return net; } };
