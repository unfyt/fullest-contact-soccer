// How each character looks, sounds and is explained, and the bubbles they come in. The rules for them are in
// sim/characters/.
import { T, TEAM } from '../base/setup.js';
import { addPainted, canvasTex, cloth, decal, folds, fuse, mesh, onShirt } from '../base/scene.js';

const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const GOLD = 0xffce1f;
const RED = 0xff2e4d;
const ORANGE = 0xf0653f;
const PURPLE = 0xb06bff;
const DARK_WOOD = 0x3a2418;
const WOOD = 0x8a5a34;
const FULL_TURN = Math.PI * 2;

// ---------- What costumes are built with ----------
const disc = (radius, height, sides) => new T.CylinderGeometry(radius, radius, height, sides);
const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);

// Something worn on the head or held. make adds its pieces to a group
const build = (make) => (parent) => {
  const group = new T.Group();
  parent.add(group);
  make(group);
  return fuse(group);
};

// A garment goes over the shirt and keeps it mostly in team colour. No shadows of its own: the shirt's is the
// same shape
const wear = (make) => (parent, team) => {
  const group = new T.Group();
  parent.add(group);
  make(group, TEAM[team]);
  fuse(group);
  for (const child of group.children) {
    if (child.isGroup) {
      fuse(child);
    }
  }
  group.traverse((piece) => {
    piece.castShadow = false;
  });
  return group;
};

// Whatever's in this swings from here as you run. See flapCostume in loose.js
const flap = (group, y, z) => {
  const hinge = new T.Group();
  hinge.name = 'flap';
  hinge.position.set(0, y, z);
  group.add(hinge);
  return hinge;
};

// One flat panel of a picture: x, y, x, y...
const panel = (pen, color, ...points) => {
  pen.fillStyle = color;
  pen.beginPath();
  pen.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) {
    pen.lineTo(points[i], points[i + 1]);
  }
  pen.closePath();
  pen.fill();
};

// ---------- The coach's things ----------
// It hangs down past the shirt
const JACKET = { sides: 14, rows: 7, top: 0.72, bottom: 0.06, off: 0.06, stripe: 3 };
const jacket = (group, team) => {
  const { sides, rows, top, bottom, off, stripe } = JACKET;
  const at = (col, row) => {
    const y = top + ((bottom - top) * row) / rows;
    const [x, , z] = onShirt((FULL_TURN * col) / sides, Math.max(0.02, y), off);
    return [x, y, z];
  };
  const paint = (col, row) => (row === stripe ? CREAM : team);
  addPainted(cloth(sides, rows, at, paint, { closed: true, both: true }), group);
};
const moustache = (group) => {
  for (const side of [-1, 1]) {
    mesh(box(0.24, 0.12, 0.08), DARK_WOOD, side * 0.1, -0.13, 0.41, group).rotation.z = -side * 0.3;
  }
};
const whistle = (group) => {
  for (const side of [-1, 1]) {
    const string = mesh(box(0.035, 0.4, 0.03), 0xf0453a, side * 0.1, 0.62, 0.54, group);
    string.rotation.set(-0.2, 0, side * 0.45);
  }
  mesh(box(0.17, 0.13, 0.13), GOLD, 0, 0.44, 0.62, group);
  mesh(box(0.08, 0.06, 0.1), GOLD, 0.11, 0.47, 0.62, group);
};
const clipboard = build((group) => {
  mesh(box(0.36, 0.48, 0.05), WOOD, 0, -0.16, 0.1, group);
  mesh(box(0.3, 0.38, 0.03), 0xfffaf0, 0, -0.18, 0.14, group);
  mesh(box(0.14, 0.07, 0.05), NAVY, 0, 0.05, 0.14, group);
  for (const y of [-0.1, -0.18, -0.26]) {
    mesh(box(0.2, 0.025, 0.01), 0x2748e0, 0, y, 0.16, group);
  }
});
const coachIcon = (pen) => {
  panel(pen, '#d8d0b8', 24, 12, 72, 12, 72, 88, 24, 88);
  panel(pen, '#8a5a34', 18, 8, 78, 8, 78, 90, 18, 90);
  panel(pen, '#fffaf0', 26, 20, 70, 20, 70, 82, 26, 82);
  panel(pen, '#16204f', 38, 4, 58, 4, 58, 18, 38, 18);
  panel(pen, '#e0482a', 34, 34, 40, 28, 62, 56, 56, 62);
  panel(pen, '#e0482a', 56, 28, 62, 34, 40, 62, 34, 56);
};

// ---------- The characters ----------
//   name     on the help screen and the reel
//   word     what goes up over your head when you become them
//   jingle   three notes for the same moment
//   worn     goes on the head, and replaces the player's own hair or hat
//   held     goes in the left hand (optional)
//   belt     goes over the shirt (optional)
//   icon     draws on a 96 by 96 card for the reel, in flat panels, light on the left
//   help     a title, and how to play them
export const KIT = {
  gun: {
    name: 'Cowboy',
    word: 'YEEHAW',
    jingle: [523, 659, 784],
    worn: build((group) => {
      // The crown is pinched at the top, and the brim is bent up at the sides
      addPainted(
        folds(
          [
            [0.5, 0],
            [0.66, 0.2],
            [0.4, 0.325],
            [0.29, 0.35],
          ],
          [0x2c1a10, 0x4a2d1c, ORANGE],
        ),
        group,
      );
      addPainted(
        folds(
          [
            [0.29, 0.33],
            [0.27, 0.62],
          ],
          [0x4a2d1c],
          {
            n: 8,
            both: true,
            at: ([x, y, z], col, row) => {
              const isEdge = row > 0;
              return [x, isEdge ? y + (0.19 * x * x) / 0.33 - (0.05 * z * z) / 0.33 : y, z];
            },
          },
        ),
        group,
      );
    }),
    held: build((group) => {
      mesh(box(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.32, 0.06, group);
      mesh(box(0.11, 0.14, 0.26), WOOD, 0, -0.02, -0.06, group);
    }),
    // A poncho in team colours, with points front and back
    belt: wear((group, team) => {
      // Lower in the middle than at the sides, and lowest at the back
      const sides = 24;
      const top = 0.8;
      const bottomAt = (col) => {
        const front = Math.cos((col / sides) * FULL_TURN);
        const drop = front > 0 ? 0.2 : 0.34;
        return 0.42 - drop * Math.abs(front) ** 1.5;
      };
      const rows = [0, 0.4, 0.62, 0.76, 0.9, 1]; // how far down each one is
      const at = (col, row) => {
        const y = top + (bottomAt(col) - top) * rows[row];
        const [x, , z] = onShirt((col / sides) * FULL_TURN, Math.min(y, 0.74), 0.05 + rows[row] * 0.06);
        return [x, y, z];
      };
      const paint = (col, row) => [team, team, WOOD, CREAM, col % 2 ? ORANGE : WOOD][row];
      addPainted(cloth(sides, rows.length - 1, at, paint, { closed: true, both: true }), group);
    }),
    icon(pen) {
      panel(pen, '#5a3622', 31, 60, 34, 26, 48, 34, 48, 60);
      panel(pen, '#3a2418', 48, 34, 62, 26, 65, 60, 48, 60);
      panel(pen, '#f0653f', 31, 50, 48, 50, 48, 61, 30, 61);
      panel(pen, '#c94a2a', 48, 50, 64, 50, 66, 61, 48, 61);
      panel(pen, '#5a3622', 6, 50, 30, 60, 48, 60, 48, 74, 28, 73);
      panel(pen, '#3a2418', 90, 50, 66, 60, 48, 60, 48, 74, 68, 73);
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
    worn: build((group) => {
      mesh(new T.IcosahedronGeometry(0.385, 1), RED, 0, 0.01, 0, group);
      // A crest, front to back
      [0.4, 0.45, 0.4, 0.26].forEach((y, i) => {
        const spike = new T.ConeGeometry(0.13, 0.3 - Math.abs(i - 1) * 0.05, 4);
        mesh(spike, GOLD, 0, y, 0.18 - i * 0.17, group).rotation.x = 0.35 - i * 0.42;
      });
      // White round the eyes
      for (const side of [-1, 1]) {
        addPainted(decal(CREAM, 0.25, 0.26, side * 0.14, 0.05, 0.032, { r: 0.385, tilt: side * 0.3 }), group);
      }
      for (let i = 0; i < 3; i++) {
        mesh(box(0.3 - i * 0.05, 0.05, 0.06), CREAM, 0, 0.14 - i * 0.13, -0.35, group);
      }
      mesh(box(0.06, 0.4, 0.05), CREAM, 0, 0.01, -0.36, group); // laced up the back
    }),
    // A singlet's straps, the champion's belt, and a cape in team colour with a gold edge
    belt: wear((group, team) => {
      addPainted(
        cloth(
          24,
          1,
          (col, row) => onShirt((col / 24) * FULL_TURN, row ? 0.13 : 0.27, 0.035),
          () => DARK_WOOD,
          { closed: true, both: true },
        ),
        group,
      );
      mesh(disc(0.2, 0.07, 8), GOLD, 0, 0.2, 0.515, group).rotation.x = Math.PI / 2;
      mesh(disc(0.1, 0.1, 5), RED, 0, 0.2, 0.525, group).rotation.x = Math.PI / 2;
      for (const side of [-1, 1]) {
        addPainted(
          cloth(
            1,
            4,
            (col, row) => onShirt(side * (0.42 - row * 0.03) + (col - 0.5) * 0.3, 0.7 - row * 0.12, 0.03),
            () => RED,
          ),
          group,
        );
      }
      const cape = flap(group, 0.76, -0.42);
      const at = (col, row) => {
        const x = (col / 4 - 1) * (0.4 + row * 0.05);
        const pleat = ((col % 2) * 0.035 * row) / 5;
        return [x, -row * 0.155, -0.08 - row * 0.045 + x * x * 0.35 + pleat];
      };
      const paint = (col, row) => (col < 1 || col > 6 || row > 3 ? GOLD : team);
      addPainted(cloth(8, 5, at, paint, { both: true }), cape);
    }),
    icon(pen) {
      panel(pen, '#ffce1f', 40, 22, 48, 5, 56, 22);
      panel(pen, '#ff2e4d', 48, 16, 24, 28, 21, 58, 36, 82, 48, 86);
      panel(pen, '#c81d3a', 48, 16, 72, 28, 75, 58, 60, 82, 48, 86);
      for (const side of [-1, 1]) {
        const x = (out) => 48 + side * out;
        panel(pen, '#fff4dc', x(3), 47, x(22), 36, x(24), 56, x(7), 60);
        panel(pen, '#16204f', x(8), 47, x(17), 43, x(17), 57, x(8), 58);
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
    worn: build((group) => {
      // Someone sat on it
      addPainted(
        folds(
          [
            [0.86, 0, 0.13],
            [0.9, 0.36, 0.13],
            [0.62, 0.27, -0.02],
            [0.4, 0.3, 0.01],
            [0.28, 0.31],
          ],
          [0x24306a, NAVY, NAVY, PURPLE],
        ),
        group,
      );
      addPainted(
        folds(
          [
            [0.28, 0.3],
            [0.25, 0.56],
          ],
          [NAVY],
          { both: true },
        ),
        group,
      );
    }),
    // A tailcoat: lapels, a bow tie and two long tails. The back stays in team colour
    belt: wear((group) => {
      for (const side of [-1, 1]) {
        addPainted(
          cloth(
            2,
            5,
            (col, row) => onShirt(side * (0.2 + col * 0.22 + row * 0.05), 0.7 - row * 0.12, 0.035),
            () => NAVY,
            { both: true },
          ),
          group,
        );
        mesh(new T.ConeGeometry(0.13, 0.2, 4), PURPLE, side * 0.1, 0.7, 0.475, group).rotation.z =
          (side * Math.PI) / 2;
      }
      addPainted(
        cloth(
          4,
          4,
          (col, row) => onShirt((col - 2) * 0.11, 0.68 - row * 0.125, 0.03),
          () => CREAM,
        ),
        group,
      );
      const tails = flap(group, 0.12, -0.44);
      for (const side of [-1, 1]) {
        addPainted(
          cloth(
            2,
            3,
            (col, row) => [side * (0.09 + col * (0.2 - row * 0.035)), -row * 0.17, -0.09 - row * 0.03],
            () => NAVY,
            { both: true },
          ),
          tails,
        );
      }
    }),
    held: build((group) => {
      mesh(box(0.07, 0.62, 0.07), NAVY, 0, -0.24, 0.05, group);
      mesh(box(0.09, 0.14, 0.09), CREAM, 0, -0.58, 0.05, group);
    }),
    icon(pen) {
      panel(pen, '#33407e', 27, 66, 24, 18, 46, 12, 46, 66);
      panel(pen, '#16204f', 46, 12, 72, 22, 67, 66, 46, 66);
      panel(pen, '#b06bff', 26, 53, 46, 53, 46, 66, 27, 66);
      panel(pen, '#8a45dc', 46, 53, 68, 53, 67, 66, 46, 66);
      panel(pen, '#33407e', 8, 66, 46, 64, 46, 80, 22, 77);
      panel(pen, '#16204f', 46, 64, 88, 66, 74, 77, 46, 80);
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
    worn: build((group) => {
      addPainted(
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
        group,
      );
      mesh(box(0.52, 0.05, 0.34), CREAM, 0, 0.2, 0.52, group).rotation.x = 0.18;
      for (const side of [-1, 1]) {
        mesh(box(0.25, 0.17, 0.05), NAVY, side * 0.15, 0.05, 0.4, group);
      }
      mesh(box(0.7, 0.04, 0.04), GOLD, 0, 0.12, 0.4, group);
      moustache(group);
    }),
    held: clipboard,
    belt: wear((group, team) => {
      jacket(group, team);
      mesh(box(0.05, 0.62, 0.03), CREAM, 0, 0.4, 0.56, group).rotation.x = -0.12;
      whistle(group);
    }),
    icon: coachIcon,
    help: [
      'The coach',
      'Two uses. Standing, hold up the sign and a fan climbs out of the crowd to play for you, which takes one. He is not very good, he tires after ten seconds, and one hit finishes him. Jogging, you smack them with the clipboard without slowing down, and the ball pops out in front of you. Miss and you stumble. Dive into someone and they take a lap: over the boards, and they have to climb back. That gives you a use back. With the ball, a punt goes over everyone and flattens whoever is standing in the red ring.',
    ],
  },
};

// ---------- The reel over your head ----------
// Cards by character. Rare ones are gold
export const cards = Object.fromEntries(Object.keys(KIT).map((id) => [id, (rare) => drawCard(id, rare)]));

function drawCard(id, rare) {
  const [face, light, dark] = rare ? ['#ffce1f', '#ffdf6b', '#d9a400'] : ['#fff4dc', '#fffaf0', '#dccba4'];
  return canvasTex(128, 128, (pen) => {
    // A dark sheet behind it, so it stands out from the court without an outline
    panel(pen, '#16204f', 16, 4, 128, 4, 128, 108, 112, 128, 4, 128, 4, 18);
    panel(pen, face, 14, 0, 122, 0, 122, 104, 108, 120, 0, 120, 0, 14);
    panel(pen, light, 14, 0, 58, 0, 28, 120, 0, 120, 0, 14);
    panel(pen, dark, 122, 104, 108, 120, 106, 102); // a folded corner
    pen.translate(4, 4);
    pen.scale(1.18, 1.18);
    KIT[id].icon(pen);
  });
}

// ---------- Bubbles ----------
// What they come in: see-through, and one flat picture each, so they're easy to ignore and cheap to draw.
// Folded tracing paper, a little gem with a question in it. thickness makes it easier to see
const SIZE = 128;
const SHADES = [0.6, 0.38, 0.5, 0.66, 0.46, 0.3]; // of the six sides, as if lit from one of them
function tracingPaper(rgb, thickness = 1) {
  const middle = SIZE / 2;
  const at = (corner, radius) => {
    const angle = (corner / 6) * FULL_TURN;
    return [middle + Math.sin(angle) * radius, middle - Math.cos(angle) * radius];
  };
  const map = canvasTex(SIZE, SIZE, (pen) => {
    const shade = (alpha) => `rgba(${rgb},${Math.min(1, alpha * thickness)})`;
    SHADES.forEach((alpha, i) => {
      panel(pen, shade(alpha), ...at(i, 60), ...at(i + 1, 60), ...at(i + 1, 36), ...at(i, 36));
      panel(pen, shade(0.2), middle, middle, ...at(i, 36), ...at(i + 1, 36));
    });
    pen.font = "56px 'Bowlby One',Impact,sans-serif";
    pen.textAlign = 'center';
    pen.fillStyle = 'rgba(255,248,232,.95)';
    pen.fillText('?', middle, 84);
  });
  return new T.SpriteMaterial({ transparent: true, depthWrite: false, map });
}

const bubble = (material) => (parent) => {
  const sprite = new T.Sprite(material);
  sprite.scale.set(0.95, 0.95, 1);
  sprite.position.y = 0.05;
  parent.add(sprite);
  return sprite;
};
export const CRATE = {
  box: bubble(tracingPaper('120,214,255')),
  gold: bubble(tracingPaper('255,236,70', 1.45)),
};
