// Draws the logo and writes it into index.html, so the loading screen has it before anything else arrives,
// and into docs/ for the readme. It draws the tab icon too. After changing either: node tools/logo.js
// The letters are folded from one strip of card. At each corner the strip turns over, which cuts the corner
// off and leaves a darker triangle.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// ---------- The letters ----------
const HALF = 13; // half the strip's width
// How far down things are: the middle line, the bottom line, and the bottom of the letter
const MIDDLE = 56;
const LOW = 99;
const HEIGHT = 112;
const GAP = 9; // between letters

// Each strip is the points it goes through, back to front. closed: it ends where it began
const LETTERS = {
  W: { width: 108, strips: [{ points: '12,0 31,100 54,26 77,100 96,0' }] },
  A: { width: 84, strips: [{ points: '24,76 60,76' }, { points: `12,${HEIGHT} 42,13 72,${HEIGHT}` }] },
  L: { width: 64, strips: [{ points: `13,0 13,${LOW} 64,${LOW}` }] },
  K: { width: 76, strips: [{ points: `68,0 24,${MIDDLE} 70,${HEIGHT}` }, { points: `13,0 13,${HEIGHT}` }] },
  I: { width: 26, strips: [{ points: `13,0 13,${HEIGHT}` }] },
  T: { width: 68, strips: [{ points: `34,5 34,${HEIGHT}` }, { points: '0,13 68,13' }] },
  F: { width: 62, strips: [{ points: `13,${MIDDLE} 54,${MIDDLE}` }, { points: `62,13 13,13 13,${HEIGHT}` }] },
  O: { width: 78, strips: [{ points: `13,13 65,13 65,${LOW} 13,${LOW}`, closed: true }] },
};
const INK = '#16204f';
const PAPER = '#fff4dc';
const COLORS = {
  ink: { upright: '#1f2b66', flat: INK, fold: '#0d1538' },
  blue: { upright: '#3558f0', flat: '#2748e0', fold: '#1a34ad' },
  coral: { upright: '#f77e57', flat: '#f0653f', fold: '#c84a28' },
};

// ---------- Drawing with points, which are [x, y] ----------
const round = (number) => Math.round(number * 10) / 10;
const readPoints = (text) => text.split(' ').map((point) => point.split(',').map(Number));
const pathThrough = (points) => `M${points.map((point) => point.map(round).join(' ')).join('L')}Z`;
const fill = (points, color) => `<path d="${pathThrough(points)}" fill="${color}"/>`;

// From a point, some distance in a direction
const move = ([x, y], [wayX, wayY], distance) => [x + wayX * distance, y + wayY * distance];
const turnLeft = ([wayX, wayY]) => [-wayY, wayX];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
function lengthOne([x, y]) {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
}
const directionTo = (from, to) => lengthOne([to[0] - from[0], to[1] - from[1]]);

// ---------- Folding ----------
// Where the strip turns over at a corner. crease: both ends of the fold. flap: the triangle it leaves
function foldAt(corner, before, after) {
  const back = directionTo(corner, before);
  const on = directionTo(corner, after);
  const inward = lengthOne([back[0] + on[0], back[1] + on[1]]);
  const halfAngle = Math.acos(dot(back, on)) / 2;
  const reach = HALF / Math.cos(halfAngle);
  const depth = Math.min(HALF / Math.sin(halfAngle), 40);
  const crease = [move(corner, turnLeft(inward), reach), move(corner, turnLeft(inward), -reach)];
  return { crease, flap: [...crease, move(corner, inward, depth)] };
}

// The two corners at one end of a piece, left one first: along its fold, or cut straight across
function endOf(point, way, fold) {
  const left = turnLeft(way);
  if (!fold) {
    return [move(point, left, HALF), move(point, left, -HALF)];
  }
  const [first, second] = fold.crease;
  const isLeft = dot([first[0] - point[0], first[1] - point[1]], left) > 0;
  return isLeft ? [first, second] : [second, first];
}

// The pieces of card in one strip, and the flaps where it folds
function foldStrip({ points: text, closed }) {
  const points = readPoints(text);
  const count = points.length;
  const isCorner = (i) => closed || (i > 0 && i < count - 1);
  const folds = points.map(
    (point, i) => isCorner(i) && foldAt(point, points[(i + count - 1) % count], points[(i + 1) % count]),
  );
  const pieces = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const next = (i + 1) % count;
    const way = directionTo(points[i], points[next]);
    const [startLeft, startRight] = endOf(points[i], way, folds[i]);
    const [endLeft, endRight] = endOf(points[next], way, folds[next]);
    pieces.push({
      corners: [startLeft, endLeft, endRight, startRight],
      isFlat: Math.abs(way[1]) < 0.3,
    });
  }
  return { pieces, flaps: folds.filter(Boolean).map((fold) => fold.flap) };
}

function drawInColor(strips, { upright, flat, fold }) {
  const drawStrip = ({ pieces, flaps }) => [
    ...pieces.map(({ corners, isFlat }) => fill(corners, isFlat ? flat : upright)),
    ...flaps.map((flap) => fill(flap, fold)),
  ];
  return strips.flatMap(drawStrip).join('');
}
// Before it's coloured in: white, with an outline
function drawBlank(strips) {
  const pieces = strips.flatMap((strip) => strip.pieces);
  const path = pieces.map(({ corners }) => pathThrough(corners)).join('');
  return (
    `<path d="${path}" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="${path}" fill="#fffaf0"/>`
  );
}

// ---------- The logo ----------
// tilt: in degrees, round its bottom left corner
function drawLetter(name, { color, x, y, isBlank = false, tilt = 0 }) {
  const strips = LETTERS[name].strips.map(foldStrip);
  const inside = isBlank ? drawBlank(strips) : drawInColor(strips, COLORS[color]);
  const tilted = tilt ? ` rotate(${tilt} 26 ${HEIGHT})` : '';
  return `<g transform="translate(${round(x)} ${round(y)})${tilted}">${inside}</g>`;
}
function drawWord(word, { x, ...rest }) {
  let across = x;
  let drawn = '';
  for (const name of word) {
    drawn += drawLetter(name, { x: across, ...rest });
    across += LETTERS[name].width + GAP;
  }
  return drawn;
}
const drawPlaster = (x, y, tilt) =>
  `<g transform="translate(${x} ${y}) rotate(${tilt})">` +
  '<path d="M-38-11H38L42-5V7L38 12H-38L-42 6V-6Z" fill="#f2c29b"/>' +
  '<path d="M-13-11H13V12H-13Z" fill="#dba67c"/></g>';

function drawLogo(isBlank) {
  const words =
    drawWord('WALK', { color: 'ink', x: 0, y: 6, isBlank }) +
    drawWord('IT', { color: 'coral', x: 395, y: 6, isBlank }) +
    drawWord('OF', { color: 'blue', x: 120, y: 138, isBlank });
  // The last F has seen better days
  const lastLetter = drawLetter('F', { color: 'blue', x: 298, y: 138, isBlank, tilt: 17 });
  return words + lastLetter + (isBlank ? '' : drawPlaster(300, 222, -24));
}

// ---------- Where it goes ----------
const svg = (viewBox, inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inside}</svg>`;
const symbol = (id, inside) => `<symbol id="${id}" viewBox="-8 -4 512 264">${inside}</symbol>`;

function drawIcon() {
  const paper = `<path d="M-34-12H106V128H-34Z" fill="${PAPER}"/>`;
  const letter = drawLetter('F', { color: 'blue', x: 0, y: 0, tilt: 12 });
  return svg('-34 -12 140 140', paper + letter + drawPlaster(28, 88, -24));
}

// Replaces what's between <!-- name --> and <!-- /name -->
function putBetween(page, name, inside) {
  const place = new RegExp(`(<!-- ${name} -->)[^]*?(<!-- /${name} -->)`);
  if (!place.test(page)) {
    throw new Error(`index.html has no place for the ${name}`);
  }
  return page.replace(place, (_, start, end) => start + inside + end);
}

function writeIntoPage() {
  const file = new URL('../index.html', import.meta.url);
  const icon = `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(drawIcon())}">`;
  const symbols = symbol('logoBlank', drawLogo(true)) + symbol('logoCard', drawLogo(false));
  const logo = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>`;
  let page = readFileSync(file, 'utf8');
  page = putBetween(page, 'icon', icon);
  page = putBetween(page, 'logo', logo);
  writeFileSync(file, page);
}

// On its own piece of paper, so it reads on GitHub's dark theme too
function writeForReadme() {
  const edge = 'M-60-38L120-44L330-39L556-44L551 120L556 296L300 300L90 295L-56 300L-60 130Z';
  const paper = `<path d="${edge}" fill="${PAPER}"/>`;
  mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
  writeFileSync(
    new URL('../docs/logo.svg', import.meta.url),
    svg('-60 -44 616 344', paper + drawLogo(false)) + '\n',
  );
}

writeIntoPage();
writeForReadme();
