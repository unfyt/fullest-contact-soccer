// Awards, and the silly hats they unlock. Looks only: nothing here changes how anyone plays.
import { T, sim, store } from '../base/setup.js';
import { addPainted, folds, fuse, mesh } from '../base/scene.js';
import { baseFace, faceOk, restyle } from './body.js';
import { chars } from './characters.js';

const box = (width, height, depth) => new T.BoxGeometry(width, height, depth);
const lump = (radius) => new T.IcosahedronGeometry(radius, 1);

// ---------- The hats ----------
// To add one: an entry here. With an award it can be won.
//   hair    keep the player's own hair or hat underneath
//   award   how it's won:
//             title    what the winner is called
//             stat     what counts, from STATS in sim/rules.js
//             limit    the least that counts, or with fewest, the most
//             unit     what to call them
//             fewest   the lowest number wins
//   build   adds its pieces to a group that sits on the head
export const LOOKS = {
  bandage: {
    name: 'Bandages',
    award: { title: 'Most flattened', stat: 'floored', limit: 3, unit: 'times on the floor' },
    build(group) {
      mesh(new T.CylinderGeometry(0.36, 0.385, 0.16, 8), 0xfff4dc, 0, 0.27, 0, group);
      mesh(lump(0.35), 0xfff4dc, 0, 0.08, -0.05, group);
      mesh(box(0.16, 0.05, 0.04), 0xff2e4d, 0.17, 0.3, 0.3, group);
      mesh(box(0.05, 0.16, 0.04), 0xff2e4d, 0.17, 0.3, 0.3, group);
    },
  },
  crown: {
    name: 'Crown',
    hair: true,
    award: { title: 'Most knockouts', stat: 'kos', limit: 1, unit: 'knockouts' },
    build(group) {
      addPainted(
        folds(
          [
            [0.68, 0.31],
            [0.42, 0.34],
            [0.28, 0.355],
          ],
          [0xffd83d, 0xffce1f],
          {
            n: 12,
            both: true,
            // Every other point comes down, which makes the spikes
            at: ([x, y, z], col, row) => [x, row === 0 && col % 2 === 1 ? y - 0.2 : y, z],
          },
        ),
        group,
      );
    },
  },
  flame: {
    name: 'Golden mohawk',
    award: { title: 'Top scorer', stat: 'goals', limit: 2, unit: 'goals' },
    build(group) {
      for (let i = 0; i < 5; i++) {
        const spike = new T.ConeGeometry(0.13, 0.55 - Math.abs(i - 1.5) * 0.08, 4);
        mesh(spike, i % 2 ? 0xffce1f : 0xf0653f, 0, 0.48, 0.24 - i * 0.14, group);
      }
    },
  },
  blindfold: {
    name: 'Blindfold',
    hair: true,
    award: { title: 'Worst aim', stat: 'missed', limit: 5, unit: 'swings at nothing' },
    build(group) {
      addPainted(
        folds(
          [
            [0.15, 0.42],
            [-0.07, 0.43],
          ],
          [0x16204f],
          { n: 8, both: true },
        ),
        group,
      );
      for (const side of [-1, 1]) {
        mesh(box(0.12, 0.36, 0.03), 0x24306a, side * 0.12, -0.06, -0.44, group).rotation.z = side * 0.5;
      }
    },
  },
  cone: {
    name: 'Traffic cone',
    award: { title: 'Fell over all by themselves', stat: 'tripped', limit: 1, unit: 'trips' },
    build(group) {
      mesh(box(0.72, 0.06, 0.72), 0xc94a2a, 0, 0.3, 0, group);
      addPainted(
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
        group,
      );
    },
  },
  halo: {
    name: 'Halo',
    hair: true,
    award: { title: 'Most peaceful', stat: 'hits', limit: 15, unit: 'hits all night', fewest: true },
    build(group) {
      addPainted(
        folds(
          [
            [1.02, 0.24],
            [0.98, 0.42],
          ],
          [0xffe36b],
          { n: 8, both: true, at: ([x, y, z]) => [x, y - z * 0.3, z] },
        ),
        group,
      );
      mesh(box(0.035, 0.95, 0.035), 0xfff4dc, 0, 0.64, -0.36, group);
    },
  },
  hackerman: {
    name: 'Hackerman',
    secret: true,
    build(group) {
      mesh(lump(0.42), 0x1a1d2b, 0, 0.1, -0.12, group);
      mesh(box(0.62, 0.2, 0.12), 0x39ff6a, 0, 0.04, 0.37, group);
    },
  },
};

// ---------- What you've won ----------
// Kept in the browser with a checksum. Anyone reading this can work out how to beat it, and that's fine.
// Anyone who edits it without doing so gets caught, and is rewarded.
const KEY = 'fcs-looks';
const mine = { won: [], worn: '', hacker: false };
export let caught = false; // true if the saved looks were edited since last time
loadLooks();

function loadLooks() {
  let text = null;
  let saved = null;
  try {
    text = localStorage.getItem(KEY);
    saved = JSON.parse(text);
  } catch {}
  if (text === null) {
    return; // nothing won yet
  }
  if (Array.isArray(saved?.won)) {
    const canBeWon = (id) => Object.hasOwn(LOOKS, id) && !LOOKS[id].secret;
    mine.won = [...new Set(saved.won.filter(canBeWon))];
  }
  mine.hacker = !!saved?.hacker;
  mine.worn = typeof saved?.worn === 'string' ? saved.worn : '';
  if (!saved || saved.sig !== seal(saved)) {
    caught = true;
    mine.hacker = true;
    mine.worn = 'hackerman';
  }
  if (!owns(mine.worn)) {
    mine.worn = '';
  }
  if (caught) {
    saveLooks();
  }
}

function saveLooks() {
  store.set(KEY, { ...mine, sig: seal(mine) });
}

// The checksum: the same looks always give the same one, and any change gives another
function seal({ won, worn: hat, hacker }) {
  const text = 'walk it off|' + JSON.stringify([won, hat, hacker]);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const letter = text.charCodeAt(i);
    a = Math.imul(a ^ letter, 2654435761);
    b = Math.imul(b ^ letter, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export function owns(id) {
  return id === 'hackerman' ? mine.hacker : mine.won.includes(id);
}
export const worn = () => mine.worn;
export function wear(id) {
  mine.worn = owns(id) ? id : '';
  saveLooks();
}
// True if it's new
export function win(id) {
  if (owns(id)) {
    return false;
  }
  mine.won.push(id);
  saveLooks();
  return true;
}

// ---------- Awards ----------
// Everyone's from this match, as { id, title, count, who }. Everyone tied gets it.
export function awards() {
  const given = [];
  for (const [id, { award }] of Object.entries(LOOKS)) {
    if (!award) {
      continue;
    }
    const { title, stat, limit, unit, fewest } = award;
    const counts = sim.players.map((player) => player.stats[stat]);
    const best = fewest ? Math.min(...counts) : Math.max(...counts);
    const goodEnough = fewest ? best <= limit : best >= limit;
    if (goodEnough) {
      const winners = sim.players.filter((player) => player.stats[stat] === best);
      given.push({ id, title, count: `${best} ${unit}`, who: winners.map((player) => player.id) });
    }
  }
  return given;
}

// ---------- Putting it on ----------
// Names from other players' browsers can be anything
export function dress(char, wanted) {
  const id = Object.hasOwn(LOOKS, wanted || '') ? wanted : '';
  if (char.wearing === id) {
    return;
  }
  char.wearing = id;
  if (char.extra) {
    char.hat.remove(char.extra);
    char.extra.traverse((piece) => piece.geometry?.dispose());
    char.extra = null;
  }
  char.hair.visible = !id || !!LOOKS[id].hair;
  if (id) {
    char.extra = new T.Group();
    LOOKS[id].build(char.extra);
    fuse(char.extra);
    char.hat.add(char.extra);
  }
}

// ---------- How you look ----------
let myFace = store.get('fcs-me');
if (!faceOk(myFace)) {
  myFace = baseFace(0);
}
export const face = () => myFace;
export function saveFace(chosen) {
  if (faceOk(chosen)) {
    const { skin, hair, tint } = chosen;
    myFace = { skin, hair, tint };
    store.set('fcs-me', myFace);
  }
}

// As others get it: three digits for skin, hair and hair colour, then the hat
export const myLook = () => `${myFace.skin}${myFace.hair}${myFace.tint}${mine.worn}`;
// Anything that makes no sense gets the usual look
export function present(char, look = '') {
  const parts = /^(\d)(\d)(\d)(.*)$/.exec(look);
  if (!parts) {
    restyle(char, null);
    dress(char, '');
    return;
  }
  const [, skin, hair, tint, hat] = parts;
  restyle(char, { skin: +skin, hair: +hair, tint: +tint });
  dress(char, hat);
}
present(chars[0], myLook());
