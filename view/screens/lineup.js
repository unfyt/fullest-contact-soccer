// The end of a match: everyone against the height chart, holding up what they did. Winners at the back, on a
// box. It stands where you choose your looks, far from the court. Everything is made at the start and hidden,
// so nothing hitches.
import { T, app } from '../base/setup.js';
import { canvasTex, mesh, scene } from '../base/scene.js';
import { STUDIO, chars, pose } from '../players/characters.js';
import { LOOKS, dress, worn } from '../players/looks.js';
import { PAGE, PEN, YELLOW, rough, scrawl, waxTile } from './paper.js';

const set = new T.Group();
set.position.set(STUDIO.x, 0, STUDIO.z);
set.visible = false;
scene.add(set);
const drawing = (w, h, draw) => new T.MeshBasicMaterial({ map: canvasTex(w, h, draw) });
const wax = (g, w, h) => {
  g.fillStyle = g.createPattern(waxTile, 'repeat');
  g.fillRect(0, 0, w, h);
};
const mark = (g, d, width, tone) => {
  g.strokeStyle = tone;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(new Path2D(d));
};
mesh(
  new T.PlaneGeometry(14, 10),
  drawing(1024, 731, (g) => {
    g.fillStyle = PAGE;
    g.fillRect(0, 0, 1024, 731);
    for (let k = 0; k < 20; k++) {
      mark(
        g,
        rough(
          [
            [0, 694 - k * 36.5],
            [1024, 694 - k * 36.5],
          ],
          1,
        ),
        k % 2 ? 2 : 5,
        '#8b8fa3',
      );
    }
    wax(g, 1024, 731);
  }),
  0,
  4.5,
  2.2,
  set,
  false,
).rotation.y = Math.PI;
mesh(new T.BoxGeometry(3.9, 1.7, 1.5), 0xf0653f, 0, 0.85, 1.3, set);
mesh(new T.BoxGeometry(4.1, 0.14, 1.6), 0xfff4dc, 0, 1.7, 1.3, set);
mesh(new T.BoxGeometry(14, 0.1, 9), 0xff8252, 0, -0.05, -1, set).receiveShadow = true;
const W = 320;
const H = 236;
const cards = chars.map((c, i) => {
  const card = mesh(
    new T.PlaneGeometry(1.3, 0.96),
    drawing(W, H, () => {}),
    0,
    -0.06,
    0.87,
    c.body,
    false,
  );
  card.rotation.z = [0.03, -0.05, -0.03, 0.05][i];
  card.visible = false;
  return card;
});

// What it says on the card, for one and for more
const CHARGES = {
  floored: ['time floored', 'times floored'],
  kos: ['knockout', 'knockouts'],
  goals: ['goal', 'goals'],
  missed: ['punch at air', 'punches at air'],
  tripped: ['solo fall', 'solo falls'],
  hits: ['hit all night', 'hits all night'],
};
function write(card, name, award, you, won) {
  const g = card.material.map.image.getContext('2d');
  const hand = (text, size, y) => {
    g.fillStyle = PEN;
    g.font = `${size}px 'Patrick Hand',sans-serif`;
    g.fillText(text, W / 2, y, W - 24);
  };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.textAlign = 'center';
  g.fillStyle = '#fffaf0';
  g.fillRect(0, 0, W, H);
  if (you) {
    mark(g, scrawl(W, 56, 8, 8), 11, YELLOW);
  }
  if (award) {
    const n = parseInt(award.count);
    const [one, many] = CHARGES[LOOKS[award.id].award.stat];
    g.fillStyle = won ? '#2748e0' : '#e0482a';
    g.font = "104px 'Bowlby One',Impact,sans-serif";
    g.fillText(n, W / 2, 152);
    wax(g, W, H);
    hand(n === 1 ? one : many, 40, 204);
  } else {
    wax(g, W, H);
    hand('Saw nothing.', 46, 122);
    hand('Did nothing.', 46, 176);
  }
  hand(name, 36, 42);
  g.fillStyle = '#e6d6b0';
  g.fillRect(0, H - 9, W, 9);
  card.material.map.needsUpdate = true;
}
const spots = [];
// One award each. They go round once before anybody gets a second look, and the ones you just won come first
export function lineUp({ list, fresh, names, winner }) {
  const got = chars.map(() => null);
  const order = [...fresh, ...list.filter((a) => !fresh.includes(a))];
  for (const again of [false, true]) {
    for (const a of order) {
      const i = a.who.find((id) => !got[id]);
      if (i !== undefined && (again || !got.includes(a))) {
        got[i] = a;
      }
    }
  }
  app.lineup = set.visible = true;
  chars.forEach((c, i) => {
    const a = got[i];
    const up = c.player.team === winner;
    const second = chars.findIndex((o) => o.player.team === c.player.team) !== i;
    spots[i] = {
      x: second ? -0.92 : 0.92,
      y: up ? 1.77 : 0,
      z: up ? 1 : -0.75,
      up,
      face: a?.id === 'bandage' ? 'cross' : up ? 'eyes' : 'shut',
    };
    if (a) {
      dress(c, a.id);
    } else if (i === app.meId) {
      dress(c, worn());
    }
    write(cards[i], names[i], a, i === app.meId, up);
    cards[i].visible = true;
  });
}
export function disperse() {
  app.lineup = set.visible = false;
  for (const card of cards) {
    card.visible = false;
  }
}
export function poseLineup() {
  const t = performance.now() / 1000;
  chars.forEach((c, i) => {
    const s = spots[i];
    const sway = Math.sin(t * 1.3 + i * 2);
    pose(c, s.face);
    c.root.position.set(
      STUDIO.x + s.x,
      0.9 + s.y + (s.up ? Math.abs(Math.sin(t * 3 + i)) * 0.05 : 0),
      STUDIO.z + s.z,
    );
    c.body.rotation.y = Math.PI + sway * 0.05 + s.x * 0.05;
    c.arms.forEach((g, k) => {
      g.rotation.set(-1.02, 0, k ? 0.1 : -0.1);
    });
    c.head.rotation.set(s.up ? -0.06 : 0.16, 0, s.up ? sway * 0.06 : 0.14);
    if (!s.up) {
      c.skull.position.y = -0.1;
    }
  });
}
