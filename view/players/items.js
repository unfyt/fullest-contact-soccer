// How each character looks, sounds and is explained. The rules for them are in sim/characters/.
import { T, TEAM } from '../base/setup.js';
import { canvasTex, cloth, fuse, mesh, onShirt, decal, folds } from '../base/scene.js';

const cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n);
const box = (x, y, z) => new T.BoxGeometry(x, y, z);
const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const PI = Math.PI;
// Garments go over the shirt and keep it mostly in team colour. No shadows of their own: the shirt's is the
// same shape
const wear = (make) => (parent, team) => {
  const g = new T.Group();
  parent.add(g);
  make(g, TEAM[team], team);
  fuse(g);
  for (const f of g.children) {
    if (f.isGroup) {
      fuse(f);
    }
  }
  g.traverse((o) => {
    o.castShadow = false;
  });
  return g;
};
// swings from here as you run
const flap = (g, y, z) => {
  const f = new T.Group();
  f.name = 'flap';
  f.position.set(0, y, z);
  g.add(f);
  return f;
};
const build = (make) => (parent) => {
  const g = new T.Group();
  parent.add(g);
  make(g);
  return fuse(g);
};

// One flat panel of an icon: x, y, x, y...
const poly = (g, tone, ...p) => {
  g.fillStyle = tone;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]);
  }
  g.closePath();
  g.fill();
};
// The coach: a jacket that goes past the shirt, a moustache, a whistle and a clipboard
const jacket = (g, tone, { low, off, rows }) =>
  mesh(
    cloth(
      14,
      rows,
      (i, j) => {
        const y = 0.72 + ((low - 0.72) * j) / rows;
        const p = onShirt((Math.PI * 2 * i) / 14, Math.max(0.02, y), off);
        p[1] = y;
        return p;
      },
      tone,
      { closed: true, both: true },
    ),
    0xffffff,
    0,
    0,
    0,
    g,
  );
const tache = (g, tone, k) => {
  for (const s of [-1, 1]) {
    mesh(box(0.24 * k, 0.12 * k, 0.08), tone, s * 0.1 * k, -0.13, 0.41, g).rotation.z = -s * 0.3;
  }
};
const whistle = (g) => {
  for (const s of [-1, 1]) {
    mesh(box(0.035, 0.4, 0.03), 0xf0453a, s * 0.1, 0.62, 0.54, g).rotation.set(-0.2, 0, s * 0.45);
  }
  mesh(box(0.17, 0.13, 0.13), 0xffce1f, 0, 0.44, 0.62, g);
  mesh(box(0.08, 0.06, 0.1), 0xffce1f, 0.11, 0.47, 0.62, g);
};
const clip = build((g) => {
  mesh(box(0.36, 0.48, 0.05), 0x8a5a34, 0, -0.16, 0.1, g);
  mesh(box(0.3, 0.38, 0.03), 0xfffaf0, 0, -0.18, 0.14, g);
  mesh(box(0.14, 0.07, 0.05), 0x16204f, 0, 0.05, 0.14, g);
  for (const y of [-0.1, -0.18, -0.26]) {
    mesh(box(0.2, 0.025, 0.01), 0x2748e0, 0, y, 0.16, g);
  }
});
const coachIcon = (g) => {
  poly(g, '#d8d0b8', 24, 12, 72, 12, 72, 88, 24, 88);
  poly(g, '#8a5a34', 18, 8, 78, 8, 78, 90, 18, 90);
  poly(g, '#fffaf0', 26, 20, 70, 20, 70, 82, 26, 82);
  poly(g, '#16204f', 38, 4, 58, 4, 58, 18, 38, 18);
  poly(g, '#e0482a', 34, 34, 40, 28, 62, 56, 56, 62);
  poly(g, '#e0482a', 56, 28, 62, 34, 40, 62, 34, 56);
};
// worn goes on the head and replaces the player's own hair or hat. held goes in the left hand, belt around
// the waist; both are optional. icon draws on a 96 by 96 card for the reel, in flat panels, light on the
// left.
export const KIT = {
  gun: {
    name: 'Cowboy',
    word: 'YEEHAW',
    jingle: [523, 659, 784],
    worn: build((g) => {
      // the crown is pinched at the top, and the brim is bent up at the sides
      mesh(
        folds(
          [
            [0.5, 0],
            [0.66, 0.2],
            [0.4, 0.325],
            [0.29, 0.35],
          ],
          [0x2c1a10, 0x4a2d1c, 0xf0653f],
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      mesh(
        folds(
          [
            [0.29, 0.33],
            [0.27, 0.62],
          ],
          [0x4a2d1c],
          {
            n: 8,
            both: true,
            at: ([x, y, z], i, j) => [x, j ? y + (0.19 * x * x) / 0.33 - (0.05 * z * z) / 0.33 : y, z],
          },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
    }),
    held: build((g) => {
      mesh(box(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.32, 0.06, g);
      mesh(box(0.11, 0.14, 0.26), 0x8a5a34, 0, -0.02, -0.06, g);
    }),
    // a poncho in team colours, with points front and back
    belt: wear((g, team) => {
      const N = 24;
      const low = (i) => {
        const k = Math.cos((i / N) * PI * 2);
        return 0.42 - (k > 0 ? 0.2 : 0.34) * Math.abs(k) ** 1.5;
      };
      const ys = [0, 0.4, 0.62, 0.76, 0.9, 1];
      mesh(
        cloth(
          N,
          5,
          (i, j) => {
            const top = 0.8;
            const y = top + (low(i) - top) * ys[j];
            const p = onShirt((i / N) * PI * 2, Math.min(y, 0.74), 0.05 + ys[j] * 0.06);
            p[1] = y;
            return p;
          },
          (i, j) => [team, team, 0x8a5a34, CREAM, i % 2 ? 0xf0653f : 0x8a5a34][j],
          { closed: true, both: true },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
    }),
    icon(g) {
      poly(g, '#5a3622', 31, 60, 34, 26, 48, 34, 48, 60);
      poly(g, '#3a2418', 48, 34, 62, 26, 65, 60, 48, 60);
      poly(g, '#f0653f', 31, 50, 48, 50, 48, 61, 30, 61);
      poly(g, '#c94a2a', 48, 50, 64, 50, 66, 61, 48, 61);
      poly(g, '#5a3622', 6, 50, 30, 60, 48, 60, 48, 74, 28, 73);
      poly(g, '#3a2418', 90, 50, 66, 60, 48, 60, 48, 74, 68, 73);
    },
    help: [
      'The cowboy',
      'Three shots. Standing, hold Fire to aim and let go to shoot. Jogging, a hip shot staggers them and knocks the ball loose. Dive into someone and you lasso them, then drag them along the floor behind you. Drag them the whole way and you get a shot back. With the ball, you swing it round on a rope and it floors anyone it touches. Flick to let it fly, because if you hang on you get dizzy and drop it. Anyone can dive under it. That uses a shot too.',
    ],
  },
  luchador: {
    name: 'Luchador',
    word: 'LUCHA',
    jingle: [392, 392, 587],
    worn: build((g) => {
      mesh(new T.IcosahedronGeometry(0.385, 1), 0xff2e4d, 0, 0.01, 0, g);
      // a crest, front to back
      for (let k = 0; k < 4; k++) {
        mesh(
          new T.ConeGeometry(0.13, 0.3 - Math.abs(k - 1) * 0.05, 4),
          0xffce1f,
          0,
          [0.4, 0.45, 0.4, 0.26][k],
          0.18 - k * 0.17,
          g,
        ).rotation.x = 0.35 - k * 0.42;
      }
      for (const s of [-1, 1]) {
        mesh(
          decal(CREAM, 0.25, 0.26, s * 0.14, 0.05, 0.032, { r: 0.385, tilt: s * 0.3 }),
          0xffffff,
          0,
          0,
          0,
          g,
        );
      }
      for (let i = 0; i < 3; i++) {
        mesh(box(0.3 - i * 0.05, 0.05, 0.06), 0xfff4dc, 0, 0.14 - i * 0.13, -0.35, g);
      }
      mesh(box(0.06, 0.4, 0.05), 0xfff4dc, 0, 0.01, -0.36, g); // laced up the back
    }),
    // a singlet's straps, the champion's belt, and a cape in team colour with a gold edge
    belt: wear((g, team) => {
      mesh(
        cloth(
          24,
          1,
          (i, j) => onShirt((i / 24) * PI * 2, j ? 0.13 : 0.27, 0.035),
          () => 0x3a2418,
          { closed: true, both: true },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      mesh(cyl(0.2, 0.2, 0.07, 8), 0xffce1f, 0, 0.2, 0.515, g).rotation.x = PI / 2;
      mesh(cyl(0.1, 0.1, 0.1, 5), 0xff2e4d, 0, 0.2, 0.525, g).rotation.x = PI / 2;
      for (const s of [-1, 1]) {
        mesh(
          cloth(
            1,
            4,
            (i, j) => onShirt(s * (0.42 - j * 0.03) + (i - 0.5) * 0.3, 0.7 - j * 0.12, 0.03),
            () => 0xff2e4d,
          ),
          0xffffff,
          0,
          0,
          0,
          g,
        );
      }
      const f = flap(g, 0.76, -0.42);
      mesh(
        cloth(
          8,
          5,
          (i, j) => {
            const x = (i / 4 - 1) * (0.4 + j * 0.05);
            return [x, -j * 0.155, -0.08 - j * 0.045 + x * x * 0.35 + ((i % 2) * 0.035 * j) / 5];
          },
          (i, j) => (i < 1 || i > 6 || j > 3 ? 0xffce1f : team),
          { both: true },
        ).rotateY(0),
        0xffffff,
        0,
        0,
        0,
        f,
      );
    }),
    icon(g) {
      poly(g, '#ffce1f', 40, 22, 48, 5, 56, 22);
      poly(g, '#ff2e4d', 48, 16, 24, 28, 21, 58, 36, 82, 48, 86);
      poly(g, '#c81d3a', 48, 16, 72, 28, 75, 58, 60, 82, 48, 86);
      for (const s of [-1, 1]) {
        const x = (v) => 48 + s * v;
        poly(g, '#fff4dc', x(3), 47, x(22), 36, x(24), 56, x(7), 60);
        poly(g, '#16204f', x(8), 47, x(17), 43, x(17), 57, x(8), 58);
      }
    },
    help: [
      'The luchador',
      "Standing, Fire is a parry: get hit during it and they go over your shoulder instead. Bullets bounce off, and you catch a cannon. Jogging, it's a lariat that scoops up whoever it hits, or a loose ball. With the ball, you lift it overhead. Point the stick and tap Fire again to throw. People fit in the goal, and anyone hit by a thrown person or ball goes down too. Your dive ends in an elbow drop that shakes everyone nearby. If you get grabbed, mash the buttons to wriggle out. A bit slower than everyone else. Three grabs, whether you throw or not. Land a parry and you get one back.",
    ],
  },
  magician: {
    name: 'Magician',
    word: 'TA-DA',
    jingle: [659, 880, 1175],
    worn: build((g) => {
      // someone sat on it
      mesh(
        folds(
          [
            [0.86, 0, 0.13],
            [0.9, 0.36, 0.13],
            [0.62, 0.27, -0.02],
            [0.4, 0.3, 0.01],
            [0.28, 0.31],
          ],
          [0x24306a, NAVY, NAVY, 0xb06bff],
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      mesh(
        folds(
          [
            [0.28, 0.3],
            [0.25, 0.56],
          ],
          [NAVY],
          { both: true },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
    }),
    // a tailcoat: lapels, a bow tie and two long tails. The back stays in team colour
    belt: wear((g) => {
      for (const s of [-1, 1]) {
        mesh(
          cloth(
            2,
            5,
            (i, j) => onShirt(s * (0.2 + i * 0.22 + j * 0.05), 0.7 - j * 0.12, 0.035),
            () => NAVY,
            { both: true },
          ),
          0xffffff,
          0,
          0,
          0,
          g,
        );
        mesh(new T.ConeGeometry(0.13, 0.2, 4), 0xb06bff, s * 0.1, 0.7, 0.475, g).rotation.z = (s * PI) / 2;
      }
      mesh(
        cloth(
          4,
          4,
          (i, j) => onShirt((i - 2) * 0.11, 0.68 - j * 0.125, 0.03),
          () => CREAM,
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      const f = flap(g, 0.12, -0.44);
      for (const s of [-1, 1]) {
        mesh(
          cloth(
            2,
            3,
            (i, j) => [s * (0.09 + i * (0.2 - j * 0.035)), -j * 0.17, -0.09 - j * 0.03],
            () => NAVY,
            { both: true },
          ),
          0xffffff,
          0,
          0,
          0,
          f,
        );
      }
    }),
    held: build((g) => {
      mesh(box(0.07, 0.62, 0.07), 0x16204f, 0, -0.24, 0.05, g);
      mesh(box(0.09, 0.14, 0.09), 0xfff4dc, 0, -0.58, 0.05, g);
    }),
    icon(g) {
      poly(g, '#33407e', 27, 66, 24, 18, 46, 12, 46, 66);
      poly(g, '#16204f', 46, 12, 72, 22, 67, 66, 46, 66);
      poly(g, '#b06bff', 26, 53, 46, 53, 46, 66, 27, 66);
      poly(g, '#8a45dc', 46, 53, 68, 53, 67, 66, 46, 66);
      poly(g, '#33407e', 8, 66, 46, 64, 46, 80, 22, 77);
      poly(g, '#16204f', 46, 64, 88, 66, 74, 77, 46, 80);
    },
    help: [
      'The magician',
      "Rare: only gold bubbles can hold one. Standing, Fire lifts the ball into the air from a distance, even off someone's feet. Then flick any way you like and it flies there, flattening whoever it meets. On a keyboard, tap a direction twice. Jogging, you swap places with the nearest opponent in front of you. If they had the ball, you have it now. Dive into someone and you come out behind them, with the ball if they had it. With the ball, it goes under your hat, where nobody can nick it. Flick to fire it out, but get hit and it falls out. Three tricks, and lifting, swapping or the hat uses one up. Steal the ball with a dive and you get one back. No punches, so barely any damage.",
    ],
  },
  coach: {
    name: 'Coach',
    word: 'HUSTLE',
    jingle: [784, 784, 1047],
    worn: build((g) => {
      mesh(
        folds(
          [
            [0.18, 0.42],
            [0.4, 0.41],
            [0.55, 0.25],
            [0.56, 0.01],
          ],
          [0xf0453a, 0xd8382e, 0xf0453a],
          { n: 8, both: true },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      mesh(box(0.52, 0.05, 0.34), CREAM, 0, 0.2, 0.52, g).rotation.x = 0.18;
      for (const s of [-1, 1]) {
        mesh(box(0.25, 0.17, 0.05), NAVY, s * 0.15, 0.05, 0.4, g);
      }
      mesh(box(0.7, 0.04, 0.04), 0xffce1f, 0, 0.12, 0.4, g);
      tache(g, 0x3a2418, 1);
    }),
    held: clip,
    belt: wear((g, team) => {
      jacket(g, (i, j) => (j === 3 ? CREAM : team), { low: 0.06, off: 0.06, rows: 7 });
      mesh(box(0.05, 0.62, 0.03), CREAM, 0, 0.4, 0.56, g).rotation.x = -0.12;
      whistle(g);
    }),
    icon: coachIcon,
    help: [
      'The coach',
      'Two uses. Standing, hold up the sign and a fan climbs out of the crowd to play for you, which takes one. He is not very good, he tires after ten seconds, and one hit finishes him. Jogging, you smack them with the clipboard without slowing down, and the ball pops out in front of you. Miss and you stumble. Dive into someone and they take a lap: over the boards, and they have to climb back. That gives you a use back. With the ball, a punt goes over everyone and flattens whoever is standing in the red ring.',
    ],
  },
};
// Cards for the reel over your head. Rare ones are gold.
export const cards = Object.fromEntries(
  Object.entries(KIT).map(([id, k]) => [
    id,
    (rare) =>
      canvasTex(128, 128, (g) => {
        const [face, lit, dim] = rare ? ['#ffce1f', '#ffdf6b', '#d9a400'] : ['#fff4dc', '#fffaf0', '#dccba4'];
        // a dark sheet behind it, so it stands out from the court without an outline
        poly(g, '#16204f', 16, 4, 128, 4, 128, 108, 112, 128, 4, 128, 4, 18);
        poly(g, face, 14, 0, 122, 0, 122, 104, 108, 120, 0, 120, 0, 14);
        poly(g, lit, 14, 0, 58, 0, 28, 120, 0, 120, 0, 14);
        poly(g, dim, 122, 104, 108, 120, 106, 102);
        g.translate(4, 4);
        g.scale(1.18, 1.18);
        k.icon(g);
      }),
  ]),
);
// What they come in: see-through, and one flat picture each, so they're easy to ignore and cheap to draw.
// Folded tracing paper, a little gem with a question in it
const paper = (rgb, k = 1, size = 128, c = size / 2) =>
  new T.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    map: canvasTex(size, size, (g) => {
      const part = (pts, a) => {
        g.fillStyle = `rgba(${rgb},${Math.min(1, a * k)})`;
        g.beginPath();
        pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](c + x, c + y));
        g.closePath();
        g.fill();
      };
      const at = (i, r) => {
        const a = (i / 6) * Math.PI * 2;
        return [Math.sin(a) * r, -Math.cos(a) * r];
      };
      for (let i = 0; i < 6; i++) {
        part([at(i, 60), at(i + 1, 60), at(i + 1, 36), at(i, 36)], [0.6, 0.38, 0.5, 0.66, 0.46, 0.3][i]);
        part([[0, 0], at(i, 36), at(i + 1, 36)], 0.2);
      }
      g.font = "56px 'Bowlby One',Impact,sans-serif";
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,248,232,.95)';
      g.fillText('?', c, 84);
    }),
  });
const float = (material) => (parent) => {
  const s = new T.Sprite(material);
  s.scale.set(0.95, 0.95, 1);
  s.position.y = 0.05;
  parent.add(s);
  return s;
};
export const CRATE = { box: float(paper('120,214,255')), gold: float(paper('255,236,70', 1.45)) };
