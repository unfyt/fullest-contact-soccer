// The ball and the four players: models, animation, ragdolls and flying hats.
import { BALL_R } from '../sim.js';
import { ITEMS } from '../sim/items.js';
import { BARGE, DIVE, KICK, partyOf } from '../sim/rules.js';
import { T, TEAM, app, rand, sim } from './setup.js';
import { SHIRT, canvasTex, cloth, decal, folded, fuse, jointed, mesh, scene, tint } from './scene.js';
import { KIT } from './items.js';
import { SMACK } from '../sim/characters/coach.js';
import { RODEO } from '../sim/characters/cowboy.js';
import { HAT } from '../sim/characters/magician.js';
import { burst } from './particles.js';

// Twelve navy panels and twenty cream ones, each a single flat piece of card
export const ballMesh = (() => {
  const ico = new T.IcosahedronGeometry(1, 0).attributes.position, V = [], F = [], pos = [], col = [], v = new T.Vector3();
  for (let i = 0; i < ico.count; i++) { v.fromBufferAttribute(ico, i); let k = V.findIndex(q => q.distanceTo(v) < 0.01); if (k < 0) k = V.push(v.clone()) - 1; F.push(k); }
  const near = (a, b) => V[a].clone().lerp(V[b], 1 / 3), size = BALL_R / near(F[0], F[1]).length();
  const panel = (ring, tone) => {
    const mid = ring.reduce((m, q) => m.add(q), new T.Vector3()).divideScalar(ring.length); if (mid.dot(new T.Vector3().crossVectors(ring[1].clone().sub(ring[0]), ring[2].clone().sub(ring[0]))) < 0) ring.reverse();
    tint.set(tone); ring.forEach((q, i) => { for (const o of [mid, q, ring[(i + 1) % ring.length]]) { pos.push(o.x * size, o.y * size, o.z * size); col.push(tint.r, tint.g, tint.b); } });
  };
  for (let i = 0; i < F.length; i += 3) { const [a, b, c] = F.slice(i, i + 3); panel([near(a, b), near(b, a), near(b, c), near(c, b), near(c, a), near(a, c)], 0xfff8e8); }
  V.forEach((at, a) => {
    const side = new T.Vector3(at.y, at.z, at.x).cross(at).normalize(), up = at.clone().cross(side), turn = q => Math.atan2(q.dot(side), q.dot(up));
    panel(V.map((q, b) => b).filter(b => b !== a && V[b].distanceTo(at) < 1.1).map(b => near(a, b)).sort((p, q) => turn(p) - turn(q)), 0x16204f);
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return mesh(g, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
})();

// ---------- What a player can look like ----------
// Saved as a position in each list, so add to the end. A style builds onto the head, centred on it.
export const SKINS = [0xd99b6c, 0x7a4a30, 0xf2c29b, 0xb87a50, 0x4f3020, 0xffdcc0], TINTS = [0x3a2418, 0xfff4dc, 0xc4482a, 0x16204f, 0xe8b93a, 0xb06bff, 0x3fb6a8, 0xff6fa8];
const ball = (r, d = 1) => new T.IcosahedronGeometry(r, d), cone = (r, h) => new T.ConeGeometry(r, h, 4);
export const STYLES = {
  band: { name: 'Headband', build(g, c) { mesh(ball(0.34), c, 0, 0.1, -0.07, g); mesh(new T.CylinderGeometry(0.405, 0.415, 0.1, 10), 0xf0653f, 0, 0.185, -0.025, g); } },
  mohawk: { name: 'Mohawk', build(g, c) { for (let k = 0; k < 4; k++) mesh(cone(0.1, 0.32), c, 0, 0.42 - Math.abs(k - 1) * 0.06, 0.2 - k * 0.14, g); } },
  bun: { name: 'Bun', build(g, c) { mesh(ball(0.35), c, 0, 0.09, -0.08, g); mesh(ball(0.17, 0), c, 0, 0.45, -0.12, g); } },
  cap: { name: 'Cap', build(g, c) { mesh(new T.CylinderGeometry(0.33, 0.375, 0.16, 8), c, 0, 0.24, -0.02, g); mesh(new T.CylinderGeometry(0.16, 0.33, 0.12, 8), c, 0, 0.38, -0.02, g); mesh(new T.BoxGeometry(0.44, 0.045, 0.3), c, 0, 0.2, 0.42, g).rotation.x = 0.16; } },
  afro: { name: 'Afro', build(g, c) { mesh(ball(0.52), c, 0, 0.26, -0.2, g); } },
  long: { name: 'Long', build(g, c) { mesh(ball(0.37), c, 0, 0.09, -0.08, g); mesh(new T.BoxGeometry(0.58, 0.34, 0.15), c, 0, -0.03, -0.38, g).rotation.x = 0.2; } },
  spikes: { name: 'Spikes', build(g, c) { mesh(ball(0.34), c, 0, 0.1, -0.07, g); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, r = k ? 0.22 : 0; const m = mesh(cone(0.11, 0.34), c, Math.sin(a) * r, 0.44, Math.cos(a) * r - 0.05, g); m.rotation.set(Math.cos(a) * r * 2, 0, -Math.sin(a) * r * 2); } } },
  buzz: { name: 'Buzz cut', build(g, c) { mesh(ball(0.355), c, 0, 0.055, -0.045, g); } },
  bald: { name: 'Bald', build() { } },
};
const STYLE_IDS = Object.keys(STYLES), BASE = [0, 1, 2, 3].map(i => ({ skin: i, hair: i, tint: i }));      // the bots, and anyone who hasn't chosen
export const faceOk = f => !!f && [[f.skin, SKINS], [f.hair, STYLE_IDS], [f.tint, TINTS]].every(([n, list]) => Number.isInteger(n) && n >= 0 && n < list.length);
export const baseFace = i => BASE[i];
const NAVY = 0x16204f, CREAM = 0xfff4dc, HEAD_Y = 0.98, SKULL = 1.14;
// Numbers are painted straight onto the squares of the shirt. q w a s: a square with its top left, top right, bottom left or bottom right corner cut off
const DIGITS = [['q#w', '#.#', 'a##', '..#', 'a#s'], ['q#w', '#.#', '#.#', '#.#', 'a#s'], ['#.#', '#.#', '###', '..#', '..#'], ['##w', '..#', '.##', '..#', '##s']];
const ROUND = 19, along = (a, b, k) => Math.atan2(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k), F = [0, 1.02], C = [0.74, 0.8], B = [0.76, -0.88];
const turnOf = i => { i = (i + ROUND) % ROUND; if (i > 9) return Math.PI * 2 - turnOf(ROUND - i); return i <= 5 ? along(F, C, i / 5) : i === 6 ? Math.PI / 2 : along(B, [-B[0], B[1]], (i - 7) / 5); };      // columns land exactly on the folds: ten across the front, five across the back, two round each side
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const INSIDE = [0x142a86, 0xa8780c], TRIM = [CREAM, NAVY];                        // cream on blue, navy on yellow, so the teams differ by more than colour
function shirt(c) {
  const team = c.p.team, col = TEAM[team], trim = TRIM[team], digit = DIGITS[c.p.id];
  // from the hole for the neck, over the collar, down the outside and back up underneath
  const rings = [[0.6, 0, 0], [0.9, 0.46, 0.46], [0.95, 0.5, 0.5], [0.79, 0.44, 0.43], ...SHIRT, [0.1, 0, 0]], first = 4, last = first + SHIRT.length - 1;
  const at = (i, j) => { const [y, x, z] = rings[j], t = turnOf(i), [u, v] = folded(t), dip = Math.max(0, Math.cos(t)) ** 2; return [u * x, y - dip * (j === 1 || j === 2 ? 0.15 : j === 3 || j === first ? 0.07 : 0), v * z]; };
  const paint = (i, j) => {
    if (j < 1) return NAVY; if (j < 4) return trim; if (j === last - 1 && team) return trim; if (j >= last) return INSIDE[team];
    const across = i > 9 ? i - ROUND : i, row = j - first; if (team && row === 2 && Math.abs(across + 0.5) < 6) return trim; if (!team && Math.abs(across + 0.5) < 5) { const d = across + 5 - row; if (d >= 0 && d < 3) return d === 1 ? trim : d ? [trim, col, true] : [col, trim, true]; }      // the front: a sash or a hoop
    const k = digit[j - first - 1]?.[i - 8]; if (i < 8 || i > 10 || !k || k === '.') return col;
    return k === '#' ? trim : k === 'q' ? [col, trim, false] : k === 's' ? [trim, col, false] : k === 'w' ? [trim, col, true] : [col, trim, true];
  };
  mesh(cloth(ROUND, rings.length - 1, at, paint, { closed: true }), 0xffffff, 0, 0, 0, c.top); fuse(c.top);
}
const tube = (rings, tone, n = 5) => cloth(n, rings.length - 1, (i, j) => { const [y, r] = rings[j], t = i / n * Math.PI * 2; return [Math.sin(t) * r, y, Math.cos(t) * r]; }, (i, j) => tone(j), { closed: true });
const SLEEVE = [[0.13, 0], [0.06, 0.14], [-0.18, 0.162], [-0.34, 0.177], [-0.5, 0.192], [-0.6, 0.201], [-0.7, 0.21], [-0.5, 0]], ELBOW = 0.34;
const knuckle = (x, y, z) => { const n = Math.hypot(x, y, z); return [x, y, z].map(v => v * 0.054 + v / n * 0.102); };      // from a cube to a rounded block
const EYES = ['eyes', 'wide', 'shut', 'cross'], AT = { eyes: [0, 0.04, 0.35], brows: [0, 0.19, 0.35] }, HEM = new T.Vector3(0, 0.1, 0);
// Paint someone, replacing whatever they looked like. Only the plain meshes go: kits and hats are groups, so they stay on
export function restyle(c, f) {
  if (!faceOk(f)) f = BASE[c.p.id]; const key = [f.skin, f.hair, f.tint].join(); if (c.painted === key) return; c.painted = key;
  if (c.skin) { c.skin.geometry.dispose(); c.root.remove(c.skin); }
  for (const o of [...c.hair.children]) if (o.isMesh) { o.geometry.dispose(); c.hair.remove(o); }
  const team = TEAM[c.p.team], trim = TRIM[c.p.team], skin = SKINS[f.skin], tint = TINTS[f.tint], brow = tint === CREAM || STYLE_IDS[f.hair] === 'bald' ? 0x2a1a12 : tint, box = (x, y, z) => new T.BoxGeometry(x, y, z);
  shirt(c);
  mesh(ball(0.36, 1), skin, 0, 0, 0, c.skull);      // no mouth: the eyes, the brows and the collar do the acting
  for (const s of [-1, 1]) {
    const stick = (g, tone, w, h, x, y, lift, tilt) => mesh(decal(tone, w, h, x, y, lift, { tilt, from: g === c.brows ? AT.brows : AT.eyes }), 0xffffff, 0, 0, 0, g), { eyes, wide, shut, cross } = c.looks, x = s * 0.135, y = 0.04;
    stick(c.brows, brow, 0.21, 0.065, s * 0.14, 0.175, 0.02, s * 0.14);      // level and heavy: not worried, not angry, just here
    stick(eyes, CREAM, 0.17, 0.17, x, y - 0.01, 0.007); stick(eyes, NAVY, 0.11, 0.17, x - s * 0.03, y - 0.01, 0.014);
    stick(wide, CREAM, 0.21, 0.23, x * 1.06, y, 0.007); stick(wide, NAVY, 0.07, 0.09, x, y, 0.014);
    for (const g of [shut, cross]) stick(g, CREAM, 0.19, 0.19, x, y, 0.007);
    for (const t of [-1, 1]) { stick(shut, NAVY, 0.16, 0.045, x, y + t * 0.036, 0.014, s * t * 0.5); stick(cross, NAVY, 0.2, 0.05, x, y, 0.014, t * 0.785); }
  }
  STYLES[STYLE_IDS[f.hair]].build(c.hair, tint); fuse(c.hair);
  for (const g of c.arms) mesh(tube(SLEEVE, j => (j < 5 ? team : j === 5 ? trim : NAVY)), 0xffffff, 0, 0, 0, g);
  // A fist: a rounded block with a thumb across it
  c.fists.forEach((g, i) => {
    const block = new T.BoxGeometry(2, 2, 2, 2, 2, 2), q = block.attributes.position; for (let k = 0; k < q.count; k++) q.setXYZ(k, ...knuckle(q.getX(k), q.getY(k), q.getZ(k))); block.computeVertexNormals();
    mesh(block, skin, 0, 0, 0, g); mesh(new T.SphereGeometry(0.05, 5, 3), skin, 0, 0.05, 0.14, g).scale.set(2.1, 0.9, 0.9); mesh(new T.CylinderGeometry(0.04, 0.04, 0.3, 4, 1, true), skin, 0, 0.2, 0, g);
  });
  // Football shorts: square on purpose, because anything round up there looks like a bare bottom. A block fills the shirt, with a seam, and each thigh has a wide leg
  const shorts = c.p.team ? NAVY : CREAM, seam = c.p.team ? team : NAVY;      // yellow plays in navy shorts, so the teams differ from the waist down too
  mesh(box(0.72, 0.3, 0.56), shorts, 0, -0.03, 0, c.top); mesh(box(0.035, 0.29, 0.58), seam, 0, -0.045, 0, c.top); fuse(c.top);
  for (const g of c.legs) {
    mesh(box(0.33, 0.13, 0.44), shorts, 0, -0.1, 0, g); mesh(box(0.34, 0.05, 0.45), team, 0, -0.18, 0, g); mesh(new T.CylinderGeometry(0.095, 0.09, 0.26, 6, 1, true), skin, 0, -0.24, 0, g);
    mesh(new T.CylinderGeometry(0.12, 0.11, 0.15, 6), team, 0, -0.39, 0, g); mesh(box(0.25, 0.17, 0.42), NAVY, 0, -0.52, 0.08, g); mesh(box(0.27, 0.05, 0.44), CREAM, 0, -0.59, 0.08, g);
  }
  const all = [c.top, c.skull, ...c.arms, ...c.legs, ...c.fists, c.brows, ...EYES.map(k => c.looks[k])]; for (const g of all) fuse(g);
  const joints = new Map(c.arms.map((g, i) => [g, { to: c.cuffs[i], at: c.cuffs[i].position, part: (x, y) => smooth(-0.18, -0.48, y) }])); joints.set(c.top, { to: c.hem, at: HEM, part: (x, y) => smooth(0.45, 0, y) });
  c.skin = jointed(c.root, [...all, ...c.cuffs, c.hem], joints);      // the whole person in one. Hair, hats and costumes come and go, so they're separate
}
const tagFor = () => { const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true })); s.scale.set(3.6, 0.9, 1); s.renderOrder = 8; s.visible = false; scene.add(s); return s; };
export const setTag = (c, name) => {
  if (c.name === name) return; c.name = name; c.tag.material.map?.dispose(); if (!name) return;
  c.tag.material.map = canvasTex(256, 64, g => { g.font = "38px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText(name, 128, 46, 240); g.fillStyle = c.p.team ? '#ffce1f' : '#a9c1ff'; g.fillText(name, 128, 46, 240); }); c.tag.material.needsUpdate = true;
};
const bangMat = new T.SpriteMaterial({ depthTest: false, transparent: true, map: canvasTex(128, 192, g => { g.font = "150px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText('!', 64, 150); g.fillStyle = '#ffce1f'; g.fillText('!', 64, 150); }) });
const FIST_Y = -0.38;
export const chars = sim.players.map((p, i) => {
  const root = new T.Group(), body = new T.Group(); scene.add(root); root.add(body); body.rotation.order = 'YXZ';
  const top = new T.Group(); top.position.y = -0.25; body.add(top);
  const head = new T.Group(), hat = new T.Group(); const skull = new T.Group(); hat.name = 'hat'; const hair = new T.Group(); head.position.y = HEAD_Y; skull.scale.setScalar(SKULL); top.add(head); head.add(skull); skull.add(hat); hat.add(hair);      // head turns with the neck, skull slides into the collar
  const limb = (x, y, parent, name) => { const g = new T.Group(); g.name = name; g.position.set(x, y, 0); parent.add(g); return g; }, arms = [-1, 1].map(s => limb(s * 0.41, 0.6, top, 'arm' + s)), legs = [-1, 1].map(s => limb(s * 0.17, -0.29, body, 'leg' + s)), cuffs = arms.map(g => limb(0, -ELBOW, g, 'cuff')), fists = cuffs.map(g => limb(0, FIST_Y, g, 'fist')), hem = limb(0, 0.1, top, 'hem');
  const face = y => { const g = limb(0, y, skull, 'face'); g.position.z = 0.35; return g; }, brows = face(0.19); const looks = Object.fromEntries(EYES.map(k => [k, face(0.04)]));
  const kit = Object.entries(KIT).map(([id, k]) => { const parts = [k.worn(skull), k.belt?.(top, p.team), k.held?.(fists[0])].filter(Boolean); for (const m of parts) m.name = 'kit-' + id; return { id, parts }; });
  const tell = new T.Sprite(bangMat); tell.scale.set(0.9, 1.35, 1); tell.renderOrder = 9; tell.visible = false; scene.add(tell);
  const me = { p, root, body, top, head, hat, hair, extra: null, wearing: '', kit, skull, looks, brows, cuffs, fists, hem, arms, legs, tuck: 0, tuckV: 0, downT: 0, tell, tag: tagFor(), name: '', err: new T.Vector3(), rag: null, hatFly: null, dust: 0, phase: 0, prev: new T.Vector3(), cur: new T.Vector3(), q0: new T.Quaternion(), q1: new T.Quaternion(), face: p.face, up: 1 };
  restyle(me, BASE[i]); return me;
});

// ---------- Ragdolls (looks only: the body tumbles in the sim, the limbs just hang off it) ----------
const UP = new T.Vector3(0, 1, 0), DOWN = new T.Vector3(0, -1, 0), tv = new T.Vector3(), tw = new T.Vector3(), tq = new T.Quaternion();
const NECK = new T.Vector3(0, 0.66, 0);
const ropes = c => [...c.arms.map(g => ({ g, par: c.top, at: g.position, len: 0.62, rest: DOWN })), ...c.legs.map(g => ({ g, par: c.body, at: g.position, len: 0.52, rest: DOWN })), { g: c.head, par: c.top, at: NECK, len: 0.4, rest: UP, neck: true }];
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
export function knockHat(c, dx, dz) { if (c.hatFly) return; c.hat.visible = true; scene.attach(c.hat); c.hatFly = { v: new T.Vector3(dx * 5 + rand(-2, 2), 10, dz * 5 + rand(-2, 2)), s: rand(8, 14) }; }
function hatStep(c, dt) {
  const h = c.hatFly; if (!h) return;
  if (c.p.state !== 'down') { c.skull.add(c.hat); c.hat.position.set(0, 0, 0); c.hat.quaternion.identity(); c.hat.scale.setScalar(1); c.hatFly = null; return; }
  h.v.y -= 18 * dt; c.hat.position.addScaledVector(h.v, dt); c.hat.rotation.x += h.s * dt; c.hat.rotation.z += h.s * 0.6 * dt;
  if (c.hat.position.y < 0.05) { c.hat.position.y = 0.05; h.v.multiplyScalar(0.5); h.v.y = Math.abs(h.v.y) * 0.6; h.s *= 0.5; }
}

// What the camera and the arrow care about besides you: the ball, or whatever a lesson has put in front of you
const spotAt = new T.Vector3();
export function eye() {
  const run = app.lesson, star = sim.phase === 'goal' && (chars.find(c => c.p.act?.kind === 'party' && c.p.act.n < 30)); if (star) return star.root.position;
  if (!run || run.eye === 'ball') return ballMesh.position;
  return run.spot ? spotAt.set(run.spot.x, 0.5, run.spot.z) : chars[run.eye === 'foe' ? 2 : app.meId].root.position;
}

// ---------- Posing, while you choose how you look ----------
// Far from the court, with only sky behind. It used to be just behind the stands, and on short screens the camera backed into them
export const STUDIO = { x: 0, z: 150 };
mesh(new T.CylinderGeometry(1.5, 1.6, 0.24, 14), 0xff8f6b, STUDIO.x, -0.12, STUDIO.z).receiveShadow = true; mesh(new T.CylinderGeometry(1.75, 1.75, 0.2, 14), 0xfff4dc, STUDIO.x, -0.2, STUDIO.z);
export function pose(c, face = 'eyes') {
  if (c.hatFly) { c.skull.add(c.hat); c.hat.position.set(0, 0, 0); c.hat.quaternion.identity(); c.hat.scale.setScalar(1); c.hatFly = null; }
  const t = performance.now() / 1000, breath = Math.sin(t * 2.2) * 0.03; c.rag = null; c.root.visible = c.hat.visible = true; c.root.scale.setScalar(1); c.root.quaternion.identity(); c.root.position.set(STUDIO.x, 0.9, STUDIO.z);
  c.body.rotation.set(0, Math.PI + Math.sin(t * 0.7) * 0.7, 0); c.top.rotation.set(breath, 0, 0); c.head.position.set(0, HEAD_Y, 0); c.head.quaternion.identity(); c.tag.visible = c.tell.visible = false;
  c.arms.forEach((g, i) => g.rotation.set(breath * 2, 0, i ? 0.32 : -0.32)); for (const g of c.legs) g.rotation.set(0, 0, 0); for (const k of c.kit) for (const m of k.parts) m.visible = false;
  c.tuck = c.tuckV = 0; c.skull.position.y = 0; c.hem.rotation.set(0, 0, 0); c.hem.position.set(0, 0.1, 0); c.hem.scale.setScalar(1); c.cuffs.forEach((g, i) => { g.quaternion.identity(); g.position.y = -ELBOW; c.fists[i].scale.setScalar(1); c.fists[i].position.y = FIST_Y; }); c.legs.forEach(g => { g.position.y = -0.29; }); stare(c, c.wearing === 'blindfold' ? 'none' : face !== 'eyes' ? face : (t + c.p.id) % 3.7 < 0.13 ? 'blink' : 'eyes', 0);
}

// Only one pair of eyes at a time: the others shrink to nothing. A mask pushes them out a little
function stare(c, look, lift) { for (const k of EYES) c.looks[k].scale.setScalar(k === look ? 1 : 0.001); if (look === 'blink') c.looks.eyes.scale.set(1, 0.12, 1); c.brows.position.y = 0.19 + lift; const out = c.p.item === 'luchador' && !app.preview ? 0.4 : 0.35; for (const k of EYES) c.looks[k].position.z = out; c.brows.position.z = out; c.brows.scale.setScalar(look === 'cross' ? 0.001 : 1); }
// How big the fists get, and how far they shoot out of the sleeves
const FISTS = { punch: [1.9, 0.3], parry: [1.5, 0.12], slam: [1.8, 0.2], lariat: [1.7, 0.2], carry: [1.35, 0.12], cast: [1.35, 0.12], levitate: [1.35, 0.12], drag: [1.3, 0.1], barge: [1.5, 0.12], rodeo: [1.5, 0.15], hat: [1.35, 0.12], sub: [1.35, 0.12], smack: [1.4, 0.12], punt: [1.35, 0.12], dive: [0.8, -0.12] };
const wind = new T.Vector3(), aq = new T.Quaternion();
// Everything that hangs loose: sleeves, hem, and the head going in and out of the collar like a tortoise
function loose(c, dt, { down, ready, near, hit, S, run }) {
  const p = c.p, A = p.act?.kind, v = p.body.linvel(), k = Math.min(1, dt * 22), slow = Math.min(1, dt * 9), step = Math.min(dt, 0.033);
  c.downT = down ? c.downT + dt : 0; const flat = down && c.downT > 0.28 && c.root.position.y < 1, peek = p.t > 0 && p.t < 0.35 && c.downT > 0.6;
  // The head. Knocked out, it's gone. Scared, only the eyes show. Getting up, it pops out too far and settles
  const want = flat ? (peek ? 0.45 : 1) : A === 'roll' ? 0.9 : A === 'hop' ? 0.45 : ready ? 0.3 : near ? 0.22 : 0;
  if (hit) c.tuckV = 0; else { c.tuckV += ((want - c.tuck) * 260 - c.tuckV * 17) * step; c.tuck = Math.max(-0.45, Math.min(1.08, c.tuck + c.tuckV * step)); }
  c.skull.position.y = -0.46 * c.tuck; c.skull.scale.setScalar(SKULL * (1 - 0.12 * Math.max(0, c.tuck)));
  const pull = flat || A === 'roll' ? Math.max(0, c.tuck) : 0; c.legs.forEach(g => { g.position.y = -0.29 + pull * 0.07; }); if (flat) c.root.position.y += 0.1 * pull;
  // Sleeves: crisp while a move needs them, otherwise blown back by the run and pulled down
  const [size, out] = down ? [0.9, -0.05] : FISTS[A] || (p.tell > 0 && S < 0.5 ? [1.6, 0.12] : [1, 0]), stiff = !down && (A in FISTS && A !== 'dive' || p.state === 'aim' || p.tell > 0);
  c.arms.forEach((g, i) => {
    const swing = A === 'punch' && Math.min(p.act.n, 1) !== i, s = swing ? 1 : size * (A === 'punch' && p.act.n === 2 ? 1.4 : 1), o = swing ? 0 : out, f = c.fists[i], q = s > f.scale.x ? k : slow;
    f.scale.setScalar(f.scale.x + (s - f.scale.x) * q); f.position.y += (FIST_Y - o - f.position.y) * q;
    if (stiff) c.cuffs[i].quaternion.slerp(tq.identity(), k);
    else {
      g.getWorldQuaternion(aq); wind.set(0, -1, 0).applyQuaternion(aq); wind.x -= v.x * 0.07; wind.y -= 0.45 + v.y * 0.05; wind.z -= v.z * 0.07;
      wind.applyQuaternion(aq.invert()).normalize(); wind.y = Math.min(wind.y, -0.25); c.cuffs[i].quaternion.slerp(tq.setFromUnitVectors(DOWN, wind.normalize()), Math.min(1, dt * 14));
    }
  });
  // The hem swings behind a run, bounces with each step, and opens like a parachute in the air
  const ease = (o, ax, t) => { o[ax] += (t - o[ax]) * k; }, air = down && !flat || A === 'dive' && !ready ? 1.1 : ready ? 1.12 : 1;
  ease(c.hem.rotation, 'x', down ? 0 : run * 0.12 + S * 0.12); ease(c.hem.rotation, 'z', down ? 0 : Math.sin(c.phase) * 0.1 * run); ease(c.hem.position, 'z', -0.05 * run); ease(c.hem.position, 'y', ready ? 0.02 : 0.1 + Math.abs(Math.cos(c.phase)) * 0.04 * run); ease(c.hem.scale, 'x', air); ease(c.hem.scale, 'z', air);
  stare(c, c.wearing === 'blindfold' && !p.item ? 'none' : down ? (peek ? 'wide' : 'cross') : p.state === 'stun' || p.stop > 0 && !A ? 'shut' : ready || near || p.state === 'held' || A === 'dive' || p.tell > 0 && S > 0.5 ? 'wide' : (app.time + p.id * 1.1) % 3.9 < 0.12 ? 'blink' : 'eyes', ready || near ? 0.04 : A === 'punch' ? -0.03 : 0);
  for (const m of c.kit) if (p.item === m.id) for (const g of m.parts) for (const flap of g.children) if (flap.name === 'flap') ease(flap.rotation, 'x', down ? 0.1 : 0.06 + Math.min(1.1, Math.hypot(v.x, v.z) * 0.085) + Math.sin(app.time * 17) * 0.05 * run);
}

// ---------- Animation ----------
const cursed = (p, id) => sim.twists.some(t => t.id === id && t.team === p.team);      // on their team alone. Shared ones show on the court instead
// Celebrations. x, z and y tip and turn the whole body, lift moves it off the ground. g is seconds in. The names are in sim/rules.js
const PARTIES = {
  fish: g => ({ x: 1.5, z: Math.sin(g * 19) * 0.45, lift: -0.42 + Math.abs(Math.sin(g * 9.5)) * 0.45, limbs(e, [aL, aR], [lL, lR], top) { const w = Math.sin(g * 19) * 0.5; e(aL, 'x', 0.1); e(aR, 'x', 0.1); e(aL, 'z', -0.35 + w * 0.4); e(aR, 'z', 0.35 + w * 0.4); e(lL, 'x', w); e(lR, 'x', w); e(top, 'x', -w * 0.7); } }),
  slide: () => ({ x: -0.25, z: 0, lift: -0.42, limbs(e, [aL, aR], [lL, lR], top) { e(aL, 'x', -2.3); e(aR, 'x', -2.3); e(aL, 'z', -0.8); e(aR, 'z', 0.8); e(lL, 'x', 1.55); e(lR, 'x', 1.55); e(top, 'x', -0.35); } }),
  spin: g => ({ x: 3.05, y: g * 15, z: 0, lift: 0.22, limbs(e, [aL, aR], [lL, lR], top) { e(aL, 'x', -2.6); e(aR, 'x', -2.6); e(aL, 'z', -0.7); e(aR, 'z', 0.7); e(lL, 'z', -1); e(lR, 'z', 1); e(top, 'x', 0); } }),
  robot: g => { const q = Math.floor(g * 4.5), s = q % 2 ? 1 : -1; return { x: 0, z: 0, lift: 0, limbs(e, [aL, aR], [lL, lR], top) { e(aL, 'x', s > 0 ? -1.57 : 0); e(aR, 'x', s > 0 ? 0 : -1.57); e(aL, 'z', q % 4 === 1 ? -1.4 : 0); e(aR, 'z', q % 4 === 2 ? 1.4 : 0); e(top, 'y', s * 0.6); e(top, 'x', q % 4 === 3 ? 0.6 : 0); e(lL, 'x', s * 0.3); e(lR, 'x', -s * 0.3); } }; },
  bump: g => { const j = g < 0.55 ? 0 : Math.abs(Math.sin((g - 0.55) / 0.55 * Math.PI)); return { x: 0, z: 0, lift: j * 0.95, out: j * 0.32, limbs(e, [aL, aR], [lL, lR], top) { e(top, 'x', -0.45 * j); e(aL, 'x', -0.6 - j * 2); e(aR, 'x', -0.6 - j * 2); e(aL, 'z', -0.7); e(aR, 'z', 0.7); e(lL, 'x', j * 0.9); e(lR, 'x', j * 0.9); } }; },
  row: g => { const w = Math.sin(g * 5.5); return { x: 0, z: 0, lift: -0.5, limbs(e, [aL, aR], [lL, lR], top) { e(top, 'x', w * 0.55); e(aL, 'x', -1.3 + w * 0.7); e(aR, 'x', -1.3 + w * 0.7); e(aL, 'z', -0.2); e(aR, 'z', 0.2); e(lL, 'x', -1.5); e(lR, 'x', -1.5); } }; },
  five: g => ({ x: 0, z: 0, lift: 0, limbs(e, [aL, aR], [lL, lR], top) { const w = Math.min(1, g / 0.75), go = g > 0.85; e(aR, 'x', go ? -1.8 : -3.1 * w - 0.4); e(aR, 'z', 0.2); e(aL, 'x', 0.4); e(aL, 'z', -0.3); e(top, 'y', go ? 0.7 : -0.7 * w); e(top, 'x', go ? 0.4 : -0.35 * w); e(lL, 'x', -0.4); e(lR, 'x', 0.4); } }),
};
export function animateChar(c, a, dt) {
  const p = c.p, v = p.body.linvel(), sp = Math.hypot(v.x, v.z), down = p.state === 'down', A = p.act?.kind, S = p.sprint;
  c.root.position.lerpVectors(c.prev, c.cur, a);
  if (down) { c.root.quaternion.slerpQuaternions(c.q0, c.q1, a); c.up = 0; }
  else { c.up = Math.min(1, c.up + dt * 5); c.root.quaternion.slerp(c.q1, c.up * c.up); }
  const look = A === 'roll' ? p.act.n : p.face;        // tumble the way you're going, then turn back to your run
  c.face += Math.atan2(Math.sin(look - c.face), Math.cos(look - c.face)) * Math.min(1, dt * 18);
  const fun = A === 'party' ? PARTIES[partyOf(p.act.n)](p.act.dur - p.act.t) : null, ready = A === 'dive' && p.act.t > DIVE.dur;
  c.body.rotation.y = c.face + (fun?.y || 0) + (p.state === 'held' && !sim.players.some(o => o.act?.kind === 'drag' && o.act.hits.has(p)) ? Math.PI / 2 : 0) + ((A === 'step' || A === 'hop') && sim.owner === p ? (1 - p.act.t / p.act.dur) * Math.PI * 2 : 0);      // with the ball, a step is a full spin
  for (const k of c.kit) for (const m of k.parts) m.visible = p.item === k.id;
  if (!c.hatFly) c.hat.visible = !p.item;
  c.err.multiplyScalar(Math.exp(-dt * 11)); c.root.position.add(c.err);      // online: glide out any correction from the host
  c.phase += sp * dt * 1.7;
  const run = Math.min(1, sp / 6), sw = Math.sin(c.phase) * run, [aL, aR] = c.arms, [lL, lR] = c.legs, k = Math.min(1, dt * 22);
  const ease = (o, ax, t) => { o.rotation[ax] += (t - o.rotation[ax]) * k; };
  const hit = p.stop > 0;                              // frozen on impact: the victim squashes and rattles
  c.root.scale.set(1 + (hit && down ? 0.22 : 0), 1 - (hit && down ? 0.2 : 0), 1 + (hit && down ? 0.22 : 0));
  if (hit && down) { c.root.position.x += rand(-0.1, 0.1); c.root.position.z += rand(-0.1, 0.1); }
  const held = p.state === 'held', roped = held && sim.players.some(o => o.act?.kind === 'drag' && o.act.hits.has(p));
  if (held) { ease(c.body, 'x', -1.45); c.root.position.y -= roped ? 0.6 : 0.2; } else if (A === 'roll') c.body.rotation.x = (1 - p.act.t / p.act.dur) * Math.PI * 2; else { if (c.body.rotation.x > Math.PI) c.body.rotation.x -= Math.PI * 2; ease(c.body, 'x', fun ? fun.x : A === 'dive' && !ready ? 1.45 : 0); }
  ease(c.body, 'z', fun ? fun.z : 0); if (fun) { c.root.position.y += fun.lift; c.root.position.x += Math.sin(c.face) * (fun.out || 0); c.root.position.z += Math.cos(c.face) * (fun.out || 0); }
  for (const m of c.arms) while (m.rotation.x > 1.9) m.rotation.x -= Math.PI * 2;      // unwind the windmill
  if (down) { flop(c, hit ? 0 : dt); hatStep(c, dt); }
  else {
    if (c.rag) c.rag = null;
    hatStep(c, dt); c.head.position.lerp(tv.set(0, HEAD_Y, 0), k); c.head.quaternion.slerp(tq.identity(), k);
    for (const m of [...c.arms, ...c.legs]) ease(m, 'y', 0); if (A !== 'punch' && !fun) ease(c.top, 'y', 0);
    if (fun) { ease(c.top, 'z', 0); fun.limbs(ease, c.arms, c.legs, c.top); if (dt && Math.random() < dt * 14) burst(c.root.position.x, 0.1, c.root.position.z, 1, [0xfff4dc, TEAM[p.team]], 2, 0.15, 0.4); }
    else if (ready) { ease(c.top, 'x', 0.95); ease(aL, 'x', 1.3); ease(aR, 'x', 1.3); ease(lL, 'x', -0.9); ease(lR, 'x', 0.6); c.root.position.y -= 0.22; }
    else if (p.state === 'stun') { ease(c.top, 'x', -0.4); ease(c.top, 'z', Math.sin(app.time * 26) * 0.4); [aL, aR].forEach((m, i) => { ease(m, 'x', 0.6); ease(m, 'z', i ? 1.1 : -1.1); }); }
    else if (p.state === 'aim') { ease(aL, 'x', -1.57); ease(aL, 'z', 0.1); ease(aR, 'x', -1.2); ease(aR, 'z', -0.5); ease(lL, 'x', -0.45); ease(lR, 'x', 0.45); ease(c.top, 'x', 0.08); ease(c.top, 'z', 0); }
    else if (A === 'roll') { for (const m of c.arms) ease(m, 'x', -1.9); for (const m of c.legs) ease(m, 'x', -1.8); ease(c.top, 'x', 0.9); c.root.position.y -= Math.sin(p.act.t / p.act.dur * Math.PI) * 0.3; }
    else if (A === 'hop') { ease(c.top, 'x', 0.7); ease(aL, 'z', -0.9); ease(aR, 'z', 0.9); for (const m of c.legs) ease(m, 'x', -0.7); c.root.position.y += Math.sin(p.act.t / p.act.dur * Math.PI) * 0.35; }
    else if (A === 'step') { const s = Math.sin(p.act.n - p.face); ease(c.top, 'z', s * -0.5); ease(c.top, 'x', Math.cos(p.act.n - p.face) * 0.4); ease(aL, 'z', -1); ease(aR, 'z', 1); ease(lL, 'z', s * 0.5); ease(lR, 'z', s * 0.5); }
    else if (held) { const w = app.time * 22; ease(c.top, 'x', Math.sin(w) * 0.25); [aL, aR, lL, lR].forEach((m, i) => { ease(m, 'x', Math.sin(w + i * 2) * 1.2); ease(m, 'z', i % 2 ? 0.5 : -0.5); }); }
    else if (A === 'carry') { ease(aL, 'x', -3); ease(aR, 'x', -3); ease(aL, 'z', 0.1); ease(aR, 'z', -0.1); ease(c.top, 'x', -0.1); ease(lL, 'x', -sw * 1.2); ease(lR, 'x', sw * 1.2); ease(lL, 'z', -0.2); ease(lR, 'z', 0.2); }
    else if (A === 'parry') { ease(aL, 'x', -1.45); ease(aR, 'x', -1.75); ease(aL, 'z', 0.95); ease(aR, 'z', -0.95); ease(c.top, 'x', 0.15); ease(lL, 'x', 0); ease(lR, 'x', 0); ease(lL, 'z', -0.45); ease(lR, 'z', 0.45); c.root.position.y -= 0.08; }
    else if (A === 'slam') { const k2 = 1 - p.act.t / p.act.dur; ease(aL, 'x', -1.5 - k2 * 2.4); ease(aR, 'x', -1.5 - k2 * 2.4); ease(aL, 'z', 0); ease(aR, 'z', 0); ease(c.top, 'x', 0.4 - k2 * 1.3); ease(lL, 'x', 0); ease(lR, 'x', 0); }
    else if (A === 'lariat') { ease(aL, 'x', 0); ease(aR, 'x', 0); ease(aL, 'z', -1.55); ease(aR, 'z', 1.55); ease(c.top, 'x', 0.3); ease(lL, 'x', 1); ease(lR, 'x', -0.9); }
    else if (A === 'cast') { ease(aL, 'x', -2.7); ease(aR, 'x', -0.6); ease(aR, 'z', 0.7); ease(c.top, 'x', -0.2); ease(lL, 'x', 0); ease(lR, 'x', 0); if (dt) burst(c.root.position.x, 2.4, c.root.position.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.14, 0.4); }
    else if (A === 'levitate') { const w = Math.sin(app.time * 9) * 0.12; ease(aL, 'x', -2.2 + w); ease(aR, 'x', -2.2 - w); ease(aL, 'z', -0.35); ease(aR, 'z', 0.35); ease(c.top, 'x', -0.2); ease(lL, 'x', 0); ease(lR, 'x', 0); if (dt) burst(ballMesh.position.x, ballMesh.position.y - 0.3, ballMesh.position.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.15, 0.4); }
    else if (A === 'dive') { ease(aL, 'x', 1.25); ease(aR, 'x', 1.25); ease(aL, 'z', -0.7); ease(aR, 'z', 0.7); ease(lL, 'x', 0.3); ease(lR, 'x', -0.1); ease(c.top, 'x', 0); }
    else if (A === 'punch') { const n = p.act.n; ease(aL, 'x', n ? 0.7 + n * 0.2 : -2); ease(aR, 'x', n === 0 ? 0.7 : n === 2 ? -2.25 : -2); ease(aL, 'z', n ? -0.6 : 0.1); ease(aR, 'z', n ? -0.1 : 0.5); ease(c.top, 'y', n === 2 ? 0.15 : n ? 0.5 : -0.5); ease(lL, 'x', 0.9); ease(lR, 'x', -0.6); ease(c.top, 'x', 0.55); }
    else if (p.state === 'up' && p.charge > KICK.wait) { ease(lR, 'x', 1.7); ease(lL, 'x', -0.3); ease(aL, 'x', -1.4); ease(aR, 'x', 1.3); ease(c.top, 'x', -0.55); c.root.position.x += rand(-0.03, 0.03); }
    else if (p.tell > 0 && S < 0.5) { ease(aL, 'x', ITEMS[p.item]?.ranged ? -1.57 : 1.1); ease(aR, 'x', 1.1); ease(c.top, 'x', -0.35); }
    else {
      const party = sim.phase === 'goal' && app.lastGoal === p.team, limp = p.limp > 0;
      if (S > 0.5 && !party) c.arms.forEach((m, i) => { const t = c.phase + i * Math.PI - m.rotation.x; m.rotation.x += Math.atan2(Math.sin(t), Math.cos(t)) * k; ease(m, 'z', i ? 0.75 : -0.75); });      // a sprint is a windmill
      else { ease(aL, 'x', party ? -2.8 : sw * 1.15); ease(aR, 'x', party ? -2.8 : -sw * 1.15); ease(aL, 'z', -0.34 - run * 0.2); ease(aR, 'z', 0.34 + run * 0.2); }
      ease(lL, 'x', limp ? 0.35 : -sw * (1 + S * 0.35)); ease(lR, 'x', p.kickAnim > 0 ? -1.9 : sw * (1 + S * 0.35)); ease(lL, 'z', 0); ease(lR, 'z', 0);
      ease(c.top, 'x', p.kickAnim > 0 ? 0.35 : run * 0.14 + S * 0.42); ease(c.top, 'z', limp ? Math.sin(c.phase) * 0.35 : 0);
      if (p.aimAnim > 0) { ease(aL, 'x', p.aimAnim > 0.3 ? -2.3 : -1.57); ease(aL, 'z', 0.1); }
      c.root.position.y += Math.abs(Math.sin(c.phase)) * (limp ? 0.14 : 0.07 + S * 0.06) * run;
      if (cursed(p, 'moon')) c.root.position.y += Math.abs(Math.sin(c.phase * 0.5)) * 0.35 * run;
      if (S > 0.5 && (c.dust -= dt) < 0) { c.dust = 0.09; burst(c.root.position.x, 0.08, c.root.position.z, 2, [0xfff4dc], 1.6, 0.14, 0.4); }
    }
  }
  // A hint of what's wrong with them: frost at the feet, chips off a glass jaw
  if (dt && !down && Math.random() < dt * 9) { const q = c.root.position; if (run > 0.3 && cursed(p, 'ice')) burst(q.x, 0.1, q.z, 1, [0x9be8ff, 0xffffff], 1, 0.17, 0.5); if (cursed(p, 'fists') && Math.random() < 0.4) burst(q.x, 1.9, q.z, 1, [0xffffff, 0xc9f1ff], 1.6, 0.11, 0.5); }
  if (A === 'barge') { const go = p.act.t < BARGE.dur; ease(c.top, 'x', go ? 0.75 : 0.35); ease(c.top, 'y', go ? 0.9 : -0.6); ease(aL, 'x', go ? -0.5 : 0.6); ease(aR, 'x', 0.8); ease(aL, 'z', -0.2); ease(aR, 'z', 0.7); if (!go) c.root.position.y -= 0.18; }      // shoulder first
  if (A === 'rodeo') { const w = p.act.t * RODEO.spin; ease(aR, 'x', -3 + Math.sin(w) * 0.3); ease(aR, 'z', Math.cos(w) * 0.3); ease(aL, 'x', 0.2); ease(aL, 'z', -1); ease(c.top, 'z', Math.sin(w) * 0.12); }
  if (A === 'sub') { ease(aL, 'x', -3); ease(aR, 'x', -3); ease(aL, 'z', -0.25); ease(aR, 'z', 0.25); ease(c.top, 'x', -0.12); }      // holding the sign up
  { const m = c.kit.find(q => q.id === 'coach').parts[2], on = A === 'smack'; if (on || m.scale.x > 1.001) m.scale.setScalar(m.scale.x + ((on ? 2 : 1) - m.scale.x) * k); }      // big enough to see coming
  if (A === 'smack') { const go = p.act.header, u = go ? 1 - p.act.t / SMACK.swing : 0; ease(aL, 'x', -0.25); ease(aL, 'z', -1.6); ease(aR, 'x', 0.7); ease(aR, 'z', 0.7); ease(c.top, 'x', 0.25); ease(lL, 'x', -sw * 1.2); ease(lR, 'x', sw * 1.2); if (go) c.top.rotation.y = -0.9 + Math.min(1, u * 1.7) * 2.9; else ease(c.top, 'y', -0.9); }
  if (A === 'punt') { ease(lR, 'x', 1.7); ease(lL, 'x', -0.3); ease(c.top, 'x', -0.45); ease(aL, 'x', -1.4); ease(aR, 'x', 1.2); }
  if (A === 'hat') { ease(aR, 'x', -2.9); ease(aR, 'z', -0.35); }      // holding it on
  { const h = c.kit.find(k => k.id === 'magician').parts[0], on = A === 'hat' && p.act.t < HAT.hold ? 1 : 0; if (on || h.scale.x > 1.001) {      // the ball's in there
    const j = Math.sin(app.time * 17) * 0.09 * on, to = 1 + on * 0.65 + j; h.scale.x += (to - h.scale.x) * k; h.scale.z = h.scale.x; h.scale.y += (1 + on * 0.75 - j - h.scale.y) * k; h.rotation.z = Math.sin(app.time * 12) * 0.16 * on; if (!on && h.scale.x < 1.01) h.scale.setScalar(1);
  } }
  if (A === 'drag') { ease(aL, 'x', 1.5); ease(aR, 'x', 1.2); ease(c.top, 'x', 0.55); }
  if (A === 'dive' && p.item === 'luchador') { ease(aL, 'x', -1.2); ease(aL, 'z', -1.3); }      // leading with the elbow
  const near = !down && sim.players.some(o => o.team !== p.team && (o.aim?.v === p || o.act?.kind === 'dive' && Math.hypot(chars[o.id].cur.x - c.cur.x, chars[o.id].cur.z - c.cur.z) < 3.5));
  loose(c, dt, { down, ready, near, hit, S, run });
  c.tag.visible = !!c.name && !!app.net; if (c.tag.visible) c.tag.position.set(c.root.position.x, 2.85, c.root.position.z);
  c.tell.visible = p.tell > 0 || ready; if (c.tell.visible) c.tell.position.set(c.root.position.x, 2.9, c.root.position.z);
  c.root.visible = !(p.inv > 0 && !down && Math.sin(app.time * 38) > 0.35);   // blinking means you can't be hit
}
