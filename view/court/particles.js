// Things that pop up and fade: bits, comic words, shockwaves and the shot trail.
import { T, app, rand } from '../base/setup.js';
import { cam, canvasTex, dummy, mesh, scene, tint } from '../base/scene.js';
import { KIT } from '../players/items.js';

const MAXP = 170;
const parts = Array.from({ length: MAXP }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3(), s: 0 }));
let pi = 0;
const partMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), MAXP);
partMesh.frustumCulled = false;
for (let i = 0; i < MAXP; i++) {
  partMesh.setColorAt(i, tint.set(0xffffff));
}
scene.add(partMesh);
export function burst(x, y, z, n, colors, sp, size, life = 0.7) {
  if (app.lite) {
    n = Math.ceil(n / 2);
  }
  for (let i = 0; i < n; i++) {
    const k = pi++ % MAXP;
    const o = parts[k];
    o.life = life * rand(0.6, 1.2);
    o.s = size * rand(0.6, 1.3);
    o.p.set(x, y, z);
    o.v.set(rand(-1, 1) * sp, rand(0.3, 1.2) * sp, rand(-1, 1) * sp);
    partMesh.setColorAt(k, tint.set(colors[i % colors.length]));
  }
  partMesh.instanceColor.needsUpdate = true;
}
const word = (t, col) => {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      depthTest: false,
      transparent: true,
      map: canvasTex(384, 192, (g) => {
        g.font = "84px 'Bowlby One',Impact,sans-serif";
        g.textAlign = 'center';
        g.translate(192, 120);
        g.rotate(-0.1);
        g.lineWidth = 20;
        g.lineJoin = 'round';
        g.strokeStyle = '#16204f';
        g.strokeText(t, 0, 0, 340);
        g.fillStyle = col;
        g.fillText(t, 0, 0, 340);
      }),
    }),
  );
  s.visible = false;
  s.life = 0;
  s.renderOrder = 9;
  scene.add(s);
  return s;
};
export const words = ['BONK', 'OOF', 'WHAM', 'SPLAT'].map((t, i) => word(t, i % 2 ? '#fff4dc' : '#ffce1f'));
export const special = {
  head: word('HEADSHOT', '#ff5c74'),
  body: word('GUT SHOT', '#ffce1f'),
  leg: word('MY LEG', '#7fe0d2'),
  empty: word('EMPTY', '#fff4dc'),
  tackle: word('WIPEOUT', '#ffce1f'),
  ko: word('K.O.', '#ff5c74'),
  throw: word('YEETED', '#ff8f6b'),
  lariat: word('LARIAT', '#ffce1f'),
  reversal: word('SLAMMED', '#ff5c74'),
  reverse: word('REVERSED', '#7fe0d2'),
  dodgeball: word('DODGEBALL', '#ff8f6b'),
  block: word('CLANG', '#fff4dc'),
  bowled: word('STRIKE', '#ffce1f'),
  dragged: word('DRAGGED', '#ff8f6b'),
  lasso: word('HOWDY', '#ffce1f'),
  blink: word('BEHIND YOU', '#d5a8ff'),
  quake: word('ELBOW', '#ff5c74'),
  escape: word('NOPE', '#7fe0d2'),
  slap: word('TOO HARD', '#ff8f6b'),
  swap: word('SWITCH', '#d5a8ff'),
  fling: word('ALAKAZAM', '#d5a8ff'),
  fizzle: word('PFFT', '#fff4dc'),
  delivered: word('DELIVERED', '#ffce1f'),
  trip: word('WHOOPS', '#7fe0d2'),
  slip: word('PEELED', '#ffce1f'),
  wet: word('WET FLOOR', '#7fe0d2'),
  woof: word('WOOF', '#fff4dc'),
  fetch: word('FETCH', '#fff4dc'),
  barge: word('EXCUSE ME', '#ffce1f'),
  lap: word('TAKE A LAP', '#ff5c74'),
  bonk: word('BONK', '#ffce1f'),
  smack: word('SMACK', '#ffce1f'),
  sorry: word('SORRY', '#fff4dc'),
  punt: word('PUNT', '#ffce1f'),
  dizzy: word('DIZZY', '#7fe0d2'),
  yeehaw: word('YEEHAW', '#ffce1f'),
  fumble: word('BUTTERFINGERS', '#7fe0d2'),
  ole: word('OLÉ', '#7fe0d2'),
  cannon: word('FLATTENED', '#ff8f6b'),
  haymaker: word('HAYMAKER', '#ffce1f'),
  miss: word('MISS', '#fff4dc'),
  call: word('HEY', '#8fb0ff'),
  header: word('HEADER', '#8fb0ff'),
};
export const pickupWords = Object.fromEntries(
  Object.entries(KIT).map(([id, k]) => [id, word(k.word, '#ffce1f')]),
);
export const say = (s, x, z) => {
  s.position.set(x, 2.6, z);
  s.life = 0.75;
  s.visible = true;
};

// Your combo, kept as crayon tally marks beside the fight: one, two, and a red line through them for the
// finisher
const crayon = (w, h, col) =>
  canvasTex(w, h, (g) => {
    const long = Math.max(w, h);
    const n = 7;
    g.lineCap = g.lineJoin = 'round';
    for (const [c, k] of [
      ['#16204f', 34],
      [col, 17],
    ]) {
      g.strokeStyle = c;
      g.lineWidth = k;
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const u = 20 + ((long - 40) * i) / n;
        const v = 24 + Math.sin(i * 2.4) * 3.5;
        g[i ? 'lineTo' : 'moveTo'](w > h ? u : v, w > h ? v : u);
      }
      g.stroke();
    }
  });
const chalk = crayon(48, 192, '#fff4dc');
const slash = crayon(320, 48, '#ff5c74');
const TALLY = 0.75;
const marks = [0, 1, 2].map((i) => {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      depthTest: false,
      transparent: true,
      map: i < 2 ? chalk : slash,
      rotation: i < 2 ? [-0.06, 0.05][i] : 0.42,
    }),
  );
  s.center.set(...(i < 2 ? [0.5, 1] : [0, 0.5]));
  s.visible = false;
  s.renderOrder = 9 + i;
  scene.add(s);
  return s;
});
const count = { n: 0, life: 0, age: 0, at: new T.Vector3(), side: 1 };
const right = new T.Vector3();
const up = new T.Vector3();
export const counting = () => count.life > 0;
// on the other side if there's no room
export function tally(n, x, z) {
  if (n === 1 || !counting()) {
    count.at.set(x, 1.9, z);
    right.copy(count.at).project(cam);
    count.side = right.x > 0.4 ? -1 : 1;
  }
  count.n = n;
  count.age = 0;
  count.life = n > 2 ? 1 : TALLY;
}
function updateTally(raw) {
  const on = counting();
  if (on) {
    count.life -= raw;
    count.age += raw;
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    up.setFromMatrixColumn(cam.matrixWorld, 1);
  }
  marks.forEach((s, i) => {
    s.visible = on && i < count.n;
    if (!s.visible) {
      return;
    }
    const k = i === count.n - 1 ? Math.min(1, 0.15 + count.age / 0.07) : 1; // the newest one is drawn on
    s.position
      .copy(count.at)
      .addScaledVector(right, count.side * 1.65 + [-0.25, 0.3, -0.85][i])
      .addScaledVector(up, [1.25, 1.2, 0.2][i]);
    if (i < 2) {
      s.scale.set(0.33, 1.3 * k, 1);
    } else {
      s.scale.set(1.9 * k, 0.33, 1);
    }
    s.material.opacity = Math.min(1, count.life * 6);
  });
}

const beam = mesh(
  new T.BoxGeometry(0.16, 0.16, 1),
  new T.MeshBasicMaterial({ color: 0xfff1a0, transparent: true }),
  0,
  0,
  0,
  scene,
  false,
);
beam.life = 0;
beam.visible = false;
export const line = (m, a, b) => {
  m.position.copy(a).lerp(b, 0.5);
  m.lookAt(b);
  m.scale.z = a.distanceTo(b);
};
export const trail = (from, to) => {
  line(beam, from, to);
  beam.life = 0.16;
};
const waves = Array.from({ length: 5 }, () => {
  const m = mesh(
    new T.RingGeometry(0.72, 1, 28),
    new T.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, depthWrite: false }),
    0,
    0.05,
    0,
    scene,
    false,
  );
  m.rotation.x = -Math.PI / 2;
  m.life = 0;
  m.visible = false;
  return m;
});
let wv = 0;
export const wave = (x, z, size) => {
  const m = waves[wv++ % 5];
  m.position.set(x, 0.05, z);
  m.life = 0.35;
  m.size = size;
  m.visible = true;
};

export function updateParticles(dt, raw) {
  updateTally(raw);
  beam.visible = beam.life > 0;
  if (beam.visible) {
    beam.life -= raw;
    beam.material.opacity = beam.life / 0.16;
  }
  for (const m of waves) {
    if (m.visible) {
      m.life -= raw;
      const q = 1 - m.life / 0.35;
      m.scale.setScalar(0.4 + m.size * (1 - (1 - q) * (1 - q)));
      m.material.opacity = 1 - q;
      m.visible = m.life > 0;
    }
  }

  let used = 0;
  for (let i = 0; i < MAXP; i++) {
    if (parts[i].life > 0) {
      used = i + 1;
    }
  }
  partMesh.count = used;
  partMesh.visible = used > 0;
  for (let i = 0; i < used; i++) {
    const o = parts[i];
    if (o.life > 0) {
      o.life -= dt;
      o.v.y -= 16 * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.06) {
        o.p.y = 0.06;
        o.v.multiplyScalar(0.7);
        o.v.y = 0;
      }
    }
    dummy.position.copy(o.p);
    dummy.rotation.set(o.life * 9, i, o.life * 7);
    dummy.scale.setScalar(o.life > 0 ? o.s * Math.min(1, o.life * 4) : 0.0001);
    dummy.updateMatrix();
    partMesh.setMatrixAt(i, dummy.matrix);
  }
  if (used) {
    partMesh.instanceMatrix.needsUpdate = true;
  }
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  for (const s of [...words, ...Object.values(special), ...Object.values(pickupWords)]) {
    if (s.visible) {
      s.life -= raw;
      const k = Math.min(1, (0.75 - s.life) * 9);
      s.scale.set(3.6 * k, 1.8 * k, 1);
      s.position.y += raw * 1.2;
      s.material.opacity = Math.min(1, s.life * 5);
      s.visible = s.life > 0;
    }
  }
}
