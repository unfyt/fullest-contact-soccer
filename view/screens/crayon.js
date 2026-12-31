// Crayon marks: wobbly lines and colouring in, as path data. The menus use them as SVG (paper.js), and the
// line-up draws them on canvas.
export const PEN = '#16204f';
export const PAGE = '#fff4dc';
export const YELLOW = '#ffce1f';
export const BLUE = '#2748e0';
export const RED = '#f0653f';

// Our own random numbers, so the same box gets the same wobble every time and nothing jitters
let seed = 1;
export const setWobble = (number) => {
  seed = number;
};
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
// Up to this far off, either way
export const near = (distance) => (random() - 0.5) * 2 * distance;
export const round = (value) => Math.round(value * 10) / 10;

// A line through these points, gone over more than once
export function rough(points, wobble = 1.2, passes = 2) {
  let path = '';
  for (let pass = 0; pass < passes; pass++) {
    path += `M${wobbly(points[0], wobble)}`;
    for (let i = 1; i < points.length; i++) {
      path += roughLine(points[i - 1], points[i], wobble);
    }
  }
  return path;
}
// In short steps, each a little off
function roughLine([fromX, fromY], [toX, toY], wobble) {
  const steps = Math.max(1, Math.round(Math.hypot(toX - fromX, toY - fromY) / 28));
  let path = '';
  for (let step = 1; step <= steps; step++) {
    const x = fromX + ((toX - fromX) * step) / steps;
    const y = fromY + ((toY - fromY) * step) / steps;
    path += `L${wobbly([x, y], wobble)}`;
  }
  return path;
}
const wobbly = ([x, y], wobble) => `${round(x + near(wobble))} ${round(y + near(wobble))}`;

// Colouring in, side to side, a bit over the lines. margin: how far inside the box to stay
export function scrawl(width, height, gap = 8, margin = 5) {
  const lean = height * 0.55;
  const least = margin - 1;
  const most = width - margin + 1;
  const points = [];
  let isGoingUp = false;
  for (let x = -lean; x < width + 4; x += gap) {
    const top = [x + lean + near(3), margin + near(3)];
    const bottom = [x + near(3), height - margin + near(3)];
    points.push(...(isGoingUp ? [bottom, top] : [top, bottom]));
    isGoingUp = !isGoingUp;
  }
  const inside = points.map(([x, y]) => `${round(Math.max(least, Math.min(most, x)))} ${round(y)}`);
  return 'M' + inside.join('L');
}

// ---------- The wax that didn't take: a tile of paper-coloured specks, over everything ----------
const TILE = 256;
const PATCH = 3; // specks come in patches this wide
export const waxTile = makeWaxTile();
document.documentElement.style.setProperty('--wax', `url(${waxTile.toDataURL()})`);

function makeWaxTile() {
  const tile = document.createElement('canvas');
  tile.width = TILE;
  tile.height = TILE;
  const ink = tile.getContext('2d');
  const image = ink.createImageData(TILE, TILE);
  const across = Math.ceil(TILE / PATCH) + 1;
  const patches = Array.from({ length: across * across }, random);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const patch = patches[Math.floor(y / PATCH) * across + Math.floor(x / PATCH)];
      const speck = patch * 0.4 + random() * 0.6;
      const opacity = speck > 0.69 ? 150 * Math.min(1, (speck - 0.5) * 3) : 0;
      image.data.set([255, 244, 220, opacity], (y * TILE + x) * 4);
    }
  }
  ink.putImageData(image, 0, 0);
  return tile;
}
