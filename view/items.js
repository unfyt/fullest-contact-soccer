// How each character looks, sounds and is explained. The rules for them are in sim/items.js and sim.js.
import { T, TEAM } from './setup.js';
import { canvasTex, cloth, fuse, mesh, onShirt, decal } from './scene.js';

const cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), box = (x, y, z) => new T.BoxGeometry(x, y, z), INK = '#16204f';
const CREAM = 0xfff4dc, NAVY = 0x16204f, PI = Math.PI;
// Garments go over the shirt and keep it mostly in team colour. No shadows of their own: the shirt's is the same shape
const wear = make => (parent, team) => { const g = new T.Group(); parent.add(g); make(g, TEAM[team], team); fuse(g); for (const f of g.children) if (f.isGroup) { fuse(f); } g.traverse(o => { o.castShadow = false; }); return g; };
const flap = (g, y, z) => { const f = new T.Group(); f.name = 'flap'; f.position.set(0, y, z); g.add(f); return f; };      // swings from here as you run
const build = make => parent => { const g = new T.Group(); parent.add(g); make(g); return fuse(g); };

// worn goes on the head and replaces the player's own hair or hat. held goes in the left hand, belt around the waist; both
// are optional. icon draws on a 96 by 96 card for the reel, with ink outlines.
export const KIT = {
  gun: {
    name: 'Cowboy', word: 'YEEHAW', jingle: [523, 659, 784],
    worn: build(g => { mesh(cyl(0.62, 0.66, 0.06, 9), 0x3a2418, 0, 0.27, 0, g); mesh(cyl(0.24, 0.33, 0.3), 0x3a2418, 0, 0.42, 0, g); mesh(cyl(0.325, 0.34, 0.08), 0xf0653f, 0, 0.33, 0, g); }),
    held: build(g => { mesh(box(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.32, 0.06, g); mesh(box(0.11, 0.14, 0.26), 0x8a5a34, 0, -0.02, -0.06, g); }),
    // a poncho in team colours, with points front and back
    belt: wear((g, team) => {
      const N = 24, low = i => { const k = Math.cos(i / N * PI * 2); return 0.42 - (k > 0 ? 0.2 : 0.34) * Math.abs(k) ** 1.5; }, ys = [0, 0.4, 0.62, 0.76, 0.9, 1];
      mesh(cloth(N, 5, (i, j) => { const top = 0.8, y = top + (low(i) - top) * ys[j], p = onShirt(i / N * PI * 2, Math.min(y, 0.74), 0.05 + ys[j] * 0.06); p[1] = y; return p; }, (i, j) => [team, team, 0x8a5a34, CREAM, i % 2 ? 0xf0653f : 0x8a5a34][j], { closed: true, both: true }), 0xffffff, 0, 0, 0, g);
    }),
    icon(g) { g.fillStyle = '#8a5a34' ; g.beginPath(); g.ellipse(48, 62, 38, 11, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(27, 58); g.lineTo(33, 26); g.quadraticCurveTo(48, 36, 63, 26); g.lineTo(69, 58); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#f0653f'; g.fillRect(28, 48, 40, 9); },
    help: ['The cowboy', 'Three shots. Standing, hold Fire to aim and let go to shoot. Jogging, a hip shot staggers them and knocks the ball loose. Dive into someone and you lasso them, then drag them along the floor behind you.'],
  },
  luchador: {
    name: 'Luchador', word: 'LUCHA', jingle: [392, 392, 587],
    worn: build(g => {
      mesh(new T.IcosahedronGeometry(0.385, 1), 0xff2e4d, 0, 0.01, 0, g); mesh(cyl(0.05, 0.12, 0.5, 4), 0xffce1f, 0, 0.3, -0.08, g).rotation.x = -0.5;
      for (const s of [-1, 1]) { mesh(decal(CREAM, 0.25, 0.26, s * 0.14, 0.05, 0.032, { r: 0.385, tilt: s * 0.3 }), 0xffffff, 0, 0, 0, g); }
      for (let i = 0; i < 3; i++) mesh(box(0.3 - i * 0.05, 0.05, 0.06), 0xfff4dc, 0, 0.14 - i * 0.13, -0.35, g); mesh(box(0.06, 0.4, 0.05), 0xfff4dc, 0, 0.01, -0.36, g);      // laced up the back
    }),
// a singlet's straps, the champion's belt, and a cape in team colour with a gold edge
    belt: wear((g, team) => {
      mesh(cloth(24, 1, (i, j) => onShirt(i / 24 * PI * 2, j ? 0.13 : 0.27, 0.035), () => 0x3a2418, { closed: true, both: true }), 0xffffff, 0, 0, 0, g); mesh(cyl(0.2, 0.2, 0.07, 8), 0xffce1f, 0, 0.2, 0.515, g).rotation.x = PI / 2; mesh(cyl(0.1, 0.1, 0.1, 5), 0xff2e4d, 0, 0.2, 0.525, g).rotation.x = PI / 2;
      for (const s of [-1, 1]) mesh(cloth(1, 4, (i, j) => onShirt(s * (0.42 - j * 0.03) + (i - 0.5) * 0.3, 0.7 - j * 0.12, 0.03), () => 0xff2e4d), 0xffffff, 0, 0, 0, g);
      const f = flap(g, 0.76, -0.42); mesh(cloth(8, 5, (i, j) => { const x = (i / 4 - 1) * (0.4 + j * 0.05); return [x, -j * 0.155, -0.08 - j * 0.045 + x * x * 0.35 + (i % 2) * 0.035 * j / 5]; }, (i, j) => (i < 1 || i > 6 || j > 3 ? 0xffce1f : team), { both: true }).rotateY(0), 0xffffff, 0, 0, 0, f);
    }),
    icon(g) { g.fillStyle = '#ff2e4d'; g.beginPath(); g.ellipse(48, 50, 29, 34, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff4dc'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(48 + s * 13, 44, 11, 9, s * 0.5, 0, 7); g.fill(); } g.fillRect(38, 64, 20, 8); g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(48 + s * 12, 45, 4.5, 0, 7); g.fill(); } },
    help: ['The luchador', 'Standing, Fire is a parry: get hit during it and they go over your shoulder instead. Bullets bounce off, and you catch a cannon. Jogging, it\'s a lariat that scoops up whoever it hits, or a loose ball. Point the stick and tap Fire again to throw. People fit in the goal, and anyone hit by a thrown person or ball goes down too. Your dive ends in an elbow drop that shakes everyone nearby. If you get grabbed, mash the buttons to wriggle out. A bit slower than everyone else.'],
  },
  magician: {
    name: 'Magician', word: 'TA-DA', jingle: [659, 880, 1175],
    worn: build(g => { mesh(cyl(0.5, 0.5, 0.05, 9), 0x16204f, 0, 0.28, 0, g); mesh(cyl(0.34, 0.29, 0.55, 8), 0x16204f, 0, 0.56, 0, g); mesh(cyl(0.305, 0.3, 0.1, 8), 0xb06bff, 0, 0.36, 0, g); }),
    // a tailcoat: lapels, a bow tie and two long tails. The back stays in team colour
    belt: wear(g => {
      for (const s of [-1, 1]) { mesh(cloth(2, 5, (i, j) => onShirt(s * (0.2 + i * 0.22 + j * 0.05) , 0.7 - j * 0.12, 0.035), () => NAVY, { both: true }), 0xffffff, 0, 0, 0, g); mesh(new T.ConeGeometry(0.13, 0.2, 4), 0xb06bff, s * 0.1, 0.7, 0.475, g).rotation.z = s * PI / 2; }
      mesh(cloth(4, 4, (i, j) => onShirt((i - 2) * 0.11, 0.68 - j * 0.125, 0.03), () => CREAM), 0xffffff, 0, 0, 0, g);
      const f = flap(g, 0.12, -0.44); for (const s of [-1, 1]) mesh(cloth(2, 3, (i, j) => [s * (0.09 + i * (0.2 - j * 0.035)), -j * 0.17, -0.09 - j * 0.03], () => NAVY, { both: true }), 0xffffff, 0, 0, 0, f);
    }),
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
