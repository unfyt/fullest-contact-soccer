// Things on the court that show what's going on: your ring, aiming lasers, shots in flight and dropped items.
import { HP, KICK, SECOND_WIND } from '../../sim/rules.js';
import { T, app, calm, fx, sim } from '../base/setup.js';
import { cam, mesh, scene } from '../base/scene.js';
import { SPIN, eligible } from '../../sim/items.js';
import { ITEMS, ITEM_IDS } from '../../sim/items.js';
import { CRATE, KIT, cards } from '../players/items.js';
import { tone } from '../feel/sound.js';
import { ballMesh } from '../players/ball.js';
import { chars } from '../players/characters.js';
import { burst, line } from './particles.js';

// Your ring is also your breath: it empties as you sprint
const SEGS = 48;
const ring = mesh(
  new T.RingGeometry(0.62, 0.8, SEGS),
  new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  0,
  0.03,
  0,
  scene,
  false,
);
ring.rotation.x = -Math.PI / 2;
const track = mesh(
  new T.RingGeometry(0.62, 0.8, 24),
  new T.MeshBasicMaterial({ color: 0x16204f, transparent: true, opacity: 0.35, depthWrite: false }),
  0,
  0.025,
  0,
  scene,
  false,
);
track.rotation.x = -Math.PI / 2;
// Told no: the breath you're short of turns red and the ring shakes once. Asking again keeps it lit without
// starting it over
const lack = mesh(
  new T.RingGeometry(0.58, 0.86, SEGS),
  new T.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, depthWrite: false }),
  0,
  0.04,
  0,
  scene,
  false,
);
lack.rotation.x = -Math.PI / 2;
lack.visible = false;
lack.name = 'lack';
const edge = mesh(
  new T.RingGeometry(0.5, 0.94, SEGS),
  new T.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, depthWrite: false }),
  0,
  0.035,
  0,
  scene,
  false,
);
edge.rotation.x = -Math.PI / 2;
edge.visible = false; // red alone gets lost on the clay
// where the ring starts to fill, so the part you run short of is in front of your feet, not behind you
const START = 2.8;
// need: the breath it would have taken. A dodge, unless it says otherwise
let no = 0;
let forDodge = 0;
let need = 0;
export function refuse(n) {
  need = n;
  forDodge = 0.5;
  no = no > 0.15 ? Math.max(no, 0.35) : 0.5;
}
function updateLack(p, dt) {
  const tired = p.spent && fx.push;
  no = Math.max(0, no - dt);
  forDodge = Math.max(0, forDodge - dt);
  // still pushing for a sprint
  if (tired) {
    no = no > 0 ? Math.max(no, 0.2) : 0.5;
  }
  const from = Math.ceil(p.wind * SEGS);
  const to = Math.ceil(Math.max(forDodge ? need || sim.needs(p) : 0, p.spent ? SECOND_WIND : 0) * SEGS);
  edge.visible = lack.visible = ring.visible && no > 0 && to > from;
  if (!lack.visible) {
    return;
  }
  for (const m of [lack, edge]) {
    m.geometry.setDrawRange(from * 6, (to - from) * 6);
    m.material.opacity = Math.min(1, no * 6);
    m.rotation.z = ring.rotation.z;
  }
  const x = calm ? 0 : Math.sin(no * 42) * 0.43 * Math.max(0, no - 0.2);
  for (const m of [ring, track, pointer]) {
    m.position.x += x;
  }
  for (const m of [lack, edge]) {
    m.position.x = ring.position.x;
    m.position.z = ring.position.z;
    m.scale.copy(ring.scale);
  }
}
const pointer = mesh(new T.CircleGeometry(0.28, 3), ring.material, 0, 0.03, 0, scene, false);

// Where a held kick will go: white for the way you're pointing, yellow once it has found your teammate or the
// goal, red for a cannon
const flat = new T.Shape(
  [
    [-0.13, 0],
    [0.13, 0],
    [0.13, 0.72],
    [0.36, 0.72],
    [0, 1],
    [-0.36, 0.72],
    [-0.13, 0.72],
  ].map(([x, y]) => new T.Vector2(x, y)),
);
const arrow = mesh(
  new T.ShapeGeometry(flat),
  new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    side: T.DoubleSide,
  }),
  0,
  0.05,
  0,
  scene,
  false,
);
arrow.rotation.order = 'YXZ';
arrow.visible = false;
function updateArrow(p, at) {
  arrow.visible = app.playing && p.charge > KICK.wait * 0.6;
  if (!arrow.visible) {
    return;
  }
  const L = sim.lineUp(p);
  const way = Math.atan2(L.dx, L.dz);
  const long = 2.2 + L.k * 2.6;
  arrow.position.set(at.x + L.dx, 0.05, at.z + L.dz);
  arrow.rotation.set(Math.PI / 2, way, 0);
  arrow.scale.set(1.2 + L.k * 0.5, long, 1);
  arrow.material.color.set(L.full ? 0xff2e4d : L.mate || L.goal ? 0xffce1f : 0xffffff);
}

const drops = Array.from({ length: 4 }, () => {
  const g = new T.Group();
  scene.add(g);
  g.visible = false;
  const top = new T.Group();
  g.add(top);
  top.scale.setScalar(1.35);
  const kinds = Object.entries(KIT).map(([id, k]) => {
    const m = new T.Group();
    top.add(m);
    k.worn(m);
    const h = k.held?.(m);
    if (h) {
      h.position.set(0.1, -0.15, 0.2);
      h.rotation.set(0, 0.4, 1.3);
    }
    return { id, m };
  });
  for (const [id, make] of Object.entries(CRATE)) {
    const m = new T.Group();
    top.add(m);
    make(m);
    kinds.push({ id, m });
  }
  const halo = mesh(
    new T.RingGeometry(0.75, 1, 20),
    new T.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.8, depthWrite: false }),
    0,
    0.04,
    0,
    g,
    false,
  );
  halo.rotation.x = -Math.PI / 2;
  return { g, top, halo, kinds };
});
// Health, shown over anyone who's missing some
const plain = (color) => new T.SpriteMaterial({ color, depthTest: false, transparent: true, fog: false });
const barBack = plain(0x16204f);
const bars = chars.map(() => {
  const back = new T.Sprite(barBack);
  const fill = new T.Sprite(plain(0xffffff));
  back.scale.set(1.36, 0.24, 1);
  back.renderOrder = 6;
  fill.renderOrder = 7;
  scene.add(back, fill);
  return { back, fill };
});
function updateBars() {
  chars.forEach((c, i) => {
    const { back, fill } = bars[i];
    const k = c.player.hp / HP;
    back.visible = fill.visible = k < 0.999 && !c.player.roll;
    if (!back.visible) {
      return;
    }
    back.position.set(c.root.position.x, c.root.position.y + 1.55, c.root.position.z);
    fill.position.copy(back.position);
    const w = Math.max(0.001, 1.24 * k);
    fill.scale.set(w, 0.14, 1);
    fill.center.set(0.62 / w, 0.5);
    fill.material.color.set(k > 0.6 ? 0x7fe0a0 : k > 0.3 ? 0xffce1f : 0xff2e4d);
  });
}
// The reel over your head: everyone the crate could have held slides past, and slows to a stop on the one you
// got
const CARDS = Object.fromEntries(ITEM_IDS.map((id) => [id, cards[id](ITEMS[id].rare)]));
const ALL = ITEM_IDS.map((id) => CARDS[id]);
const SLOTS = [-1, 0, 1];
const TURNS = 14;
const reels = chars.map((c, i) => {
  let n = i;
  const slots = SLOTS.map(() => {
    const s = new T.Sprite(
      new T.SpriteMaterial({ map: ALL[n++ % ALL.length], depthTest: false, transparent: true, fog: false }),
    );
    s.visible = false;
    s.renderOrder = 10;
    scene.add(s);
    return s;
  });
  return { slots, at: 0 };
});
const across = new T.Vector3();
function updateReels() {
  chars.forEach((c, i) => {
    const { slots } = reels[i];
    const p = c.player;
    const on = p.roll > 0;
    for (const s of slots) {
      s.visible = on;
    }
    if (!on) {
      return;
    }
    // the last third of a second shows the winner
    const list = eligible(p.gold);
    const t = Math.min(1, (SPIN - p.roll) / (SPIN - 0.35));
    const left = TURNS * (1 - t) ** 2.4;
    const here = Math.round(left);
    const slide = left - here;
    if (here !== reels[i].at) {
      reels[i].at = here;
      if (i === app.meId && app.playing) {
        tone(here ? 700 : 1300, here ? 600 : 1300, here ? 0.04 : 0.15, 0.1, 'square');
      }
    }
    across.setFromMatrixColumn(cam.matrixWorld, 0);
    const win = list.indexOf(ITEM_IDS[p.prize]);
    slots.forEach((s, k) => {
      const off = SLOTS[k] - slide;
      const mid = Math.max(0, 1 - Math.abs(off));
      const size = (0.75 + mid * 0.6) * (left ? 1 : 1 + Math.sin(app.time * 16) * 0.06);
      s.material.map =
        CARDS[list[(((win - here + SLOTS[k]) % list.length) + list.length * TURNS) % list.length]];
      s.material.opacity = left ? 0.35 + mid * 0.65 : k === 1 ? 1 : 0.2;
      s.scale.set(size, size, 1);
      s.position.copy(c.root.position).addScaledVector(across, off * 1.15);
      s.position.y += 2.1;
    });
  });
}
const ropes = chars.map(() => {
  const m = mesh(new T.BoxGeometry(0.07, 0.07, 1), 0xd9a860, 0, 0, 0, scene, false);
  m.visible = false;
  return m;
});
function updateRopes() {
  chars.forEach((c, i) => {
    const A = c.player.act;
    const v = A?.kind === 'drag' && [...A.hits][0];
    const spin = A?.kind === 'rodeo';
    ropes[i].visible = !!v || spin;
    if (spin) {
      const a = c.root.position;
      line(ropes[i], tv.set(a.x, a.y + 1.35, a.z), aimPt.copy(ballMesh.position));
    }
    if (v) {
      const a = c.root.position;
      const b = chars[v.id].root.position;
      line(ropes[i], tv.set(a.x, a.y + 0.35, a.z), aimPt.set(b.x, b.y - 0.1, b.z));
    }
  });
}
const RED = new T.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, opacity: 0.75, depthWrite: false });
export const lasers = chars.map(() => {
  const m = mesh(new T.BoxGeometry(0.05, 0.05, 1), RED, 0, 0, 0, scene, false);
  m.visible = false;
  return m;
});
const mark = mesh(
  new T.RingGeometry(0.75, 0.95, 20),
  new T.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, depthWrite: false }),
  0,
  0.04,
  0,
  scene,
  false,
);
mark.rotation.x = -Math.PI / 2;
const pellets = Array.from({ length: 14 }, () => {
  const m = mesh(
    new T.BoxGeometry(0.16, 0.16, 0.8),
    new T.MeshBasicMaterial({ color: 0xffe36b }),
    0,
    0,
    0,
    scene,
    false,
  );
  m.visible = false;
  return m;
});

const tv = new T.Vector3();
const aimPt = new T.Vector3();
const spot = mesh(
  new T.RingGeometry(0.95, 1.3, 28),
  new T.MeshBasicMaterial({ color: 0xffce1f, transparent: true, opacity: 0.9, depthWrite: false }),
  0,
  0.045,
  0,
  scene,
  false,
);
spot.rotation.x = -Math.PI / 2;
spot.visible = false; // where a lesson wants you to go
export function updateMarkers(dt) {
  const goal = app.lesson?.spot;
  spot.visible = !!goal;
  if (goal) {
    spot.position.set(goal.x, 0.045, goal.z);
    spot.scale.setScalar(1 + Math.sin(app.time * 6) * 0.1);
  }
  updateBars();
  updateReels();
  updateRopes();
  const me = chars[app.meId];
  const pm = me.player;
  pellets.forEach((m, i) => {
    const s = sim.shots[i];
    m.visible = !!s;
    if (s) {
      m.position.set(s.x, s.y, s.z);
      m.rotation.y = Math.atan2(s.dx, s.dz);
    }
  });
  ring.visible = app.playing && pm.state !== 'down';
  pointer.visible = track.visible = ring.visible;
  ring.material.color.set(
    pm.spent && pm.wind > SECOND_WIND ? 0xff2e4d : pm.sprint > 0.5 ? 0xffce1f : 0xffffff,
  );
  const right = cam.matrixWorld.elements;
  // the same way round on your screen from either end
  ring.rotation.z = START + Math.atan2(-right[2], right[0]);
  ring.geometry.setDrawRange(0, Math.ceil(pm.wind * SEGS) * 6);
  ring.position.set(me.root.position.x, 0.03, me.root.position.z);
  ring.scale.setScalar(1 + pm.sprint * 0.3);
  track.position.set(ring.position.x, 0.025, ring.position.z);
  track.scale.copy(ring.scale);
  pointer.position.set(
    ring.position.x + Math.sin(me.face) * (1.15 + pm.sprint * 0.8),
    0.035,
    ring.position.z + Math.cos(me.face) * (1.15 + pm.sprint * 0.8),
  );
  pointer.rotation.set(-Math.PI / 2, 0, me.face - Math.PI / 2);
  updateLack(pm, dt);
  updateArrow(pm, me.root.position);
  if (arrow.visible) {
    pointer.visible = false;
  }
  if (sim.hot && dt) {
    burst(
      ballMesh.position.x,
      ballMesh.position.y,
      ballMesh.position.z,
      2,
      [0xffce1f, 0xf0653f],
      1,
      0.26,
      0.35,
    );
  }
  mark.visible = false;
  chars.forEach((c, i) => {
    // everyone can see who is being aimed at
    const A = c.player.aim;
    const m = lasers[i];
    m.visible = !!A?.v;
    if (!m.visible) {
      return;
    }
    const t = chars[A.v.id].root.position;
    const dx = Math.sin(c.player.face);
    const dz = Math.cos(c.player.face);
    line(
      m,
      tv.set(c.root.position.x + dx * 0.9 + dz * -0.4, 1.25, c.root.position.z + dz * 0.9 + dx * 0.4),
      aimPt.set(t.x - dz * A.u, t.y - 0.9 + A.h, t.z + dx * A.u),
    );
    mark.visible = true;
    mark.position.set(t.x, 0.04, t.z);
    mark.scale.setScalar(1 + Math.sin(app.time * 14) * 0.12);
  });
  // who a magician's spell is about to land on: yours, or you
  const trick =
    (pm.act?.kind === 'cast' && [...pm.act.hits][0]) ||
    (chars.find((c) => c.player.act?.kind === 'cast' && c.player.act.hits.has(pm)) && pm);
  if (trick && !mark.visible) {
    const t = chars[trick.id].root.position;
    mark.visible = true;
    mark.position.set(t.x, 0.04, t.z);
    mark.scale.setScalar(1.6 - Math.sin(app.time * 20) * 0.3);
  }
  drops.forEach((d, i) => {
    const o = sim.items[i];
    d.g.visible = !!o;
    if (!o) {
      return;
    }
    for (const k of d.kinds) {
      k.m.visible = k.id === o.kind;
    }
    const sky = o.sy > 5;
    const k = Math.min(1, o.t / (sky ? 0.9 : 0.6));
    const y = sky ? 14 * (1 - k * k) : Math.sin(k * Math.PI) * 2.2 + o.sy * (1 - k);
    d.g.position.set(o.sx + (o.x - o.sx) * k, 0, o.sz + (o.z - o.sz) * k);
    d.top.position.y = 0.75 + y + (k === 1 ? Math.sin(app.time * 4 + i) * 0.12 : 0);
    d.top.rotation.y = app.time * (k < 1 ? 9 : 2);
    d.halo.visible = !CRATE[o.kind];
    d.halo.scale.setScalar(1 + Math.sin(app.time * 6) * 0.12);
    d.g.visible = o.t < 12.5 || Math.sin(app.time * 24) > 0;
  });
}
