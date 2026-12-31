// The places you can play, and who came to watch. Only for looks: nothing here changes how the game plays.
// Every match picks one at random, and online the host picks for everyone. To add one: an entry at the end of
// PLACES. On a phone held upright you mostly see the floor, so give it a floor of its own, in tones close to
// the court so players and the ball stand out.
import { PITCH } from '../../sim.js';
import { T, app, calm, fx, rand, sim } from '../base/setup.js';
import { canvasTex, dummy, fuse, mesh, scene, tint } from '../base/scene.js';

const { w: W, l: L, goalW, goalH, goalD } = PITCH;
const box = (x, y, z) => new T.BoxGeometry(x, y, z);
const cone = (a, b, h, n, open) => new T.CylinderGeometry(a, b, h, n, 1, open);
const SHIRTS = [0x2748e0, 0xffce1f, 0xfff4dc, 0xf0653f];
const SKIN = [0xf2c29b, 0x8d5a3b, 0xd99b6c, 0x5b3a29];
const HAIR = [0x3a2418, 0xc4482a, 0x16204f, 0xe8c860];

// ---------- Things to put around it ----------
const terrace = (g, sit, rows, tones, full, wider = 0) => {
  // wider: each row behind the goals is longer than the one in front
  for (let r = 0; r < rows; r++) {
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 2.6 + r * 1.5);
      const z = s * (L / 2 + 4.6 + r * 1.5);
      const h = 0.9 + r * 0.9;
      mesh(box(1.5, h, L), tones[r % 2], x, h / 2, 0, g, false);
      mesh(box(W + wider * r * 2, h, 1.5), tones[r % 2], 0, h / 2, z, g, false);
      for (let i = 0; i < 24; i++) {
        if (Math.random() < full) {
          sit(x, h, -L / 2 + 1 + i * 1.38);
        }
      }
      for (let i = 0; i < 16; i++) {
        if (Math.random() < full) {
          sit(-W / 2 + 1 + i * 1.33, h, z);
        }
      }
    }
  }
};
const tree = (g, x, z, k) => {
  mesh(cone(0.2 * k, 0.28 * k, 1.6 * k, 5), 0x7a4a2c, x, 0.8 * k, z, g);
  [
    [1.9, 2.1, 2.3],
    [1.5, 1.8, 3.6],
    [0.95, 1.5, 4.8],
  ].forEach(([r, h, y], i) => {
    mesh(cone(0.05, r * k, h * k, 6), [0x2f7a4d, 0x37895a, 0x419a66][i], x, y * k, z, g).rotation.y = i + x;
  });
};
const car = (g, x, z, yaw, tone) => {
  const c = new T.Group();
  mesh(box(1.9, 0.75, 4), tone, 0, 0.75, 0, c);
  const top = mesh(cone(0.95, 1.28, 0.75, 4), 0xfff4dc, 0, 1.5, 0.1, c);
  top.rotation.y = Math.PI / 4;
  top.scale.z = 1.35;
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      mesh(cone(0.38, 0.38, 0.3, 6), 0x16204f, s * 0.9, 0.38, t * 1.3, c).rotation.z = Math.PI / 2;
    }
    mesh(box(0.4, 0.22, 0.06), 0xffe36b, s * 0.6, 0.85, 2.02, c);
  }
  c.position.set(x, 0, z);
  c.rotation.y = yaw;
  c.updateMatrix();
  for (const o of [...c.children]) {
    o.updateMatrix();
    o.matrix.premultiply(c.matrix);
    o.matrix.decompose(o.position, o.quaternion, o.scale);
    g.add(o);
  }
};
const sign = (g, w, h, draw, x, y, z) => {
  mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshLambertMaterial({ map: canvasTex(512, Math.round((512 * h) / w), draw), side: T.DoubleSide }),
    x,
    y,
    z,
    g,
    false,
  );
};
const city = (g, tones) => {
  const n = 100;
  const m = new T.InstancedMesh(box(1, 1, 1), new T.MeshLambertMaterial(), n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = rand(42, 64);
    const h = rand(5, 20);
    dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    dummy.scale.set(rand(5, 9), h, rand(5, 9));
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    m.setColorAt(i, tint.set(tones[i % tones.length]));
  }
  dummy.scale.set(1, 1, 1);
  m.frustumCulled = false;
  g.add(m);
};
// Floors: big flat shapes, close to the court's own colour, so players and the ball always stand out
const blot = (g, x, y, r, tone, n = 7, k = 1.4) => {
  g.fillStyle = tone;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const q = r * (0.8 + Math.abs(Math.sin(i * 5 + x)) * 0.4);
    g.lineTo(x + Math.cos(a) * q * k, y + Math.sin(a) * q);
  }
  g.fill();
};
const slabs = (g, tone, size) => {
  g.strokeStyle = tone;
  g.lineWidth = 0.07;
  g.beginPath();
  for (let x = -11; x <= 11; x += size) {
    g.moveTo(x, -17);
    g.lineTo(x, 17);
  }
  for (let y = -17; y <= 17; y += size) {
    g.moveTo(-11, y);
    g.lineTo(11, y);
  }
  g.stroke();
};
const TEE = [
  [-0.33, 0],
  [0.33, 0],
  [0.64, -0.12],
  [1, -0.72],
  [0.72, -0.86],
  [0.6, -0.6],
  [0.66, -1.3],
  [-0.66, -1.3],
  [-0.6, -0.6],
  [-0.72, -0.86],
  [-1, -0.72],
  [-0.64, -0.12],
];

const PLACES = {
  // Somebody's washing is out
  street: {
    name: 'WASHING DAY',
    sky: 0x8fd6ea,
    ground: 0x3aa7a0,
    court: ['#f47650', '#f0653f'],
    ads: ['NO REFS', 'PLAY ON', 'SHOVE FIRST', 'WALK IT OFF'],
    floor(g) {
      slabs(g, '#e25c37', 5.5);
      blot(g, -6, 8, 1.7, '#e6613b', 5);
      blot(g, 7, -4, 1.3, '#e6613b', 6);
      g.strokeStyle = '#f9a07f';
      g.lineWidth = 0.09;
      for (let i = 0; i < 6; i++) {
        g.strokeRect(6.2 + (i % 3 === 2 ? -0.5 : 0), 4 + i * 1.02, 1, 1);
      }
    },
    build(g, sit, dog) {
      terrace(g, sit, 3, [0x2c8f8a, 0x319c96], 0.78);
      city(g, [0xfff4dc, 0xf7b59a, 0x5f8fd8, 0xffdf7a]);
      const tee = new T.ShapeGeometry(new T.Shape(TEE.map((p) => new T.Vector2(...p))));
      const back = tee.clone().rotateY(Math.PI);
      for (const s of [-1, 1]) {
        const z = s * (L / 2 + 9.2);
        for (const t of [-1, 1]) {
          mesh(cone(0.14, 0.18, 7.5, 5), 0x16204f, t * 11, 3.75, z, g);
        }
        const line = mesh(cone(0.035, 0.035, 22, 4), 0xfff4dc, 0, 7.2, z, g, false);
        line.rotation.z = Math.PI / 2;
        for (let i = 0; i < 9; i++) {
          for (const geo of [tee, back]) {
            const m = mesh(geo, SHIRTS[(i + (s > 0)) % 4], -9 + i * 2.25, 7.2, z, g, false);
            m.scale.setScalar(0.95 + (i % 3) * 0.12);
            m.rotation.y = Math.sin(i * 9) * 0.3;
          }
        }
      }
    },
  },
  // Sunday league: a few parents, and more dogs than parents
  park: {
    name: 'SUNDAY LEAGUE',
    sky: 0xbfe0dc,
    ground: 0x7fb56c,
    court: ['#5da065', '#56975e'],
    ads: ['SUNDAY LEAGUE', 'NO REFS', 'DOGS ON LEADS', 'PLAY ON'],
    floor(g) {
      for (const s of [-1, 1]) {
        blot(g, 0, s * 13.6, 3.6, '#8a8a58', 9, 1.3);
        blot(g, s * 1.2, s * 11, 1.6, '#8a8a58', 7);
      }
      blot(g, 0, 0, 1.9, '#8a8a58', 8, 1.2);
      blot(g, -7.5, 4, 1.1, '#7d9558', 6);
      blot(g, 7, -6, 1.4, '#7d9558', 7);
    },
    build(g, sit, dog) {
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2 + rand(-0.05, 0.05);
        const r = rand(1, 1.5);
        tree(g, Math.cos(a) * 21 * r, Math.sin(a) * 27 * r, rand(1, 1.7));
      }
      for (let i = 0; i < 11; i++) {
        const s = i % 2 ? 1 : -1;
        sit(s * (W / 2 + rand(1.6, 3)), 0, rand(-14, 14));
      }
      for (let i = 0; i < 8; i++) {
        const s = i % 2 ? 1 : -1;
        sit(-9 + i * 2.5 + rand(-0.6, 0.6), 0, s * (L / 2 + rand(4, 5.5)));
      }
      for (let i = 0; i < 9; i++) {
        const s = i % 2 ? 1 : -1;
        if (i < 5) {
          dog(s * (W / 2 + 1.5), rand(-13, 13));
        } else {
          dog(-8 + (i - 5) * 5, s * (L / 2 + 3.6));
        }
      }
      mesh(box(5, 0.05, 3.4), 0xf0653f, 14.2, 0.02, -6, g, false);
      mesh(box(0.8, 0.5, 0.55), 0xfff4dc, 14.4, 0.28, -6.3, g);
      for (const [x, z] of [
        [-14, -3],
        [-14, 5],
        [14, 9],
      ]) {
        mesh(box(0.6, 0.14, 2.6), 0xb0703f, x, 0.55, z, g);
        mesh(box(0.14, 0.6, 2.6), 0xb0703f, x + Math.sign(x) * 0.32, 1, z, g);
      }
    },
  },
  // Behind the supermarket. They'd like you to leave
  cars: {
    name: 'TWO HOURS MAX',
    sky: 0xf7b48f,
    ground: 0x767a96,
    court: ['#a3a3b8', '#9a9ab1'],
    ads: ['2 HOURS MAX', 'NO BALL GAMES', 'PLAY ON', 'RETURN TROLLEYS'],
    floor(g) {
      g.strokeStyle = '#c6c6d6';
      g.lineWidth = 0.16;
      g.beginPath();
      for (const s of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          g.moveTo(s * 11, -17 + i * 3.1);
          g.lineTo(s * 6, -17 + i * 3.1);
        }
      }
      g.stroke();
      g.fillStyle = '#c6c6d6';
      for (const s of [-1, 1]) {
        g.save();
        g.translate(0, s * 8);
        g.scale(1, s);
        g.beginPath();
        for (const [x, y] of [
          [-0.25, 1.6],
          [0.25, 1.6],
          [0.25, -0.4],
          [0.9, -0.4],
          [0, -1.7],
          [-0.9, -0.4],
          [-0.25, -0.4],
        ]) {
          g.lineTo(x, y);
        }
        g.fill();
        g.restore();
      }
      blot(g, -8.3, 6.8, 0.8, '#85859f', 7);
      blot(g, 8.6, -5.3, 1, '#85859f', 6);
    },
    build(g, sit, dog) {
      const paint = [0xf0653f, 0xfff4dc, 0x3aa7a0, 0x5f8fd8, 0xffce1f, 0x16204f];
      for (const s of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          mesh(box(5.2, 0.03, 0.14), 0xfff4dc, s * (W / 2 + 5.4), 0.01, -17 + i * 3.1, g, false);
          if (i % 5 !== 3) {
            car(
              g,
              s * (W / 2 + 5.4 + Math.sin(i * 5) * 0.3),
              -15.4 + i * 3.1,
              (-s * Math.PI) / 2 + Math.sin(i * 3) * 0.06,
              paint[(i * 5 + (s > 0 ? 2 : 0)) % 6],
            );
          }
        }
      }
      for (let i = 0; i < 7; i++) {
        if (i !== 3) {
          car(g, -9.6 + i * 3.2, L / 2 + 7.5, Math.PI + Math.sin(i * 4) * 0.08, paint[(i * 4 + 1) % 6]);
        }
      }
      const z = -L / 2 - 13;
      mesh(box(34, 7, 8), 0xfff4dc, 0, 3.5, z - 4, g);
      mesh(box(34.4, 1.7, 8.4), 0x3aa7a0, 0, 6.6, z - 4, g);
      mesh(box(26, 3, 0.1), 0x8fd6ea, 0, 1.9, z + 0.05, g, false);
      for (let i = -4; i < 5; i++) {
        mesh(box(0.2, 3, 0.2), 0x16204f, i * 3.2, 1.9, z + 0.1, g, false);
      }
      sign(
        g,
        12,
        1.5,
        (d) => {
          d.fillStyle = '#3aa7a0';
          d.fillRect(0, 0, 512, 64);
          d.fillStyle = '#fff4dc';
          d.textAlign = 'center';
          d.font = "52px 'Bowlby One',Impact,sans-serif";
          d.fillText('SUPERMARKET', 256, 51);
        },
        0,
        6.6,
        z + 0.25,
      );
      for (const [x, zz] of [
        [-6, -5.6],
        [-4.6, -5.6],
        [-3.2, -5.6],
        [9, -6.4],
      ]) {
        const q = -L / 2 + zz;
        mesh(box(0.85, 0.5, 1.15), 0xc9cede, x, 0.85, q, g);
        mesh(box(0.7, 0.1, 1), 0x767a96, x, 0.25, q, g);
        mesh(box(0.85, 0.08, 0.08), 0xf0653f, x, 1.2, q + 0.72, g);
      }
      for (const [x, zz] of [
        [-15.5, -17],
        [15.5, -17],
        [-15.5, 17],
        [15.5, 17],
      ]) {
        mesh(cone(0.12, 0.2, 9, 5), 0x16204f, x, 4.5, zz, g);
        mesh(box(1.8, 0.2, 0.6), 0xffe36b, x - Math.sign(x) * 0.8, 9, zz, g);
      }
      for (let i = 0; i < 20; i++) {
        const s = i % 2 ? 1 : -1;
        sit(s * (W / 2 + rand(1.2, 1.9)), 0, rand(-15, 15));
      }
      for (let i = 0; i < 9; i++) {
        sit(-9 + i * 2.2, 0, -L / 2 - rand(4, 7));
      }
      for (let i = 0; i < 6; i++) {
        sit(-8 + i * 3, 0, L / 2 + 4);
      }
      city(g, [0xf7b59a, 0xe88f72, 0xd9785f]);
    },
  },
  // The big one. Nobody came
  big: {
    name: 'SOLD OUT',
    sky: 0x2f3575,
    ground: 0x232a66,
    court: ['#3fae9f', '#39a294'],
    ads: ['SOLD OUT', 'PLEASE CLAP', 'SOLD OUT', 'NO REFS'],
    floor(g) {
      g.fillStyle = '#ffffff12';
      for (let i = 0; i < 4; i += 2) {
        g.fillRect(-11 + i * 5.5, -17, 5.5, 34);
      }
      g.fillStyle = '#36988b';
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          g.beginPath();
          g.arc(s * 11, t * 17, 2.2, 0, 7);
          g.fill();
        }
      }
    },
    build(g, sit, dog) {
      terrace(g, sit, 9, [0x4a52a8, 0x5660bb], 0, 1);
      for (const [x, r, z] of [
        [1, 1, -4],
        [1, 1, -2.6],
        [-1, 2, 6],
        [-1, 5, -9],
        [1, 6, 11],
      ]) {
        sit(x * (W / 2 + 2.6 + r * 1.5), 0.9 + r * 0.9, z);
      }
      for (const [x, r, s] of [
        [-2, 0, -1],
        [6, 3, -1],
        [-7, 6, -1],
        [3, 1, 1],
        [-5, 4, 1],
      ]) {
        sit(x, 0.9 + r * 0.9, s * (L / 2 + 4.6 + r * 1.5));
      }
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          const px = x * 25;
          const pz = z * 31;
          mesh(cone(0.35, 0.6, 20, 5), 0x16204f, px, 10, pz, g);
          const lamp = mesh(box(5, 3, 0.5), 0xfff4dc, px, 21, pz, g);
          lamp.rotation.y = Math.atan2(-px, -pz);
        }
      }
      sign(
        g,
        10,
        4,
        (d) => {
          d.fillStyle = '#16204f';
          d.fillRect(0, 0, 512, 205);
          d.fillStyle = '#ffce1f';
          d.textAlign = 'center';
          d.font = "40px 'Bowlby One',Impact,sans-serif";
          d.fillText('ATTENDANCE', 256, 66);
          d.font = "100px 'Bowlby One',Impact,sans-serif";
          d.fillText('10', 256, 170);
        },
        0,
        12.4,
        -L / 2 - 19,
      );
    },
  },
};

// ---------- The court ----------
// One picture for the floor and one for the boards, painted again when the place changes
const S = 48;
const floor = canvasTex(W * S, L * S, () => {});
const boards = canvasTex(2048, 64, () => {});
const ground = new T.MeshLambertMaterial({ flatShading: true });
function paintCourt({ court, ads, floor: marks }) {
  {
    const g = floor.image.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = court[i % 2];
      g.fillRect(0, (i * L * S) / 10, W * S, (L * S) / 10 + 1);
    }
    g.translate((W * S) / 2, (L * S) / 2);
    g.save();
    g.scale(S, S);
    marks(g);
    g.restore();
    g.strokeStyle = '#fff4dc';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo((-W * S) / 2, 0);
    g.lineTo((W * S) / 2, 0);
    g.moveTo(3.4 * S, 0);
    g.arc(0, 0, 3.4 * S, 0, 7);
    g.stroke();
    for (const s of [-1, 1]) {
      g.fillStyle = s < 0 ? '#ffce1f' : '#2748e0';
      g.beginPath();
      g.arc(0, (s * L * S) / 2, 6 * S, 0, 7);
      g.fill();
      g.stroke();
    }
    g.strokeRect((-W * S) / 2 + 4, (-L * S) / 2 + 4, W * S - 8, L * S - 8);
  }
  const g = boards.image.getContext('2d');
  g.font = "42px 'Bowlby One',Impact,sans-serif";
  g.textAlign = 'center';
  ads.forEach((t, i) => {
    g.fillStyle = i % 2 ? '#16204f' : '#fff4dc';
    g.fillRect(i * 512, 0, 512, 64);
    g.fillStyle = i % 2 ? '#fff4dc' : '#16204f';
    g.fillText(t, i * 512 + 256, 48, 480);
  });
  floor.needsUpdate = boards.needsUpdate = true;
}
let buildEnd;
{
  const m = new T.Mesh(new T.PlaneGeometry(W, L), new T.MeshLambertMaterial({ map: floor }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  scene.add(m);
  const out = mesh(new T.PlaneGeometry(200, 200), ground, 0, -0.03, 0, scene, false);
  out.rotation.x = -Math.PI / 2;
  out.receiveShadow = true;
  const adMat = new T.MeshLambertMaterial({ map: boards });
  const cream = 0xfff4dc;
  const bh = 0.95;
  const board = (x, z, len, yaw, parent = scene) => {
    mesh(new T.BoxGeometry(len, bh, 0.24), cream, x, bh / 2, z, parent).rotation.y = yaw;
    const geo = new T.PlaneGeometry(len, bh - 0.12);
    const uv = geo.attributes.uv;
    for (let i = 0; i < 4; i++) {
      uv.setX(i, (uv.getX(i) * Math.max(1, Math.round(len / 7))) / 4);
    }
    const p = mesh(geo, adMat, x + Math.sin(yaw) * 0.13, bh / 2, z + Math.cos(yaw) * 0.13, parent, false);
    p.rotation.y = yaw;
  };
  const fixed = new T.Group();
  scene.add(fixed);
  board(-W / 2 - 0.12, 0, L, Math.PI / 2, fixed);
  board(W / 2 + 0.12, 0, L, -Math.PI / 2, fixed);
  // taller than the boards: tops at the same height flicker
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      mesh(
        new T.BoxGeometry(4.1, bh + 0.1, 1),
        0x16204f,
        (t * W) / 2,
        bh / 2 + 0.05,
        (s * L) / 2,
        fixed,
      ).rotation.y = (t * s * Math.PI) / 4;
    }
  }
  fuse(fixed);
  // One end: the goal, and the boards beside it. s is which end. Built again if the goal changes size.
  buildEnd = (s, gw, gh) => {
    const g = new T.Group();
    const side = (W - gw) / 2;
    scene.add(g);
    {
      const post = new T.CylinderGeometry(0.14, 0.14, gh, 6);
      const z = (s * L) / 2;
      for (const t of [-1, 1]) {
        board(t * (gw / 2 + side / 2), s * (L / 2 + 0.12), side, s < 0 ? 0 : Math.PI, g);
        mesh(post, 0xffffff, (t * gw) / 2, gh / 2, z, g);
      }
      const bar = mesh(new T.CylinderGeometry(0.14, 0.14, gw + 0.28, 6), 0xffffff, 0, gh, z, g);
      bar.rotation.z = Math.PI / 2;
      const pts = [];
      const N = 10;
      const x0 = -gw / 2;
      const b = z + s * goalD;
      for (let i = 0; i <= N; i++) {
        const x = x0 + (gw * i) / N;
        pts.push(x, 0, b, x, gh, b, x, gh, b, x, gh, z);
      }
      for (let i = 0; i <= 5; i++) {
        const y = (gh * i) / 5;
        const d = z + (s * goalD * i) / 5;
        pts.push(x0, y, b, -x0, y, b, x0, gh, d, -x0, gh, d);
        for (const x of [x0, -x0]) {
          pts.push(x, y, z, x, y, b, x, 0, d, x, gh, d);
        }
      }
      const net = new T.BufferGeometry();
      net.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.add(
        new T.LineSegments(
          net,
          new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
        ),
      );
    }
    return fuse(g);
  };
}
const ice = mesh(
  new T.PlaneGeometry(W, L),
  new T.MeshLambertMaterial({ color: 0x86d4ff, transparent: true, opacity: 0.86 }),
  0,
  0.012,
  0,
  scene,
  false,
);
ice.rotation.x = -Math.PI / 2;
ice.receiveShadow = true;
ice.visible = false;

// Make the place match the house rules
const ends = [null, null];
let moonlit = false;
let here = 'street';
const paintSky = () => {
  scene.background.set(moonlit ? 0x3a3f8f : PLACES[here].sky);
  scene.fog.color.copy(scene.background);
};
export function dressCourt({ twists, goals }) {
  const shared = (id) => twists.some((t) => t.id === id && t.team < 0);
  ice.visible = shared('ice');
  moonlit = shared('moon');
  paintSky();
  goals.forEach(({ w, h }, team) => {
    // by the team defending it
    const was = ends[team];
    if (was?.w === w) {
      return;
    }
    if (was) {
      scene.remove(was.g);
      was.g.traverse((o) => o.geometry?.dispose());
    }
    ends[team] = { w, g: buildEnd(team ? -1 : 1, w, h) };
  });
}
// ---------- Who's watching ----------
// Folded card, like the players. Bodies face the court, heads follow the ball. One set of people, handed to
// whichever place you're in
const seats = {};
const one = (build) => {
  const g = new T.Group();
  build(g);
  return fuse(g).children[0].geometry;
};
const card = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
for (const [id, place] of Object.entries(PLACES)) {
  const g = new T.Group();
  const people = [];
  const dogs = [];
  place.build(
    g,
    (x, y, z) => people.push({ x, y, z, o: Math.random() * 6 }),
    (x, z) => dogs.push({ x, z }),
  );
  scene.add(fuse(g));
  g.visible = false;
  seats[id] = { g, people, dogs };
}
const most = (k) => Math.max(...Object.values(seats).map((s) => s[k].length));
const crowd = (n, tones, build) => {
  const m = new T.InstancedMesh(one(build), card, n);
  for (let i = 0; i < n; i++) {
    m.setColorAt(i, tint.set(tones(i)));
  }
  m.frustumCulled = false;
  scene.add(m);
  return m;
};
const bodies = crowd(
  most('people'),
  (i) => SHIRTS[(i * 7) % 4],
  (g) => {
    mesh(cone(0.2, 0.46, 0.86, 6, true), 0xffffff, 0, 0.58, 0, g).scale.z = 0.8;
    for (const s of [-1, 1]) {
      mesh(cone(0.1, 0.19, 0.6, 4, true), 0xdedede, s * 0.4, 0.62, 0.05, g).rotation.z = s * 0.5;
    }
    mesh(box(0.46, 0.2, 0.24), 0x16204f, 0, 0.1, 0.03, g);
  },
);
const heads = crowd(
  most('people'),
  (i) => SKIN[(i * 5) % 4],
  (g) => {
    mesh(cone(0.23, 0.27, 0.42, 6, true), 0xffffff, 0, 0.21, 0, g);
    for (const s of [-1, 1]) {
      mesh(new T.PlaneGeometry(0.085, 0.12), 0x16204f, s * 0.1, 0.2, 0.255, g);
    }
  },
);
const hair = crowd(
  most('people'),
  (i) => HAIR[(i * 3) % 4],
  (g) => {
    mesh(cone(0.17, 0.26, 0.14, 6), 0xffffff, 0, 0.46, -0.01, g);
    mesh(box(0.42, 0.26, 0.1), 0xffffff, 0, 0.3, -0.21, g);
  },
);
const pack = crowd(
  most('dogs'),
  (i) => [0xb0703f, 0xfff4dc, 0x6b4630, 0xe0b070][i % 4],
  (g) => {
    mesh(box(0.3, 0.32, 0.72), 0xffffff, 0, 0.44, 0, g);
    mesh(box(0.3, 0.32, 0.34), 0xffffff, 0, 0.78, 0.42, g);
    mesh(box(0.16, 0.14, 0.2), 0x16204f, 0, 0.72, 0.66, g);
    mesh(box(0.07, 0.36, 0.07), 0xffffff, 0, 0.72, -0.38, g).rotation.x = -0.5;
    for (const s of [-1, 1]) {
      mesh(box(0.1, 0.24, 0.06), 0x9a9a9a, s * 0.15, 0.95, 0.34, g).rotation.z = -s * 0.3;
      for (const t of [-1, 1]) {
        mesh(box(0.09, 0.3, 0.09), 0xdedede, s * 0.1, 0.15, t * 0.27, g);
      }
    }
  },
);
// Three judges beside each goal, for the big hits. The third is never impressed
const judges = new T.Group();
{
  const marks = new T.MeshLambertMaterial({
    transparent: true,
    map: canvasTex(704, 160, (g) => {
      ['9', '9', '2'].forEach((n, i) => {
        g.fillStyle = '#fffaf0';
        g.fillRect(20 + i * 250, 6, 164, 148);
        g.fillStyle = i < 2 ? '#2748e0' : '#e0482a';
        g.font = "116px 'Bowlby One',Impact,sans-serif";
        g.textAlign = 'center';
        g.fillText(n, 102 + i * 250, 122);
      });
    }),
  });
  for (const s of [-1, 1]) {
    mesh(new T.PlaneGeometry(5.4, 1.23), marks, s * 7, 0, s * (L / 2 + 0.6), judges, false).rotation.y =
      s < 0 ? 0 : Math.PI;
  }
  scene.add(fuse(judges));
  judges.visible = false;
}
let marks = 0;
let rest = 0;
let beat = 0;
let lookX = 0;
let lookZ = 0;
export function judge() {
  if (calm || rest > 0) {
    return;
  }
  marks = 1.6;
  rest = 6;
}

const put = (m, i, x, y, z, turn) => {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, turn, 0);
  dummy.updateMatrix();
  m.setMatrixAt(i, dummy.matrix);
};
function watch(t) {
  const b = sim.ball.translation();
  const { people, dogs } = seats[here];
  lookX += (b.x - lookX) * 0.12;
  lookZ += (b.z - lookZ) * 0.12;
  people.forEach(({ x, y, z, o }, i) => {
    const up = y + Math.abs(Math.sin(t * (3 + fx.hype * 6) + o)) * (0.03 + fx.hype * 0.7);
    const look = Math.atan2(lookX - x, lookZ - z);
    put(bodies, i, x, up, z, Math.abs(x) > W / 2 ? Math.atan2(-x, 0) : Math.atan2(0, -z));
    put(heads, i, x, up + 1, z, look);
    put(hair, i, x, up + 1, z, look);
  });
  dogs.forEach(({ x, z }, i) =>
    put(pack, i, x, fx.hype * Math.abs(Math.sin(t * 9 + i)) * 0.5, z, Math.atan2(lookX - x, lookZ - z)),
  );
  dummy.rotation.set(0, 0, 0);
  for (const m of [bodies, heads, hair, pack]) {
    m.instanceMatrix.needsUpdate = true;
  }
}
// every other frame is plenty for a crowd, and only for goals on a slow device
export function cheer(t, dt) {
  marks = Math.max(0, marks - dt);
  rest -= dt;
  judges.visible = marks > 0;
  judges.position.y = 1.1 + Math.min(1, marks * 5, (1.6 - marks) * 6) * 1.1;
  if (++beat % 2 || (app.lite && fx.hype < 0.05)) {
    return;
  }
  watch(t);
}

// ---------- Going there ----------
const IDS = Object.keys(PLACES);
// anywhere but here, as a number
export const somewhere = () => {
  const i = Math.floor(Math.random() * (IDS.length - 1));
  return i + (i >= IDS.indexOf(here));
};
export const placeName = () => PLACES[here].name;
// 0 is the street, where the tutorial is
export function goTo(n) {
  const id = IDS[n] || IDS[0];
  if (seats[id].g.visible) {
    return;
  }
  seats[here].g.visible = false;
  here = id;
  const { g, people, dogs } = seats[id];
  g.visible = true;
  bodies.count = heads.count = hair.count = people.length;
  pack.count = dogs.length;
  pack.visible = dogs.length > 0;
  ground.color.set(PLACES[id].ground);
  paintCourt(PLACES[id]);
  paintSky();
  watch(0);
}
dressCourt({ twists: [], goals: [0, 1].map(() => ({ w: goalW, h: goalH })) });
goTo(Math.floor(Math.random() * IDS.length));
