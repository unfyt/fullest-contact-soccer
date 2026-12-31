// The end of a match: everyone against the height chart, holding up what they did. Winners at the back, on a
// box. It stands where you choose your looks, far from the court. Everything is made at the start and hidden,
// so nothing hitches.
import { T, app } from '../base/setup.js';
import { canvasTex, mesh, scene } from '../base/scene.js';
import { STUDIO, chars, pose } from '../players/characters.js';
import { LOOKS, dress, worn } from '../players/looks.js';
import { PAGE, PEN, YELLOW, rough, scrawl, waxTile } from './crayon.js';

// ---------- Drawing on canvas ----------
const drawnOn = (width, height, draw) => new T.MeshBasicMaterial({ map: canvasTex(width, height, draw) });
function addWax(ink, width, height) {
  ink.fillStyle = ink.createPattern(waxTile, 'repeat');
  ink.fillRect(0, 0, width, height);
}
function mark(ink, path, width, color) {
  ink.strokeStyle = color;
  ink.lineWidth = width;
  ink.lineCap = 'round';
  ink.lineJoin = 'round';
  ink.stroke(new Path2D(path));
}

// ---------- The set ----------
const CHART = { width: 1024, height: 731 };
const set = new T.Group();
set.position.set(STUDIO.x, 0, STUDIO.z);
set.visible = false;
scene.add(set);

const chart = new T.PlaneGeometry(14, 10);
mesh(chart, drawnOn(CHART.width, CHART.height, drawChart), 0, 4.5, 2.2, set, false).rotation.y = Math.PI;
mesh(new T.BoxGeometry(3.9, 1.7, 1.5), 0xf0653f, 0, 0.85, 1.3, set);
mesh(new T.BoxGeometry(4.1, 0.14, 1.6), 0xfff4dc, 0, 1.7, 1.3, set);
mesh(new T.BoxGeometry(14, 0.1, 9), 0xff8252, 0, -0.05, -1, set).receiveShadow = true;

function drawChart(ink) {
  const { width, height } = CHART;
  ink.fillStyle = PAGE;
  ink.fillRect(0, 0, width, height);
  for (let i = 0; i < 20; i++) {
    const y = 694 - i * 36.5;
    const across = [
      [0, y],
      [width, y],
    ];
    const isThick = i % 2 === 0;
    mark(ink, rough(across, 1), isThick ? 5 : 2, '#8b8fa3');
  }
  addWax(ink, width, height);
}

// ---------- The cards they hold ----------
const CARD = { width: 320, height: 236 };
const CARD_TILT = [0.03, -0.05, -0.03, 0.05];
const cards = chars.map((char, id) => {
  const blank = drawnOn(CARD.width, CARD.height, () => {});
  const card = mesh(new T.PlaneGeometry(1.3, 0.96), blank, 0, -0.06, 0.87, char.body, false);
  card.rotation.z = CARD_TILT[id];
  card.visible = false;
  return card;
});

// What each award says, for one and for more
const CHARGES = {
  floored: ['time floored', 'times floored'],
  kos: ['knockout', 'knockouts'],
  goals: ['goal', 'goals'],
  missed: ['punch at air', 'punches at air'],
  tripped: ['solo fall', 'solo falls'],
  hits: ['hit all night', 'hits all night'],
};

function drawCard(card, { name, award, isMe, isWinner }) {
  const { width, height } = CARD;
  const { map } = card.material;
  const ink = map.image.getContext('2d');
  const write = (text, size, y) => {
    ink.fillStyle = PEN;
    ink.font = `${size}px 'Patrick Hand',sans-serif`;
    ink.fillText(text, width / 2, y, width - 24);
  };
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.textAlign = 'center';
  ink.fillStyle = '#fffaf0';
  ink.fillRect(0, 0, width, height);
  if (isMe) {
    mark(ink, scrawl(width, 56, 8, 8), 11, YELLOW);
  }
  if (award) {
    const count = parseInt(award.count);
    const [one, many] = CHARGES[LOOKS[award.id].award.stat];
    ink.fillStyle = isWinner ? '#2748e0' : '#e0482a';
    ink.font = "104px 'Bowlby One',Impact,sans-serif";
    ink.fillText(count, width / 2, 152);
    addWax(ink, width, height);
    write(count === 1 ? one : many, 40, 204);
  } else {
    addWax(ink, width, height);
    write('Saw nothing.', 46, 122);
    write('Did nothing.', 46, 176);
  }
  write(name, 36, 42);
  ink.fillStyle = '#e6d6b0';
  ink.fillRect(0, height - 9, width, 9);
  map.needsUpdate = true;
}

// ---------- Lining up ----------
const spots = []; // where each player stands, and the face they pull

// list: every award. fresh: the ones you just won. names: what each card says at the top. winner: a team
export function lineUp({ list, fresh, names, winner }) {
  const given = shareOut(list, fresh);
  app.lineup = true;
  set.visible = true;
  chars.forEach((char, id) => {
    const award = given[id];
    const isMe = id === app.meId;
    const isWinner = char.player.team === winner;
    spots[id] = findSpot(char, id, isWinner, award);
    if (award) {
      dress(char, award.id);
    } else if (isMe) {
      dress(char, worn());
    }
    drawCard(cards[id], { name: names[id], award, isMe, isWinner });
    cards[id].visible = true;
  });
}

// One award each. They go round once before anybody gets a second look, and the ones you just won come first
function shareOut(list, fresh) {
  const given = chars.map(() => null);
  const inOrder = [...fresh, ...list.filter((award) => !fresh.includes(award))];
  for (const canRepeat of [false, true]) {
    for (const award of inOrder) {
      const id = award.who.find((who) => !given[who]);
      if (id !== undefined && (canRepeat || !given.includes(award))) {
        given[id] = award;
      }
    }
  }
  return given;
}

function findSpot(char, id, isWinner, award) {
  const firstOfTeam = chars.findIndex((other) => other.player.team === char.player.team);
  let face = isWinner ? 'eyes' : 'shut';
  if (award?.id === 'bandage') {
    face = 'cross';
  }
  return {
    x: id === firstOfTeam ? 0.92 : -0.92,
    y: isWinner ? 1.77 : 0,
    z: isWinner ? 1 : -0.75,
    isWinner,
    face,
  };
}

export function disperse() {
  app.lineup = false;
  set.visible = false;
  for (const card of cards) {
    card.visible = false;
  }
}

// Every frame: winners bounce a little, losers hang their heads
export function poseLineup() {
  const time = performance.now() / 1000;
  chars.forEach((char, id) => {
    const { x, y, z, isWinner, face } = spots[id];
    const sway = Math.sin(time * 1.3 + id * 2);
    const bounce = isWinner ? Math.abs(Math.sin(time * 3 + id)) * 0.05 : 0;
    pose(char, face);
    char.root.position.set(STUDIO.x + x, 0.9 + y + bounce, STUDIO.z + z);
    char.body.rotation.y = Math.PI + sway * 0.05 + x * 0.05;
    char.arms.forEach((arm, side) => {
      arm.rotation.set(-1.02, 0, side ? 0.1 : -0.1);
    });
    if (isWinner) {
      char.head.rotation.set(-0.06, 0, sway * 0.06);
    } else {
      char.head.rotation.set(0.16, 0, 0.14);
      char.skull.position.y = -0.1;
    }
  });
}
