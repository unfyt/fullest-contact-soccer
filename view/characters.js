// The ball and the four players: models, animation, ragdolls and flying hats.
import { BALL_R } from '../sim.js';
import { ITEMS } from '../sim/items.js';
import { DIVE, KICK, partyOf } from '../sim/rules.js';
import { T, TEAM, app, rand, sim } from './setup.js';
import { canvasTex, fuse, mesh, scene, tint } from './scene.js';
import { KIT } from './items.js';
import { burst } from './particles.js';

export const ballMesh = (() => {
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

// ---------- What a player can look like ----------
// Saved as a position in each list, so add to the end. A style builds onto the head, centred on it.
export const SKINS = [0xd99b6c, 0x7a4a30, 0xf2c29b, 0xb87a50, 0x4f3020, 0xffdcc0], TINTS = [0x3a2418, 0xfff4dc, 0xc4482a, 0x16204f, 0xe8b93a, 0xb06bff, 0x3fb6a8, 0xff6fa8];
const ball = (r, d = 1) => new T.IcosahedronGeometry(r, d), cone = (r, h) => new T.ConeGeometry(r, h, 4);
export const STYLES = {
  band: { name: 'Headband', build(g, c) { mesh(ball(0.34), c, 0, 0.1, -0.07, g); mesh(new T.CylinderGeometry(0.375, 0.385, 0.1, 8), 0xf0653f, 0, 0.17, 0, g); } },
  mohawk: { name: 'Mohawk', build(g, c) { for (let k = 0; k < 4; k++) mesh(cone(0.1, 0.32), c, 0, 0.42 - Math.abs(k - 1) * 0.06, 0.2 - k * 0.14, g); } },
  bun: { name: 'Bun', build(g, c) { mesh(ball(0.35), c, 0, 0.09, -0.08, g); mesh(ball(0.17, 0), c, 0, 0.45, -0.12, g); } },
  cap: { name: 'Cap', build(g, c) { mesh(new T.CylinderGeometry(0.28, 0.37, 0.22, 7), c, 0, 0.27, 0, g); mesh(new T.BoxGeometry(0.42, 0.05, 0.28), c, 0, 0.2, 0.42, g); } },
  afro: { name: 'Afro', build(g, c) { mesh(ball(0.52), c, 0, 0.26, -0.2, g); } },
  long: { name: 'Long', build(g, c) { mesh(ball(0.37), c, 0, 0.09, -0.08, g); mesh(new T.BoxGeometry(0.62, 0.72, 0.16), c, 0, -0.24, -0.3, g); } },
  spikes: { name: 'Spikes', build(g, c) { mesh(ball(0.34), c, 0, 0.1, -0.07, g); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, r = k ? 0.22 : 0; const m = mesh(cone(0.11, 0.34), c, Math.sin(a) * r, 0.44, Math.cos(a) * r - 0.05, g); m.rotation.set(Math.cos(a) * r * 2, 0, -Math.sin(a) * r * 2); } } },
  buzz: { name: 'Buzz cut', build(g, c) { mesh(ball(0.355), c, 0, 0.055, -0.045, g); } },
  bald: { name: 'Bald', build() { } },
};
const STYLE_IDS = Object.keys(STYLES), BASE = [0, 1, 2, 3].map(i => ({ skin: i, hair: i, tint: i }));      // the bots, and anyone who hasn't chosen
export const faceOk = f => !!f && [[f.skin, SKINS], [f.hair, STYLE_IDS], [f.tint, TINTS]].every(([n, list]) => Number.isInteger(n) && n >= 0 && n < list.length);
export const baseFace = i => BASE[i];
const armG = new T.CylinderGeometry(0.1, 0.08, 0.5, 5), legG = new T.CylinderGeometry(0.12, 0.1, 0.52, 5), hand = ball(0.13, 0), boot = new T.BoxGeometry(0.2, 0.16, 0.34);
// Paint someone, replacing whatever they looked like. Only the plain meshes go: kits and hats are groups, so they stay on
export function restyle(c, f) {
  if (!faceOk(f)) f = BASE[c.p.id]; const key = [f.skin, f.hair, f.tint].join(); if (c.painted === key) return; c.painted = key;
  for (const g of [c.head, c.hair, ...c.arms, ...c.legs]) for (const o of [...g.children]) if (o.isMesh) { o.geometry.dispose(); g.remove(o); }
  const skin = SKINS[f.skin], tint = TINTS[f.tint], brow = tint === 0xfff4dc || STYLE_IDS[f.hair] === 'bald' ? 0x2a1a12 : tint, limb = (g, geo, end, endC, y) => { mesh(geo, skin, 0, -0.26, 0, g); mesh(end, endC, 0, -0.52, y, g); fuse(g); };
  mesh(ball(0.36), skin, 0, 0, 0, c.head);
  for (const s of [-1, 1]) { mesh(new T.BoxGeometry(0.09, 0.14, 0.06), 0x16204f, s * 0.13, 0.02, 0.32, c.head, false); mesh(new T.BoxGeometry(0.15, 0.045, 0.06), brow, s * 0.14, 0.15, 0.32, c.head, false).rotation.z = s * 0.3; }
  STYLES[STYLE_IDS[f.hair]].build(c.hair, tint); fuse(c.head); fuse(c.hair);
  for (const g of c.arms) limb(g, armG, hand, skin, 0); for (const g of c.legs) limb(g, legG, boot, 0x16204f, 0.06);
}
const tagFor = () => { const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true })); s.scale.set(3.6, 0.9, 1); s.renderOrder = 8; s.visible = false; scene.add(s); return s; };
export const setTag = (c, name) => {
  if (c.name === name) return; c.name = name; c.tag.material.map?.dispose(); if (!name) return;
  c.tag.material.map = canvasTex(256, 64, g => { g.font = "38px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText(name, 128, 46, 240); g.fillStyle = c.p.team ? '#ffce1f' : '#a9c1ff'; g.fillText(name, 128, 46, 240); }); c.tag.material.needsUpdate = true;
};
const bangMat = new T.SpriteMaterial({ depthTest: false, transparent: true, map: canvasTex(128, 192, g => { g.font = "150px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#16204f'; g.strokeText('!', 64, 150); g.fillStyle = '#ffce1f'; g.fillText('!', 64, 150); }) });
export const chars = sim.players.map((p, i) => {
  const c = TEAM[p.team], root = new T.Group(), body = new T.Group(); scene.add(root); root.add(body); body.rotation.order = 'YXZ';
  const top = new T.Group(); top.position.y = -0.25; body.add(top);
  mesh(new T.CylinderGeometry(0.36, 0.27, 0.68, 6), c, 0, 0.36, 0, top);
  mesh(new T.BoxGeometry(0.5, 0.24, 0.36), 0xfff4dc, 0, -0.02, 0, top);
  const head = new T.Group(), hat = new T.Group(); hat.name = 'hat'; const hair = new T.Group(); head.position.y = 0.98; top.add(head); head.add(hat); hat.add(hair);
  const limb = (x, y, parent, name) => { const g = new T.Group(); g.name = name; g.position.set(x, y, 0); parent.add(g); return g; }, arms = [-1, 1].map(s => limb(s * 0.42, 0.62, top, 'arm' + s)), legs = [-1, 1].map(s => limb(s * 0.15, -0.3, body, 'leg' + s));
  const kit = Object.entries(KIT).map(([id, k]) => { const parts = [k.worn(head), k.belt?.(top), k.held?.(arms[0])].filter(Boolean); if (k.held) parts.at(-1).position.set(0, -0.58, 0.02); for (const m of parts) m.name = 'kit-' + id; return { id, parts }; });
  const tell = new T.Sprite(bangMat); tell.scale.set(0.9, 1.35, 1); tell.renderOrder = 9; tell.visible = false; scene.add(tell);
  fuse(top);
  const me = { p, root, body, top, head, hat, hair, extra: null, wearing: '', kit, arms, legs, tell, tag: tagFor(), name: '', err: new T.Vector3(), rag: null, hatFly: null, dust: 0, phase: 0, prev: new T.Vector3(), cur: new T.Vector3(), q0: new T.Quaternion(), q1: new T.Quaternion(), face: p.face, up: 1 };
  restyle(me, BASE[i]); return me;
});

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
export function knockHat(c, dx, dz) { if (c.hatFly) return; c.hat.visible = true; scene.attach(c.hat); c.hatFly = { v: new T.Vector3(dx * 5 + rand(-2, 2), 10, dz * 5 + rand(-2, 2)), s: rand(8, 14) }; }
function hatStep(c, dt) {
  const h = c.hatFly; if (!h) return;
  if (c.p.state !== 'down') { c.head.add(c.hat); c.hat.position.set(0, 0, 0); c.hat.quaternion.identity(); c.hat.scale.setScalar(1); c.hatFly = null; return; }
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
export function pose(c) {
  if (c.hatFly) { c.head.add(c.hat); c.hat.position.set(0, 0, 0); c.hat.quaternion.identity(); c.hat.scale.setScalar(1); c.hatFly = null; }
  const t = performance.now() / 1000, breath = Math.sin(t * 2.2) * 0.03; c.rag = null; c.root.visible = c.hat.visible = true; c.root.scale.setScalar(1); c.root.quaternion.identity(); c.root.position.set(STUDIO.x, 0.9, STUDIO.z);
  c.body.rotation.set(0, Math.PI + Math.sin(t * 0.7) * 0.7, 0); c.top.rotation.set(breath, 0, 0); c.head.position.set(0, 0.98, 0); c.head.quaternion.identity(); c.tag.visible = c.tell.visible = false;
  c.arms.forEach((g, i) => g.rotation.set(breath * 2, 0, i ? 0.2 : -0.2)); for (const g of c.legs) g.rotation.set(0, 0, 0); for (const k of c.kit) for (const m of k.parts) m.visible = false;
}

// ---------- Animation ----------
const cursed = (p, id) => sim.twists.some(t => t.id === id && t.team === p.team);      // on their team alone. Shared ones show on the court instead
// Celebrations. x, z and y tip and turn the whole body, lift moves it off the ground. g is seconds in. The names are in sim/rules.js
const PARTIES = {
  fish: g => ({ x: 1.5, z: Math.sin(g * 19) * 0.45, lift: -0.62 + Math.abs(Math.sin(g * 9.5)) * 0.45, limbs(e, [aL, aR], [lL, lR], top) { const w = Math.sin(g * 19) * 0.5; e(aL, 'x', 0.1); e(aR, 'x', 0.1); e(aL, 'z', -0.35 + w * 0.4); e(aR, 'z', 0.35 + w * 0.4); e(lL, 'x', w); e(lR, 'x', w); e(top, 'x', -w * 0.7); } }),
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
  if (down) { flop(c, hit ? 0 : dt); hatStep(c, dt); }
  else {
    if (c.rag) c.rag = null;
    hatStep(c, dt); c.head.position.lerp(tv.set(0, 0.98, 0), k); c.head.quaternion.slerp(tq.identity(), k);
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
    else if (A === 'parry') { ease(aL, 'x', -1.7); ease(aR, 'x', -1.7); ease(aL, 'z', 0.75); ease(aR, 'z', -0.75); ease(c.top, 'x', 0.15); ease(lL, 'x', 0); ease(lR, 'x', 0); ease(lL, 'z', -0.45); ease(lR, 'z', 0.45); c.root.position.y -= 0.08; }
    else if (A === 'slam') { const k2 = 1 - p.act.t / p.act.dur; ease(aL, 'x', -1.5 - k2 * 2.4); ease(aR, 'x', -1.5 - k2 * 2.4); ease(aL, 'z', 0); ease(aR, 'z', 0); ease(c.top, 'x', 0.4 - k2 * 1.3); ease(lL, 'x', 0); ease(lR, 'x', 0); }
    else if (A === 'lariat') { ease(aL, 'x', 0); ease(aR, 'x', 0); ease(aL, 'z', -1.55); ease(aR, 'z', 1.55); ease(c.top, 'x', 0.3); ease(lL, 'x', 1); ease(lR, 'x', -0.9); }
    else if (A === 'cast') { ease(aL, 'x', -2.7); ease(aR, 'x', -0.6); ease(aR, 'z', 0.7); ease(c.top, 'x', -0.2); ease(lL, 'x', 0); ease(lR, 'x', 0); if (dt) burst(c.root.position.x, 2.4, c.root.position.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.14, 0.4); }
    else if (A === 'levitate') { const w = Math.sin(app.time * 9) * 0.12; ease(aL, 'x', -2.2 + w); ease(aR, 'x', -2.2 - w); ease(aL, 'z', -0.35); ease(aR, 'z', 0.35); ease(c.top, 'x', -0.2); ease(lL, 'x', 0); ease(lR, 'x', 0); if (dt) burst(ballMesh.position.x, ballMesh.position.y - 0.3, ballMesh.position.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.15, 0.4); }
    else if (A === 'dive') { ease(aL, 'x', -2.9); ease(aR, 'x', -2.9); ease(aL, 'z', 0); ease(aR, 'z', 0); ease(lL, 'x', 0.3); ease(lR, 'x', 0.1); ease(c.top, 'x', 0); }
    else if (A === 'punch') { const n = p.act.n; ease(aL, 'x', n === 1 ? 0.7 : n ? -2.5 : -1.65); ease(aR, 'x', n === 0 ? 0.7 : n === 2 ? -2.5 : -1.65); ease(aL, 'z', 0.2); ease(aR, 'z', -0.2); ease(c.top, 'y', n === 2 ? 0 : n ? 0.5 : -0.5); ease(lL, 'x', 0.9); ease(lR, 'x', -0.6); ease(c.top, 'x', 0.55); }
    else if (p.state === 'up' && p.charge > KICK.wait) { ease(lR, 'x', 1.7); ease(lL, 'x', -0.3); ease(aL, 'x', -1.4); ease(aR, 'x', 1.3); ease(c.top, 'x', -0.55); c.root.position.x += rand(-0.03, 0.03); }
    else if (p.tell > 0 && S < 0.5) { ease(aL, 'x', ITEMS[p.item]?.ranged ? -1.57 : 1.1); ease(aR, 'x', 1.1); ease(c.top, 'x', -0.35); }
    else {
      const party = sim.phase === 'goal' && app.lastGoal === p.team, limp = p.limp > 0;
      ease(aL, 'x', party ? -2.8 : sw * (0.9 + S * 0.7)); ease(aR, 'x', party ? -2.8 : -sw * (0.9 + S * 0.7)); ease(aL, 'z', -0.25); ease(aR, 'z', 0.25);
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
  if (A === 'drag') { ease(aL, 'x', 1.5); ease(aR, 'x', 1.2); ease(c.top, 'x', 0.55); }
  if (A === 'dive' && p.item === 'luchador') { ease(aL, 'x', -1.2); ease(aL, 'z', -1.3); }      // leading with the elbow
  c.tag.visible = !!c.name && !!app.net; if (c.tag.visible) c.tag.position.set(c.root.position.x, 2.85, c.root.position.z);
  c.tell.visible = p.tell > 0 || ready; if (c.tell.visible) c.tell.position.set(c.root.position.x, 2.9, c.root.position.z);
  c.root.visible = !(p.inv > 0 && !down && Math.sin(app.time * 38) > 0.35);   // blinking means you can't be hit
}
