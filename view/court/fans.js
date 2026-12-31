// The coach's things: the fans who play for him, the sign he holds up, the clipboard's swish and the ring
// where a punt will land. sim/characters/fans.js decides what they do.
import { PITCH } from '../../sim/rules.js';
import { PUNT, SMACK } from '../../sim/characters/coach.js';
import { FAN, NOW } from '../../sim/characters/fans.js';
import { T, TEAM, app, sim } from '../base/setup.js';
import { canvasTex, fuse, jointed, mesh, scene } from '../base/scene.js';
import { burst } from './particles.js';
import { chars } from '../players/characters.js';

const cyl = (a, b, h, n = 6) => new T.CylinderGeometry(a, b, h, n);
const box = (x, y, z) => new T.BoxGeometry(x, y, z);
const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const SKIN = [0xf2c29b, 0x7a4a30];
const SHIRT = [0x8fae5a, 0xb06bff];
const HAIR = [0xe8b93a, 0x3a2418];
// Built like the crowd, not like a player: a cone on two thin legs. A scarf and a foam finger in the team's
// colour, and a drink he won't put down
function build(team, k) {
  const g = new T.Group();
  const C = TEAM[team];
  scene.add(g);
  g.scale.setScalar(1.28);
  g.visible = false;
  const part = (x, y, parent, make) => {
    const m = new T.Group();
    m.position.set(x, y, 0);
    parent.add(m);
    make(m);
    return m;
  };
  const top = part(0, 0, g, (m) => {
    mesh(cyl(0.2, 0.47, 0.86), SHIRT[k], 0, 0.72, 0, m).scale.z = 0.85;
    mesh(cyl(0.23, 0.27, 0.42), SKIN[k], 0, 1.36, 0, m);
    for (const s of [-1, 1]) {
      mesh(box(0.08, 0.12, 0.02), NAVY, s * 0.1, 1.36, 0.25, m);
    }
    mesh(cyl(0.17, 0.27, 0.14), HAIR[k], 0, 1.6, -0.01, m);
    mesh(box(0.42, 0.28, 0.1), HAIR[k], 0, 1.44, -0.21, m);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh(
        box(0.27, 0.16, 0.09),
        i % 2 ? C : CREAM,
        Math.sin(a) * 0.25,
        1.1,
        Math.cos(a) * 0.25,
        m,
      ).rotation.y = a;
    }
    for (let i = 0; i < 4; i++) {
      mesh(box(0.16, 0.13, 0.05), i % 2 ? C : CREAM, -0.14, 1 - i * 0.13, 0.27 + i * 0.045, m).rotation.x =
        -0.3;
    }
  });
  const legs = [-1, 1].map((s) =>
    part(s * 0.15, 0.36, g, (m) => {
      mesh(cyl(0.09, 0.09, 0.34, 5), 0x6a7390, 0, -0.14, 0, m);
      mesh(box(0.15, 0.1, 0.26), NAVY, 0, -0.31, 0.04, m);
    }),
  );
  const arms = [-1, 1].map((s) =>
    part(s * 0.27, 1.02, top, (m) => {
      mesh(cyl(0.1, 0.13, 0.42, 5), SHIRT[k], 0, -0.18, 0, m);
      mesh(box(0.13, 0.13, 0.13), SKIN[k], 0, -0.44, 0, m);
      if (s > 0) {
        mesh(cyl(0.13, 0.1, 0.3), 0xf0453a, 0, -0.46, 0.14, m);
        mesh(cyl(0.135, 0.135, 0.06), 0xfffaf0, 0, -0.33, 0.14, m);
        mesh(box(0.03, 0.24, 0.03), 0xfffaf0, 0.02, -0.22, 0.14, m);
      } else {
        mesh(box(0.26, 0.3, 0.13), C, 0, -0.55, 0.02, m);
        mesh(box(0.1, 0.36, 0.13), C, 0.05, -0.84, 0.02, m);
      }
    }),
  );
  const parts = [top, ...legs, ...arms];
  for (const m of parts) {
    fuse(m);
  }
  jointed(g, parts);
  return { g, top, legs, arms, stride: 0, on: false };
}
const fans = [0, 1].flatMap((team) => [0, 1].map((k) => build(team, k)));
const flat = (geo, color, opacity, y) => {
  const m = mesh(
    geo,
    new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide }),
    0,
    y,
    0,
    scene,
    false,
  );
  m.rotation.order = 'YXZ';
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  return m;
};
// how long he's got left
const clocks = fans.map((f, i) => flat(new T.RingGeometry(0.62, 0.8, 24), TEAM[i >> 1], 0.85, 0.035));
const spot = flat(new T.CircleGeometry(PUNT.wide * 0.8, 12), NAVY, 0.4, 0.03);
const ring = flat(new T.RingGeometry(PUNT.wide - 0.22, PUNT.wide, 12), 0xff2e4d, 0.9, 0.036);
const swish = flat(new T.RingGeometry(1.05, 1.75, 14, 1, 0, 2.2), 0xfffaf0, 0.7, 1.1);
const signs = chars.map(() => {
  const g = new T.Group();
  scene.add(g);
  g.visible = false;
  g.rotation.x = -0.5;
  return g;
});
const paint = new T.MeshBasicMaterial({
  map: canvasTex(320, 170, (c) => {
    c.fillStyle = '#1f8a4c';
    c.fillRect(0, 0, 320, 170);
    c.fillStyle = '#fffaf0';
    c.font = "118px 'Bowlby One',Impact,sans-serif";
    c.textAlign = 'center';
    c.fillText('IN', 160, 128);
  }),
});
for (const g of signs) {
  mesh(box(1.7, 0.95, 0.1), NAVY, 0, 0, -0.06, g, false);
  mesh(new T.PlaneGeometry(1.6, 0.85), paint, 0, 0, 0.01, g, false);
}

export function updateFans(dt) {
  const w = PITCH.w / 2;
  fans.forEach((m, i) => {
    const f = sim.fans.find((f) => f.team * 2 + f.k === i);
    const clock = clocks[i];
    m.g.visible = !!f;
    clock.visible = false;
    if (!f) {
      m.on = false;
      return;
    }
    const p = m.g.position;
    const k = m.on ? Math.min(1, dt * 20) : 1;
    const far = Math.abs(f.x - p.x) + Math.abs(f.z - p.z) > 4;
    p.x += (f.x - p.x) * (far ? 1 : k);
    p.z += (f.z - p.z) * (far ? 1 : k);
    m.on = true; // glides over the host's corrections
    const v = Math.hypot(f.vx, f.vz);
    const over = Math.max(0, 1 - Math.abs(Math.abs(p.x) - w) / 1.4);
    const {
      top,
      legs,
      arms: [l, r],
    } = m;
    m.stride += dt * (3 + v * 2.2);
    const sw = Math.sin(m.stride) * Math.min(1, v / 3);
    const tired = f.now === NOW.home || (f.now === NOW.play && f.t > FAN.lasts - FAN.tired);
    p.y =
      f.now === NOW.flat
        ? Math.max(0.3, 0.4 + 8 * f.t - 11 * f.t * f.t)
        : Math.sin((over * Math.PI) / 2) * 1.5 + Math.abs(sw) * 0.08;
    m.g.rotation.set(0, f.now === NOW.climb ? (-f.sx * Math.PI) / 2 : Math.atan2(f.vx, f.vz), 0);
    legs[0].rotation.x = sw;
    legs[1].rotation.x = -sw;
    l.rotation.set(-2.7 + sw * 0.4, 0, -0.3);
    r.rotation.set(-0.9 + sw * 0.3, 0, 0.35);
    top.rotation.set(0.1, 0, Math.sin(m.stride) * 0.14);
    if (f.now === NOW.climb || over > 0.2) {
      r.rotation.x = -2.6;
      legs[0].rotation.x = -1.2;
    }
    if (sim.phase === 'goal' && f.now === NOW.play) {
      p.y += Math.abs(Math.sin(app.time * 9 + i)) * 0.35;
      l.rotation.x = r.rotation.x = -2.8;
    }
    if (tired && f.now === NOW.play) {
      top.rotation.set(0.75 + Math.sin(app.time * 9) * 0.08, 0, 0);
      l.rotation.set(-0.7, 0, 0);
      r.rotation.set(-0.7, 0, 0);
    }
    if (f.now === NOW.flat) {
      l.rotation.x = r.rotation.x = -2.5;
      const air = p.y > 0.31;
      m.g.rotation.x = air ? -f.t * 9 : -Math.PI / 2;
      if (air && dt && Math.random() < dt * 30) {
        burst(p.x, p.y + 0.8, p.z, 1, [0x5a3320, 0xfffaf0], 2, 0.13, 0.4);
      }
    }
    if (f.now === NOW.play) {
      clock.visible = true;
      clock.position.x = p.x;
      clock.position.z = p.z;
      clock.geometry.setDrawRange(0, Math.max(0, Math.ceil(24 * (1 - f.t / FAN.lasts))) * 6);
    }
  });
  const L = sim.lob;
  spot.visible = ring.visible = !!L;
  if (L) {
    const k = Math.min(1, L.t / PUNT.air);
    for (const m of [spot, ring]) {
      m.position.x = L.x;
      m.position.z = L.z;
    }
    spot.scale.setScalar(0.35 + k * 0.65);
    ring.scale.setScalar(1.6 - k * 0.6);
  }
  const hit = chars.find((c) => c.player.act?.kind === 'smack' && c.player.act.header);
  swish.visible = !!hit;
  if (hit) {
    const k = 1 - hit.player.act.t / SMACK.swing;
    const q = hit.root.position;
    swish.position.x = q.x;
    swish.position.z = q.z;
    swish.rotation.y = hit.player.face + Math.PI - 2.37 + k * 2.4;
    swish.material.opacity = 0.75 * (1 - k * 0.7);
  }
  signs.forEach((g, i) => {
    const c = chars[i];
    g.visible = c.player.act?.kind === 'sub' && c.player.state === 'act';
    if (g.visible) {
      g.position.set(c.root.position.x, 3, c.root.position.z);
    }
  });
}
