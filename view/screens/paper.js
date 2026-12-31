// Crayon on sketchbook paper: how the menus are drawn. Each box is a few wobbly lines, worked out for its exact
// size, and only again when its size or state changes. The marks themselves are in crayon.js.
//
// To draw something new: a line in WHAT, and a function in KINDS if it doesn't look like anything else.
import { $ } from '../base/setup.js';
import { BLUE, PAGE, PEN, RED, YELLOW, near, rough, round, scrawl, setWobble } from './crayon.js';

// What each thing on the page is drawn as. First match wins
const WHAT = [
  ['#menu,#pick,.sheet', 'page'],
  ['#s0', 'blue'],
  ['#s1', 'yellow'],
  ['#seats button', 'shirt'],
  ['.dots button', 'swatch'],
  ['#lesson.won', 'won'],
  ['.corner,#lesson,#toast', 'note'],
  ['#go,.main,.row .y', 'main'],
  ['#choices button,.cards button', 'card'],
  ['#menu input', 'field'],
  ['.row button,.seg button,.pager', 'quiet'],
];

// ---------- What they're made of ----------
const WHITE = '#fffdf6';
const line = (path, width, color, more = '') =>
  `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;

const corners = (width, height, margin = 4) => [
  [margin, margin + 1],
  [width - margin, margin],
  [width - margin - 1, height - margin],
  [margin + 1, height - margin - 1],
  [margin, margin],
];
const edge = (width, height, thick = 3) => line(rough(corners(width, height)), thick, PEN);

// Coloured in. base: how solid the colour is under the scribble
function fill(width, height, color, { gap = 8, thick = 11, base = 0.6, margin = 5 } = {}) {
  const right = width - margin;
  const bottom = height - margin;
  const shape = `M${margin} ${margin + 1}L${right} ${margin}L${right - 1} ${bottom}L${margin} ${bottom - 1}Z`;
  const under = `<path d="${shape}" fill="${color}" opacity="${base}"/>`;
  return under + line(scrawl(width, height, gap, margin), thick, color);
}
// A piece of paper
const sheet = (width, height, color) =>
  `<path d="M3 4L${width - 4} 3L${width - 3} ${height - 4}L4 ${height - 3}Z" fill="${color}"/>`;

// ---------- What each kind looks like ----------
const KINDS = {
  main: (width, height) => fill(width, height, YELLOW) + edge(width, height, 3.5),
  quiet: (width, height) => fill(width, height, '#ecdfbf', { base: 0.8 }) + edge(width, height),
  note: (width, height) => sheet(width, height, PAGE) + edge(width, height),
  won: (width, height) => sheet(width, height, PAGE) + fill(width, height, YELLOW) + edge(width, height),
  blue: (width, height) => sheet(width, height, BLUE) + fill(width, height, BLUE) + edge(width, height),
  yellow: (width, height) => sheet(width, height, YELLOW) + fill(width, height, YELLOW) + edge(width, height),
  card(width, height) {
    const stripe = fill(15, height, YELLOW, { gap: 6, thick: 6, base: 0.8 });
    return sheet(width, height, WHITE) + stripe + edge(width, height);
  },
  // Somewhere to write, with a line under it
  field(width, height) {
    const under = [
      [3, height - 5],
      [width - 3, height - 6],
    ];
    return sheet(width, height, WHITE) + line(rough(under, 1.4, 3), 2.5, PEN);
  },
  swatch,
  shirt,
  page,
};

// A colour to choose. The one you've got is circled
function swatch(width, height, element) {
  const color = fill(width, height, element.dataset.tone, { gap: 6, thick: 8, base: 0.8 });
  if (!element.classList.contains('on')) {
    return color + line(rough(corners(width, height, 5)), 1.5, PEN, 'opacity=".4"');
  }
  const circle = [
    [width * 0.5, 2],
    [width - 3, height * 0.25],
    [width - 3, height * 0.75],
    [width * 0.5, height - 2],
    [3, height * 0.75],
    [3, height * 0.25],
    [width * 0.55, 2],
  ];
  return color + line(rough(circle), 4, PEN);
}

// A seat in the lobby: a shirt, coloured in once somebody has it. In hundredths of its size
const SHIRT = [
  [33, 3],
  [67, 3],
  [80, 9],
  [98, 50],
  [84, 60],
  [79, 50],
  [82, 96],
  [18, 96],
  [21, 50],
  [16, 60],
  [2, 50],
  [20, 9],
  [33, 3],
];
const SHIRT_HEIGHT = 84;
const NUMBERS = [9, 0, 4, 3]; // by seat
function shirt(width, height, element) {
  const seat = element.dataset.i;
  const isBlue = element.classList.contains('b');
  const isBot = element.classList.contains('bot');
  const outline = SHIRT.map(([x, y]) => [(x / 100) * width, (y / 100) * SHIRT_HEIGHT]);
  if (isBot) {
    return line(rough(outline, 1), 2, PEN, 'opacity=".5"') + digit(NUMBERS[seat], width / 2, 42, PEN, 0.5);
  }
  const id = 'c' + seat;
  const shape = outline.map((point) => point.map(round).join(' ')).join('L');
  const color = isBlue ? BLUE : YELLOW;
  return (
    `<clipPath id="${id}"><path d="M${shape}Z"/></clipPath>` +
    `<g clip-path="url(#${id})">${fill(width, SHIRT_HEIGHT, color, { gap: 7, thick: 9, base: 0.7, margin: 0 })}</g>` +
    line(rough(outline, 1), 3, PEN) +
    digit(NUMBERS[seat], width / 2, 42, isBlue ? PAGE : PEN, 1)
  );
}

// Pictures can't use the page's fonts, so shirt numbers are drawn
const DIGITS = {
  0: [
    [-7, -11],
    [7, -11],
    [7, 11],
    [-7, 11],
    [-7, -11],
  ],
  3: [
    [-7, -11],
    [7, -11],
    [7, 0],
    [-3, 0],
    [7, 0],
    [7, 11],
    [-7, 11],
  ],
  4: [
    [-6, -11],
    [-7, 3],
    [8, 3],
    [4, 3],
    [4, -5],
    [4, 12],
  ],
  9: [
    [7, 0],
    [-7, 0],
    [-7, -11],
    [7, -11],
    [7, 11],
    [-6, 11],
  ],
};
function digit(number, x, y, color, opacity) {
  const points = DIGITS[number].map(([dx, dy]) => [x + dx, y + dy]);
  return line(rough(points, 0.6), 5.5, color, `opacity="${opacity}"`);
}

// The page itself: a torn top edge, and yesterday's tactics in the corner. No tear when it fills the screen,
// because text scrolls under it
function page(width, height, element) {
  const paper = fillsScreen(element)
    ? `<path d="M0 0H${width}V${height}H0Z" fill="${PAGE}"/>`
    : `<path d="${tornEdge(width, height, 0)}" fill="#e2d2ab"/>` +
      `<path d="${tornEdge(width, height, 5)}" fill="${PAGE}"/>`;
  const hasTactics = element.id === 'menu' && width >= 350 && !isPicking();
  return hasTactics ? paper + tactics(width) : paper;
}
const fillsScreen = (element) => element.offsetTop <= 0;
const isPicking = () => document.body.classList.contains('picking'); // on the player screen

function tornEdge(width, height, down) {
  let path = `M0 ${height}L0 ${12 + down}`;
  for (let x = 0; x <= width; x += 7) {
    path += `L${x} ${round(9 + down + near(3) + Math.sin(x / 41) * 3)}`;
  }
  return path + `L${width} ${10 + down}L${width} ${height}Z`;
}

// A blue circle, going round a red cross
function tactics(width) {
  const x = width - 22;
  const y = 31;
  const down = [
    [x - 6, y - 6],
    [x + 6, y + 6],
  ];
  const up = [
    [x + 6, y - 6],
    [x - 6, y + 6],
  ];
  const circle = Array.from({ length: 11 }, (_, i) => [
    x - 72 + Math.sin(i * 0.66) * 7,
    y + 2 - Math.cos(i * 0.66) * 7,
  ]);
  const run = [
    [x - 58, y],
    [x - 40, y - 5],
    [x - 18, y - 2],
  ];
  const arrowhead = [
    [x - 26, y - 8],
    [x - 16, y - 2],
    [x - 25, y + 5],
  ];
  const marks = [
    line(rough(down, 0.8) + rough(up, 0.8), 2.6, RED),
    line(rough(circle, 0.6), 2.6, BLUE),
    line(rough(run, 0.8) + rough(arrowhead, 0.8), 2, PEN),
  ];
  return `<g opacity=".3">${marks.join('')}</g>`;
}

// ---------- Painting them, whenever one changes ----------
const EVERYTHING = WHAT.map(([selector]) => selector).join();
const painted = new WeakMap(); // each element's number, and what it looked like last time
let count = 0;

function paint(element) {
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  if (!width || !height) {
    return;
  }
  const kind = WHAT.find(([selector]) => element.matches(selector))?.[1];
  const last = painted.get(element);
  const isPage = kind === 'page';
  const key = [
    kind,
    width,
    height,
    element.className,
    isPage && fillsScreen(element),
    isPage && isPicking(),
  ].join();
  if (!kind || last?.key === key) {
    return;
  }
  const id = last?.id ?? ++count;
  painted.set(element, { key, id });
  setWobble(id * 7919 + 1);
  const drawing = KINDS[kind](width, height, element);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${drawing}</svg>`;
  const picture = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  element.style.backgroundImage = isPage ? picture : 'var(--wax),' + picture;
}

const sizes = new ResizeObserver((changes) => {
  for (const { target } of changes) {
    paint(target);
  }
});
const states = new MutationObserver((changes) => {
  for (const { target } of changes) {
    paint(target);
  }
});
function watch(root) {
  for (const element of root.querySelectorAll(EVERYTHING)) {
    sizes.observe(element, { box: 'border-box' });
    states.observe(element, { attributes: true, attributeFilter: ['class'] });
  }
}

// The house rules to pick from are new buttons each time
const newChoices = new MutationObserver(() => watch($('choices')));
newChoices.observe($('choices'), { childList: true });

// Once every other button exists
export const drawPage = () => watch(document);
