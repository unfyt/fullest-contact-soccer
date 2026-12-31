// Awards, and the silly hats they unlock. Looks only: nothing here changes how anyone plays. To add one: an
// entry in LOOKS. With an award it can be won; what counts is in STATS in sim/rules.js.
import { T, sim, store } from '../base/setup.js';
import { folds, fuse, mesh } from '../base/scene.js';
import { baseFace, chars, faceOk, restyle } from './characters.js';

const cyl = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n);
const box = (x, y, z) => new T.BoxGeometry(x, y, z);
// hair: keep the player's own hair or hat underneath. award: [title, stat, least that counts, what to call it]
export const LOOKS = {
  bandage: {
    name: 'Bandages',
    award: ['Most flattened', 'floored', 3, 'times on the floor'],
    build(g) {
      mesh(cyl(0.36, 0.385, 0.16), 0xfff4dc, 0, 0.27, 0, g);
      mesh(new T.IcosahedronGeometry(0.35, 1), 0xfff4dc, 0, 0.08, -0.05, g);
      mesh(box(0.16, 0.05, 0.04), 0xff2e4d, 0.17, 0.3, 0.3, g);
      mesh(box(0.05, 0.16, 0.04), 0xff2e4d, 0.17, 0.3, 0.3, g);
    },
  },
  crown: {
    name: 'Crown',
    hair: true,
    award: ['Most knockouts', 'kos', 1, 'knockouts'],
    build(g) {
      mesh(
        folds(
          [
            [0.68, 0.31],
            [0.42, 0.34],
            [0.28, 0.355],
          ],
          [0xffd83d, 0xffce1f],
          { n: 12, both: true, at: ([x, y, z], i, j) => [x, j || i % 2 ? y - (j ? 0 : 0.2) : y, z] },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
    },
  },
  flame: {
    name: 'Golden mohawk',
    award: ['Top scorer', 'goals', 2, 'goals'],
    build(g) {
      for (let k = 0; k < 5; k++) {
        mesh(
          new T.ConeGeometry(0.13, 0.55 - Math.abs(k - 1.5) * 0.08, 4),
          k % 2 ? 0xffce1f : 0xf0653f,
          0,
          0.48,
          0.24 - k * 0.14,
          g,
        );
      }
    },
  },
  blindfold: {
    name: 'Blindfold',
    hair: true,
    award: ['Worst aim', 'missed', 5, 'swings at nothing'],
    build(g) {
      mesh(
        folds(
          [
            [0.15, 0.42],
            [-0.07, 0.43],
          ],
          [0x16204f],
          { n: 8, both: true },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      for (const s of [-1, 1]) {
        mesh(box(0.12, 0.36, 0.03), 0x24306a, s * 0.12, -0.06, -0.44, g).rotation.z = s * 0.5;
      }
    },
  },
  cone: {
    name: 'Traffic cone',
    award: ['Fell over all by themselves', 'tripped', 1, 'trips'],
    build(g) {
      mesh(box(0.72, 0.06, 0.72), 0xc94a2a, 0, 0.3, 0, g);
      mesh(
        folds(
          [
            [1.02, 0, 0.3],
            [0.9, 0.07, 0.1],
            [0.72, 0.15, 0.02],
            [0.54, 0.21],
            [0.31, 0.29],
          ],
          [0xf0653f, 0xf0653f, 0xfff4dc, 0xf0653f],
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
    },
  },
  halo: {
    name: 'Halo',
    hair: true,
    award: ['Most peaceful', 'hits', 15, 'hits all night', true],
    build(g) {
      mesh(
        folds(
          [
            [1.02, 0.24],
            [0.98, 0.42],
          ],
          [0xffe36b],
          { n: 8, both: true, at: ([x, y, z]) => [x, y - z * 0.3, z] },
        ),
        0xffffff,
        0,
        0,
        0,
        g,
      );
      mesh(box(0.035, 0.95, 0.035), 0xfff4dc, 0, 0.64, -0.36, g);
    },
  },
  hackerman: {
    name: 'Hackerman',
    secret: true,
    build(g) {
      mesh(new T.IcosahedronGeometry(0.42, 1), 0x1a1d2b, 0, 0.1, -0.12, g);
      mesh(box(0.62, 0.2, 0.12), 0x39ff6a, 0, 0.04, 0.37, g);
    },
  },
};

// ---------- What you've won ----------
// Kept in the browser with a checksum. Anyone reading this can work out how to beat it, and that's fine.
// Anyone who edits it without doing so gets caught, and is rewarded.
const KEY = 'fcs-looks';
function seal(s) {
  const text = 'walk it off|' + JSON.stringify([s.won, s.worn, s.hacker]);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const mine = { won: [], worn: '', hacker: false };
export let caught = false; // true if the saved looks were edited since last time
function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...mine, sig: seal(mine) }));
  } catch {}
}
{
  let raw = null;
  let s = null;
  try {
    raw = localStorage.getItem(KEY);
    s = JSON.parse(raw);
  } catch {}
  if (raw !== null) {
    if (Array.isArray(s?.won)) {
      mine.won = [...new Set(s.won.filter((id) => Object.hasOwn(LOOKS, id) && !LOOKS[id].secret))];
    }
    mine.hacker = !!s?.hacker;
    mine.worn = typeof s?.worn === 'string' ? s.worn : '';
    if (!s || s.sig !== seal({ won: s.won, worn: s.worn, hacker: s.hacker })) {
      caught = mine.hacker = true;
      mine.worn = 'hackerman';
    }
    if (!owns(mine.worn)) {
      mine.worn = '';
    }
    if (caught) {
      keep();
    }
  }
}
export function owns(id) {
  return id === 'hackerman' ? mine.hacker : mine.won.includes(id);
}
export const worn = () => mine.worn;
export function wear(id) {
  mine.worn = owns(id) ? id : '';
  keep();
}
export function win(id) {
  if (owns(id)) {
    return false;
  }
  mine.won.push(id);
  keep();
  return true;
}

// ---------- Awards ----------
// Everyone tied for the most gets it. The last one goes to the fewest.
export function awards() {
  return Object.entries(LOOKS)
    .filter(([, k]) => k.award)
    .flatMap(
      ([
        id,
        {
          award: [title, stat, limit, unit, fewest],
        },
      ]) => {
        const all = sim.players.map((p) => p.stats[stat]);
        const best = fewest ? Math.min(...all) : Math.max(...all);
        return (fewest ? best <= limit : best >= limit)
          ? [
              {
                id,
                title,
                count: `${best} ${unit}`,
                who: sim.players.filter((p) => p.stats[stat] === best).map((p) => p.id),
              },
            ]
          : [];
      },
    );
}

// ---------- Putting it on ----------
// names from other players' browsers can be anything
export function dress(c, id) {
  if (!Object.hasOwn(LOOKS, id || '')) {
    id = '';
  }
  if (c.wearing === id) {
    return;
  }
  c.wearing = id;
  if (c.extra) {
    c.hat.remove(c.extra);
    c.extra.traverse((o) => o.geometry?.dispose());
    c.extra = null;
  }
  c.hair.visible = !id || !!LOOKS[id].hair;
  if (id) {
    c.extra = new T.Group();
    LOOKS[id].build(c.extra);
    fuse(c.extra);
    c.hat.add(c.extra);
  }
}
// How you look, as others get it: three digits for skin, hair and hair colour, then the hat
let myFace = store.get('fcs-me');
if (!faceOk(myFace)) {
  myFace = baseFace(0);
}
export const face = () => myFace;
export const myLook = () => `${myFace.skin}${myFace.hair}${myFace.tint}${mine.worn}`;
export function saveFace(f) {
  if (faceOk(f)) {
    store.set('fcs-me', (myFace = { skin: f.skin, hair: f.hair, tint: f.tint }));
  }
}
// anything that makes no sense gets the usual look
export function present(c, look = '') {
  const m = /^(\d)(\d)(\d)(.*)$/.exec(look);
  restyle(c, m && { skin: +m[1], hair: +m[2], tint: +m[3] });
  dress(c, m ? m[4] : '');
}
present(chars[0], myLook());
