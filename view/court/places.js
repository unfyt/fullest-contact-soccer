// The places you can play. Only for looks: nothing here changes how the game plays. Every match picks one at
// random, and online the host picks for everyone.
//
// To add one: an entry at the end of PLACES. On a phone held upright you mostly see the floor, so give it a
// floor of its own, in tones close to the court so players and the ball stand out.
import { PITCH } from '../../sim.js';
import { T, rand } from '../base/setup.js';
import { canvasTex, dummy, mesh, tint } from '../base/scene.js';

const { w: WIDTH, l: LENGTH } = PITCH;
const SIDE = WIDTH / 2; // from the middle to the boards
const END = LENGTH / 2; // and to the goal line
const BOTH = [-1, 1]; // left and right, or one end and the other
const FULL_TURN = Math.PI * 2;

const CREAM = 0xfff4dc;
const NAVY = 0x16204f;
const ORANGE = 0xf0653f;
const TEAL = 0x3aa7a0;
const LAMP = 0xffe36b;
const WOOD = 0xb0703f;
export const SHIRTS = [0x2748e0, 0xffce1f, CREAM, ORANGE];

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const tube = (top, bottom, height, sides) => new T.CylinderGeometry(top, bottom, height, sides);

// ---------- Things to put around it ----------
// Rows of seats on all four sides. full: how likely each one is taken. wider: how much longer each row behind
// the goals is than the one in front
const ROW = { height: 0.9, depth: 1.5, seatsAlongSide: 24, seatsAlongEnd: 16 };
const rowHeight = (row) => ROW.height + row * ROW.height;
const rowAtSide = (row) => SIDE + 2.6 + row * ROW.depth;
const rowAtEnd = (row) => END + 4.6 + row * ROW.depth;
function addTerraces(group, sit, { rows, tones, full, wider = 0 }) {
  for (let row = 0; row < rows; row++) {
    const height = rowHeight(row);
    const tone = tones[row % 2];
    for (const side of BOTH) {
      const x = side * rowAtSide(row);
      const z = side * rowAtEnd(row);
      mesh(box(ROW.depth, height, LENGTH), tone, x, height / 2, 0, group, false);
      mesh(box(WIDTH + wider * row * 2, height, ROW.depth), tone, 0, height / 2, z, group, false);
      for (let seat = 0; seat < ROW.seatsAlongSide; seat++) {
        if (Math.random() < full) {
          sit(x, height, -END + 1 + seat * 1.38);
        }
      }
      for (let seat = 0; seat < ROW.seatsAlongEnd; seat++) {
        if (Math.random() < full) {
          sit(-SIDE + 1 + seat * 1.33, height, z);
        }
      }
    }
  }
}

const LEAVES = [
  { radius: 1.9, height: 2.1, y: 2.3, tone: 0x2f7a4d },
  { radius: 1.5, height: 1.8, y: 3.6, tone: 0x37895a },
  { radius: 0.95, height: 1.5, y: 4.8, tone: 0x419a66 },
];
function addTree(group, x, z, size) {
  mesh(tube(0.2 * size, 0.28 * size, 1.6 * size, 5), 0x7a4a2c, x, 0.8 * size, z, group);
  LEAVES.forEach(({ radius, height, y, tone }, i) => {
    const layer = mesh(tube(0.05, radius * size, height * size, 6), tone, x, y * size, z, group);
    layer.rotation.y = i + x;
  });
}

function addCar(group, x, z, turn, paint) {
  const car = new T.Group();
  mesh(box(1.9, 0.75, 4), paint, 0, 0.75, 0, car);
  const roof = mesh(tube(0.95, 1.28, 0.75, 4), CREAM, 0, 1.5, 0.1, car);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 1.35;
  for (const side of BOTH) {
    for (const end of BOTH) {
      const wheel = mesh(tube(0.38, 0.38, 0.3, 6), NAVY, side * 0.9, 0.38, end * 1.3, car);
      wheel.rotation.z = Math.PI / 2;
    }
    mesh(box(0.4, 0.22, 0.06), LAMP, side * 0.6, 0.85, 2.02, car);
  }
  car.position.set(x, 0, z);
  car.rotation.y = turn;
  car.updateMatrix();
  // Its pieces go straight into the group, so fuse can join them with everything else
  for (const piece of [...car.children]) {
    piece.updateMatrix();
    piece.matrix.premultiply(car.matrix);
    piece.matrix.decompose(piece.position, piece.quaternion, piece.scale);
    group.add(piece);
  }
}

// draw gets a canvas 512 across, and as tall as the sign's shape makes it
function addSign(group, { width, height, y, z, draw }) {
  const map = canvasTex(512, Math.round((512 * height) / width), draw);
  const material = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
  mesh(new T.PlaneGeometry(width, height), material, 0, y, z, group, false);
}

// A ring of plain blocks in the distance
const BUILDINGS = 100;
function addCity(group, tones) {
  const blocks = new T.InstancedMesh(box(1, 1, 1), new T.MeshLambertMaterial(), BUILDINGS);
  for (let i = 0; i < BUILDINGS; i++) {
    const angle = (i / BUILDINGS) * FULL_TURN;
    const distance = rand(42, 64);
    const height = rand(5, 20);
    dummy.position.set(Math.cos(angle) * distance, height / 2, Math.sin(angle) * distance);
    dummy.scale.set(rand(5, 9), height, rand(5, 9));
    dummy.updateMatrix();
    blocks.setMatrixAt(i, dummy.matrix);
    blocks.setColorAt(i, tint.set(tones[i % tones.length]));
  }
  dummy.scale.set(1, 1, 1);
  blocks.frustumCulled = false;
  group.add(blocks);
}

// ---------- Floors ----------
// Drawn in metres from the middle of the court. Big flat shapes, close to the court's own colour, so players
// and the ball always stand out
function drawPatch(pen, x, y, radius, tone, { corners = 7, stretch = 1.4 } = {}) {
  pen.fillStyle = tone;
  pen.beginPath();
  for (let i = 0; i < corners; i++) {
    const angle = (i / corners) * FULL_TURN;
    const uneven = radius * (0.8 + Math.abs(Math.sin(i * 5 + x)) * 0.4);
    pen.lineTo(x + Math.cos(angle) * uneven * stretch, y + Math.sin(angle) * uneven);
  }
  pen.fill();
}

function drawSlabs(pen, tone, size) {
  pen.strokeStyle = tone;
  pen.lineWidth = 0.07;
  pen.beginPath();
  for (let x = -SIDE; x <= SIDE; x += size) {
    pen.moveTo(x, -END);
    pen.lineTo(x, END);
  }
  for (let y = -END; y <= END; y += size) {
    pen.moveTo(-SIDE, y);
    pen.lineTo(SIDE, y);
  }
  pen.stroke();
}

// ---------- The places ----------
// A T-shirt on the line, hanging from its hem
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
function addWashing(group, end) {
  const front = new T.ShapeGeometry(new T.Shape(TEE.map(([x, y]) => new T.Vector2(x, y))));
  const back = front.clone().rotateY(Math.PI);
  const z = end * (END + 9.2);
  for (const side of BOTH) {
    mesh(tube(0.14, 0.18, 7.5, 5), NAVY, side * 11, 3.75, z, group);
  }
  const line = mesh(tube(0.035, 0.035, 22, 4), CREAM, 0, 7.2, z, group, false);
  line.rotation.z = Math.PI / 2;
  for (let i = 0; i < 9; i++) {
    const color = SHIRTS[(i + (end > 0)) % SHIRTS.length];
    for (const shape of [front, back]) {
      const shirt = mesh(shape, color, -9 + i * 2.25, 7.2, z, group, false);
      shirt.scale.setScalar(0.95 + (i % 3) * 0.12);
      shirt.rotation.y = Math.sin(i * 9) * 0.3;
    }
  }
}

const BAY = '#c6c6d6'; // the car park's lines
const ROAD_ARROW = [
  [-0.25, 1.6],
  [0.25, 1.6],
  [0.25, -0.4],
  [0.9, -0.4],
  [0, -1.7],
  [-0.9, -0.4],
  [-0.25, -0.4],
];
const BAYS = { count: 12, from: -17, width: 3.1 };

function addParkedCars(group) {
  const paints = [ORANGE, CREAM, TEAL, 0x5f8fd8, 0xffce1f, NAVY];
  for (const side of BOTH) {
    const x = side * (SIDE + 5.4);
    for (let i = 0; i < BAYS.count; i++) {
      mesh(box(5.2, 0.03, 0.14), CREAM, x, 0.01, BAYS.from + i * BAYS.width, group, false);
      const isEmpty = i % 5 === 3;
      if (!isEmpty) {
        const paint = paints[(i * 5 + (side > 0 ? 2 : 0)) % paints.length];
        const turn = (-side * Math.PI) / 2 + Math.sin(i * 3) * 0.06;
        addCar(group, side * (SIDE + 5.4 + Math.sin(i * 5) * 0.3), -15.4 + i * BAYS.width, turn, paint);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const isEmpty = i === 3;
    if (!isEmpty) {
      const paint = paints[(i * 4 + 1) % paints.length];
      addCar(group, -9.6 + i * 3.2, END + 7.5, Math.PI + Math.sin(i * 4) * 0.08, paint);
    }
  }
}

function addSupermarket(group) {
  const front = -END - 13;
  mesh(box(34, 7, 8), CREAM, 0, 3.5, front - 4, group);
  mesh(box(34.4, 1.7, 8.4), TEAL, 0, 6.6, front - 4, group);
  mesh(box(26, 3, 0.1), 0x8fd6ea, 0, 1.9, front + 0.05, group, false); // the window
  for (let i = -4; i < 5; i++) {
    mesh(box(0.2, 3, 0.2), NAVY, i * 3.2, 1.9, front + 0.1, group, false);
  }
  addSign(group, {
    width: 12,
    height: 1.5,
    y: 6.6,
    z: front + 0.25,
    draw(pen) {
      pen.fillStyle = '#3aa7a0';
      pen.fillRect(0, 0, 512, 64);
      pen.fillStyle = '#fff4dc';
      pen.textAlign = 'center';
      pen.font = "52px 'Bowlby One',Impact,sans-serif";
      pen.fillText('SUPERMARKET', 256, 51);
    },
  });
}

function addTrolley(group, x, z) {
  mesh(box(0.85, 0.5, 1.15), 0xc9cede, x, 0.85, z, group);
  mesh(box(0.7, 0.1, 1), 0x767a96, x, 0.25, z, group);
  mesh(box(0.85, 0.08, 0.08), ORANGE, x, 1.2, z + 0.72, group);
}

function addStreetLight(group, x, z) {
  mesh(tube(0.12, 0.2, 9, 5), NAVY, x, 4.5, z, group);
  mesh(box(1.8, 0.2, 0.6), LAMP, x - Math.sign(x) * 0.8, 9, z, group);
}

function addFloodlights(group) {
  for (const side of BOTH) {
    for (const end of BOTH) {
      const x = side * 25;
      const z = end * 31;
      mesh(tube(0.35, 0.6, 20, 5), NAVY, x, 10, z, group);
      mesh(box(5, 3, 0.5), CREAM, x, 21, z, group).rotation.y = Math.atan2(-x, -z);
    }
  }
}

//   name     goes up as the match opens
//   sky      also the colour things fade into in the distance
//   ground   everything past the boards
//   court    two tones, in stripes
//   ads      what's on the boards, four of them
//   floor    draws on the court, in metres from the middle
//   build    adds what's around it to group, and says where people sit(x, y, z) and where each dog(x, z) is
export const PLACES = {
  // Somebody's washing is out
  street: {
    name: 'WASHING DAY',
    sky: 0x8fd6ea,
    ground: TEAL,
    court: ['#f47650', '#f0653f'],
    ads: ['NO REFS', 'PLAY ON', 'SHOVE FIRST', 'WALK IT OFF'],
    floor(pen) {
      drawSlabs(pen, '#e25c37', 5.5);
      drawPatch(pen, -6, 8, 1.7, '#e6613b', { corners: 5 });
      drawPatch(pen, 7, -4, 1.3, '#e6613b', { corners: 6 });
      // Hopscotch
      pen.strokeStyle = '#f9a07f';
      pen.lineWidth = 0.09;
      for (let i = 0; i < 6; i++) {
        pen.strokeRect(6.2 + (i % 3 === 2 ? -0.5 : 0), 4 + i * 1.02, 1, 1);
      }
    },
    build(group, sit) {
      addTerraces(group, sit, { rows: 3, tones: [0x2c8f8a, 0x319c96], full: 0.78 });
      addCity(group, [CREAM, 0xf7b59a, 0x5f8fd8, 0xffdf7a]);
      for (const end of BOTH) {
        addWashing(group, end);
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
    floor(pen) {
      const mud = '#8a8a58';
      const worn = '#7d9558';
      for (const side of BOTH) {
        drawPatch(pen, 0, side * 13.6, 3.6, mud, { corners: 9, stretch: 1.3 });
        drawPatch(pen, side * 1.2, side * 11, 1.6, mud);
      }
      drawPatch(pen, 0, 0, 1.9, mud, { corners: 8, stretch: 1.2 });
      drawPatch(pen, -7.5, 4, 1.1, worn, { corners: 6 });
      drawPatch(pen, 7, -6, 1.4, worn);
    },
    build(group, sit, dog) {
      const sideOf = (i) => (i % 2 ? 1 : -1);
      for (let i = 0; i < 46; i++) {
        const angle = (i / 46) * FULL_TURN + rand(-0.05, 0.05);
        const distance = rand(1, 1.5);
        addTree(group, Math.cos(angle) * 21 * distance, Math.sin(angle) * 27 * distance, rand(1, 1.7));
      }
      for (let i = 0; i < 11; i++) {
        sit(sideOf(i) * (SIDE + rand(1.6, 3)), 0, rand(-14, 14));
      }
      for (let i = 0; i < 8; i++) {
        sit(-9 + i * 2.5 + rand(-0.6, 0.6), 0, sideOf(i) * (END + rand(4, 5.5)));
      }
      for (let i = 0; i < 9; i++) {
        if (i < 5) {
          dog(sideOf(i) * (SIDE + 1.5), rand(-13, 13));
        } else {
          dog(-8 + (i - 5) * 5, sideOf(i) * (END + 3.6));
        }
      }
      // A picnic
      mesh(box(5, 0.05, 3.4), ORANGE, 14.2, 0.02, -6, group, false);
      mesh(box(0.8, 0.5, 0.55), CREAM, 14.4, 0.28, -6.3, group);
      const benches = [
        [-14, -3],
        [-14, 5],
        [14, 9],
      ];
      for (const [x, z] of benches) {
        mesh(box(0.6, 0.14, 2.6), WOOD, x, 0.55, z, group);
        mesh(box(0.14, 0.6, 2.6), WOOD, x + Math.sign(x) * 0.32, 1, z, group);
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
    floor(pen) {
      pen.strokeStyle = BAY;
      pen.lineWidth = 0.16;
      pen.beginPath();
      for (const side of BOTH) {
        for (let i = 0; i < BAYS.count; i++) {
          const y = BAYS.from + i * BAYS.width;
          pen.moveTo(side * SIDE, y);
          pen.lineTo(side * 6, y);
        }
      }
      pen.stroke();
      pen.fillStyle = BAY;
      for (const end of BOTH) {
        pen.save();
        pen.translate(0, end * 8);
        pen.scale(1, end);
        pen.beginPath();
        for (const [x, y] of ROAD_ARROW) {
          pen.lineTo(x, y);
        }
        pen.fill();
        pen.restore();
      }
      const oil = '#85859f';
      drawPatch(pen, -8.3, 6.8, 0.8, oil);
      drawPatch(pen, 8.6, -5.3, 1, oil, { corners: 6 });
    },
    build(group, sit) {
      addParkedCars(group);
      addSupermarket(group);
      const trolleys = [
        [-6, -5.6],
        [-4.6, -5.6],
        [-3.2, -5.6],
        [9, -6.4],
      ];
      for (const [x, behind] of trolleys) {
        addTrolley(group, x, -END + behind);
      }
      const lights = [
        [-15.5, -17],
        [15.5, -17],
        [-15.5, 17],
        [15.5, 17],
      ];
      for (const [x, z] of lights) {
        addStreetLight(group, x, z);
      }
      for (let i = 0; i < 20; i++) {
        const side = i % 2 ? 1 : -1;
        sit(side * (SIDE + rand(1.2, 1.9)), 0, rand(-15, 15));
      }
      for (let i = 0; i < 9; i++) {
        sit(-9 + i * 2.2, 0, -END - rand(4, 7));
      }
      for (let i = 0; i < 6; i++) {
        sit(-8 + i * 3, 0, END + 4);
      }
      addCity(group, [0xf7b59a, 0xe88f72, 0xd9785f]);
    },
  },

  // The big one. Nobody came
  big: {
    name: 'SOLD OUT',
    sky: 0x2f3575,
    ground: 0x232a66,
    court: ['#3fae9f', '#39a294'],
    ads: ['SOLD OUT', 'PLEASE CLAP', 'SOLD OUT', 'NO REFS'],
    floor(pen) {
      // Mown in stripes, with the corners marked
      pen.fillStyle = '#ffffff12';
      for (const stripe of [0, 2]) {
        pen.fillRect(-SIDE + stripe * 5.5, -END, 5.5, LENGTH);
      }
      pen.fillStyle = '#36988b';
      for (const side of BOTH) {
        for (const end of BOTH) {
          pen.beginPath();
          pen.arc(side * SIDE, end * END, 2.2, 0, 7);
          pen.fill();
        }
      }
    },
    build(group, sit) {
      addTerraces(group, sit, { rows: 9, tones: [0x4a52a8, 0x5660bb], full: 0, wider: 1 });
      // All ten of them
      const alongSides = [
        { side: 1, row: 1, z: -4 },
        { side: 1, row: 1, z: -2.6 },
        { side: -1, row: 2, z: 6 },
        { side: -1, row: 5, z: -9 },
        { side: 1, row: 6, z: 11 },
      ];
      for (const { side, row, z } of alongSides) {
        sit(side * rowAtSide(row), rowHeight(row), z);
      }
      const behindGoals = [
        { x: -2, row: 0, end: -1 },
        { x: 6, row: 3, end: -1 },
        { x: -7, row: 6, end: -1 },
        { x: 3, row: 1, end: 1 },
        { x: -5, row: 4, end: 1 },
      ];
      for (const { x, row, end } of behindGoals) {
        sit(x, rowHeight(row), end * rowAtEnd(row));
      }
      addFloodlights(group);
      addSign(group, {
        width: 10,
        height: 4,
        y: 12.4,
        z: -END - 19,
        draw(pen) {
          pen.fillStyle = '#16204f';
          pen.fillRect(0, 0, 512, 205);
          pen.fillStyle = '#ffce1f';
          pen.textAlign = 'center';
          pen.font = "40px 'Bowlby One',Impact,sans-serif";
          pen.fillText('ATTENDANCE', 256, 66);
          pen.font = "100px 'Bowlby One',Impact,sans-serif";
          pen.fillText('10', 256, 170);
        },
      });
    },
  },
};
