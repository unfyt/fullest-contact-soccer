// How each character looks, sounds and is explained. The rules for them are in sim/items.js and sim.js.
import { T } from './setup.js';
import { canvasTex, fuse, mesh } from './scene.js';

const cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), box = (x, y, z) => new T.BoxGeometry(x, y, z), INK = '#16204f';
const build = make => parent => { const g = new T.Group(); parent.add(g); make(g); return fuse(g); };

// worn goes on the head and replaces the player's own hair or hat. held goes in the left hand, belt around the waist; both
// are optional. icon draws on a 96 by 96 card for the reel, with ink outlines.
export const KIT = {
  gun: {
    name: 'Cowboy', word: 'YEEHAW', jingle: [523, 659, 784],
    worn: build(g => { mesh(cyl(0.62, 0.66, 0.06, 9), 0x3a2418, 0, 0.2, 0, g); mesh(cyl(0.24, 0.35, 0.3), 0x3a2418, 0, 0.36, 0, g); mesh(cyl(0.355, 0.365, 0.08), 0xf0653f, 0, 0.26, 0, g); }),
    held: build(g => { mesh(box(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.3, 0.06, g); mesh(box(0.11, 0.14, 0.26), 0x8a5a34, 0, 0, -0.06, g); }),
    icon(g) { g.fillStyle = '#8a5a34'; g.beginPath(); g.ellipse(48, 62, 38, 11, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(27, 58); g.lineTo(33, 26); g.quadraticCurveTo(48, 36, 63, 26); g.lineTo(69, 58); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#f0653f'; g.fillRect(28, 48, 40, 9); },
    help: ['The cowboy', 'Three shots. Standing, hold Fire to aim and let go to shoot. Jogging, a hip shot staggers them and knocks the ball loose. Dive into someone and you lasso them, then drag them along the floor behind you.'],
  },
  luchador: {
    name: 'Luchador', word: 'LUCHA', jingle: [392, 392, 587],
    worn: build(g => {
      mesh(new T.IcosahedronGeometry(0.385, 1), 0xff2e4d, 0, 0.01, 0, g); mesh(cyl(0.05, 0.12, 0.5, 4), 0xffce1f, 0, 0.3, -0.08, g).rotation.x = -0.5;
      for (const s of [-1, 1]) { mesh(box(0.2, 0.2, 0.06), 0xfff4dc, s * 0.14, 0.03, 0.34, g).rotation.z = s * 0.35; mesh(box(0.09, 0.11, 0.05), 0x16204f, s * 0.13, 0.02, 0.38, g); } mesh(box(0.22, 0.09, 0.06), 0xfff4dc, 0, -0.17, 0.32, g);
      for (let i = 0; i < 3; i++) mesh(box(0.3 - i * 0.05, 0.05, 0.06), 0xfff4dc, 0, 0.14 - i * 0.13, -0.35, g); mesh(box(0.06, 0.4, 0.05), 0xfff4dc, 0, 0.01, -0.36, g);      // laced up the back
    }),
    belt: build(g => { mesh(cyl(0.33, 0.33, 0.13, 6), 0x3a2418, 0, 0.05, 0, g); mesh(box(0.3, 0.22, 0.08), 0xffce1f, 0, 0.05, 0.3, g); }),
    icon(g) { g.fillStyle = '#ff2e4d'; g.beginPath(); g.ellipse(48, 50, 29, 34, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff4dc'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(48 + s * 13, 44, 11, 9, s * 0.5, 0, 7); g.fill(); } g.fillRect(38, 64, 20, 8); g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(48 + s * 12, 45, 4.5, 0, 7); g.fill(); } },
    help: ['The luchador', 'Standing, Fire is a parry: get hit during it and they go over your shoulder instead. Bullets bounce off, and you catch a cannon. Jogging, it\'s a lariat that scoops up whoever it hits, or a loose ball. Point the stick and tap Fire again to throw. People fit in the goal, and anyone hit by a thrown person or ball goes down too. Your dive ends in an elbow drop that shakes everyone nearby. If you get grabbed, mash the buttons to wriggle out. A bit slower than everyone else.'],
  },
  magician: {
    name: 'Magician', word: 'TA-DA', jingle: [659, 880, 1175],
    worn: build(g => { mesh(cyl(0.5, 0.5, 0.05, 9), 0x16204f, 0, 0.22, 0, g); mesh(cyl(0.34, 0.29, 0.55, 8), 0x16204f, 0, 0.5, 0, g); mesh(cyl(0.305, 0.3, 0.1, 8), 0xb06bff, 0, 0.3, 0, g); }),
    held: build(g => { mesh(box(0.07, 0.62, 0.07), 0x16204f, 0, -0.24, 0.05, g); mesh(box(0.09, 0.14, 0.09), 0xfff4dc, 0, -0.58, 0.05, g); }),
    icon(g) { g.fillStyle = '#4a3a8c'; g.beginPath(); g.ellipse(48, 70, 36, 9, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(29, 68); g.lineTo(25, 18); g.lineTo(71, 18); g.lineTo(67, 68); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#d5a8ff'; g.fillRect(28, 54, 40, 10); },
    help: ['The magician', 'Rare: only gold bubbles can hold one. Standing, Fire lifts the ball into the air from a distance, even off someone\'s feet. Then flick any way you like and it flies there, flattening whoever it meets. On a keyboard, tap a direction twice. Jogging, you swap places with the nearest opponent in front of you. If they had the ball, you have it now. Dive into someone and you come out behind them, with the ball if they had it. No punches, so barely any damage.'],
  },
};
// Cards for the reel over your head. Rare ones are gold.
export const cards = Object.fromEntries(Object.entries(KIT).map(([id, k]) => [id, rare => canvasTex(96, 96, g => { g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = rare ? '#ffce1f' : '#fff4dc'; g.beginPath(); g.roundRect(4, 4, 88, 88, 16); g.fill(); g.stroke(); k.icon(g); })]));
// The bubbles they come in: see-through, and one flat picture each, so they're easy to ignore and cheap to draw
const bubble = (rgb, k = 1, size = 128, c = size / 2) => new T.SpriteMaterial({ transparent: true, depthWrite: false, map: canvasTex(size, size, g => {
  const fill = g.createRadialGradient(c, c, 14, c, c, 58); fill.addColorStop(0, `rgba(${rgb},${0.1 * k})`); fill.addColorStop(0.75, `rgba(${rgb},${0.28 * k})`); fill.addColorStop(1, `rgba(${rgb},${Math.min(1, 0.75 * k)})`);
  g.fillStyle = fill; g.beginPath(); g.arc(c, c, 58, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(c, c, 46, 3.5, 4.4); g.stroke();
  g.font = "62px 'Bowlby One',Impact,sans-serif"; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('?', c, 87);
}) });
const float = material => parent => { const s = new T.Sprite(material); s.scale.set(0.95, 0.95, 1); s.position.y = 0.05; parent.add(s); return s; };
export const CRATE = { box: float(bubble('70,190,255')), gold: float(bubble('255,236,70', 2)) };
