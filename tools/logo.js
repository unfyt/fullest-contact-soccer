// Draws the logo and writes it into index.html, so the loading screen has it before anything else arrives,
// and into docs/ for the readme. After changing it: node tools/logo.js The letters are folded from one strip
// of card. At each corner the strip turns over, which cuts the corner off and leaves a darker triangle.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// half the strip's width, then the middle line, the bottom line and the height
const HALF = 13;
const MID = 56;
const LOW = 99;
const H = 112;
// Each letter: how wide, then its strips, back to front
const LETTERS = {
  W: [
    108,
    [
      [12, 0],
      [31, 100],
      [54, 26],
      [77, 100],
      [96, 0],
    ],
  ],
  A: [
    84,
    [
      [24, 76],
      [60, 76],
    ],
    [
      [12, H],
      [42, 13],
      [72, H],
    ],
  ],
  L: [
    64,
    [
      [13, 0],
      [13, LOW],
      [64, LOW],
    ],
  ],
  K: [
    76,
    [
      [68, 0],
      [24, MID],
      [70, H],
    ],
    [
      [13, 0],
      [13, H],
    ],
  ],
  I: [
    26,
    [
      [13, 0],
      [13, H],
    ],
  ],
  T: [
    68,
    [
      [34, 5],
      [34, H],
    ],
    [
      [0, 13],
      [68, 13],
    ],
  ],
  F: [
    62,
    [
      [13, MID],
      [54, MID],
    ],
    [
      [62, 13],
      [13, 13],
      [13, H],
    ],
  ],
  O: [78, [[13, 13], [65, 13], [65, LOW], [13, LOW], 'round']],
};
// upright, lying flat, folded over
const TONES = {
  ink: ['#1f2b66', '#16204f', '#0d1538'],
  blue: ['#3558f0', '#2748e0', '#1a34ad'],
  coral: ['#f77e57', '#f0653f', '#c84a28'],
};
const r = (n) => Math.round(n * 10) / 10;
const path = (pts) => `M${pts.map((p) => p.map(r).join(' ')).join('L')}Z`;
const poly = (pts, tone) => `<path d="${path(pts)}" fill="${tone}"/>`;
const toward = (a, b) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

function strip(points, [upright, flat, over], out, shape) {
  const closed = points.at(-1) === 'round';
  const p = closed ? points.slice(0, -1) : points;
  const n = p.length;
  const folds = [];
  const flaps = [];
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const [x, y] = p[i];
    const u = toward(p[i], p[(i + n - 1) % n]);
    const v = toward(p[i], p[(i + 1) % n]);
    const m = Math.hypot(u[0] + v[0], u[1] + v[1]);
    const b = [(u[0] + v[0]) / m, (u[1] + v[1]) / m];
    const half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2;
    const e = HALF / Math.cos(half);
    const k = Math.min(HALF / Math.sin(half), 40);
    const fold = [
      [x - b[1] * e, y + b[0] * e],
      [x + b[1] * e, y - b[0] * e],
    ];
    folds[i] = fold;
    flaps.push([...fold, [x + b[0] * k, y + b[1] * k]]);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = p[i];
    const c = p[(i + 1) % n];
    const d = toward(a, c);
    const q = [-d[1] * HALF, d[0] * HALF];
    const end = (P, f) =>
      !f
        ? [
            [P[0] + q[0], P[1] + q[1]],
            [P[0] - q[0], P[1] - q[1]],
          ]
        : (f[0][0] - P[0]) * q[0] + (f[0][1] - P[1]) * q[1] > 0
          ? f
          : [f[1], f[0]];
    const [a1, a2] = end(a, folds[i]);
    const [c1, c2] = end(c, folds[(i + 1) % n]);
    shape.push([a1, c1, c2, a2]);
    out.push(poly([a1, c1, c2, a2], Math.abs(d[1]) < 0.3 ? flat : upright));
  }
  for (const f of flaps) {
    out.push(poly(f, over));
  }
}
// blank is the outline, before it's coloured in
function letter(ch, tone, x, y, blank, turn = 0) {
  const out = [];
  const shape = [];
  for (const s of LETTERS[ch].slice(1)) {
    strip(s, TONES[tone], out, shape);
  }
  const d = shape.map(path).join('');
  return `<g transform="translate(${r(x)} ${r(y)})${turn ? ` rotate(${turn} 26 ${H})` : ''}">${blank ? `<path d="${d}" fill="none" stroke="#16204f" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="#fffaf0"/>` : out.join('')}</g>`;
}
const word = (text, tone, x, y, blank) =>
  [...text]
    .map((c) => {
      const s = letter(c, tone, x, y, blank);
      x += LETTERS[c][0] + 9;
      return s;
    })
    .join('');
const plaster = (x, y, turn) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M-38-11H38L42-5V7L38 12H-38L-42 6V-6Z" fill="#f2c29b"/><path d="M-13-11H13V12H-13Z" fill="#dba67c"/></g>`;
const logo = (blank) =>
  word('WALK', 'ink', 0, 6, blank) +
  word('IT', 'coral', 395, 6, blank) +
  word('OF', 'blue', 120, 138, blank) +
  letter('F', 'blue', 298, 138, blank, 17) +
  (blank ? '' : plaster(300, 222, -24)); // the last F has seen better days

const symbol = (id, blank) => `<symbol id="${id}" viewBox="-8 -4 512 264">${logo(blank)}</symbol>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-34 -12 140 140"><path d="M-34-12H106V128H-34Z" fill="#fff4dc"/>${letter('F', 'blue', 0, 0, false, 12)}${plaster(28, 88, -24)}</svg>`;
const file = new URL('../index.html', import.meta.url);
const page = readFileSync(file, 'utf8');
const swap = (text, name, inside) => {
  const re = new RegExp(`(<!-- ${name} -->)[^]*?(<!-- /${name} -->)`);
  if (!re.test(text)) {
    throw new Error(`index.html has no place for the ${name}`);
  }
  return text.replace(re, (_, a, b) => a + inside + b);
};
// on its own piece of paper, so it reads on GitHub's dark theme too
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../docs/logo.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -44 616 344"><path d="M-60-38L120-44L330-39L556-44L551 120L556 296L300 300L90 295L-56 300L-60 130Z" fill="#fff4dc"/>${logo(false)}</svg>\n`,
);
writeFileSync(
  file,
  swap(
    swap(page, 'icon', `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">`),
    'logo',
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbol('logoBlank', true)}${symbol('logoCard', false)}</svg>`,
  ),
);
