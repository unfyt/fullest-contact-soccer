// Crayon on sketchbook paper: how the menus are drawn. Each box is a few wobbly lines, worked out for its
// exact size, and only again when its size or state changes. One small tile of paper-coloured specks goes
// over everything, for the wax that didn't take. To draw something new: a line in WHAT and a function in
// KINDS.
import { $ } from '../base/setup.js';

export const PEN = '#16204f';
export const PAGE = '#fff4dc';
export const YELLOW = '#ffce1f';
export const BLUE = '#2748e0';
export const RED = '#f0653f';
let seed = 1;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const near = (k) => (rnd() - 0.5) * 2 * k;
const n1 = (v) => Math.round(v * 10) / 10;

// ---------- Marks, as path data. The page uses them as SVG, and the line-up draws them on canvas ----------
export function rough(pts, wobble = 1.2, passes = 2) {
  let d = '';
  for (let n = 0; n < passes; n++) {
    pts.forEach(([x, y], i) => {
      if (!i) {
        d += `M${n1(x + near(wobble))} ${n1(y + near(wobble))}`;
        return;
      }
      const [a, b] = pts[i - 1];
      const steps = Math.max(1, Math.round(Math.hypot(x - a, y - b) / 28));
      for (let k = 1; k <= steps; k++) {
        d += `L${n1(a + ((x - a) * k) / steps + near(wobble))} ${n1(b + ((y - b) * k) / steps + near(wobble))}`;
      }
    });
  }
  return d;
}
// colouring in, side to side, a bit over the lines
export function scrawl(w, h, gap = 8, m = 5) {
  const lean = h * 0.55;
  let d = '';
  let up = false;
  for (let x = -lean; x < w + 4; x += gap) {
    const top = [x + lean + near(3), m + near(3)];
    const low = [x + near(3), h - m + near(3)];
    for (const [px, py] of up ? [low, top] : [top, low]) {
      d += `${d ? 'L' : 'M'}${n1(Math.max(m - 1, Math.min(w - m + 1, px)))} ${n1(py)}`;
    }
    up = !up;
  }
  return d;
}
const box = (w, h, m = 4) => [
  [m, m + 1],
  [w - m, m],
  [w - m - 1, h - m],
  [m + 1, h - m - 1],
  [m, m],
];

// ---------- What each thing looks like ----------
const line = (d, width, tone, more = '') =>
  `<path d="${d}" fill="none" stroke="${tone}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const edge = (w, h, width = 3, tone = PEN) => line(rough(box(w, h)), width, tone);
const fill = (w, h, tone, { gap = 8, thick = 11, base = 0.6, m = 5 } = {}) =>
  `<path d="M${m} ${m + 1}L${w - m} ${m}L${w - m - 1} ${h - m}L${m} ${h - m - 1}Z" fill="${tone}" opacity="${base}"/>` +
  line(scrawl(w, h, gap, m), thick, tone);
const sheet = (w, h, tone) => `<path d="M3 4L${w - 4} 3L${w - 3} ${h - 4}L4 ${h - 3}Z" fill="${tone}"/>`;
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
const NUMBERS = [9, 0, 4, 3];
const KINDS = {
  main: (w, h) => fill(w, h, YELLOW) + edge(w, h, 3.5),
  quiet: (w, h) => fill(w, h, '#ecdfbf', { base: 0.8 }) + edge(w, h),
  note: (w, h) => sheet(w, h, PAGE) + edge(w, h),
  won: (w, h) => sheet(w, h, PAGE) + fill(w, h, YELLOW) + edge(w, h),
  field: (w, h) =>
    sheet(w, h, '#fffdf6') +
    line(
      rough(
        [
          [3, h - 5],
          [w - 3, h - 6],
        ],
        1.4,
        3,
      ),
      2.5,
      PEN,
    ),
  card: (w, h) => sheet(w, h, '#fffdf6') + fill(15, h, YELLOW, { gap: 6, thick: 6, base: 0.8 }) + edge(w, h),
  blue: (w, h) => sheet(w, h, BLUE) + fill(w, h, BLUE) + edge(w, h),
  yellow: (w, h) => sheet(w, h, YELLOW) + fill(w, h, YELLOW) + edge(w, h),
  swatch: (w, h, el) =>
    fill(w, h, el.dataset.tone, { gap: 6, thick: 8, base: 0.8 }) +
    (el.classList.contains('on')
      ? line(
          rough([
            [w * 0.5, 2],
            [w - 3, h * 0.25],
            [w - 3, h * 0.75],
            [w * 0.5, h - 2],
            [3, h * 0.75],
            [3, h * 0.25],
            [w * 0.55, 2],
          ]),
          4,
          PEN,
        )
      : line(rough(box(w, h, 5)), 1.5, PEN, 'opacity=".4"')),
  // A seat in the lobby: a shirt, coloured in once somebody has it
  shirt(w, h, el) {
    const H = 84;
    const at = SHIRT.map(([x, y]) => [(x / 100) * w, (y / 100) * H]);
    const id = 'c' + el.dataset.i;
    const blue = el.classList.contains('b');
    const bot = el.classList.contains('bot');
    return (
      (bot
        ? ''
        : `<clipPath id="${id}"><path d="M${at.map((p) => p.map(n1).join(' ')).join('L')}Z"/></clipPath><g clip-path="url(#${id})">${fill(w, H, blue ? BLUE : YELLOW, { gap: 7, thick: 9, base: 0.7, m: 0 })}</g>`) +
      line(rough(at, 1), bot ? 2 : 3, PEN, bot ? 'opacity=".5"' : '') +
      digit(NUMBERS[el.dataset.i], w / 2, 42, blue && !bot ? PAGE : PEN, bot ? 0.5 : 1)
    );
  },
  // The page itself: a torn top edge, and yesterday's tactics in the corner. No tear when it fills the
  // screen, because text scrolls under it
  page(w, h, el) {
    const full = el.offsetTop <= 0;
    const tear = (off) => {
      let d = `M0 ${h}L0 ${12 + off}`;
      for (let x = 0; x <= w; x += 7) {
        d += `L${x} ${n1(9 + off + near(3) + Math.sin(x / 41) * 3)}`;
      }
      return d + `L${w} ${10 + off}L${w} ${h}Z`;
    };
    let out = full
      ? `<path d="M0 0H${w}V${h}H0Z" fill="${PAGE}"/>`
      : `<path d="${tear(0)}" fill="#e2d2ab"/><path d="${tear(5)}" fill="${PAGE}"/>`;
    if (el.id === 'menu' && w >= 350 && !document.body.classList.contains('picking')) {
      const u = w - 22;
      const t = 31;
      const ring = Array.from({ length: 11 }, (_, i) => [
        u - 72 + Math.sin(i * 0.66) * 7,
        t + 2 - Math.cos(i * 0.66) * 7,
      ]);
      out += `<g opacity=".3">${line(
        rough(
          [
            [u - 6, t - 6],
            [u + 6, t + 6],
          ],
          0.8,
        ) +
          rough(
            [
              [u + 6, t - 6],
              [u - 6, t + 6],
            ],
            0.8,
          ),
        2.6,
        RED,
      )}${line(rough(ring, 0.6), 2.6, BLUE)}${line(
        rough(
          [
            [u - 58, t],
            [u - 40, t - 5],
            [u - 18, t - 2],
          ],
          0.8,
        ) +
          rough(
            [
              [u - 26, t - 8],
              [u - 16, t - 2],
              [u - 25, t + 5],
            ],
            0.8,
          ),
        2,
        PEN,
      )}</g>`;
    }
    return out;
  },
};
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
const digit = (n, x, y, tone, opacity) =>
  line(
    rough(
      DIGITS[n].map(([a, b]) => [x + a, y + b]),
      0.6,
    ),
    5.5,
    tone,
    `opacity="${opacity}"`,
  );

// First match wins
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
const ALL = WHAT.map(([sel]) => sel).join();
const painted = new WeakMap();
let count = 0;
function paint(el) {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (!w || !h) {
    return;
  }
  const kind = WHAT.find(([sel]) => el.matches(sel))?.[1];
  const was = painted.get(el);
  const key = [
    kind,
    w,
    h,
    el.className,
    kind === 'page' && el.offsetTop <= 0,
    kind === 'page' && document.body.classList.contains('picking'),
  ].join();
  if (!kind || was?.key === key) {
    return;
  }
  const id = was?.id ?? ++count;
  painted.set(el, { key, id });
  seed = id * 7919 + 1; // the same wobble every time, so nothing jitters
  el.style.backgroundImage = `${kind === 'page' ? '' : 'var(--wax),'}url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${KINDS[kind](w, h, el)}</svg>`)}")`;
}
export let waxTile; // the specks, also used on the line-up's canvases
{
  waxTile = document.createElement('canvas');
  waxTile.width = waxTile.height = 256;
  const g = waxTile.getContext('2d');
  const d = g.createImageData(256, 256);
  const soft = Array.from({ length: 87 * 87 }, rnd);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const v = soft[((y / 3) | 0) * 87 + ((x / 3) | 0)] * 0.4 + rnd() * 0.6;
      const i = (y * 256 + x) * 4;
      d.data.set([255, 244, 220, v > 0.69 ? 150 * Math.min(1, (v - 0.5) * 3) : 0], i);
    }
  }
  g.putImageData(d, 0, 0);
  document.documentElement.style.setProperty('--wax', `url(${waxTile.toDataURL()})`);
}
const sizes = new ResizeObserver((list) => {
  for (const e of list) {
    paint(e.target);
  }
});
const states = new MutationObserver((list) => {
  for (const m of list) {
    paint(m.target);
  }
});
const watch = (root) => {
  for (const el of root.querySelectorAll(ALL)) {
    sizes.observe(el, { box: 'border-box' });
    states.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
};
new MutationObserver(() => watch($('choices'))).observe($('choices'), { childList: true });
export const drawPage = () => watch(document); // once every button exists
